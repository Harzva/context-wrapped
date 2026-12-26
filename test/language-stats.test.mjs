import test from 'node:test';
import assert from 'node:assert/strict';
import '../local/insights.js';
import '../local/parser.js';
import '../local/stats.js';
import '../local/download.js';

function message(content, second, year = 2026) {
  return { role:'user', sessionId:'synthetic', timestamp:new Date(year, 3, 7, 14, 0, second).getTime(), content };
}

function analyze(rows) {
  const parser = WrappedParser.create();
  parser.startFile('sample.jsonl');
  parser.json(rows);
  const { events } = parser.finish();
  return WrappedStats.build(events);
}

test('command ranking counts distinct matching inputs per year after deduplication', () => {
  const first = message('继续，继续！帮我看看', 1);
  const [current, previous] = analyze([
    first, first, message('继续', 2), message('不要解释，再改一版', 3),
    message('跑一下', 4, 2025), message('跑一下', 5, 2025)
  ]);
  assert.equal(current.total, 3);
  assert.deepEqual(current.insights.commandRanking, [
    {name:'继续', count:2}, {name:'不要解释', count:1}, {name:'再改一版', count:1},
    {name:'帮我', count:1}, {name:'看看', count:1}
  ]);
  assert.deepEqual(previous.insights.commandRanking, [{name:'跑一下', count:2}]);
  assert.deepEqual(current.insights.phrases, [{name:'继续', count:2}]);
});

test('command ranking keeps a stable top ten regardless of input order', () => {
  const names = [
    '直接实现','用中文回答','继续','不要解释','修复这个报错',
    '按这个需求做','跑一下','优化一下','为什么不行','再改一版',
    '再就是','怎么做'
  ];
  const expected = names.slice(0,10).map(name=>({name, count:1}));
  const rows = names.map((name,i)=>message(name,i));
  assert.deepEqual(analyze(rows)[0].insights.commandRanking, expected);
  const reordered = names.reverse().map((name,i)=>message(name,i));
  assert.deepEqual(analyze(reordered)[0].insights.commandRanking, expected);
});

test('only short human requests vote, ignoring wrappers, quotes, links and code', () => {
  const [report] = analyze([
    message('<environment_context>继续</environment_context>跑一下', 1),
    message('> 继续\n`帮我` https://example.invalid/看看\n```\n直接做\n```', 2),
    message('# Files mentioned by the user:\n帮我看看\n## My request:\n试一下', 3),
    message('再来' + '文'.repeat(119), 4),
    message('确认一下' + '文'.repeat(116), 5),
    { ...message('优化一下', 6), role:'assistant' },
    { ...message('为什么不行', 7), delegated:true },
    message('<system-reminder>用中文回答</system-reminder>', 8),
    message('直接实现\n```\n' + '文'.repeat(4096), 9)
  ]);
  assert.deepEqual(report.insights.commandRanking, [
    {name:'跑一下', count:1}, {name:'试一下', count:1}, {name:'确认一下', count:1}
  ]);
});

test('no sample rows are substituted and redacted shares retain only fixed command labels', () => {
  const [empty] = analyze([message('unmatched-synthetic-content', 1)]);
  assert.deepEqual(empty.insights.commandRanking, []);
  const [report] = analyze([message('帮我查看私密项目样本四十七', 1)]);
  const shared = redactForShare(report, {projects:false, pricing:false, traces:false});
  assert.deepEqual(shared.insights.commandRanking, [{name:'帮我', count:1}]);
  assert.doesNotMatch(JSON.stringify(shared), /私密项目样本四十七/);
  assert.equal(shared.insights.wordTraces, undefined);
});
