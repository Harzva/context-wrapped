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
