import '../docs/example.js';
import '../local/insights.js';
import '../local/usage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../local/stats.js';
const { build, demo } = WrappedStats;
const entry = (ts, session=1, tool='Codex') => ({ ts: +ts, session, tool });
const sum = list => list.reduce((a,b)=>a+b,0);
test('year boundaries, leap day and local weekend', () => {
  const events = [[2023,11,31],[2024,0,1],[2024,1,28],[2024,1,29],[2024,2,1],[2024,2,2],[2024,2,2]]
    .map(parts => entry(new Date(...parts, 23, 59)));
  const [a,b] = build(events.reverse());
  assert.equal(a.year, 2024);
  assert.equal(a.daily.length, 366);
  assert.deepEqual(a.daily.slice(58,62), [1,1,1,2]);
  assert.equal(a.streak, 4);
  assert.equal(a.days, 5);
  assert.equal(a.longest, 6);
  assert.equal(a.weekdays[5], 2);
  assert.equal(a.hours[23], 6);
  assert.equal(b.year, 2023);
  assert.equal(b.longest, 1);
  assert.equal(b.weekdays[6], 1);
});
test('depth counts sessions, not prompts, and rejects arbitrary tool labels', () => {
  const [r] = build([1,2,5,6,20,21].flatMap((n,i) => Array.from({length:n}, () =>
    ({...entry(new Date(2026,4,6), i, i ? 'Claude Code' : 'private-tool'), text:'private-string'}))));
  assert.deepEqual(r.depth, [1,2,2,1]);
  assert.deepEqual(r.tools,[{name:'Claude Code',count:54},{name:'Other',count:1}]);
  assert.ok(!JSON.stringify(r).includes('private'));
  assert.deepEqual(build([{}, null, entry(Infinity)]),[]);
});
test('demonstration is reproducible and totals balance', () => {
  const d = demo();
  assert.deepEqual(d, demo());
  for (const xs of [d.daily,d.months,d.hours,d.weekdays,d.tools.map(t=>t.count)]) assert.equal(sum(xs),d.total);
  assert.equal(sum(d.depth),d.sessions);
});

test('createdSessions defaults to sessions, honors parser meta, and never drops below sessions', () => {
  const ts = new Date(2026, 4, 6, 12, 0).getTime();
  const events = [entry(ts, 1, 'Codex'), entry(ts + 1000, 2, 'Claude Code')];

  // Without meta, createdSessions === sessions
  const [plain] = build(events);
  assert.equal(plain.sessions, 2);
  assert.equal(plain.createdSessions, 2);
  assert.equal(plain.insights.createdSessions, 2);
  assert.equal(plain.insights.delegatedSessions, 0);

  // Explicit per-year meta
  const [withMeta] = build(events, { years: { 2026: { createdSessions: 9, delegatedSessions: 4 } } });
  assert.equal(withMeta.sessions, 2);
  assert.equal(withMeta.createdSessions, 9);
  assert.equal(withMeta.insights.createdSessions, 9);
  assert.equal(withMeta.insights.delegatedSessions, 4);

  // Symbol-attached parser meta + lower-bound clamping
  const tagged = events.slice();
  Object.defineProperty(tagged, Symbol.for('WrappedParser.meta'), {
    value: { years: { 2026: { createdSessions: 1, delegatedSessions: 0 } } },
    enumerable: false
  });
  const [clamped] = build(tagged);
  assert.equal(clamped.sessions, 2);
  assert.equal(clamped.createdSessions, 2);
});
