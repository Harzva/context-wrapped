import test from 'node:test';
import assert from 'node:assert/strict';
import '../local/parser.js';

const time = Date.UTC(2025, 11, 30, 1, 2, 3);
const iso = new Date(time).toISOString();
const create = globalThis.WrappedParser.create;
function read(parser, name, rows) {
  parser.startFile(name);
  for (const row of rows) parser.line(typeof row === 'string' ? row : JSON.stringify(row));
}
const event = (text, ts = time) => ({
  timestamp: ts, type: 'event_msg', payload: { type: 'user_message', message: text }
});
const response = (text, ts = time) => ({
  timestamp: ts, type: 'response_item',
  payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }
});
const turn = turn_id => ({ type: 'turn_context', payload: { turn_id } });

test('Codex counts event + mirrored response once, retains response-only turns and drops late delegation', () => {
  const p = create();
  const rows = [
    { type: 'session_meta', payload: { id: 'session1', source: 'cli' } },
    response('# AGENTS.md instructions for demo'),
    response('<environment_context>filtered</environment_context>'),
    turn('a'), response('first', time - 20), event('first', iso),
    turn('b'), response('second', time + 4000),
    turn('c'), event('internal', time + 7000),
    { type: 'turn_attribution', payload: { turn_id: 'c', parent_turn_id: 'b' } }
  ];
  read(p, 1, rows);
  read(p, 2, rows);
  assert.deepEqual(p.finish(), {
    events: [{ tool: 'Codex', ts: time, session: 1 }, { tool: 'Codex', ts: time + 4000, session: 1 }],
    duplicates: 4, skipped: 0
  });
  assert.equal(p.finish().events.length, 2);
});

test('Codex skips child sessions, pairs nearby mirrors without turn IDs, retains later repetitions', () => {
  const p = create();
  read(p, 1, [{ type: 'session_meta', payload: { source: { subagent: { thread_spawn: {} } } } }, event('hidden')]);
  read(p, 2, [event('test'), response('<environment_context>demo</environment_context> test', time + 1), response('test', time + 30000)]);
  assert.deepEqual(p.finish().events.map(e => e.ts), [time, time + 30000]);
  assert.equal(p.finish().duplicates, 1);
});

test('Claude excludes tool results, compact summaries, sidechains, hidden wrappers and subagent files', () => {
  const p = create();
  const row = { type: 'user', sessionId: 'a', uuid: 'q', timestamp: iso, message: { role: 'user', content: 'hi' } };
  read(p, 'projects/sample.jsonl', [
    row, { ...row, timestamp: time + 100 }, { ...row, isMeta: true }, { ...row, isSidechain: true },
    { ...row, isCompactSummary: true }, { ...row, message: { role: 'user', content: '<teammate-message>a</teammate-message>' } },
    { ...row, message: { role: 'user', content: [{ type: 'tool_result', text: 'ignore' }, { type: 'text', text: 'reminder' }] } }
  ]);
  read(p, 'projects/subagents/agent-a.jsonl', [{ ...row, uuid: 'hidden' }]);
  read(p, 'projects/b.jsonl', [{ ...row, sessionId: 'b' }]);
  assert.deepEqual(p.finish(), {
    events: [{ tool: 'Claude Code', ts: time, session: 1 }, { tool: 'Claude Code', ts: time, session: 2 }],
    skipped: 0, duplicates: 1
  });
});

test('Kimi wire only counts main agent input and matches copied files', () => {
  const p = create();
  const wire = source => ({
    type: 'agent.message.appended', time: String(time / 1000),
    message: { message: { role: 'user', content: [{ type: 'text', text: 'hello' }] }, meta: { promptId: 'k1', source } }
  });
  read(p, 'session/agents/main/wire.jsonl', [wire('input'), wire('tool')]);
  read(p, 'copy/session/agents/main/wire.jsonl', [wire('input')]);
  read(p, 'session/agents/helper/wire.jsonl', [wire('input')]);
  assert.deepEqual(p.finish(), { events: [{ tool: 'Kimi Code', ts: time, session: 1 }], skipped: 0, duplicates: 1 });
});

test('ChatGPT walks only the active ancestry and terminates on malformed cycles', () => {
  const p = create();
  const node = (parent, role, offset = 0) => ({
    parent, message: { author: { role }, create_time: time / 1000 + offset, content: { parts: ['sample'] } }
  });
  const mapping = {
    root: { parent: null }, a: node('root', 'user'), b: node('a', 'assistant'),
    old: node('b', 'user', 1), c: node('b', 'user', 2), d: node('c', 'assistant', 3), e: node('d', 'user', 4)
  };
  mapping.e.message.metadata = { is_visually_hidden_from_conversation: true };
  const chat = { conversation_id: 'sample', current_node: 'e', mapping };
  p.json([chat]);
  p.json([chat, { current_node: 'z', mapping: { z: { parent: 'z' } } }]);
  assert.deepEqual(p.finish(), {
    events: [{ tool: 'ChatGPT', ts: time, session: 1 }, { tool: 'ChatGPT', ts: time + 2000, session: 1 }],
    duplicates: 2, skipped: 1
  });
});

test('UIA shards are read as data, never executed, and deduplicate overlapping raw logs', () => {
  const p = create();
  const input = { classification: 'human', runtime: 'codex', sessionId: 'session1', id: 'i1', timestamp: iso, text: 'first' };
  const init = 'window.__UIA_SHARDS__ = window.__UIA_SHARDS__ || {};';
  const rows = [input, { ...input, classification: 'delegated' }, { ...input, runtime: 'custom', software: 'hidden' }];
  const assignment = 'window.__UIA_SHARDS__["2025-12"] = ' + JSON.stringify(rows) + ';';
  read(p, 'month-2025-12.js', [init, assignment, assignment + 'globalThis.evaluatedShard = true;']);
  read(p, 2, [init + '\n' + assignment]);
  read(p, 3, [{ type: 'session_meta', payload: { id: 'session1' } }, event('first')]);
  assert.equal(globalThis.evaluatedShard, undefined);
  assert.deepEqual(p.finish(), {
    events: [{ tool: 'Codex', ts: time, session: 1 }, { tool: 'Other', ts: time, session: 2 }],
    skipped: 1, duplicates: 3
  });
});

test('Generic input filters unknown roles, metadata, bad dates, blanks and malformed JSON', () => {
  const p = create();
  const row = { timestamp: iso, role: 'user', sessionId: 'secret identifier', content: 'Sample confidential text', tool: 'not trusted' };
  read(p, 'hidden.jsonl', ['{', '', row, { ...row, role: 'assistant' }, { ...row, content: '' },
    { ...row, timestamp: undefined }, { ...row, timestamp: 'invalid' }, { ...row, type: 'unrelated' },
    { ...row, timestamp: '100' }, { ...row, timestamp: time + 1 }, { type: 'unrelated' }]);
  p.json([row]);
  assert.deepEqual(p.finish(), {
    events: [{ tool: 'Other', ts: time, session: 1 }, { tool: 'Other', ts: time + 1, session: 1 }],
    skipped: 4, duplicates: 1
  });
});

test('Anonymous generic files keep distinct sessions and discard identical copies', () => {
  const p = create();
  const row = { role: 'user', content: 'sample', timestamp: iso };
  read(p, 1, [row]);
  read(p, 2, [row, { ...row, timestamp: time + 1 }]);
  assert.deepEqual(p.finish().events.map(e => e.session), [1, 2]);
  assert.equal(p.finish().duplicates, 1);
});

test('a JSON array with a subagent session marker is excluded just like JSONL', () => {
  const p = create();
  p.json([{type:'session_meta',payload:{source:'subagent'}},event('automated')]);
  assert.equal(p.finish().events.length,0);
});

test('tracks createdSessions and delegatedSessions per year without altering enumerable finish() shape', () => {
  const p = create();
  const y26 = Date.UTC(2026, 4, 10, 8, 0, 0);
  const iso26 = new Date(y26).toISOString();

  // 1. Human Codex session (1 created, 1 human)
  read(p, 'codex-human.jsonl', [
    { type: 'session_meta', timestamp: iso26, payload: { id: 'cx-human', source: 'cli' } },
    event('hello world', y26)
  ]);
  // 2. Empty/tool-only Codex session (1 created, 0 human)
  read(p, 'codex-empty.jsonl', [
    { type: 'session_meta', timestamp: iso26, payload: { id: 'cx-empty', source: 'cli' } }
  ]);
  // 3. Delegated Codex subagent session (1 created, 1 delegated)
  read(p, 'codex-sub.jsonl', [
    { type: 'session_meta', timestamp: iso26, payload: { id: 'cx-sub', source: { subagent: { thread_spawn: {} } } } },
    event('subagent work', y26 + 1000)
  ]);
  // 4. Claude assistant/system-only session (1 created, 0 human) + subagent file (1 created, 1 delegated)
  read(p, 'projects/claude-sys.jsonl', [
    { type: 'system', sessionId: 'cl-sys', timestamp: iso26 }
  ]);
  read(p, 'projects/subagents/agent-1.jsonl', [
    { type: 'user', sessionId: 'cl-sub', timestamp: iso26, message: { role: 'user', content: 'delegated' } }
  ]);
  // 5. UIA shard with 1 human + 1 delegated-only session
  const shardRows = [
    { classification: 'human', runtime: 'codex', sessionId: 'sh-h', id: 's1', timestamp: iso26, text: 'hi' },
    { classification: 'delegated', runtime: 'codex', sessionId: 'sh-d', id: 's2', timestamp: iso26, text: 'auto' }
  ];
  read(p, 'month-2026-05.js', ['window.__UIA_SHARDS__["2026-05"] = ' + JSON.stringify(shardRows) + ';']);

  const res = p.finish();
  assert.deepEqual(Object.keys(res).sort(), ['duplicates', 'events', 'skipped']);
  assert.equal(res.events.length, 2);
  assert.equal(res.skipped, 0);
  assert.equal(res.duplicates, 0);

  const meta = p.meta();
  assert.deepEqual(meta, res.meta);
  assert.deepEqual(meta, res.events[Symbol.for('WrappedParser.meta')]);
  assert.equal(meta.years[2026].createdSessions, 7);
  assert.equal(meta.years[2026].delegatedSessions, 3);
  assert.doesNotMatch(JSON.stringify([res, meta]), /cx-human|cx-sub|cl-sys|sh-d|subagent work/);
});
