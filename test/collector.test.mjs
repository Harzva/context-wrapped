import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import '../docs/pricing.js';
import { redactSecrets } from '../local/collectors/redactor.js';
import { classifyMessage, extractUsageTokens } from '../local/collectors/classifier.js';
import { parseSourceFilter, sanitizeSourcePath } from '../local/collectors/sources/filter.js';
import { buildShardRecords } from '../local/collectors/bridge.js';

const cli = fileURLToPath(new URL('../bin/wrapped.mjs', import.meta.url));
const SECRET_KEY = 'sk-proj1234567890abcdef123456';
const SECRET_GH = 'ghp_1234567890abcdefghij123456';
const SECRET_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMTIzNCJ9.sig1234567890abcdef';
const SECRET_PWD = 'super_secret_pw_9988';

function writeJsonl(filePath, rows) {
  writeFileSync(filePath, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
}

function buildFakeHome(t) {
  const root = mkdtempSync(join(tmpdir(), 'cw-collector-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const home = join(root, 'home');
  const external = join(root, 'external-ssd');
  const outDir = join(root, 'out');
  mkdirSync(home, { recursive: true });
  mkdirSync(external, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  // 1. Codex default with symlinked `sessions` -> external SSD + `archived_sessions` + nested symlink loop guard
  const codexDefault = join(home, '.codex');
  const extCodexSessions = join(external, 'codex-sessions');
  mkdirSync(codexDefault, { recursive: true });
  mkdirSync(join(extCodexSessions, '2026', '05'), { recursive: true });
  mkdirSync(join(codexDefault, 'archived_sessions'), { recursive: true });
  if (process.platform !== 'win32') {
    symlinkSync(extCodexSessions, join(codexDefault, 'sessions'));
    // Deliberate symlink loop inside subdir — must be ignored cleanly without hanging
    symlinkSync(extCodexSessions, join(extCodexSessions, '2026', 'loop-back'));
  } else {
    mkdirSync(join(codexDefault, 'sessions', '2026', '05'), { recursive: true });
  }

  const codexSessionFile = process.platform !== 'win32'
    ? join(extCodexSessions, '2026', '05', 'rollout-cx-main.jsonl')
    : join(codexDefault, 'sessions', '2026', '05', 'rollout-cx-main.jsonl');
  writeJsonl(codexSessionFile, [
    { type: 'session_meta', timestamp: '2026-05-01T10:00:00Z', payload: { id: 'cx-main-1', cwd: '/Users/alice/projects/alpha-studio', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-05-01T10:00:01Z', payload: { model: 'gpt-5.3-codex', turn_id: 't1', cwd: '/Users/alice/projects/alpha-studio' } },
    { type: 'event_msg', timestamp: '2026-05-01T10:00:02Z', payload: {
      type: 'user_message',
      message: `优化 UI 页面布局 API_KEY=${SECRET_KEY} token=${SECRET_GH} Bearer ${SECRET_JWT} password=${SECRET_PWD}`
    }},
    { type: 'event_msg', timestamp: '2026-05-01T10:00:05Z', payload: { type: 'user_message', message: '继续' } },
    // Earlier cumulative snapshot (must be superseded by the larger later snapshot, never summed!)
    { type: 'event_msg', timestamp: '2026-05-01T10:00:06Z', payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 400000, cached_input_tokens: 350000, output_tokens: 50000, total_tokens: 450000 }
      }
    }},
    { type: 'event_msg', timestamp: '2026-05-01T10:00:08Z', payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 900000, cached_input_tokens: 850000, output_tokens: 100000, total_tokens: 1000000 }
      }
    }}
  ]);

  // Codex archived session (also tests secret-looking project name rejection)
  writeJsonl(join(codexDefault, 'archived_sessions', 'rollout-cx-arch.jsonl'), [
    { type: 'session_meta', timestamp: '2026-05-02T11:00:00Z', payload: { id: 'cx-arch-1', cwd: '/Users/alice/work/secret_key_prod', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-05-02T11:00:01Z', payload: { model: 'gpt-5.3-codex', turn_id: 't2' } },
    { type: 'event_msg', timestamp: '2026-05-02T11:00:02Z', payload: { type: 'user_message', message: '检查历史归档脚本' } }
  ]);

  // Codex managed multi-account
  const managedAcct = join(home, '.codex-managed-agent', 'accounts', 'work-a1b2c3d4');
  mkdirSync(join(managedAcct, 'sessions'), { recursive: true });
  writeJsonl(join(managedAcct, 'sessions', 'rollout-managed.jsonl'), [
    { type: 'session_meta', timestamp: '2026-05-03T09:00:00Z', payload: { id: 'cx-managed-1', cwd: '/Users/alice/projects/alpha-studio', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-05-03T09:00:01Z', payload: { model: 'gpt-5.4', turn_id: 'tm1' } },
    { type: 'event_msg', timestamp: '2026-05-03T09:00:02Z', payload: { type: 'user_message', message: '继续排查接口超时' } }
  ]);

  // 2. Claude Code with top-level symlinked ~/.claude -> external SSD
  const extClaude = join(external, 'claude-root');
  mkdirSync(join(extClaude, 'projects', 'demo'), { recursive: true });
  if (process.platform !== 'win32') {
    symlinkSync(extClaude, join(home, '.claude'));
  } else {
    mkdirSync(join(home, '.claude', 'projects', 'demo'), { recursive: true });
  }
  const claudeFile = process.platform !== 'win32'
    ? join(extClaude, 'projects', 'demo', 'cl-1.jsonl')
    : join(home, '.claude', 'projects', 'demo', 'cl-1.jsonl');
  writeJsonl(claudeFile, [
    { type: 'user', sessionId: 'cl-1', cwd: '/Users/alice/projects/beta-web', timestamp: '2026-05-04T14:00:00Z',
      message: { role: 'user', content: '重构前端卡片样式并继续优化' } },
    { type: 'assistant', sessionId: 'cl-1', timestamp: '2026-05-04T14:00:04Z', message: {
      id: 'm-cl-1', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 50000, output_tokens: 2000, cache_read_input_tokens: 440000, cache_creation_input_tokens: 10000 }
    }},
    // Same message id with final larger output replaces streaming chunk instead of double-counting
    { type: 'assistant', sessionId: 'cl-1', timestamp: '2026-05-04T14:00:05Z', message: {
      id: 'm-cl-1', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 50000, output_tokens: 10000, cache_read_input_tokens: 440000, cache_creation_input_tokens: 10000 }
    }}
  ]);

  // 3. WorkBuddy (workbuddy.db + projects/*.jsonl)
  const wbRoot = join(home, '.workbuddy');
  mkdirSync(join(wbRoot, 'projects', 'wb-proj'), { recursive: true });
  const wbDb = new DatabaseSync(join(wbRoot, 'workbuddy.db'));
  wbDb.exec(`
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, cwd TEXT, title TEXT, custom_title TEXT,
      created_at TEXT, updated_at TEXT, deleted_at TEXT, model TEXT
    );
  `);
  wbDb.prepare(
    'INSERT INTO sessions (id, cwd, title, custom_title, created_at, updated_at, deleted_at, model) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('wb-s1', '/Users/alice/projects/gamma-desktop', 'WorkBuddy UI', null, '2026-05-05T10:00:00Z', '2026-05-05T10:10:00Z', null, 'claude-sonnet-4-5');
  wbDb.close();
  writeJsonl(join(wbRoot, 'projects', 'wb-proj', 'wb-s1.jsonl'), [
    { type: 'message', role: 'user', timestamp: '2026-05-05T10:01:00Z', content: '优化桌面端菜单和快捷键' }
  ]);

  // 4. ZCode SQLite agent (session + message + part tables)
  const zcodeDir = join(home, '.zcode', 'cli', 'db');
  mkdirSync(zcodeDir, { recursive: true });
  const zDb = new DatabaseSync(join(zcodeDir, 'db.sqlite'));
  zDb.exec(`
    CREATE TABLE session (id TEXT PRIMARY KEY, parent_id TEXT, directory TEXT, title TEXT, time_created INTEGER, time_updated INTEGER);
    CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, data TEXT, time_created INTEGER);
    CREATE TABLE part (id TEXT PRIMARY KEY, session_id TEXT, message_id TEXT, data TEXT, time_created INTEGER);
  `);
  const zTs = Date.parse('2026-05-06T12:00:00Z');
  zDb.prepare('INSERT INTO session VALUES (?, ?, ?, ?, ?, ?)').run('zc-1', null, '/Users/alice/projects/delta-cli', 'ZCode Build', zTs, zTs + 5000);
  zDb.prepare('INSERT INTO message VALUES (?, ?, ?, ?)').run('zm-1', 'zc-1', JSON.stringify({ role: 'user', agent: 'coder' }), zTs);
  zDb.prepare('INSERT INTO part VALUES (?, ?, ?, ?, ?)').run('zp-1', 'zc-1', 'zm-1', JSON.stringify({ type: 'text', text: '继续验收 SQLite 数据库采集逻辑' }), zTs);
  zDb.prepare('INSERT INTO message VALUES (?, ?, ?, ?)').run('zm-2', 'zc-1', JSON.stringify({
    role: 'assistant',
    modelID: 'deepseek-v4-flash',
    tokens: { input: 20000, output: 5000, cache: { read: 175000 } }
  }), zTs + 3000);
  zDb.close();

  // 5. OpenCode SQLite agent (session_v2 + session_message)
  const ocDir = join(home, '.local', 'share', 'opencode');
  mkdirSync(ocDir, { recursive: true });
  const ocDb = new DatabaseSync(join(ocDir, 'opencode.db'));
  ocDb.exec(`
    CREATE TABLE session_v2 (id TEXT PRIMARY KEY, parent_id TEXT, directory TEXT, title TEXT, time_created INTEGER, time_updated INTEGER);
    CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, data TEXT, time_created INTEGER);
  `);
  const ocTs = Date.parse('2026-05-07T15:00:00Z');
  ocDb.prepare('INSERT INTO session_v2 VALUES (?, ?, ?, ?, ?, ?)').run('oc-1', null, '/Users/alice/projects/epsilon-api', 'OpenCode API', ocTs, ocTs + 4000);
  ocDb.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?)').run('om-1', 'oc-1', 'user', JSON.stringify({ text: '排查服务端接口并发问题' }), ocTs);
  ocDb.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?)').run('om-2', 'oc-1', 'assistant', JSON.stringify({
    modelID: 'qwen3-coder',
    usage: { total_tokens: 150000 }
  }), ocTs + 2000);
  ocDb.close();

  // 6. Bot Studio (bots.json + delegated tasks.json)
  const bsDir = process.platform === 'win32'
    ? join(home, 'AppData', 'Roaming', 'openbot')
    : process.platform === 'linux'
      ? join(home, '.config', 'openbot')
      : join(home, 'Library', 'Application Support', 'openbot');
  mkdirSync(bsDir, { recursive: true });
  writeFileSync(join(bsDir, 'bots.json'), JSON.stringify({
    bots: [{
      id: 'b1',
      name: 'Planner',
      cwd: '/Users/alice/projects/alpha-studio',
      model: 'gpt-5.3-codex',
      createdAt: '2026-05-08T08:00:00Z',
      messages: [
        { id: 'bm1', role: 'user', text: '帮我梳理版本发布清单', ts: '2026-05-08T08:01:00Z' }
      ]
    }]
  }));
  writeFileSync(join(bsDir, 'tasks.json'), JSON.stringify({
    tasks: [{
      id: 'task-del-1',
      botName: 'Reviewer',
      delegatorBotId: 'b1',
      dispatchSource: 'agent',
      prompt: '独立审阅代码 diff 并汇报风险',
      createdAt: '2026-05-08T08:05:00Z'
    }]
  }));

  // 7. External ChatGPT export file to test combining `--scan-local` + positional path
  const chatgptPath = join(root, 'conversations.json');
  writeFileSync(chatgptPath, JSON.stringify([{
    conversation_id: 'cgpt-1',
    create_time: Date.parse('2026-05-09T10:00:00Z') / 1000,
    current_node: 'n1',
    mapping: {
      n1: {
        parent: null,
        message: {
          id: 'cm1',
          author: { role: 'user' },
          create_time: Date.parse('2026-05-09T10:00:00Z') / 1000,
          content: { parts: ['对比一下两个架构方案的取舍'] }
        }
      }
    }
  }]));

  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: outDir,
      encoding: 'utf8',
      env: { ...process.env, TZ: 'UTC' }
    });
    assert.ifError(result.error);
    assert.ok(!result.stdout.includes(root), `stdout leaked temp root: ${result.stdout}`);
    assert.ok(!result.stderr.includes(root), `stderr leaked temp root: ${result.stderr}`);
    assert.ok(!result.stdout.includes(SECRET_KEY) && !result.stderr.includes(SECRET_KEY));
    return result;
  }

  return { root, home, outDir, chatgptPath, run };
}

test('collector helpers redact secrets, validate source filters, and sanitize paths', () => {
  const red = redactSecrets(
    `key=${SECRET_KEY} gh=${SECRET_GH} Authorization: Bearer ${SECRET_JWT} password=${SECRET_PWD} ?api_key=abc123456`
  );
  assert.ok(red.hits >= 5);
  for (const leak of [SECRET_KEY, SECRET_GH, SECRET_JWT, SECRET_PWD, 'abc123456']) {
    assert.ok(!red.text.includes(leak), `failed to redact ${leak}`);
  }

  const cls = classifyMessage(`<environment_context>hidden</environment_context>\n请检查 ${SECRET_KEY}`);
  assert.equal(cls.classification, 'human');
  assert.ok(!cls.cleanText.includes(SECRET_KEY));
  assert.match(cls.cleanText, /\[REDACTED_KEY\]/);

  const del = classifyMessage('[botstudio-dispatch] Run QA audit');
  assert.equal(del.classification, 'delegated');

  assert.deepEqual(parseSourceFilter('codex,claude-code,antigravity-ide,openbot'), ['codex', 'claude', 'agy-ide', 'botstudio']);
  assert.throws(() => parseSourceFilter('codex,not-a-real-source'), err => err.code === 'INVALID_SOURCE_FILTER');
  assert.throws(() => parseSourceFilter(''), err => err.code === 'INVALID_SOURCE_FILTER');

  assert.equal(sanitizeSourcePath('/tmp/fake-home/.codex', '/tmp/fake-home'), '~/.codex');
  assert.equal(sanitizeSourcePath('/Users/alice/.claude', '/Users/alice'), '~/.claude');
  assert.equal(sanitizeSourcePath('/Volumes/ExtDrive/codex', '/Users/alice'), '<volume>/codex');

  // Bridge emits exact split when hasSplit=true, and ONLY usage.total_tokens when hasSplit=false
  const { shards } = buildShardRecords({
    records: [{
      id: 'r1', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      sessionId: 's1', timestamp: '2026-05-01T00:00:00Z', text: 'hello', project: '未归属工程'
    }, {
      id: 'r2', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      sessionId: 's2', timestamp: '2026-05-02T00:00:00Z', text: 'world', project: 'demo'
    }],
    delegated: [{
      id: 'd1', software: 'Bot Studio', runtime: 'botstudio', sessionId: 'sd1', timestamp: '2026-05-01T00:00:00Z'
    }],
    sessionMetrics: [{
      sessionId: 's1', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      model: 'gpt-5.3-codex', totalTokens: 123456.4, inputTokens: 120000, outputTokens: 3456, hasSplit: false,
      humanInputs: 1, delegatedInputs: 0, lastTimestamp: '2026-05-01T00:00:00Z'
    }, {
      sessionId: 's2', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      model: 'gpt-5.3-codex', totalTokens: 1000000, inputTokens: 50000, cacheReadTokens: 850000,
      cacheWriteTokens: 0, outputTokens: 100000, hasSplit: true,
      humanInputs: 1, delegatedInputs: 0, lastTimestamp: '2026-05-02T00:00:00Z'
    }, {
      sessionId: 'sd1', software: 'Bot Studio', runtime: 'botstudio', agent: 'Bot Studio',
      model: 'gpt-5.3-codex', totalTokens: 50000, humanInputs: 0, delegatedInputs: 1,
      lastTimestamp: '2026-05-01T00:00:00Z'
    }]
  });
  const humanShard = shards.find(s => s.id === 'r1');
  assert.equal('project' in humanShard, false, 'unassigned project placeholder must not be passed');
  const metricShards = shards.filter(s => s.classification === 'metric');
  assert.equal(metricShards.length, 2, 'delegated-only session metric must be skipped');
  const noSplitMetric = metricShards.find(s => s.sessionId === 's1');
  assert.deepEqual(noSplitMetric.usage, { total_tokens: 123456 });
  assert.equal('input_tokens' in noSplitMetric.usage, false);
  const splitMetric = metricShards.find(s => s.sessionId === 's2');
  assert.deepEqual(splitMetric.usage, {
    input_tokens: 50000,
    cache_read_input_tokens: 850000,
    cache_creation_input_tokens: 0,
    output_tokens: 100000,
    total_tokens: 1000000
  });
});

test('extractUsageTokens accurately splits inclusive (OpenAI/Codex/Gemini/WorkBuddy/ZCode) vs exclusive (Claude/Kimi/OpenCode/Pi/Hermes) formats', () => {
  // 1. OpenAI Codex inclusive cached_input_tokens + reasoning_output_tokens (must not double-count reasoning)
  assert.deepEqual(
    extractUsageTokens({
      input_tokens: 900000,
      cached_input_tokens: 850000,
      cache_write_input_tokens: 0,
      output_tokens: 100000,
      reasoning_output_tokens: 40000,
      total_tokens: 1000000
    }),
    { inputTokens: 50000, cacheReadTokens: 850000, cacheWriteTokens: 0, outputTokens: 100000, totalTokens: 1000000, hasSplit: true }
  );

  // 2. OpenAI Chat Completions prompt_tokens_details.cached_tokens (inclusive)
  assert.deepEqual(
    extractUsageTokens({
      prompt_tokens: 20000,
      completion_tokens: 1000,
      prompt_tokens_details: { cached_tokens: 18000 },
      total_tokens: 21000
    }),
    { inputTokens: 2000, cacheReadTokens: 18000, cacheWriteTokens: null, outputTokens: 1000, totalTokens: 21000, hasSplit: true }
  );

  // 3. Gemini SDK cachedContentTokenCount (inclusive) & Gemini CLI cached + thoughts
  assert.deepEqual(
    extractUsageTokens({
      promptTokenCount: 10000,
      cachedContentTokenCount: 8000,
      candidatesTokenCount: 500,
      totalTokenCount: 10500
    }),
    { inputTokens: 2000, cacheReadTokens: 8000, cacheWriteTokens: null, outputTokens: 500, totalTokens: 10500, hasSplit: true }
  );
  assert.deepEqual(
    extractUsageTokens({ input: 10000, cached: 8000, output: 500, thoughts: 100, total: 10600 }),
    { inputTokens: 2000, cacheReadTokens: 8000, cacheWriteTokens: null, outputTokens: 600, totalTokens: 10600, hasSplit: true }
  );

  // 4. Anthropic Claude exclusive cache_read_input_tokens + cache_creation_input_tokens
  assert.deepEqual(
    extractUsageTokens({
      input_tokens: 50000,
      output_tokens: 10000,
      cache_read_input_tokens: 440000,
      cache_creation_input_tokens: 20000
    }),
    { inputTokens: 50000, cacheReadTokens: 440000, cacheWriteTokens: 20000, outputTokens: 10000, totalTokens: 520000, hasSplit: true }
  );

  // 5. Kimi Code exclusive inputOther / inputCacheRead / inputCacheCreation
  assert.deepEqual(
    extractUsageTokens({ inputOther: 851, output: 33, inputCacheRead: 12288, inputCacheCreation: 0 }),
    { inputTokens: 851, cacheReadTokens: 12288, cacheWriteTokens: 0, outputTokens: 33, totalTokens: 13172, hasSplit: true }
  );

  // 6. OpenCode exclusive cache.read + additive reasoning vs ZCode inclusive total = input + output
  assert.deepEqual(
    extractUsageTokens({ input: 1895, output: 66, reasoning: 64, cache: { read: 4672, write: 0 } }),
    { inputTokens: 1895, cacheReadTokens: 4672, cacheWriteTokens: 0, outputTokens: 130, totalTokens: 6697, hasSplit: true }
  );
  assert.deepEqual(
    extractUsageTokens({ total: 28896, input: 28629, output: 267, reasoning: 0, cache: { read: 26624, write: 0 } }),
    { inputTokens: 2005, cacheReadTokens: 26624, cacheWriteTokens: 0, outputTokens: 267, totalTokens: 28896, hasSplit: true }
  );

  // 7. WorkBuddy / CodeBuddy inclusive total_tokens = input_tokens + output_tokens
  assert.deepEqual(
    extractUsageTokens({ input_tokens: 34774, output_tokens: 316, total_tokens: 35090, cache_read_input_tokens: 8028 }),
    { inputTokens: 26746, cacheReadTokens: 8028, cacheWriteTokens: null, outputTokens: 316, totalTokens: 35090, hasSplit: true }
  );

  // 8. Pi exclusive cacheRead with reasoning already included in output
  assert.deepEqual(
    extractUsageTokens({ input: 1885, output: 56, cacheRead: 768, cacheWrite: 0, totalTokens: 2709, reasoning: 11 }),
    { inputTokens: 1885, cacheReadTokens: 768, cacheWriteTokens: 0, outputTokens: 56, totalTokens: 2709, hasSplit: true }
  );

  // 9. Hermes exclusive cache_read_tokens / cache_write_tokens
  assert.deepEqual(
    extractUsageTokens({ input_tokens: 30251, output_tokens: 2482, cache_read_tokens: 65920, cache_write_tokens: 0, reasoning_tokens: 0 }),
    { inputTokens: 30251, cacheReadTokens: 65920, cacheWriteTokens: 0, outputTokens: 2482, totalTokens: 98653, hasSplit: true }
  );

  // 10. Explicit opts.inclusiveInput override and total-only zero-split fallback
  assert.deepEqual(
    extractUsageTokens({ input_tokens: 1000, cache_read_input_tokens: 700, output_tokens: 100 }, { inclusiveInput: true }),
    { inputTokens: 300, cacheReadTokens: 700, cacheWriteTokens: null, outputTokens: 100, totalTokens: 1100, hasSplit: true }
  );
  assert.deepEqual(
    extractUsageTokens({ total_tokens: 150000 }),
    { inputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, outputTokens: null, totalTokens: 150000, hasSplit: false }
  );
  assert.deepEqual(
    extractUsageTokens(null),
    { inputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, outputTokens: null, totalTokens: null, hasSplit: false }
  );
});

test('--list-sources reports detected local agents with sanitized paths in text and --json modes', t => {
  const { home, run } = buildFakeHome(t);

  const jsonRes = run('--list-sources', '--json', '--home', home);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const payload = JSON.parse(jsonRes.stdout);
  assert.ok(payload.sources.length >= 15, `expected >= 15 sources with managed Codex account, got ${payload.sources.length}`);
  assert.equal(payload.summary.total, payload.sources.length);
  assert.equal(payload.summary.available + payload.summary.missing, payload.summary.total);

  const byId = new Map(payload.sources.map(s => [s.id, s]));
  for (const id of ['codex-default', 'codex-work-a1b2c3d4', 'claude', 'workbuddy', 'zcode', 'opencode', 'bot-studio']) {
    const src = byId.get(id);
    assert.ok(src, `missing expected source ${id}`);
    assert.equal(src.status, 'available', `expected ${id} available`);
    assert.equal(src.exists, true);
    assert.ok(src.path.startsWith('~/'), `path must be sanitized with ~/: ${src.path}`);
  }
  if (process.platform !== 'win32') {
    assert.equal(byId.get('codex-default').symlink, true);
    assert.equal(byId.get('claude').symlink, true);
  }
  assert.equal(byId.get('hermes').status, 'missing');

  // Human-readable table output
  const textRes = run('--list-sources', '--home', home);
  assert.equal(textRes.status, 0, textRes.stderr);
  assert.match(textRes.stdout, /Codex \(default\)/);
  assert.match(textRes.stdout, /Claude Code/);
  assert.match(textRes.stdout, /ZCode/);
  assert.match(textRes.stdout, /~\/\.codex/);

  // Filtered --list-sources --sources
  const filteredRes = run('--list-sources', '--json', '--home', home, '--sources', 'codex,zcode,agy-ide');
  assert.equal(filteredRes.status, 0, filteredRes.stderr);
  const filtered = JSON.parse(filteredRes.stdout);
  assert.deepEqual(
    filtered.sources.map(s => s.id).sort(),
    ['agy-ide', 'codex-default', 'codex-work-a1b2c3d4', 'zcode']
  );

  // Invalid combinations rejected cleanly
  assert.notEqual(run('--list-sources', '--out', 'bad.html', '--home', home).status, 0);
  assert.notEqual(run('--json', '--stats', 'bad.json').status, 0);
  assert.notEqual(run('--list-sources', '--sources', 'unknown-tool', '--home', home).status, 0);
  assert.notEqual(run('--sources', 'codex', '--stats', 'bad.json').status, 0);
});

test('--scan-local aggregates multi-agent local logs + ChatGPT export with secret-only redaction, default projects, and LiteLLM blended pricing', t => {
  const { home, outDir, chatgptPath, run } = buildFakeHome(t);
  const extractShared = html => JSON.parse(html.match(/globalThis\.WrappedExample = (\{[^\n]+\});/)[1]);

  // 1. Full multi-agent scan + explicit ChatGPT export (default: sanitized projects INCLUDED, secrets REDACTED)
  const res = run(
    '--scan-local', '--home', home, '--year', '2026',
    '--stats', 'scan-stats.json', '--out', 'scan-year.html', '--share', 'scan-share.html',
    chatgptPath
  );
  assert.equal(res.status, 0, res.stderr);

  const statsRaw = readFileSync(join(outDir, 'scan-stats.json'), 'utf8');
  const yearRaw = readFileSync(join(outDir, 'scan-year.html'), 'utf8');
  const shareRaw = readFileSync(join(outDir, 'scan-share.html'), 'utf8');

  for (const blob of [statsRaw, yearRaw, shareRaw]) {
    for (const secret of [SECRET_KEY, SECRET_GH, SECRET_JWT, SECRET_PWD, '/Users/alice', 'secret_key_prod']) {
      assert.ok(!blob.includes(secret), `sensitive string leaked: ${secret}`);
    }
  }

  const stats = JSON.parse(statsRaw);
  const share = extractShared(shareRaw);
  const toolNames = new Set(stats.tools.map(x => x.name));
  for (const expectedTool of ['Codex', 'Claude Code', 'WorkBuddy', 'ZCode', 'OpenCode', 'Bot Studio', 'ChatGPT']) {
    assert.ok(toolNames.has(expectedTool), `expected tool ${expectedTool} in ${[...toolNames].join(', ')}`);
  }

  // Delegated Bot Studio task counted in delegatedSessions without polluting human inputs
  assert.equal(stats.total, 10);
  assert.equal(stats.insights.delegatedSessions, 1);
  assert.ok(stats.createdSessions >= stats.sessions + 1);

  // Sanitized project names included by default (secret_key_prod rejected!)
  const projNames = new Set(stats.insights.portfolio.projects.map(p => p.name));
  assert.equal(stats.insights.portfolio.publicProjects, true);
  for (const p of ['alpha-studio', 'beta-web', 'gamma-desktop', 'delta-cli', 'epsilon-api']) {
    assert.ok(projNames.has(p), `expected sanitized project ${p} in ${[...projNames].join(', ')}`);
  }
  assert.equal(projNames.has('secret_key_prod'), false);
  assert.deepEqual(
    share.insights.portfolio.projects.map(p => p.name).sort(),
    ['alpha-studio', 'beta-web', 'delta-cli', 'epsilon-api', 'gamma-desktop']
  );

  // Exact cache split & savings check: Codex 1M tokens (50K uncached in, 850K cacheRead, 100K out -> max snapshot, never summed!)
  const codexModel = stats.insights.models.find(m => m.name === 'gpt-5.3-codex');
  assert.ok(codexModel, 'expected gpt-5.3-codex model telemetry');
  assert.equal(codexModel.basis, 'exact');
  assert.equal(codexModel.tokens, 1000000);
  assert.equal(codexModel.inputTokens, 50000);
  assert.equal(codexModel.cacheReadTokens, 850000);
  assert.equal(codexModel.outputTokens, 100000);
  assert.equal(codexModel.cacheHitRate, 0.9444);
  const expectedCodex = globalThis.WrappedPricing.estimate({
    model: 'gpt-5.3-codex', inputTokens: 50000, cacheReadTokens: 850000, cacheWriteTokens: 0, outputTokens: 100000
  });
  assert.ok(
    Math.abs(codexModel.costUsd - expectedCodex.actualUsd) < 1e-5,
    `expected exact Codex cost ${expectedCodex.actualUsd}, got ${codexModel.costUsd}`
  );
  const expectedCodexSaved = globalThis.WrappedPricing.cacheSavings({
    model: 'gpt-5.3-codex', inputTokens: 50000, cacheReadTokens: 850000, cacheWriteTokens: 0, outputTokens: 100000
  }).savedUsd;
  assert.ok(Math.abs(codexModel.cacheSavedUsd - expectedCodexSaved) < 1e-5);

  // Claude streaming message ID dedup: 50K in + 440K cacheRead + 10K cacheWrite + 10K out = 510K (counted once!)
  const claudeModel = stats.insights.models.find(m => m.name === 'claude-sonnet-4-5');
  assert.ok(claudeModel, 'expected claude-sonnet-4-5 model telemetry');
  assert.equal(claudeModel.basis, 'exact');
  assert.equal(claudeModel.tokens, 510000);
  assert.equal(claudeModel.inputTokens, 50000);
  assert.equal(claudeModel.cacheReadTokens, 440000);
  assert.equal(claudeModel.cacheWriteTokens, 10000);
  assert.equal(claudeModel.outputTokens, 10000);
  assert.equal(claudeModel.cacheHitRate, 0.88);
  assert.ok(claudeModel.cacheSavedUsd > 0);

  // ZCode exact split (deepseek-v4-flash: 20K in + 175K cacheRead + 5K out = 200K)
  const zcodeModel = stats.insights.models.find(m => m.name === 'deepseek-v4-flash');
  assert.ok(zcodeModel, 'expected deepseek-v4-flash model telemetry');
  assert.equal(zcodeModel.basis, 'exact');
  assert.equal(zcodeModel.inputTokens, 20000);
  assert.equal(zcodeModel.cacheReadTokens, 175000);
  assert.equal(zcodeModel.outputTokens, 5000);
  assert.equal(zcodeModel.cacheHitRate, Math.round((175000 / 195000) * 1e4) / 1e4);

  // OpenCode total-only fallback (qwen3-coder: 150K total_tokens only -> honest blended estimate, null cacheHitRate)
  const openCodeModel = stats.insights.models.find(m => m.name === 'qwen3-coder');
  assert.ok(openCodeModel, 'expected qwen3-coder model telemetry');
  assert.equal(openCodeModel.basis, 'estimated');
  assert.equal(openCodeModel.tokens, 150000);
  assert.equal(openCodeModel.cacheHitRate, null);
  assert.ok(openCodeModel.cacheSavedUsd > 0);

  // Overall tokenBreakdown.cacheHitRate & totalCacheSavedUsd
  const expectedOverallHit = Math.round(((850000 + 440000 + 175000) / (850000 + 440000 + 175000 + 50000 + 50000 + 20000 + 10000)) * 1e4) / 1e4;
  assert.equal(stats.insights.tokenBreakdown.cacheHitRate, expectedOverallHit);
  assert.ok(stats.insights.totalCacheSavedUsd > 0);

  // Multi-model detection across Claude, ZCode (DeepSeek), and OpenCode (Qwen)
  const modelNames = new Set(stats.insights.models.map(m => m.name));
  for (const m of ['gpt-5.3-codex', 'claude-sonnet-4-5', 'deepseek-v4-flash', 'qwen3-coder']) {
    assert.ok(modelNames.has(m), `expected model ${m} in ${[...modelNames].join(', ')}`);
  }

  // 2. --hide-projects hides all project names across --stats, --out, and --share
  const hpRes = run(
    '--scan-local', '--home', home, '--hide-projects',
    '--stats', 'hp-stats.json', '--out', 'hp-year.html', '--share', 'hp-share.html'
  );
  assert.equal(hpRes.status, 0, hpRes.stderr);
  for (const file of ['hp-stats.json', 'hp-year.html', 'hp-share.html']) {
    const raw = readFileSync(join(outDir, file), 'utf8');
    assert.doesNotMatch(raw, /alpha-studio|beta-web|gamma-desktop|delta-cli|epsilon-api/);
  }
  const hpStats = JSON.parse(readFileSync(join(outDir, 'hp-stats.json'), 'utf8'));
  assert.equal(hpStats.insights.portfolio.projectsRedacted, true);
  assert.deepEqual(hpStats.insights.portfolio.projects, []);

  // 3. --hide-cost strips USD/CNY valuation, unit prices & cacheSavedUsd cleanly while KEEPING cacheHitRate
  const hcRes = run(
    '--scan-local', '--home', home, '--hide-cost',
    '--stats', 'hc-stats.json', '--share', 'hc-share.html'
  );
  assert.equal(hcRes.status, 0, hcRes.stderr);
  const hcStats = JSON.parse(readFileSync(join(outDir, 'hc-stats.json'), 'utf8'));
  assert.equal(hcStats.pricingHidden, true);
  assert.equal(hcStats.insights.totalCostUsd, undefined);
  assert.equal(hcStats.insights.totalListUsd, undefined);
  assert.equal(hcStats.insights.totalCacheSavedUsd, undefined);
  assert.equal(hcStats.insights.tokenBreakdown.cacheHitRate, expectedOverallHit);
  for (const m of hcStats.insights.models) {
    assert.equal(m.costUsd, undefined);
    assert.equal(m.cacheSavedUsd, undefined);
    assert.equal(m.unitInPerM, undefined);
  }
  assert.equal(hcStats.insights.models.find(m => m.name === 'gpt-5.3-codex').cacheHitRate, 0.9444);

  // 4. --sources filters scan strictly to requested runtimes/sources
  const filtRes = run(
    '--scan-local', '--home', home, '--sources', 'zcode,opencode',
    '--stats', 'filt-stats.json'
  );
  assert.equal(filtRes.status, 0, filtRes.stderr);
  const filtStats = JSON.parse(readFileSync(join(outDir, 'filt-stats.json'), 'utf8'));
  assert.deepEqual(filtStats.tools.map(x => x.name).sort(), ['OpenCode', 'ZCode']);
  assert.equal(filtStats.total, 2);
  assert.deepEqual(filtStats.insights.portfolio.projects.map(p => p.name).sort(), ['delta-cli', 'epsilon-api']);
});

test('projected Codex tail-read, SQLite-only fallback, Kimi wire dedup, and Hermes cache split work end-to-end', t => {
  const root = mkdtempSync(join(tmpdir(), 'cw-cache-e2e-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const outDir = join(root, 'out');
  mkdirSync(home, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  // 1. Codex with state_5.sqlite + thread_history_1.sqlite:
  //    - Session `cx-proj` is fully projected -> tail-reads exact token_count from rollout JSONL!
  //    - Session `cx-sqlonly` has NO rollout JSONL -> falls back honestly to state_5.sqlite tokens_used (hasSplit: false)!
  const codexDir = join(home, '.codex');
  mkdirSync(join(codexDir, 'sessions', '2026', '06'), { recursive: true });
  const projRollout = join(codexDir, 'sessions', '2026', '06', 'rollout-cx-proj.jsonl');
  writeJsonl(projRollout, [
    { type: 'session_meta', timestamp: '2026-06-01T10:00:00Z', payload: { id: 'cx-proj', cwd: '/Users/alice/projects/proj-a', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-06-01T10:00:01Z', payload: { model: 'gpt-5.4', turn_id: 'tp1' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:02Z', payload: { type: 'user_message', message: '验证投影会话尾扫缓存' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:09Z', payload: {
      type: 'token_count',
      info: { total_token_usage: { input_tokens: 200000, cached_input_tokens: 180000, output_tokens: 10000, total_tokens: 210000 } }
    }}
  ]);
  const projSize = readFileSync(projRollout).length;
  const ts1 = Date.parse('2026-06-01T10:00:09Z');
  const ts2 = Date.parse('2026-06-02T10:00:09Z');

  const sDb = new DatabaseSync(join(codexDir, 'state_5.sqlite'));
  sDb.exec(`
    CREATE TABLE threads (
      id TEXT PRIMARY KEY, name TEXT, title TEXT, cwd TEXT, source TEXT,
      rollout_path TEXT, model TEXT, model_provider TEXT, tokens_used INTEGER, updated_at_ms INTEGER
    );
  `);
  sDb.prepare('INSERT INTO threads VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'cx-proj', 'Projected', 'Projected', '/Users/alice/projects/proj-a', 'cli', projRollout, 'gpt-5.4', 'openai', 210000, ts1
  );
  sDb.prepare('INSERT INTO threads VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'cx-sqlonly', 'SqlOnly', 'SqlOnly', '/Users/alice/projects/proj-b', 'cli', '/nonexistent/rollout.jsonl', 'gpt-5.1', 'openai', 300000, ts2
  );
  sDb.close();

  const hDb = new DatabaseSync(join(codexDir, 'thread_history_1.sqlite'));
  hDb.exec(`
    CREATE TABLE thread_history_projection_state (thread_id TEXT PRIMARY KEY, next_rollout_byte_offset INTEGER);
    CREATE TABLE thread_turns (thread_id TEXT, turn_id TEXT, root_turn_id TEXT);
    CREATE TABLE thread_items (thread_id TEXT, turn_id TEXT, item_id TEXT, rollout_ordinal INTEGER, created_at_ms INTEGER, item_json TEXT, item_type TEXT);
  `);
  hDb.prepare('INSERT INTO thread_history_projection_state VALUES (?, ?)').run('cx-proj', projSize + 10);
  hDb.prepare('INSERT INTO thread_items VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    'cx-proj', 'tp1', 'i1', 1, ts1, JSON.stringify({ text: '验证投影会话尾扫缓存' }), 'userMessage'
  );
  hDb.prepare('INSERT INTO thread_items VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    'cx-sqlonly', 'ts1', 'i2', 1, ts2, JSON.stringify({ text: '验证纯数据库回退逻辑' }), 'userMessage'
  );
  hDb.close();

  // 2. Kimi Code wire session with duplicate usage.record + agent-loop model guard
  const kimiWireDir = join(home, '.kimi-code', 'sessions', 'km-s1', 'agents', 'main');
  mkdirSync(kimiWireDir, { recursive: true });
  writeFileSync(join(home, '.kimi-code', 'sessions', 'km-s1', 'state.json'), JSON.stringify({
    id: 'km-s1', cwd: '/Users/alice/projects/kimi-proj', createdAt: '2026-06-03T10:00:00Z'
  }));
  writeJsonl(join(kimiWireDir, 'wire.jsonl'), [
    { type: 'llm.request', time: Date.parse('2026-06-03T10:00:01Z') / 1000, model: 'kimi-k2.5' },
    { type: 'agent.message.appended', time: Date.parse('2026-06-03T10:00:02Z') / 1000,
      message: { message: { role: 'user', content: [{ type: 'text', text: '检查 Kimi 缓存命中率' }] }, meta: { promptId: 'kp1', source: 'input' } } },
    { type: 'usage.record', time: Date.parse('2026-06-03T10:00:05Z') / 1000, model: 'agent-loop',
      usage: { inputOther: 10000, output: 2000, inputCacheRead: 90000, inputCacheCreation: 0 } },
    // Duplicate usage.record at same timestamp must be deduped!
    { type: 'usage.record', time: Date.parse('2026-06-03T10:00:05Z') / 1000, model: 'agent-loop',
      usage: { inputOther: 10000, output: 2000, inputCacheRead: 90000, inputCacheCreation: 0 } }
  ]);

  // 3. Hermes SQLite with exact cache_read_tokens / cache_write_tokens
  const hermesDir = join(home, '.hermes');
  mkdirSync(hermesDir, { recursive: true });
  const hmDb = new DatabaseSync(join(hermesDir, 'state.db'));
  hmDb.exec(`
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, source TEXT, model TEXT, parent_session_id TEXT,
      started_at TEXT, ended_at TEXT, cwd TEXT, title TEXT,
      input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, reasoning_tokens INTEGER
    );
    CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, timestamp TEXT);
  `);
  hmDb.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'hm-1', 'cli', 'glm-5.3', null, '2026-06-04T10:00:00Z', '2026-06-04T10:05:00Z', '/Users/alice/projects/hermes-lab',
    'Hermes Cache', 20000, 5000, 80000, 0, 0
  );
  hmDb.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?)').run(
    1, 'hm-1', 'user', '核对 Hermes 缓存统计', '2026-06-04T10:01:00Z'
  );
  hmDb.close();

  const res = spawnSync(process.execPath, [
    cli, '--scan-local', '--home', home, '--year', '2026', '--stats', 'e2e-stats.json'
  ], { cwd: outDir, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } });
  assert.ifError(res.error);
  assert.equal(res.status, 0, res.stderr);

  const stats = JSON.parse(readFileSync(join(outDir, 'e2e-stats.json'), 'utf8'));
  const byName = new Map(stats.insights.models.map(m => [m.name, m]));

  // Projected Codex session recovered exact split from rollout tail
  const mProj = byName.get('gpt-5.4');
  assert.ok(mProj, 'projected Codex gpt-5.4 missing');
  assert.equal(mProj.basis, 'exact');
  assert.equal(mProj.tokens, 210000);
  assert.equal(mProj.inputTokens, 20000);
  assert.equal(mProj.cacheReadTokens, 180000);
  assert.equal(mProj.outputTokens, 10000);
  assert.equal(mProj.cacheHitRate, 0.9);
  assert.ok(mProj.cacheSavedUsd > 0);

  // SQLite-only Codex session stayed honestly blended (hasSplit: false)
  const mSqlOnly = byName.get('gpt-5.1');
  assert.ok(mSqlOnly, 'SQLite-only Codex gpt-5.1 missing');
  assert.equal(mSqlOnly.basis, 'estimated');
  assert.equal(mSqlOnly.tokens, 300000);
  assert.equal(mSqlOnly.cacheHitRate, null);

  // Kimi wire deduped + preserved kimi-k2.5 over agent-loop
  const mKimi = byName.get('kimi-k2.5');
  assert.ok(mKimi, 'Kimi kimi-k2.5 missing');
  assert.equal(mKimi.basis, 'exact');
  assert.equal(mKimi.tokens, 102000);
  assert.equal(mKimi.inputTokens, 10000);
  assert.equal(mKimi.cacheReadTokens, 90000);
  assert.equal(mKimi.outputTokens, 2000);
  assert.equal(mKimi.cacheHitRate, 0.9);

  // Hermes exact cache split
  const mHermes = byName.get('glm-5.3');
  assert.ok(mHermes, 'Hermes glm-5.3 missing');
  assert.equal(mHermes.basis, 'exact');
  assert.equal(mHermes.tokens, 105000);
  assert.equal(mHermes.inputTokens, 20000);
  assert.equal(mHermes.cacheReadTokens, 80000);
  assert.equal(mHermes.outputTokens, 5000);
  assert.equal(mHermes.cacheHitRate, 0.8);
});
