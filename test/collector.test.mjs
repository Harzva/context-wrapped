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
import { classifyMessage } from '../local/collectors/classifier.js';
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
    { type: 'assistant', sessionId: 'cl-1', timestamp: '2026-05-04T14:00:05Z', message: {
      id: 'm-cl-1', role: 'assistant', model: 'claude-sonnet-4-5',
      usage: { input_tokens: 50000, output_tokens: 10000, cache_read_input_tokens: 440000 }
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

  // Bridge must feed ONLY usage.total_tokens (never combined cache+input as input_tokens)
  const { shards } = buildShardRecords({
    records: [{
      id: 'r1', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      sessionId: 's1', timestamp: '2026-05-01T00:00:00Z', text: 'hello', project: '未归属工程'
    }],
    delegated: [{
      id: 'd1', software: 'Bot Studio', runtime: 'botstudio', sessionId: 'sd1', timestamp: '2026-05-01T00:00:00Z'
    }],
    sessionMetrics: [{
      sessionId: 's1', software: 'Codex', runtime: 'codex', agent: 'Codex (default)',
      model: 'gpt-5.3-codex', totalTokens: 123456.4, inputTokens: 120000, outputTokens: 3456,
      humanInputs: 1, delegatedInputs: 0, lastTimestamp: '2026-05-01T00:00:00Z'
    }, {
      sessionId: 'sd1', software: 'Bot Studio', runtime: 'botstudio', agent: 'Bot Studio',
      model: 'gpt-5.3-codex', totalTokens: 50000, humanInputs: 0, delegatedInputs: 1,
      lastTimestamp: '2026-05-01T00:00:00Z'
    }]
  });
  const humanShard = shards.find(s => s.classification === 'human');
  assert.equal('project' in humanShard, false, 'unassigned project placeholder must not be passed');
  const metricShards = shards.filter(s => s.classification === 'metric');
  assert.equal(metricShards.length, 1, 'delegated-only session metric must be skipped');
  assert.deepEqual(metricShards[0].usage, { total_tokens: 123456 });
  assert.equal('input_tokens' in metricShards[0].usage, false);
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

  // LiteLLM blended cache pricing check: Codex 1M tokens must use blended rate (~$0.25/M, NOT uncached $1.75/M)
  const codexModel = stats.insights.models.find(m => m.name === 'gpt-5.3-codex');
  assert.ok(codexModel, 'expected gpt-5.3-codex model telemetry');
  assert.equal(codexModel.tokens, 1000000);
  const expectedBlended = globalThis.WrappedPricing.estimate({ model: 'gpt-5.3-codex', tokens: 1000000 });
  assert.ok(
    Math.abs(codexModel.costUsd - expectedBlended.actualUsd) < 0.005,
    `expected blended LiteLLM cost ~${expectedBlended.actualUsd}, got ${codexModel.costUsd}`
  );
  assert.ok(codexModel.costUsd < 0.5, 'must not price cached tokens as uncached input');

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

  // 3. --hide-cost strips USD/CNY valuation & unit prices cleanly
  const hcRes = run(
    '--scan-local', '--home', home, '--hide-cost',
    '--stats', 'hc-stats.json', '--share', 'hc-share.html'
  );
  assert.equal(hcRes.status, 0, hcRes.stderr);
  const hcStats = JSON.parse(readFileSync(join(outDir, 'hc-stats.json'), 'utf8'));
  assert.equal(hcStats.pricingHidden, true);
  assert.equal(hcStats.insights.totalCostUsd, undefined);
  assert.equal(hcStats.insights.totalListUsd, undefined);
  for (const m of hcStats.insights.models) {
    assert.equal(m.costUsd, undefined);
    assert.equal(m.unitInPerM, undefined);
  }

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
