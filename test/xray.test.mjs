import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../docs/pricing.js';
import '../docs/themes.js';
import '../docs/xray.js';
import '../local/insights.js';
import '../local/usage.js';
import '../local/parser.js';
import '../local/stats.js';
import '../local/download.js';

const FORBIDDEN_NET_OR_STORAGE = /\bfetch\s*\(|XMLHttpRequest|\.sendBeacon\b|new WebSocket|document\.cookie|localStorage\.|sessionStorage\.|\beval\s*\(|new Function\b/;

function makeSyntheticReport() {
  const sampleProjects = [
    {
      id: 'private-project-secret',
      name: 'private-project-secret',
      category: 'software',
      deliverableType: '桌面软件',
      direction: '智能体',
      sessions: 42,
      inputs: 310,
      tools: [{ name: 'Codex', count: 220 }, { name: 'Claude Code', count: 90 }],
      models: [{ name: 'gpt-5.3-codex', count: 30 }],
      summary: 'Synthetic internal desktop workspace.',
      url: 'https://internal.example.com/private-project-secret',
      artifacts: ['macOS App']
    },
    {
      id: 'public-web-portal',
      name: 'public-web-portal',
      category: 'website',
      deliverableType: 'Web 站点',
      direction: '交互设计',
      sessions: 18,
      inputs: 120,
      tools: [{ name: 'Claude Code', count: 120 }],
      models: [{ name: 'claude-sonnet-4-5', count: 18 }],
      summary: 'Synthetic public documentation site.',
      url: 'https://example.com/portal/',
      artifacts: ['Web']
    }
  ];
  const sampleDirections = [
    { name: '智能体', projects: 12, inputs: 840, sessions: 95 },
    { name: '交互设计', projects: 7, inputs: 410, sessions: 44 }
  ];
  const sampleDeliverables = { websites: 5, software: 4, agentTools: 8, mediaResearch: 2 };
  const makePortfolio = () => ({
    totalProjects: 19,
    directions: structuredClone(sampleDirections),
    deliverables: { ...sampleDeliverables },
    projects: structuredClone(sampleProjects),
    publicProjects: true
  });
  const makeTraces = () => ({
    '继续': {
      count: 88,
      sessions: 30,
      followPct: 92,
      nightPct: 20,
      topIntent: '改细节',
      modelMatchedSessions: 28,
      tools: [{ name: 'Codex', count: 60 }, { name: 'Claude Code', count: 28 }],
      models: [{ name: 'gpt-5.3-codex', count: 55 }, { name: 'claude-sonnet-4-5', count: 25 }],
      projects: [
        { name: 'private-project-secret', direction: '智能体', count: 64 },
        { name: 'public-web-portal', direction: '交互设计', count: 24 }
      ],
      domains: [{ name: '智能体', count: 50 }, { name: '交互设计', count: 38 }]
    },
    '优化': {
      count: 45,
      sessions: 19,
      followPct: 68,
      nightPct: 11,
      topIntent: '改细节',
      modelMatchedSessions: 18,
      tools: [{ name: 'Codex', count: 35 }],
      models: [{ name: 'gpt-5.3-codex', count: 35 }],
      projects: [{ name: 'private-project-secret', direction: '智能体', count: 45 }],
      domains: [{ name: '交互设计', count: 45 }]
    }
  });
  const makeModels = () => ([
    {
      name: 'gpt-5.3-codex',
      family: 'GPT',
      count: 30,
      sessions: 30,
      tokens: 1500000,
      costUsd: 12.34,
      listUsd: 14.56,
      unitInPerM: 1.75,
      unitOutPerM: 14,
      unitCachePerM: 0.175,
      unitCacheWritePerM: 0
    },
    {
      name: 'claude-sonnet-4-5',
      family: 'Claude',
      count: 18,
      sessions: 18,
      tokens: 800000,
      costUsd: 6.78,
      listUsd: 7.89,
      unitInPerM: 3,
      unitOutPerM: 15,
      unitCachePerM: 0.3,
      unitCacheWritePerM: 3.75
    }
  ]);

  return {
    year: 2026,
    total: 430,
    days: 40,
    sessions: 60,
    createdSessions: 72,
    longest: 35,
    streak: 9,
    months: [40, 35, 30, 45, 50, 40, 30, 25, 35, 40, 30, 30],
    hours: Array(24).fill(0),
    weekdays: [60, 70, 65, 60, 75, 50, 50],
    depth: [10, 20, 20, 10],
    daily: Array(365).fill(0),
    tools: [{ name: 'Codex', count: 280 }, { name: 'Claude Code', count: 150 }],
    models: makeModels(),
    totalCostUsd: 19.12,
    totalListUsd: 22.45,
    totalCostCny: 139,
    portfolio: makePortfolio(),
    wordTraces: makeTraces(),
    insights: {
      models: makeModels(),
      modelFamilies: [{ name: 'GPT', count: 30, tokens: 1500000, costUsd: 12.34, listUsd: 14.56 }],
      totalCostUsd: 19.12,
      totalListUsd: 22.45,
      totalCostCny: 139,
      portfolio: makePortfolio(),
      wordTraces: makeTraces()
    },
    archive: {
      sessions: 72,
      tokens: 2300000,
      models: makeModels(),
      totalCostUsd: 19.12,
      totalListUsd: 22.45,
      totalCostCny: 139,
      portfolio: makePortfolio(),
      wordTraces: makeTraces()
    }
  };
}

test('WrappedXRay exports frozen API, enforces strict https:// URLs, and stays strictly offline/safe', () => {
  const X = globalThis.WrappedXRay;
  assert.ok(X && Object.isFrozen(X));
  for (const fn of ['mountWordXRay', 'mountPortfolio', 'selectWord', 'refreshTheme', 'destroy']) {
    assert.equal(typeof X[fn], 'function', `WrappedXRay.${fn} must be a function`);
  }
  assert.equal(typeof X.safeHttps, 'function');

  // Strict HTTPS URL enforcement
  assert.equal(X.safeHttps('https://example.com/project/'), 'https://example.com/project/');
  assert.equal(X.safeHttps('  https://watchpaw.store/context-wrapped/  '), 'https://watchpaw.store/context-wrapped/');
  for (const bad of [
    '', null, undefined, 42,
    'http://example.com/insecure',
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///Users/alice/secret.txt',
    'https://user:pass@example.com/private',
    'https://example.com/<script>',
    '/relative/path'
  ]) {
    assert.equal(X.safeHttps(bad), '', `must reject unsafe URL: ${String(bad)}`);
  }

  // Static audit of docs/xray.js: strictly offline and zero innerHTML injection surface
  const src = readFileSync(new URL('../docs/xray.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, FORBIDDEN_NET_OR_STORAGE, 'docs/xray.js must have zero network, storage, or eval APIs');
  assert.doesNotMatch(src, /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML/i, 'docs/xray.js must use safe DOM/SVG APIs, never innerHTML');
});

test('WrappedXRay handles full, anonymous/redacted, hostile-URL, and empty reports without throwing', () => {
  const X = globalThis.WrappedXRay;
  const full = makeSyntheticReport();
  full.portfolio.projects[0].url = 'javascript:alert(1)';

  const wFull = X.mountWordXRay(full);
  assert.equal(wFull.mounted, true);
  assert.equal(wFull.count, 2);
  assert.equal(X.selectWord('继续'), true);
  assert.equal(X.selectWord('优化'), true);
  assert.equal(X.selectWord('不存在的词条'), false);

  const pFull = X.mountPortfolio(full);
  assert.equal(pFull.mounted, true);
  assert.equal(pFull.projects, 2);
  assert.equal(pFull.redacted, false);

  // Anonymous / redacted report (projects stripped)
  const redacted = globalThis.redactForShare(full, { projects: false, pricing: false, traces: true });
  const wAnon = X.mountWordXRay(redacted);
  assert.equal(wAnon.mounted, true);
  assert.equal(X.selectWord('继续'), true);
  const pAnon = X.mountPortfolio(redacted);
  assert.equal(pAnon.mounted, true);
  assert.equal(pAnon.projects, 0);
  assert.equal(pAnon.redacted, true);

  // Traces disabled via prefs
  const noTraces = globalThis.redactForShare(full, { projects: false, pricing: false, traces: false });
  assert.equal(X.mountWordXRay(noTraces).mounted, false);
  assert.equal(X.selectWord('继续'), false);

  // Empty, partial, and null reports never throw
  for (const edge of [null, undefined, {}, { insights: {} }, { portfolio: { totalProjects: 0, projects: [], directions: [] } }]) {
    assert.doesNotThrow(() => X.mountWordXRay(edge));
    assert.doesNotThrow(() => X.mountPortfolio(edge));
  }
  assert.doesNotThrow(() => X.refreshTheme());
  assert.doesNotThrow(() => X.destroy());
});

test('redactForShare strips projects, pricing, and traces accurately without mutating original report', () => {
  assert.equal(typeof globalThis.redactForShare, 'function');
  const report = makeSyntheticReport();
  const originalSnapshot = JSON.stringify(report);

  // 1. projects: false -> strips EVERY project name & URL from portfolio.projects AND wordTraces[*].projects,
  //    while preserving anonymous direction & deliverable counts and non-project trace attributions.
  const noProj = globalThis.redactForShare(report, { projects: false, pricing: true, traces: true });
  const noProjDump = JSON.stringify(noProj);
  assert.doesNotMatch(noProjDump, /private-project-secret|public-web-portal|internal\.example\.com|example\.com\/portal/);

  for (const pf of [noProj.portfolio, noProj.insights.portfolio, noProj.archive.portfolio]) {
    assert.deepEqual(pf.projects, []);
    assert.equal(pf.projectsRedacted, true);
    assert.equal(pf.publicProjects, false);
    assert.equal(pf.totalProjects, 19);
    assert.equal(pf.directions.length, 2);
    assert.deepEqual(pf.deliverables, { websites: 5, software: 4, agentTools: 8, mediaResearch: 2 });
  }
  for (const map of [noProj.wordTraces, noProj.insights.wordTraces, noProj.archive.wordTraces]) {
    assert.ok(map['继续'] && map['优化']);
    for (const entry of Object.values(map)) {
      assert.deepEqual(entry.projects, []);
      assert.ok(entry.tools.length >= 1);
      assert.ok(entry.models.length >= 1);
      assert.ok(entry.domains.length >= 1);
    }
  }
  // Pricing untouched when pricing: true
  assert.equal(noProj.insights.totalCostUsd, 19.12);
  assert.equal(noProj.archive.totalCostCny, 139);
  assert.equal(JSON.stringify(report), originalSnapshot, 'original report must NOT be mutated');

  // 2. pricing: false -> strips USD/CNY/unit-price fields from top-level, models, insights, and archive
  const noPrice = globalThis.redactForShare(report, { projects: true, pricing: false, traces: true });
  assert.equal(noPrice.pricingHidden, true);
  for (const box of [noPrice, noPrice.insights, noPrice.archive]) {
    for (const f of ['totalCostUsd', 'totalListUsd', 'totalCostCny', 'totalListCny']) {
      assert.equal(box[f], undefined, `${f} must be stripped`);
    }
    for (const m of box.models) {
      assert.ok(m.name && m.tokens > 0, 'model identity and token counts remain intact');
      for (const f of ['costUsd', 'listUsd', 'actualUsd', 'costCny', 'unitInPerM', 'unitOutPerM', 'unitCachePerM', 'unitCacheWritePerM']) {
        assert.equal(m[f], undefined, `model.${f} must be stripped`);
      }
    }
  }
  for (const fam of noPrice.insights.modelFamilies) {
    assert.equal(fam.costUsd, undefined);
    assert.equal(fam.listUsd, undefined);
  }
  // Projects & traces untouched when true
  assert.equal(noPrice.portfolio.projects.length, 2);
  assert.ok(noPrice.insights.wordTraces['继续']);
  assert.equal(JSON.stringify(report), originalSnapshot, 'original report must NOT be mutated');

  // 3. traces: false -> strips wordTraces across top-level, insights, and archive
  const noTraces = globalThis.redactForShare(report, { projects: true, pricing: true, traces: false });
  assert.equal(noTraces.wordTraces, undefined);
  assert.equal(noTraces.insights.wordTraces, undefined);
  assert.equal(noTraces.archive.wordTraces, undefined);
  assert.equal(noTraces.portfolio.projects.length, 2);
  assert.equal(noTraces.archive.totalCostUsd, 19.12);
  assert.equal(JSON.stringify(report), originalSnapshot, 'original report must NOT be mutated');

  // 4. All disabled -> strips projects, pricing, AND wordTraces simultaneously
  const minimal = globalThis.redactForShare(report, { projects: false, pricing: false, traces: false });
  assert.equal(minimal.pricingHidden, true);
  assert.equal(minimal.wordTraces, undefined);
  assert.equal(minimal.insights.wordTraces, undefined);
  assert.equal(minimal.archive.wordTraces, undefined);
  assert.deepEqual(minimal.portfolio.projects, []);
  assert.equal(minimal.insights.totalCostUsd, undefined);
  assert.equal(JSON.stringify(report), originalSnapshot, 'original report must NOT be mutated');
});

test('redactForShare hydrates localProjects on opt-in without ever mutating default zero-leak report', () => {
  const ts = n => new Date(2026, 6, 15, 11, 0, n).getTime();
  const parser = WrappedParser.create();
  parser.startFile('local-codex.jsonl');
  parser.json([
    { type: 'session_meta', timestamp: ts(0), payload: { id: 'hyd-1', cwd: '/Users/alice/work/private-project-secret', source: 'cli' } },
    { type: 'turn_context', timestamp: ts(1), payload: { model: 'gpt-5.3-codex', turn_id: 't1', cwd: '/Users/alice/work/private-project-secret' } },
    { type: 'event_msg', timestamp: ts(2), payload: { type: 'user_message', message: '优化组件样式' } },
    { type: 'event_msg', timestamp: ts(3), payload: { type: 'user_message', message: '继续' } },
    { type: 'event_msg', timestamp: ts(4), payload: { type: 'user_message', message: '继续' } }
  ]);
  const { events } = parser.finish();
  const [defaultRep] = WrappedStats.build(events);
  const before = JSON.stringify(defaultRep);
  assert.doesNotMatch(before, /private-project-secret|\/Users\/alice/);

  // Default / projects: false keeps it redacted
  const keptPrivate = globalThis.redactForShare(defaultRep, { projects: false, pricing: true, traces: true });
  assert.doesNotMatch(JSON.stringify(keptPrivate), /private-project-secret|\/Users\/alice/);
  assert.equal(keptPrivate.insights.portfolio.projectsRedacted, true);

  // Explicit projects: true hydrates sanitized basename only, without mutating defaultRep
  const optedIn = globalThis.redactForShare(defaultRep, { projects: true, pricing: true, traces: true });
  assert.deepEqual(optedIn.insights.portfolio.projects.map(p => p.name), ['private-project-secret']);
  assert.deepEqual(optedIn.insights.wordTraces['继续'].projects.map(p => p.name), ['private-project-secret']);
  assert.doesNotMatch(JSON.stringify(optedIn), /\/Users\/alice/);
  assert.equal(JSON.stringify(defaultRep), before, 'default zero-leak report must remain unmutated');
});
