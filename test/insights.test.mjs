import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.deepEqual(r.insights.models.map(x=>x.name),['GPT','Claude']);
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
