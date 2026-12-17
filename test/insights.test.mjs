import test from 'node:test';
import assert from 'node:assert/strict';
import '../docs/pricing.js';
import '../local/insights.js';
import '../local/usage.js';
import '../local/parser.js';
import '../local/stats.js';
import '../docs/example.js';

function parse(records, options) {
  const parser = WrappedParser.create(options);
  parser.startFile('local.jsonl');
  parser.json(records);
  const { events } = parser.finish();
  return { parser, events, reports:WrappedStats.build(events) };
}
const instant = n => new Date(2026,3,7,14,0,n).getTime();
const request = (content,n,sessionId='one') => ({role:'user', timestamp:instant(n), content, sessionId});

test('the published sample reconciles daily counts and the independent archive', () => {
  const r = WrappedExample;
  for (const a of [r.daily, r.months, r.hours, r.weekdays, r.tools.map(t=>t.count)]) {
    assert.equal(a.reduce((a,b)=>a+b),r.total);
  }
  assert.equal(r.daily.filter(Boolean).length,r.days);
  assert.equal(r.depth.reduce((a,b)=>a+b),r.sessions);
  assert.equal(r.insights.deepInputs,5531);
  assert.equal(Math.round(r.insights.deepInputs*100/r.total),52);
  assert.equal(r.archive.sessions,3818);
  assert.ok(r.archive.withTokens <= r.archive.sessions);
  assert.equal(r.signature.count,54);
  assert.equal(r.signature.sessions,3);
  assert.equal(r.total,11425-11-654-65-51);
});

test('the browser suggests an eligible sentence only on request and excludes private labels', () => {
  const phrase='帮我看看这个标题';
  const rows=[phrase,phrase,phrase,...Array(4).fill('请检查我的密码'),
    '<task-notification>ignored','<codex_delegation>ignored','<realtime_delegation>ignored']
    .map((text,i)=>request(text,i));
  assert.equal(parse(rows).parser.suggestion(2026),null);
  const {parser,events,reports}=parse(rows,{suggestQuotes:true});
  assert.equal(reports[0].total,7);
  assert.deepEqual(parser.suggestion(2026),{phrase,count:3,sessions:1});
  assert.equal(parser.suggestion(2025),null);
  assert.doesNotMatch(JSON.stringify([events,reports]),/帮我看看这个标题|请检查我的密码/);
});

test('sorts openings, counts repeated long templates once and preserves session depth', () => {
  const rows = [request('查资料',0), ...Array.from({length:20},(_,i)=>request('继续',i+1)),
    request('做功能',21,'two'),request('检查'.repeat(90),22,'three'),request('检查'.repeat(90),23,'four')];
  const {reports:[r]}=parse(rows.reverse());
  assert.equal(r.total,24);
  assert.equal(r.insights.classified,23);
  assert.equal(r.insights.nudges,20);
  assert.equal(r.insights.repeat,20);
  assert.equal(r.insights.median,1);
  assert.equal(r.insights.deepInputs,21);
  assert.deepEqual(r.depth,[3,0,0,1]);
  assert.equal(r.insights.follow,20);
  assert.equal(r.insights.first,3);
  assert.equal(r.insights.intents.find(t=>t.name==='做验证').count,1);
});

test('unknown runtime, project and agent labels cannot be copied into the statistics', () => {
  const parser = WrappedParser.create();
  parser.startFile('month-2026-04.js');
  const rows=['private-tool','Antigravity IDE','Antigravity CLI'].map((software,i)=>({
    classification:'human', text:'检查一下', software, timestamp:instant(Math.min(i,1)),
    sessionId:'private-session', project:'private-project', agent:'private-role'
  }));
  parser.line('window.__UIA_SHARDS__["2026-04"] = '+JSON.stringify(rows)+';');
  const {events,duplicates}=parser.finish();
  const [r]=WrappedStats.build(events);
  assert.equal(r.total,2);
  assert.equal(duplicates,1);
  assert.equal(r.insights.projects,1);
  assert.equal(r.insights.agents,1);
  assert.ok(r.tools.some(t=>t.name==='Other'));
  assert.doesNotMatch(JSON.stringify([events,r]),/private-/);
});

test('Codex deltas and repeated Claude messages count once, with distinct coverage', () => {
  const piece=(total,last,n)=>({timestamp:instant(n),type:'event_msg',payload:{
    type:'token_count',info:{total_token_usage:{total_tokens:total},last_token_usage:{total_tokens:last}}}});
  const assistant=n=>({type:'assistant',timestamp:instant(10+n),sessionId:'two',
    message:{id:'same',role:'assistant',model:'claude-test',usage:{input_tokens:10,output_tokens:n}}});
  const rows=[
    {type:'session_meta',payload:{id:'one'}},
    {type:'turn_context',timestamp:instant(0),payload:{model:'gpt-5',turn_id:'primary'}},
    {type:'event_msg',timestamp:instant(1),payload:{type:'user_message',message:'test'}},
    piece(100,30,2),piece(100,30,3),piece(130,20,4),piece(20,15,5),
    {type:'user',sessionId:'two',timestamp:instant(1),message:{role:'user',content:'one'}},
    assistant(1),assistant(4),assistant(4),request('ordinary',12,'missing')
  ];
  const {reports:[r]}=parse(rows);
  assert.equal(r.sessions,3);
  assert.deepEqual(r.insights.models.map(x=>x.name),['gpt-5','claude-test']);
  assert.deepEqual(r.insights.modelFamilies.map(x=>x.name),['GPT','Claude']);
  assert.equal(r.insights.modelSessions,2);
  assert.equal(r.insights.tokenSessions,2);
  assert.equal(r.insights.tokens,30+30+15+14);
  assert.equal(r.insights.peakTokens,75);
});

test('a new year never inherits a prior cumulative token count', () => {
  const u=WrappedUsage.create(), session='one', events=[];
  for (const year of [2025,2026]) {
    const ts=new Date(year,6,1).getTime();
    events.push({session:1,ts,tool:'Codex'});
    u.observe(session,ts,'unknown-private-name',u.codex({
      total_token_usage:{total_tokens:year*100},last_token_usage:{total_tokens:5}
    }));
  }
  u.attach(new Map([[session,1]]),events);
  for (const r of WrappedStats.build(events)) {
    assert.equal(r.insights.tokens,5);
    assert.equal(r.insights.modelSessions,0);
    assert.deepEqual(r.insights.models,[]);
  }
});

test('per-model split breakdown: Codex cached input deltas, Claude message dedup, Kimi wire usage, and LiteLLM pricing', () => {
  const codexToken = (n, tot, last) => ({
    timestamp: instant(n),
    type: 'event_msg',
    payload: { type: 'token_count', info: { total_token_usage: tot, last_token_usage: last } }
  });
  const rows = [
    // Codex session switching models across turns, with cached_input_tokens inside input_tokens
    { type: 'session_meta', timestamp: instant(0), payload: { id: 'codex-s1', source: 'cli' } },
    { type: 'turn_context', timestamp: instant(1), payload: { model: 'gpt-5.3-codex', turn_id: 't1' } },
    { type: 'event_msg', timestamp: instant(2), payload: { type: 'user_message', message: '优化 UI 布局' } },
    // First snapshot: last = 1000 in (800 cached -> 200 uncached) + 100 out = 1100
    codexToken(3,
      { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 100, reasoning_output_tokens: 30, total_tokens: 1100 },
      { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 100, reasoning_output_tokens: 30, total_tokens: 1100 }
    ),
    // Duplicate snapshot must be ignored (delta = 0)
    codexToken(4,
      { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 100, reasoning_output_tokens: 30, total_tokens: 1100 },
      { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 100, reasoning_output_tokens: 30, total_tokens: 1100 }
    ),
    // Second turn switches to gpt-5.4; cumulative jumps by +500 rawIn (+400 cached -> +100 uncached) + +50 out = +550
    { type: 'turn_context', timestamp: instant(5), payload: { model: 'gpt-5.4', turn_id: 't2' } },
    codexToken(6,
      { input_tokens: 1500, cached_input_tokens: 1200, output_tokens: 150, reasoning_output_tokens: 40, total_tokens: 1650 },
      { input_tokens: 500, cached_input_tokens: 400, output_tokens: 50, reasoning_output_tokens: 10, total_tokens: 550 }
    ),

    // Claude session with streaming duplicate message IDs + cache_read & cache_creation
    { type: 'user', sessionId: 'claude-s1', timestamp: instant(10), message: { role: 'user', content: 'Review API contract' } },
    { type: 'assistant', sessionId: 'claude-s1', timestamp: instant(11), message: {
      id: 'msg-1', role: 'assistant', model: 'anthropic/claude-sonnet-4-5',
      usage: { input_tokens: 200, output_tokens: 50, cache_read_input_tokens: 5000, cache_creation_input_tokens: 1000 }
    }},
    // Same message id with larger output replaces previous snapshot instead of double-counting
    { type: 'assistant', sessionId: 'claude-s1', timestamp: instant(12), message: {
      id: 'msg-1', role: 'assistant', model: 'anthropic/claude-sonnet-4-5',
      usage: { input_tokens: 200, output_tokens: 300, cache_read_input_tokens: 5000, cache_creation_input_tokens: 1000 }
    }},
    // Distinct message id adds cleanly
    { type: 'assistant', sessionId: 'claude-s1', timestamp: instant(13), message: {
      id: 'msg-2', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 100, output_tokens: 200, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 }
    }},

    // Kimi wire session with llm.request + usage.record (including duplicate + ignored agent-loop)
    { type: 'llm.request', sessionId: 'kimi-s1', time: instant(20) / 1000, model: 'kimi-k2.5' },
    { type: 'llm.request', sessionId: 'kimi-s1', time: instant(21) / 1000, model: 'agent-loop' },
    { type: 'agent.message.appended', sessionId: 'kimi-s1', time: instant(22) / 1000,
      message: { message: { role: 'user', content: [{ type: 'text', text: 'check kimi' }] }, meta: { promptId: 'k1', source: 'input' } } },
    { type: 'usage.record', sessionId: 'kimi-s1', time: instant(23) / 1000, model: 'agent-loop',
      usage: { inputOther: 400, output: 100, inputCacheRead: 2000, inputCacheCreation: 50 } },
    { type: 'usage.record', sessionId: 'kimi-s1', time: instant(23) / 1000, model: 'agent-loop',
      usage: { inputOther: 400, output: 100, inputCacheRead: 2000, inputCacheCreation: 50 } },

    // Free promotional Hunyuan model + malicious private model name that must be dropped
    { type: 'user', sessionId: 'hy-s1', timestamp: instant(30), message: { role: 'user', content: 'test hy4' } },
    { type: 'assistant', sessionId: 'hy-s1', timestamp: instant(31), message: {
      id: 'hy-1', role: 'assistant', model: 'tencent/hy4-flash-free',
      usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 10000, cache_creation_input_tokens: 0 }
    }},
    { type: 'assistant', sessionId: 'hy-s1', timestamp: instant(32), message: {
      id: 'bad-1', role: 'assistant', model: '/Users/alice/private-model',
      usage: { input_tokens: 10, output_tokens: 10 }
    }}
  ];

  const { reports: [r] } = parse(rows);
  assert.equal(r.sessions, 4);
  const byName = new Map(r.insights.models.map(m => [m.name, m]));

  // Codex gpt-5.3-codex: 200 uncached in, 800 cacheRead, 100 out = 1100
  const m53 = byName.get('gpt-5.3-codex');
  assert.ok(m53);
  assert.equal(m53.family, 'GPT');
  assert.equal(m53.count, 1);
  assert.equal(m53.tokens, 1100);
  assert.equal(m53.inputTokens, 200);
  assert.equal(m53.cacheReadTokens, 800);
  assert.equal(m53.outputTokens, 100);
  assert.equal(m53.basis, 'exact');
  assert.ok(m53.costUsd > 0);

  // Codex gpt-5.4: 100 uncached in, 400 cacheRead, 50 out = 550
  const m54 = byName.get('gpt-5.4');
  assert.ok(m54);
  assert.equal(m54.tokens, 550);
  assert.equal(m54.inputTokens, 100);
  assert.equal(m54.cacheReadTokens, 400);
  assert.equal(m54.outputTokens, 50);

  // Claude sonnet 4.5: msg-1 (200+300+5000+1000=6500) + msg-2 (100+200+1000+0=1300) = 7800
  const mCl = byName.get('claude-sonnet-4-5');
  assert.ok(mCl);
  assert.equal(mCl.family, 'Claude');
  assert.equal(mCl.tokens, 7800);
  assert.equal(mCl.inputTokens, 300);
  assert.equal(mCl.outputTokens, 500);
  assert.equal(mCl.cacheReadTokens, 6000);
  assert.equal(mCl.cacheWriteTokens, 1000);
  const expectedClCost = globalThis.WrappedPricing.estimate({
    model: 'claude-sonnet-4-5', inputTokens: 300, outputTokens: 500, cacheReadTokens: 6000, cacheWriteTokens: 1000
  }).actualUsd;
  assert.ok(Math.abs(mCl.costUsd - expectedClCost) < 1e-5);

  // Kimi k2.5: 400 + 100 + 2000 + 50 = 2550 (deduped once, agent-loop ignored)
  const mKimi = byName.get('kimi-k2.5');
  assert.ok(mKimi);
  assert.equal(mKimi.family, 'Kimi');
  assert.equal(mKimi.tokens, 2550);
  assert.equal(mKimi.inputTokens, 400);
  assert.equal(mKimi.outputTokens, 100);
  assert.equal(mKimi.cacheReadTokens, 2000);
  assert.equal(mKimi.cacheWriteTokens, 50);

  // Hunyuan hy4-flash-free: free actual cost = 0, positive listUsd
  const mHy = byName.get('hy4-flash-free');
  assert.ok(mHy);
  assert.equal(mHy.family, 'Hunyuan');
  assert.equal(mHy.free, true);
  assert.equal(mHy.costUsd, 0);
  assert.ok(mHy.listUsd > 0);

  // Token breakdown sums reconcile (including +20 tokens from unnamed private model whose name was dropped)
  assert.equal(r.insights.tokens, 1100 + 550 + 7800 + 2550 + 11500 + 20);
  assert.equal(r.insights.tokenBreakdown.total, r.insights.tokens);
  assert.equal(r.insights.tokenBreakdown.input, 200 + 100 + 300 + 400 + 1000 + 10);
  assert.equal(r.insights.tokenBreakdown.output, 100 + 50 + 500 + 100 + 500 + 10);
  assert.equal(r.insights.tokenBreakdown.cacheRead, 800 + 400 + 6000 + 2000 + 10000);
  assert.equal(r.insights.tokenBreakdown.cacheWrite, 1000 + 50);
  assert.equal(r.insights.pricingSource, 'LiteLLM');
  assert.ok(r.insights.totalCostUsd > 0);
  assert.ok(r.insights.totalListUsd > r.insights.totalCostUsd);

  // Strict privacy: private model path and raw text never leak
  assert.doesNotMatch(JSON.stringify(r), /\/Users\/alice|private-model|agent-loop|优化 UI 布局/);
});

test('user input content volume (totalChars, totalWords, avgLength, maxLength) matches deterministic CJK + Latin regex', () => {
  // '你好 multi-agent' -> length 14; words: 你(1)+好(1)+multi-agent(1) = 3
  // "don't stop AI_v2 2026" -> length 21; words: don't(1)+stop(1)+AI_v2(1)+2026(1) = 4
  // '测试' -> length 2; words: 测(1)+试(1) = 2
  const texts = ['你好 multi-agent', "don't stop AI_v2 2026", '测试'];
  assert.equal(WrappedInsights.countWords(texts[0]), 3);
  assert.equal(WrappedInsights.countWords(texts[1]), 4);
  assert.equal(WrappedInsights.countWords(texts[2]), 2);

  const { reports: [r] } = parse(texts.map((t, i) => request(t, i, 'vol-' + i)));
  const expectedChars = texts.reduce((s, t) => s + t.length, 0);
  assert.equal(r.insights.totalChars, expectedChars);
  assert.equal(r.insights.totalWords, 9);
  assert.equal(r.insights.maxLength, 21);
  assert.equal(r.insights.avgLength, Math.round((expectedChars / 3) * 100) / 100);
  assert.doesNotMatch(JSON.stringify(r), /multi-agent|don't/);
});

test('usage.direct subtracts OpenAI cached_input_tokens, retains unkeyed generic assistants, and dedups keyed ones', () => {
  const rows = [
    // Generic assistant WITHOUT r.id using OpenAI inclusive cached_input_tokens
    { role: 'user', sessionId: 'gen-openai', timestamp: instant(0), content: 'check math' },
    { role: 'assistant', sessionId: 'gen-openai', timestamp: instant(1), model: 'gpt-5.1',
      usage: { input_tokens: 1000, cached_input_tokens: 900, output_tokens: 100, total_tokens: 1100 } },
    // Second unkeyed generic assistant in same session accumulates additively
    { role: 'assistant', sessionId: 'gen-openai', timestamp: instant(2), model: 'gpt-5.1',
      usage: { input_tokens: 500, cached_input_tokens: 400, output_tokens: 50, total_tokens: 550 } },

    // Generic assistant WITH r.id streaming dedup + Anthropic additive cache fields
    { role: 'user', sessionId: 'gen-claude', timestamp: instant(10), content: 'check claude' },
    { role: 'assistant', id: 'g-msg-1', sessionId: 'gen-claude', timestamp: instant(11), model: 'claude-sonnet-4-5',
      usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 400, cache_creation_input_tokens: 50 } },
    { role: 'assistant', id: 'g-msg-1', sessionId: 'gen-claude', timestamp: instant(12), model: 'claude-sonnet-4-5',
      usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 400, cache_creation_input_tokens: 50 } }
  ];

  const { reports: [r] } = parse(rows);
  const byName = new Map(r.insights.models.map(m => [m.name, m]));

  // gpt-5.1: (100+100)=200 uncached in, (900+400)=1300 cacheRead, (100+50)=150 out, total=1650
  const mGpt = byName.get('gpt-5.1');
  assert.ok(mGpt);
  assert.equal(mGpt.tokens, 1650);
  assert.equal(mGpt.inputTokens, 200);
  assert.equal(mGpt.cacheReadTokens, 1300);
  assert.equal(mGpt.outputTokens, 150);
  const expectedGpt = (200 * 1.25 + 1300 * 0.125 + 150 * 10) / 1e6;
  assert.ok(Math.abs(mGpt.costUsd - expectedGpt) < 1e-5, `expected ~${expectedGpt}, got ${mGpt.costUsd}`);

  // claude-sonnet-4-5: deduped to final snapshot (100 in + 50 out + 400 cr + 50 cw = 600)
  const mCl = byName.get('claude-sonnet-4-5');
  assert.ok(mCl);
  assert.equal(mCl.tokens, 600);
  assert.equal(mCl.inputTokens, 100);
  assert.equal(mCl.outputTokens, 50);
  assert.equal(mCl.cacheReadTokens, 400);
  assert.equal(mCl.cacheWriteTokens, 50);
});
