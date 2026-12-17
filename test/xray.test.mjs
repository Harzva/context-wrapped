import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../docs/example.js';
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

// ─── Lightweight Pure-JS DOM Harness for Portfolio Bento & Sync Tests ───
function createMiniDom() {
  const byId = new Map();
  const winListeners = new Map();
  const docListeners = new Map();

  function camelToKebab(k) {
    return k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
  }
  function kebabToCamel(k) {
    return k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  }

  function matchSingle(node, rawSel) {
    if (!node || node.nodeType !== 1) return false;
    const sel = rawSel.trim();
    if (!sel) return false;
    let rest = sel;
    const tagMatch = /^[a-zA-Z][\w-]*/.exec(rest);
    if (tagMatch) {
      if (node.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const tokenRe = /(#[\w-]+)|(\.[\w-]+)|(\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\])/g;
    let m;
    let matchedLen = 0;
    while ((m = tokenRe.exec(rest))) {
      matchedLen += m[0].length;
      if (m[1]) {
        if (node.id !== m[1].slice(1)) return false;
      } else if (m[2]) {
        if (!node.classList.contains(m[2].slice(1))) return false;
      } else if (m[3]) {
        const attr = m[4];
        const expected = m[5] ?? m[6] ?? m[7];
        const actual = node.getAttribute(attr);
        if (actual === null) return false;
        if (expected !== undefined && actual !== expected) return false;
      }
    }
    return matchedLen === rest.length;
  }

  function matchesSelector(node, selector) {
    return selector.split(',').some(part => matchSingle(node, part));
  }

  function makeCtx2d() {
    const noop = () => {};
    return {
      save: noop, restore: noop, setTransform: noop, clearRect: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, bezierCurveTo: noop,
      arc: noop, ellipse: noop, stroke: noop, fill: noop, fillRect: noop,
      setLineDash: noop,
      measureText: str => ({ width: String(str).length * 7 }),
      getImageData: () => ({ data: [118, 65, 189, 255] })
    };
  }

  class MiniText {
    constructor(text) {
      this.nodeType = 3;
      this.data = String(text ?? '');
      this.parentNode = null;
    }
    get textContent() { return this.data; }
    set textContent(v) { this.data = String(v ?? ''); }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
  }

  class MiniElement {
    constructor(tag, ns = null) {
      this.nodeType = 1;
      this.namespaceURI = ns;
      this.tagName = ns ? tag : tag.toUpperCase();
      this.parentNode = null;
      this.childNodes = [];
      this._attrs = new Map();
      this._classes = new Set();
      this._listeners = new Map();
      this._styleProps = new Map();
      this.hidden = false;
      this.width = 0;
      this.height = 0;
      this.clientWidth = 0;
      this.clientHeight = 0;
      this.scrollIntoViewCalls = [];

      const self = this;
      this.classList = {
        add(...names) { for (const n of names) if (n) self._classes.add(n); },
        remove(...names) { for (const n of names) self._classes.delete(n); },
        contains(n) { return self._classes.has(n); },
        toggle(n, force) {
          if (force === undefined) {
            if (self._classes.has(n)) { self._classes.delete(n); return false; }
            self._classes.add(n); return true;
          }
          if (force) { self._classes.add(n); return true; }
          self._classes.delete(n); return false;
        }
      };
      this.style = new Proxy({
        setProperty(k, v) { self._styleProps.set(k, String(v)); },
        getPropertyValue(k) { return self._styleProps.get(k) || ''; }
      }, {
        set(target, prop, val) { target[prop] = val; self._styleProps.set(String(prop), String(val)); return true; },
        get(target, prop) { return prop in target ? target[prop] : (self._styleProps.get(String(prop)) || ''); }
      });
      this.dataset = new Proxy({}, {
        set(_, prop, val) {
          self._attrs.set('data-' + camelToKebab(String(prop)), String(val));
          return true;
        },
        get(_, prop) {
          return self._attrs.get('data-' + camelToKebab(String(prop)));
        }
      });
    }

    get id() { return this._attrs.get('id') || ''; }
    set id(v) {
      const prev = this._attrs.get('id');
      if (prev && byId.get(prev) === this) byId.delete(prev);
      const next = String(v || '');
      if (next) {
        this._attrs.set('id', next);
        byId.set(next, this);
      } else {
        this._attrs.delete('id');
      }
    }

    get className() { return [...this._classes].join(' '); }
    set className(v) {
      this._classes = new Set(String(v || '').trim().split(/\s+/).filter(Boolean));
    }

    get children() { return this.childNodes.filter(c => c.nodeType === 1); }

    get textContent() {
      return this.childNodes.map(c => c.textContent).join('');
    }
    set textContent(v) {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      const str = v == null ? '' : String(v);
      if (str !== '') {
        const tn = new MiniText(str);
        tn.parentNode = this;
        this.childNodes.push(tn);
      }
    }

    setAttribute(k, v) {
      const val = String(v);
      if (k === 'id') { this.id = val; return; }
      if (k === 'class') { this.className = val; return; }
      this._attrs.set(k, val);
    }
    getAttribute(k) {
      if (k === 'class') return this.className;
      return this._attrs.has(k) ? this._attrs.get(k) : null;
    }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this._attrs.has(k); }

    _attach(node) {
      const child = typeof node === 'string' ? new MiniText(node) : node;
      if (!child) return null;
      if (child.parentNode) child.remove();
      child.parentNode = this;
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        const c = this._attach(n);
        if (c) this.childNodes.push(c);
      }
    }
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        const c = this._attach(nodes[i]);
        if (c) this.childNodes.unshift(c);
      }
    }
    insertBefore(newNode, refNode) {
      const c = this._attach(newNode);
      if (!c) return null;
      const idx = refNode ? this.childNodes.indexOf(refNode) : -1;
      if (idx >= 0) this.childNodes.splice(idx, 0, c);
      else this.childNodes.push(c);
      return c;
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
      if (this.id && byId.get(this.id) === this) byId.delete(this.id);
    }
    replaceChildren(...nodes) {
      const clearIds = el => {
        if (el.nodeType === 1) {
          if (el.id && byId.get(el.id) === el) byId.delete(el.id);
          for (const ch of el.childNodes) clearIds(ch);
        }
      };
      for (const c of this.childNodes) {
        clearIds(c);
        c.parentNode = null;
      }
      this.childNodes = [];
      this.append(...nodes);
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    matches(sel) { return matchesSelector(this, sel); }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const ch of node.children) {
          if (matchesSelector(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }

    getContext(kind) { return kind === '2d' ? makeCtx2d() : null; }
    getBoundingClientRect() {
      return { x: 0, y: 0, width: this.clientWidth, height: this.clientHeight, top: 0, left: 0, right: this.clientWidth, bottom: this.clientHeight };
    }
    focus() { doc.activeElement = this; }
    scrollIntoView(opts) { this.scrollIntoViewCalls.push(opts || {}); }

    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    dispatchEvent(evt) {
      const e = Object.assign({
        type: '',
        target: this,
        currentTarget: this,
        defaultPrevented: false,
        _stopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; }
      }, evt);
      let cur = this;
      while (cur && !e._stopped) {
        e.currentTarget = cur;
        const set = cur._listeners?.get(e.type);
        if (set) {
          for (const fn of [...set]) {
            fn.call(cur, e);
          }
        }
        cur = cur.parentNode;
      }
      return !e.defaultPrevented;
    }
    click() {
      this.dispatchEvent({ type: 'click', bubbles: true, isTrusted: true });
    }
  }

  const body = new MiniElement('body');
  const doc = {
    body,
    hidden: false,
    activeElement: body,
    createElement: tag => new MiniElement(tag),
    createElementNS: (ns, tag) => new MiniElement(tag, ns),
    createTextNode: txt => new MiniText(txt),
    getElementById: id => byId.get(id) || null,
    addEventListener(t, fn) {
      if (!docListeners.has(t)) docListeners.set(t, new Set());
      docListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); }
  };

  const win = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    getSelection: () => ({ toString: () => '' }),
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); }
  };

  // Mount portfolio studio skeleton matching local/index.html & docs/index.html
  const studio = doc.createElement('section');
  studio.id = 'portfolio-studio';
  const privacyNote = doc.createElement('p');
  privacyNote.id = 'pf-privacy-note';
  const filters = doc.createElement('div');
  filters.id = 'pf-filters';
  const workbench = doc.createElement('div');
  workbench.id = 'pf-workbench';
  const stage = doc.createElement('div');
  stage.id = 'pf-stage';
  stage.clientWidth = 860;
  stage.clientHeight = 496;
  const inspector = doc.createElement('aside');
  inspector.id = 'pf-inspector';
  workbench.append(stage, inspector);
  const directions = doc.createElement('div');
  directions.id = 'pf-directions';
  const listWrap = doc.createElement('div');
  listWrap.id = 'pf-list-wrap';
  const listHead = doc.createElement('div');
  listHead.className = 'pf-list-head';
  const listTitle = doc.createElement('h3');
  listTitle.id = 'pf-list-title';
  const listHint = doc.createElement('span');
  listHint.id = 'pf-list-hint';
  listHead.append(listTitle, listHint);
  const list = doc.createElement('div');
  list.id = 'pf-list';
  listWrap.append(listHead, list);
  studio.append(privacyNote, filters, workbench, directions, listWrap);
  body.append(studio);

  return { doc, win, studio, filters, workbench, stage, inspector, directions, listWrap, listTitle, listHint, list };
}

function withMiniDom(fn) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const env = createMiniDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  try {
    return fn(env);
  } finally {
    try { globalThis.WrappedXRay?.destroy?.(); } catch {}
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
}

function makeNProjectReport(n) {
  const cats = ['software', 'website', 'agent-tool', 'media-research'];
  const projects = [];
  for (let i = 0; i < n; i += 1) {
    const cat = cats[i % cats.length];
    projects.push({
      id: `proj-${i + 1}`,
      name: `Project ${i + 1}`,
      category: cat,
      deliverableType: cat === 'website' ? 'Web 站点' : cat === 'agent-tool' ? 'CLI & 代理网关' : cat === 'media-research' ? '科研与评测' : '桌面软件',
      direction: i % 2 === 0 ? '智能体' : '自动化',
      sessions: (n - i) * 10 + (i === 1 ? 500 : 0),
      inputs: (n - i) * 100,
      tools: [{ name: 'Codex', count: (n - i) * 70 }, { name: 'WorkBuddy', count: (n - i) * 30 }],
      models: [{ name: 'gpt-6.2-sol', count: (n - i) * 60 }, { name: 'google/models/gemini-4-neon', count: (n - i) * 20 }],
      summary: `Synthetic project summary #${i + 1}.`,
      url: i === 2 ? 'javascript:alert(1)' : (i % 3 === 0 ? `https://example.com/p-${i + 1}` : null),
      artifacts: ['Web App', 'CLI']
    });
  }
  return {
    portfolio: {
      totalProjects: n,
      publicProjects: true,
      deliverables: { websites: 4, software: 4, agentTools: 4, mediaResearch: 4 },
      directions: [
        { name: '智能体', projects: 6, inputs: 1200, sessions: 120 },
        { name: '自动化', projects: 5, inputs: 800, sessions: 90 },
        { name: '交互设计', projects: 3, inputs: 400, sessions: 40 }
      ],
      projects
    }
  };
}

test('classifyBentoTier enforces zero-orphan parity across every count N=1..20', () => {
  const X = globalThis.WrappedXRay;
  assert.equal(typeof X.classifyBentoTier, 'function');

  for (let n = 1; n <= 20; n += 1) {
    const tiers = Array.from({ length: n }, (_, i) => X.classifyBentoTier(i, n));
    if (n === 1) {
      assert.deepEqual(tiers, ['lead']);
    } else if (n % 2 === 1) {
      assert.equal(tiers[0], 'lead', `odd N=${n} must mark #0 as lead`);
      const rest = tiers.slice(1);
      assert.equal(rest.length % 2, 0, `odd N=${n} must leave even remaining cards`);
      assert.ok(rest.every(t => t === 'standard'));
    } else {
      assert.equal(tiers[0], 'featured', `even N=${n} must mark #0 as featured`);
      assert.equal(tiers[1], 'featured', `even N=${n} must mark #1 as featured`);
      const rest = tiers.slice(2);
      assert.equal(rest.length % 2, 0, `even N=${n} must leave even remaining cards`);
      assert.ok(rest.every(t => t === 'standard'));
      assert.ok(!tiers.includes('lead'), `even N=${n} must never use full-span lead`);
    }
  }
});

test('Portfolio Bento Gallery enforces zero-orphan layout on odd N=13, even N=16, N=1, and ALL category tabs', () => {
  const X = globalThis.WrappedXRay;

  // 1. Harzva real 13-project dataset (odd N=13) + all 5 category tabs
  withMiniDom(({ filters, list, listTitle }) => {
    X.mountPortfolio(globalThis.WrappedExample);

    assert.ok(list.classList.contains('portfolio-bento'));
    assert.equal(list.dataset.count, '13');
    assert.equal(list.dataset.parity, 'odd');
    assert.equal(listTitle.textContent, '全部 13 个代表工程');

    const cards = list.querySelectorAll('.portfolio-card');
    assert.equal(cards.length, 13);
    assert.ok(cards[0].classList.contains('is-lead'), '#01 Bot Studio must be is-lead for odd N=13');
    assert.ok(cards[0].classList.contains('is-active'), '#01 must be initially active');
    assert.equal(cards[0].dataset.projectId, 'bot-studio');
    for (let i = 1; i < cards.length; i += 1) {
      assert.equal(cards[i].classList.contains('is-lead'), false);
      assert.equal(cards[i].classList.contains('is-featured'), false);
    }

    // Verify rich card anatomy + zero nested interactive elements (sibling <a> outside <button>)
    const firstTrigger = cards[0].querySelector('button.portfolio-card-trigger');
    const firstLink = cards[0].querySelector('a.portfolio-card-link');
    assert.ok(firstTrigger && firstLink);
    assert.equal(firstTrigger.contains(firstLink), false, 'external link must NOT be nested inside trigger button');
    assert.equal(firstLink.href, 'https://harzva.github.io/bot-studio/');
    assert.equal(cards[0].querySelector('.portfolio-card-index').textContent, '01');
    assert.match(cards[0].querySelector('.portfolio-card-hero-val').textContent, /4,757\s*次/);
    assert.match(cards[0].querySelector('.portfolio-card-sub-val').textContent, /849\s*场/);
    assert.equal(cards[0].querySelector('.portfolio-card-bar-fill').style.getPropertyValue('--bar-width'), '100.0%');

    // Switch through EVERY category tab and verify zero-orphan parity + header count
    const expectedTabs = [
      { id: 'website', count: 2, parity: 'even', leads: 0, featured: 2, title: '网站与 Web · 2 个工程' },
      { id: 'software', count: 6, parity: 'even', leads: 0, featured: 2, title: '桌面与移动软件 · 6 个工程' },
      { id: 'agent-tool', count: 3, parity: 'odd', leads: 1, featured: 0, title: '智能体与 CLI · 3 个工程' },
      { id: 'media-research', count: 2, parity: 'even', leads: 0, featured: 2, title: '影音与研究 · 2 个工程' },
      { id: 'all', count: 13, parity: 'odd', leads: 1, featured: 0, title: '全部 13 个代表工程' }
    ];

    for (const tab of expectedTabs) {
      const tabBtn = filters.querySelector(`[data-category="${tab.id}"]`);
      assert.ok(tabBtn, `missing category button ${tab.id}`);
      tabBtn.click();
      assert.equal(listTitle.textContent, tab.title);
      assert.equal(list.dataset.count, String(tab.count));
      assert.equal(list.dataset.parity, tab.parity);
      const visCards = list.querySelectorAll('.portfolio-card');
      assert.equal(visCards.length, tab.count);
      const leadCount = visCards.filter(c => c.classList.contains('is-lead')).length;
      const featCount = visCards.filter(c => c.classList.contains('is-featured')).length;
      assert.equal(leadCount, tab.leads, `tab ${tab.id} lead count mismatch`);
      assert.equal(featCount, tab.featured, `tab ${tab.id} featured count mismatch`);
      // Remaining non-lead cards MUST be even for zero orphans
      assert.equal((visCards.length - leadCount) % 2, 0, `tab ${tab.id} must have zero orphans`);
    }
  });

  // 2. Even N=16 (Mac mini-like) -> 2 featured + 14 standard (zero orphans) + hostile URL rejected
  withMiniDom(({ list }) => {
    X.mountPortfolio(makeNProjectReport(16));
    const cards = list.querySelectorAll('.portfolio-card');
    assert.equal(cards.length, 16);
    assert.equal(list.dataset.parity, 'even');
    assert.equal(cards.filter(c => c.classList.contains('is-lead')).length, 0);
    assert.equal(cards[0].classList.contains('is-featured'), true);
    assert.equal(cards[1].classList.contains('is-featured'), true);
    assert.equal(cards.filter(c => c.classList.contains('is-featured')).length, 2);

    // Project #3 (index 2) had javascript:alert(1) -> must render ZERO <a> links on card & drawer
    const hostileCard = cards[2];
    assert.equal(hostileCard.querySelectorAll('a').length, 0, 'hostile javascript: URL must never render an <a> link');
  });

  // 3. Single project N=1 -> full-width lead
  withMiniDom(({ list }) => {
    X.mountPortfolio(makeNProjectReport(1));
    const cards = list.querySelectorAll('.portfolio-card');
    assert.equal(cards.length, 1);
    assert.equal(cards[0].classList.contains('is-lead'), true);
  });
});

test('Portfolio Bento in-place drawer, sort toggle, external link isolation, and bidirectional constellation sync work cleanly', () => {
  const X = globalThis.WrappedXRay;

  withMiniDom(({ list, stage, inspector, doc }) => {
    X.mountPortfolio(globalThis.WrappedExample);

    const watchpawCard = list.querySelector('[data-project-id="watchpaw"]');
    const watchpawTrigger = watchpawCard.querySelector('button.portfolio-card-trigger');
    const watchpawDrawer = watchpawCard.querySelector('.portfolio-card-drawer');
    const watchpawLink = watchpawCard.querySelector('a.portfolio-card-link');

    // Initially collapsed
    assert.equal(watchpawDrawer.hidden, true);
    assert.equal(watchpawTrigger.getAttribute('aria-expanded'), 'false');

    // Clicking external link must NOT open the drawer (stopPropagation)
    watchpawLink.click();
    assert.equal(watchpawDrawer.hidden, true, 'clicking external 访问 ↗ link must NOT expand drawer');

    // Clicking card trigger opens in-place drawer AND syncs Constellation inspector
    watchpawTrigger.click();
    assert.equal(watchpawDrawer.hidden, false);
    assert.equal(watchpawTrigger.getAttribute('aria-expanded'), 'true');
    assert.ok(watchpawCard.classList.contains('is-expanded'));
    assert.ok(watchpawCard.classList.contains('is-active'));
    assert.match(inspector.textContent, /WatchPaw 阿胖/, 'Constellation inspector must sync to clicked Bento card');

    // Verify drawer anatomy: 4 stats, tools bars, models bars (with shortModelLabel), https link, locate button
    assert.equal(watchpawDrawer.querySelectorAll('.portfolio-drawer-stat').length, 4);
    assert.match(watchpawDrawer.textContent, /Codex/);
    assert.match(watchpawDrawer.textContent, /gpt-6\.2-sol/);
    assert.match(watchpawDrawer.textContent, /gemini-4-neon/);
    const drawerLink = watchpawDrawer.querySelector('a.portfolio-drawer-link');
    assert.equal(drawerLink.href, 'https://watchpaw.store/');
    const locateBtn = watchpawDrawer.querySelector('button.portfolio-drawer-locate');
    assert.ok(locateBtn);

    // Clicking 定位星图 ↑ scrolls stage into view and keeps card active
    locateBtn.click();
    assert.equal(stage.scrollIntoViewCalls.length, 1);
    assert.ok(watchpawCard.classList.contains('is-active'));

    // Clicking a different card collapses WatchPaw and opens WeMediaBot
    const wemediaCard = list.querySelector('[data-project-id="wemedia-studio"]');
    const wemediaTrigger = wemediaCard.querySelector('button.portfolio-card-trigger');
    const wemediaDrawer = wemediaCard.querySelector('.portfolio-card-drawer');
    wemediaTrigger.click();
    assert.equal(watchpawDrawer.hidden, true);
    assert.equal(watchpawCard.classList.contains('is-active'), false);
    assert.equal(wemediaDrawer.hidden, false);
    assert.ok(wemediaCard.classList.contains('is-active'));

    // Escape key closes active drawer cleanly
    wemediaCard.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(wemediaDrawer.hidden, true);
    assert.equal(wemediaTrigger.getAttribute('aria-expanded'), 'false');

    // Bidirectional sync: clicking a Constellation SVG node updates .is-active on matching Bento card below
    const harvisNode = stage.querySelector('[data-project-id="harvisbar"]');
    assert.ok(harvisNode, 'Constellation SVG must render harvisbar node');
    harvisNode.click();
    const harvisCard = list.querySelector('[data-project-id="harvisbar"]');
    assert.ok(harvisCard.classList.contains('is-active'), 'clicking Constellation node must mark matching Bento card active');
    assert.equal(wemediaCard.classList.contains('is-active'), false);

    // Sort toggle: 按输入量 (default) ↔ 按会话数
    const sortWrap = doc.getElementById('pf-sort');
    assert.ok(sortWrap, 'sort toggle toolbar must be mounted');
    const btnInputs = sortWrap.querySelector('[data-sort="inputs"]');
    const btnSessions = sortWrap.querySelector('[data-sort="sessions"]');
    assert.equal(btnInputs.getAttribute('aria-pressed'), 'true');
    assert.equal(btnSessions.getAttribute('aria-pressed'), 'false');

    // Default order (#02 is subagent-toolchain with 593 inputs)
    assert.equal(list.querySelectorAll('.portfolio-card')[1].dataset.projectId, 'subagent-toolchain');

    // Switch to 按会话数 (#02 jumps to octopus-app-use with 419 sessions!)
    btnSessions.click();
    assert.equal(btnInputs.getAttribute('aria-pressed'), 'false');
    assert.equal(btnSessions.getAttribute('aria-pressed'), 'true');
    const sortedCards = list.querySelectorAll('.portfolio-card');
    assert.equal(sortedCards[0].dataset.projectId, 'bot-studio');
    assert.equal(sortedCards[1].dataset.projectId, 'octopus-app-use');
    assert.match(sortedCards[1].querySelector('.portfolio-card-hero-val').textContent, /419\s*场/);
    // Active highlight preserved across sort
    assert.ok(list.querySelector('[data-project-id="harvisbar"]').classList.contains('is-active'));

    // Switch back to 按输入量
    btnInputs.click();
    assert.equal(list.querySelectorAll('.portfolio-card')[1].dataset.projectId, 'subagent-toolchain');
  });
});

test('Redacted/anonymous portfolio renders zero-orphan direction Bento cards with zero project name or URL leaks', () => {
  const X = globalThis.WrappedXRay;

  // 1. Odd direction count (3 directions -> 1 is-lead + 2 standard)
  withMiniDom(({ directions, listWrap }) => {
    const raw = makeNProjectReport(6);
    const redacted = globalThis.redactForShare(raw, { projects: false, pricing: false, traces: false });
    X.mountPortfolio(redacted);

    assert.equal(listWrap.hidden, true);
    assert.equal(directions.hidden, false);
    const dirCards = directions.querySelectorAll('.portfolio-card.is-direction');
    assert.equal(dirCards.length, 3);
    assert.equal(dirCards[0].classList.contains('is-lead'), true, 'odd 3 directions must mark #0 as is-lead');
    assert.equal(dirCards.filter(c => c.classList.contains('is-lead')).length, 1);
    assert.doesNotMatch(directions.textContent, /Project 1|example\.com/);
    assert.equal(directions.querySelectorAll('a').length, 0);
  });

  // 2. Even direction count (Harzva 8 directions -> 2 is-featured + 6 standard)
  withMiniDom(({ directions, listWrap }) => {
    const redacted = globalThis.redactForShare(globalThis.WrappedExample, { projects: false, pricing: true, traces: true });
    X.mountPortfolio(redacted);

    assert.equal(listWrap.hidden, true);
    assert.equal(directions.hidden, false);
    const dirCards = directions.querySelectorAll('.portfolio-card.is-direction');
    assert.equal(dirCards.length, 8);
    assert.equal(dirCards.filter(c => c.classList.contains('is-lead')).length, 0);
    assert.equal(dirCards[0].classList.contains('is-featured'), true);
    assert.equal(dirCards[1].classList.contains('is-featured'), true);
    assert.doesNotMatch(directions.textContent, /Bot Studio|WatchPaw|harzva\.github\.io|watchpaw\.store/);
    assert.equal(directions.querySelectorAll('a').length, 0);
  });
});
