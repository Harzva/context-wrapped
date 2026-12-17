import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/wrapped.mjs', import.meta.url));
const privateMarker = 'synthetic-DO-NOT-EXPORT';
const user = (time, sessionId = privateMarker) => ({
  role: 'user', timestamp: time, sessionId, content: privateMarker + '</script>'
});

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'wrapped-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' }
    });
    assert.ifError(result.error);
    assert.ok(!result.stdout.includes(privateMarker) && !result.stderr.includes(privateMarker));
    assert.ok(!result.stdout.includes(dir) && !result.stderr.includes(dir));
    return result;
  }
  return {
    run, dir, exists: file => existsSync(join(dir, file)),
    write: (file, data) => writeFileSync(join(dir, file), typeof data === 'string' ? data : JSON.stringify(data))
  };
}

function inspect(dir, name, offline = false) {
  const path = join(dir, name);
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);
  const text = readFileSync(path, 'utf8');
  assert.ok(!text.includes(privateMarker) && !text.includes(dir));
  assert.doesNotMatch(text, /<script\b[^>]*\bsrc=|<link\b[^>]*rel=["']stylesheet["']/i);
  assert.match(text, /connect-src 'none'/i);
  const nonce = text.match(/script-src 'nonce-([^']+)'/)?.[1];
  assert.ok(nonce);
  const scripts = [...text.matchAll(/<script\b([^>]*)>/gi)];
  assert.ok(scripts.length >= (offline ? 4 : 5));
  for (const script of scripts) assert.ok(script[1].includes('nonce="' + nonce + '"'));
  if (offline) {
    assert.doesNotMatch(text, /window\.CW_REPORTS\s*=/);
    assert.match(text, /WrappedStats\.demo\(\)/);
    assert.match(text, /data-display="pricing\.js"/);
    assert.match(text, /data-display="persona\.js"/);
    assert.match(text, /data-display="xray\.js"/);
    return;
  }
  const data = JSON.parse(text.match(/window\.CW_REPORTS=(\[[^\n]*\]);<\/script>/)[1]);
  assert.equal(data.length, 1);
  assert.deepEqual(Object.keys(data[0]).sort(),
    ['createdSessions', 'daily', 'days', 'depth', 'hours', 'insights', 'longest', 'months', 'sessions', 'streak', 'tools', 'total', 'weekdays', 'year']);
  return data[0];
}

test('offline package never embeds a report and refuses any data source or year', t => {
  const { run, dir, write, exists } = setup(t);
  write('history.jsonl', user('2026-01-01T00:00:00Z'));
  for (const args of [['history.jsonl'], ['--year', '2026'], ['--', 'history.jsonl']]) {
    assert.notEqual(run('--offline', '--out', 'offline.html', ...args).status, 0);
    assert.equal(exists('offline.html'), false);
  }
  const result = run('--offline', '--out', 'offline.html');
  assert.equal(result.status, 0, result.stderr);
  inspect(dir, 'offline.html', true);
  assert.notEqual(run('--offline', '--out', 'offline.html').status, 0);
});

test('CLI emits one offline year, never overwrites, handles spaces and multiple sources', t => {
  const { run, dir, write } = setup(t);
  const lines = [user('2024-02-29T12:00:00Z'), user('2026-02-01T00:01:00Z')];
  write('my export.jsonl', ['bad line', ...lines.map(r => JSON.stringify(r))].join('\r\n'));
  write('extra.json', [user('2026-02-01T00:02:00Z'), lines[1]]);
  const args = ['--out', 'a report.html', 'my export.jsonl', 'extra.json'];
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /异常记录 1.+重复记录 1/);
  const report = inspect(dir, 'a report.html');
  assert.equal(report.year, 2026);
  assert.equal(report.sessions, 1);
  assert.equal(report.total, 2);
  const before = readFileSync(join(dir, 'a report.html'));
  assert.notEqual(run(...args).status, 0);
  assert.deepEqual(readFileSync(join(dir, 'a report.html')), before);
  assert.equal(run('my export.jsonl', '--year', '2024', '--out', 'old.html').status, 0);
  assert.equal(inspect(dir, 'old.html').daily[59], 1);
});

test('CLI limits directory reads and never executes a legacy shard', t => {
  const { run, dir, write } = setup(t);
  for (const folder of ['data/nested', 'data/.git', 'data/subagents']) mkdirSync(join(dir, folder), { recursive: true });
  const secret = user('2029-01-01T13:00:00Z');
  write('data/.git/extra.jsonl', secret);
  write('data/subagents/extra.jsonl', secret);
  write('data/settings.json', secret);
  write('data/nested/parts.ndjson', user('2026-01-01T10:00:00Z'));
  write('data/conversations-001.json', [user('2026-01-02T10:00:00Z')]);
  write('data/month-2026-03.js', 'window.__UIA_SHARDS__["2026-03"] = ' + JSON.stringify([{
    timestamp: '2026-03-05T10:00:00Z', sessionId: privateMarker, runtime: 'codex',
    classification: 'human', text: privateMarker
  }]) + ';\nthrow new Error("must not run");\n');
  const result = run('data', 'data/nested', '--out', 'merged.html');
  assert.equal(result.status, 0, result.stderr);
  const report = inspect(dir, 'merged.html');
  assert.equal(report.year, 2026);
  assert.equal(report.total, 3);
});

test('CLI rejects invalid invocations, unusable inputs and absent years without creating a file', t => {
  const { run, write, exists } = setup(t);
  write('empty.jsonl', '{}\nwrong');
  write('valid.jsonl', user('2026-04-01T00:00:00Z'));
  assert.equal(run('--help').status, 0);
  for (const args of [[], ['--year', '20', 'valid.jsonl'], ['--unknown'], ['empty.jsonl'],
    [privateMarker + '.jsonl'], ['--year', '2025', 'valid.jsonl']]) {
    const result = run('--out', 'missing.html', ...args);
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr);
    assert.equal(exists('missing.html'), false);
  }
});

test('CLI skips symbolic links and protects their targets', { skip: process.platform === 'win32' }, t => {
  const { dir, run, write, exists } = setup(t);
  write('source.jsonl', user('2026-04-01T00:00:00Z'));
  symlinkSync('source.jsonl', join(dir, 'link.jsonl'));
  symlinkSync('other.html', join(dir, 'link.html'));
  assert.notEqual(run('--out', 'a.html', 'link.jsonl').status, 0);
  assert.equal(exists('a.html'), false);
  assert.notEqual(run('--out', 'link.html', 'source.jsonl').status, 0);
  assert.equal(exists('other.html'), false);
});

test('one run separates raw input, agent statistics, notes and standalone read-only output', t => {
  const {run,dir,write} = setup(t);
  write('a.jsonl',user('2026-03-01T11:22:33Z'));
  write('notes.json',['仅有一天记录，暂时不能推断趋势。']);
  const result=run('--name','小林','--notes','notes.json','--out','year.html','--stats','summary.json',
    '--share','public.html','a.jsonl');
  assert.equal(result.status,0,result.stderr);
  const stats=readFileSync(join(dir,'summary.json'),'utf8');
  const share=readFileSync(join(dir,'public.html'),'utf8');
  const main=readFileSync(join(dir,'year.html'),'utf8');
  for (const text of [stats,share,main]) assert.ok(!text.includes(privateMarker));
  assert.equal(JSON.parse(stats).total,1);
  assert.doesNotMatch(stats,/小林|暂时不能|signature|notes|byline/);
  for (const text of [share,main]) {
    assert.match(text,/小林/);
    assert.match(text,/暂时不能/);
    assert.match(text,/connect-src 'none'/);
  }
  assert.doesNotMatch(share,/<input|<video|<form|<script[^>]+src=|WrappedEncoder|WrappedParser|逮住一个细节/);
  assert.match(share,/id="music-toggle"/);
  assert.match(main,/WrappedParser/);
});

test('rejects bad note data, duplicate destinations and mixing the author example with other sources', t => {
  const {run,write,exists}=setup(t);
  write('a.jsonl',user('2026-03-01T11:22:33Z'));
  for (const data of [['<script>'],['  '],['a'.repeat(241)],['https://example.com'],
      ['A/B'],['密钥=示例'],[null],['a','b','c','d','e','f'],{}]) {
    write('notes.json',data);
    assert.notEqual(run('--notes','notes.json','--out','bad.html','a.jsonl').status,0);
    assert.equal(exists('bad.html'),false);
  }
  for (const args of [['--share','bad.html','a.jsonl'],['--example','a.jsonl'],
      ['--example','--name','Kim'],['--silent','a.jsonl']]) {
    assert.notEqual(run('--out','bad.html',...args).status,0);
    assert.equal(exists('bad.html'),false);
  }
});

test('video failure leaves the local report intact and never writes a fake MP4', t => {
  const {run,dir,exists,write}=setup(t);
  write('a.jsonl',user('2026-03-01T11:22:33Z'));
  const before=process.env.CHROME_PATH;
  try {
    process.env.CHROME_PATH=join(dir,'absent-browser');
    const r=run('--video','year.mp4','--out','year.html','a.jsonl');
    assert.notEqual(r.status,0);
    assert.match(r.stderr,/CHROME_PATH/);
    assert.equal(exists('year.mp4'),false);
    assert.equal(inspect(dir,'year.html').total,1);
  } finally {
    if (before===undefined) delete process.env.CHROME_PATH;
    else process.env.CHROME_PATH=before;
  }
});

test('theme and duration are display choices, isolated from statistics', t=>{
  const {run,dir,exists}=setup(t);
  const result=run('--example','--short','--theme','m','--share','year.html','--stats','stats.json');
  assert.equal(result.status,0);
  const share=readFileSync(join(dir,'year.html'),'utf8');
  const report=JSON.parse(share.match(/globalThis\.WrappedExample = (\{[^\n]+\});/)[1]);
  assert.equal(report.theme,'celadon');
  assert.equal(report.short,true);
  const stats=JSON.parse(readFileSync(join(dir,'stats.json'),'utf8'));
  assert.ok(stats.insights.short>0);
  assert.ok(!('theme' in stats || 'short' in stats));
  assert.equal(stats.insights.wordCloud.length,60);
  assert.notEqual(run('--example','--theme','unrecognized','--out','bad.html').status,0);
  assert.ok(!exists('bad.html'));
});

test('CLI computes live LiteLLM costs, token splits, input volume, createdSessions, and preserves zero-leak privacy', t => {
  const { run, dir, write } = setup(t);
  const secretPath = '/Users/alice/secret-workspace/private.env';
  const secretKey = 'sk-proj1234567890abcdef123456';
  write('codex.jsonl', [
    { type: 'session_meta', timestamp: '2026-05-01T10:00:00Z', payload: { id: 'cx-1', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-05-01T10:00:01Z', payload: { model: 'gpt-5.3-codex', turn_id: 't1' } },
    { type: 'event_msg', timestamp: '2026-05-01T10:00:02Z', payload: {
      type: 'user_message', message: `优化页面布局 ${privateMarker} ${secretPath} ${secretKey}`
    }},
    { type: 'event_msg', timestamp: '2026-05-01T10:00:05Z', payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 10000, cached_input_tokens: 8000, output_tokens: 500, total_tokens: 10500 },
        last_token_usage: { input_tokens: 10000, cached_input_tokens: 8000, output_tokens: 500, total_tokens: 10500 }
      }
    }}
  ].map(r => JSON.stringify(r)).join('\n'));
  // Empty / non-text session + delegated subagent session in same year
  write('empty.jsonl', JSON.stringify({ type: 'session_meta', timestamp: '2026-05-02T10:00:00Z', payload: { id: 'cx-empty', source: 'cli' } }));
  write('claude.jsonl', [
    { type: 'user', sessionId: 'cl-1', timestamp: '2026-05-03T10:00:00Z', message: { role: 'user', content: 'Check CSS grid and ARIA' } },
    { type: 'assistant', sessionId: 'cl-1', timestamp: '2026-05-03T10:00:04Z', message: {
      id: 'm1', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 1000, output_tokens: 400, cache_read_input_tokens: 4000, cache_creation_input_tokens: 600 }
    }},
    { type: 'assistant', sessionId: 'cl-1', timestamp: '2026-05-03T10:00:05Z', message: {
      id: 'm2', role: 'assistant', model: secretPath,
      usage: { input_tokens: 10, output_tokens: 10 }
    }}
  ].map(r => JSON.stringify(r)).join('\n'));

  const res = run('--out', 'local.html', '--stats', 'stats.json', '--share', 'share.html', 'codex.jsonl', 'empty.jsonl', 'claude.jsonl');
  assert.equal(res.status, 0, res.stderr);

  const statsRaw = readFileSync(join(dir, 'stats.json'), 'utf8');
  const shareRaw = readFileSync(join(dir, 'share.html'), 'utf8');
  const localRaw = readFileSync(join(dir, 'local.html'), 'utf8');
  for (const blob of [statsRaw, shareRaw, localRaw]) {
    assert.ok(!blob.includes(privateMarker), 'raw user prompt marker leaked');
    assert.ok(!blob.includes(secretPath), 'private path leaked');
    assert.ok(!blob.includes(secretKey), 'secret API key leaked');
    assert.ok(!blob.includes(dir), 'temp dir path leaked');
  }
  assert.match(shareRaw, /WrappedPricing/);
  assert.match(shareRaw, /WrappedPersona/);
  assert.match(shareRaw, /connect-src 'none'/);

  const stats = JSON.parse(statsRaw);
  assert.equal(stats.sessions, 2);
  assert.equal(stats.createdSessions, 3);
  assert.equal(stats.insights.createdSessions, 3);
  assert.ok(stats.insights.totalChars > 50);
  assert.ok(stats.insights.totalWords >= 10);
  assert.ok(stats.insights.avgLength > 0 && stats.insights.maxLength >= stats.insights.avgLength);
  assert.equal(stats.insights.pricingSource, 'LiteLLM');
  assert.equal(stats.insights.tokens, 10500 + 6000 + 20);
  assert.equal(stats.insights.tokenBreakdown.cacheRead, 8000 + 4000);
  assert.equal(stats.insights.tokenBreakdown.cacheWrite, 600);
  assert.equal(stats.insights.tokenBreakdown.input, 2000 + 1000 + 10);
  assert.equal(stats.insights.tokenBreakdown.output, 500 + 400 + 10);
  assert.deepEqual(stats.insights.models.map(m => m.name), ['gpt-5.3-codex', 'claude-sonnet-4-5']);
  assert.ok(stats.insights.totalCostUsd > 0);
});

test('CLI includes sanitized project basenames by default, hides them with --hide-projects, accepts --include-projects, and strips costs with --hide-cost', t => {
  const { run, dir, write, exists } = setup(t);

  write('codex-proj.jsonl', [
    { type: 'session_meta', timestamp: '2026-06-01T10:00:00Z', payload: { id: 'cx-sec-1', cwd: '/Users/alice/work/private-project-secret', source: 'cli' } },
    { type: 'turn_context', timestamp: '2026-06-01T10:00:01Z', payload: { model: 'gpt-5.3-codex', turn_id: 't1', cwd: '/Users/alice/work/private-project-secret' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:02Z', payload: { type: 'user_message', message: '优化 UI 页面布局' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:03Z', payload: { type: 'user_message', message: '继续' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:04Z', payload: { type: 'user_message', message: '继续' } },
    { type: 'event_msg', timestamp: '2026-06-01T10:00:05Z', payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 10000, cached_input_tokens: 8000, output_tokens: 500, total_tokens: 10500 },
        last_token_usage: { input_tokens: 10000, cached_input_tokens: 8000, output_tokens: 500, total_tokens: 10500 }
      }
    }}
  ].map(r => JSON.stringify(r)).join('\n'));

  write('claude-proj.jsonl', [
    { type: 'user', sessionId: 'cl-sec-1', cwd: '/Volumes/ExternalDrive/apps/public-web-app', timestamp: '2026-06-02T10:00:00Z',
      message: { role: 'user', content: '检查 API 接口性能' } },
    { type: 'user', sessionId: 'cl-sec-1', cwd: '/Volumes/ExternalDrive/apps/public-web-app', timestamp: '2026-06-02T10:00:02Z',
      message: { role: 'user', content: '继续' } },
    { type: 'assistant', sessionId: 'cl-sec-1', timestamp: '2026-06-02T10:00:04Z', message: {
      id: 'm-cl-1', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 1000, output_tokens: 400, cache_read_input_tokens: 4000, cache_creation_input_tokens: 600 }
    }},
    { type: 'user', sessionId: 'cl-bad-1', cwd: '/Users/alice/secret_key_prod', timestamp: '2026-06-02T11:00:00Z',
      message: { role: 'user', content: '验收测试' } },
    { type: 'user', sessionId: 'cl-bad-2', cwd: '/Users/alice/Desktop', timestamp: '2026-06-02T12:00:00Z',
      message: { role: 'user', content: '验收测试' } },
    { type: 'user', sessionId: 'cl-bad-3', cwd: 'users-alice-secretwork-2026', timestamp: '2026-06-02T12:05:00Z',
      message: { role: 'user', content: '验收测试' } },
    { type: 'user', sessionId: 'cl-bad-4', cwd: '未归属工程', timestamp: '2026-06-02T12:10:00Z',
      message: { role: 'user', content: '验收测试' } }
  ].map(r => JSON.stringify(r)).join('\n'));

  const extractShared = html => JSON.parse(html.match(/globalThis\.WrappedExample = (\{[^\n]+\});/)[1]);

  // 1. Default run: includes sanitized basenames ONLY (still rejects full paths, encoded OS paths, placeholders & secrets!)
  const defRes = run('--stats', 'def-stats.json', '--share', 'def-share.html', '--out', 'def-local.html', 'codex-proj.jsonl', 'claude-proj.jsonl');
  assert.equal(defRes.status, 0, defRes.stderr);
  const defStatsRaw = readFileSync(join(dir, 'def-stats.json'), 'utf8');
  const defShareRaw = readFileSync(join(dir, 'def-share.html'), 'utf8');
  const defLocalRaw = readFileSync(join(dir, 'def-local.html'), 'utf8');
  const defLocalReports = defLocalRaw.match(/window\.CW_REPORTS=(\[[^\n]*\]);<\/script>/)[1];
  for (const blob of [defStatsRaw, defShareRaw, defLocalRaw]) {
    assert.doesNotMatch(blob, /\/Users\/alice|ExternalDrive|secret_key_prod|users-alice-secretwork/);
  }
  for (const dataBlob of [defStatsRaw, defShareRaw, defLocalReports]) {
    assert.doesNotMatch(dataBlob, /Desktop|未归属工程/);
  }
  assert.match(defShareRaw, /WrappedXRay/);
  assert.match(defShareRaw, /connect-src 'none'/);
  assert.doesNotMatch(defShareRaw, /<input\b/i);

  const defShare = extractShared(defShareRaw);
  const defNames = defShare.insights.portfolio.projects.map(p => p.name);
  assert.equal(defShare.insights.portfolio.publicProjects, true);
  assert.ok(defNames.includes('private-project-secret'));
  assert.ok(defNames.includes('public-web-app'));
  assert.equal(defNames.length, 2);
  const defSecretProj = defShare.insights.portfolio.projects.find(p => p.name === 'private-project-secret');
  assert.deepEqual(defSecretProj.models, [{ name: 'gpt-5.3-codex', count: 3 }]);
  const defTraceProjNames = defShare.insights.wordTraces['继续'].projects.map(p => p.name);
  assert.ok(defTraceProjNames.includes('private-project-secret'));
  assert.ok(defTraceProjNames.includes('public-web-app'));
  assert.ok(defShare.insights.totalCostUsd > 0);

  // 2. Explicit --hide-projects: NEVER leaks project names across --stats, --share, or --out
  const hideProjRes = run('--hide-projects', '--stats', 'hp-stats.json', '--share', 'hp-share.html', '--out', 'hp-local.html', 'codex-proj.jsonl', 'claude-proj.jsonl');
  assert.equal(hideProjRes.status, 0, hideProjRes.stderr);
  const hpStatsRaw = readFileSync(join(dir, 'hp-stats.json'), 'utf8');
  const hpShareRaw = readFileSync(join(dir, 'hp-share.html'), 'utf8');
  const hpLocalRaw = readFileSync(join(dir, 'hp-local.html'), 'utf8');
  for (const blob of [hpStatsRaw, hpShareRaw, hpLocalRaw]) {
    assert.doesNotMatch(blob, /private-project-secret|public-web-app|\/Users\/alice|ExternalDrive|secret_key_prod|users-alice-secretwork/);
  }
  const hpShare = extractShared(hpShareRaw);
  assert.deepEqual(hpShare.insights.portfolio.projects, []);
  assert.equal(hpShare.insights.portfolio.projectsRedacted, true);
  assert.ok(hpShare.insights.portfolio.totalProjects >= 2);
  assert.deepEqual(hpShare.insights.wordTraces['继续'].projects, []);

  // 3. Backwards-compatible --include-projects: accepted as no-op (mutually exclusive with --hide-projects)
  const incRes = run('--include-projects', '--stats', 'inc-stats.json', '--share', 'inc-share.html', 'codex-proj.jsonl', 'claude-proj.jsonl');
  assert.equal(incRes.status, 0, incRes.stderr);
  const incShare = extractShared(readFileSync(join(dir, 'inc-share.html'), 'utf8'));
  assert.deepEqual(incShare.insights.portfolio.projects.map(p => p.name).sort(), ['private-project-secret', 'public-web-app']);
  assert.notEqual(run('--include-projects', '--hide-projects', '--stats', 'conflict.json', 'codex-proj.jsonl').status, 0);
  assert.equal(exists('conflict.json'), false);

  // 4. Explicit --hide-cost: strips LiteLLM USD/CNY & unit prices cleanly (while keeping sanitized projects unless --hide-projects is also passed)
  const hideRes = run('--hide-cost', '--stats', 'hide-stats.json', '--share', 'hide-share.html', '--out', 'hide-local.html', 'codex-proj.jsonl', 'claude-proj.jsonl');
  assert.equal(hideRes.status, 0, hideRes.stderr);
  const hideShareRaw = readFileSync(join(dir, 'hide-share.html'), 'utf8');
  const hideStats = JSON.parse(readFileSync(join(dir, 'hide-stats.json'), 'utf8'));
  const hideShare = extractShared(hideShareRaw);
  assert.doesNotMatch(hideShareRaw, /\/Users\/alice|ExternalDrive|secret_key_prod/);
  assert.deepEqual(hideShare.insights.portfolio.projects.map(p => p.name).sort(), ['private-project-secret', 'public-web-app']);
  for (const rep of [hideStats, hideShare]) {
    assert.equal(rep.pricingHidden, true);
    assert.equal(rep.insights.totalCostUsd, undefined);
    assert.equal(rep.insights.totalListUsd, undefined);
    assert.equal(rep.insights.totalCostCny, undefined);
    assert.ok(rep.insights.models.length >= 2);
    for (const m of rep.insights.models) {
      assert.equal(m.costUsd, undefined);
      assert.equal(m.listUsd, undefined);
      assert.equal(m.unitInPerM, undefined);
      assert.equal(m.unitOutPerM, undefined);
      assert.equal(m.unitCachePerM, undefined);
    }
  }

  // 5. --example --hide-cost and --example --hide-projects strip pricing / projects cleanly
  const exHideRes = run('--example', '--hide-cost', '--hide-projects', '--share', 'ex-hide.html');
  assert.equal(exHideRes.status, 0, exHideRes.stderr);
  const exHide = extractShared(readFileSync(join(dir, 'ex-hide.html'), 'utf8'));
  assert.equal(exHide.pricingHidden, true);
  assert.equal(exHide.portfolio.projectsRedacted, true);
  assert.deepEqual(exHide.portfolio.projects, []);
  assert.equal(exHide.archive.totalCostUsd, undefined);
  assert.equal(exHide.archive.totalListUsd, undefined);
  assert.equal(exHide.archive.totalCostCny, undefined);
  for (const m of exHide.archive.models) {
    assert.equal(m.costUsd, undefined);
    assert.equal(m.listUsd, undefined);
    assert.equal(m.unitInPerM, undefined);
    assert.equal(m.unitOutPerM, undefined);
    assert.equal(m.unitCachePerM, undefined);
  }

  // 6. --offline refuses --include-projects, --hide-projects, --hide-cost, --scan-local, and --list-sources
  for (const badFlag of ['--include-projects', '--hide-projects', '--hide-cost', '--scan-local', '--list-sources']) {
    assert.notEqual(run('--offline', badFlag, '--out', 'bad-offline.html').status, 0);
    assert.equal(exists('bad-offline.html'), false);
  }
});
