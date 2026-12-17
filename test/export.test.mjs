import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {buildSite,reader} from '../bin/reader.mjs';
import '../docs/pricing.js';
import '../docs/persona.js';
import '../docs/xray.js';
import '../docs/example.js';
import '../local/mp4.js';

const FORBIDDEN_NET_OR_STORAGE = /\bfetch\s*\(|XMLHttpRequest|\.sendBeacon\b|new WebSocket|document\.cookie|localStorage\.|sessionStorage\./;

test('the hosted site is reproducible and has no local generator or video assets', () => {
  const root = new URL('../docs/',import.meta.url);
  const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(d=>d.isFile());
  assert.deepEqual(files.map(d=>d.name).sort(),[
    '.nojekyll','chapters.js','example.js','exhibit.js','index.html','index.html','persona.js','player.js',
    'preview.jpg','pricing.js','reader.js','score.js','story.js','style.css','themes.js','viewer.js','xray.js'
  ].sort());
  for (const [path,landing] of [['index.html',true],['share/harzva/index.html',false]]) {
    const code=readFileSync(new URL(path,root),'utf8');
    assert.equal(code,reader(null,landing));
    assert.match(code,/connect-src 'none'/);
    assert.match(code,/SKILL\.md/);
    assert.match(code,/pricing\.js/);
    assert.match(code,/persona\.js/);
    assert.match(code,/xray\.js/);
    assert.match(code,/id="cache-band"/);
    assert.match(code,/id="cache-hit-val"/);
    assert.match(code,/id="cache-savings"/);
    assert.match(code,/id="cache-matrix"/);
    assert.match(code,/id="cache-waterfall"/);
    assert.match(code,/id="cost-compare-toggle"/);
    assert.match(code,/id="model-controls"/);
    assert.doesNotMatch(code,/<input|<select|<video|<form|data-action=|\.mp4\b|(?:app|parser|film|encode|usage)\.js/i);
  }
  const jsFiles = files.filter(d=>d.name.endsWith('.js')).map(d=>d.name);
  assert.ok(jsFiles.includes('xray.js'));
  for (const name of jsFiles) {
    assert.doesNotMatch(readFileSync(new URL(name,root),'utf8'), FORBIDDEN_NET_OR_STORAGE, `${name} must stay strictly offline`);
  }
});

test('reader site builder supports custom host and subpath deployments', t => {
  const dir = mkdtempSync(join(tmpdir(),'wrapped-site-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const base = 'https://watchpaw.store/context-wrapped';
  buildSite({ baseUrl: base, outDir: dir });
  const files = readdirSync(dir,{recursive:true,withFileTypes:true}).filter(d=>d.isFile());
  assert.equal(files.length, 17);
  assert.ok(files.some(d => d.name === 'pricing.js'));
  assert.ok(files.some(d => d.name === 'persona.js'));
  assert.ok(files.some(d => d.name === 'xray.js'));
  const landing = readFileSync(join(dir,'index.html'),'utf8');
  const share = readFileSync(join(dir,'share/harzva/index.html'),'utf8');
  assert.match(landing,/<link rel="canonical" href="https:\/\/watchpaw\.store\/context-wrapped\/">/);
  assert.match(landing,/id="cache-matrix"/);
  assert.match(landing,/id="cache-waterfall"/);
  assert.match(landing,/id="cost-compare-toggle"/);
  assert.match(landing,/id="model-controls"/);
  assert.match(share,/id="cache-matrix"/);
  assert.match(share,/id="cache-waterfall"/);
  assert.match(share,/id="cost-compare-toggle"/);
  assert.match(share,/id="model-controls"/);
  assert.match(landing,/<meta property="og:url" content="https:\/\/watchpaw\.store\/context-wrapped\/">/);
  assert.match(landing,/<meta property="og:image" content="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/preview\.jpg">/);
  assert.match(share,/<link rel="canonical" href="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/">/);
  assert.match(share,/<meta property="og:image" content="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/preview\.jpg">/);
  assert.doesNotMatch(landing,/harzva\.online/);
  assert.doesNotMatch(share,/harzva\.online/);
  assert.throws(() => buildSite({ baseUrl: 'javascript:alert(1)', outDir: dir }), /Invalid --base-url/);
});

test('WrappedPersona builds safe dual-tone critiques, authoritative HTTPS refs, and 3-pillar privacy guarantee', () => {
  const persona = globalThis.WrappedPersona;
  assert.ok(persona && Object.isFrozen(persona));
  assert.deepEqual(persona.modes.map(m => m.id), ['roast', 'editorial']);
  assert.equal(persona.privacy.pillars.length, 3);
  assert.match(persona.privacy.cspBadge, /connect-src 'none'/);
  for (const ref of persona.references) {
    assert.match(ref.url, /^https:\/\//);
    assert.ok(ref.name && ref.why);
  }

  const out = persona.build(globalThis.WrappedExample);
  assert.equal(out.defaultMode, 'roast');
  assert.ok(out.archetype.title && out.archetype.subtitle);
  assert.equal(out.archetype.traits.length, 3);
  assert.ok(out.roasts.roast.length >= 3 && out.roasts.roast.length <= 4);
  assert.equal(out.roasts.editorial.length, out.roasts.roast.length);
  const nudgeRoast = out.roasts.roast.find(r => r.id === 'nudge-machine');
  assert.ok(nudgeRoast);
  assert.match(nudgeRoast.body, /我怀疑你是在白嫖他的 Flash 免费额度/);
  assert.ok(Array.isArray(nudgeRoast.highlights) && nudgeRoast.highlights.includes('白嫖'));
  assert.ok(out.advice.length >= 3 && out.advice.length <= 4);
  for (const item of out.advice) {
    assert.ok(item.title && item.takeaway && item.roastLine && item.diagram && item.stat);
    assert.ok(item.takeaway.length <= 80, `advice takeaway too verbose: ${item.takeaway.length}`);
    assert.ok(item.refs.length >= 1);
    for (const ref of item.refs) assert.match(ref.url, /^https:\/\//);
  }

  // Hostile/private strings in signature or tools must be dropped cleanly
  const hostile = persona.build({
    year: 2026, total: 10, days: 2, sessions: 5, longest: 3, streak: 2,
    depth: [4, 1, 0, 0], hours: Array(24).fill(0), months: Array(12).fill(0),
    tools: [{ name: '/Users/alice/secret-tool', count: 5 }, { name: '<script>xss</script>', count: 5 }],
    signature: { phrase: 'https://evil.com/steal /Users/alice/key', count: 9, sessions: 2 },
    insights: { radar: [], intents: [], topics: [], phrases: [{ name: 'not-in-allowlist', count: 99 }] }
  });
  const dump = JSON.stringify(hostile);
  assert.doesNotMatch(dump, /\/Users\/alice|<script>|evil\.com|not-in-allowlist/);
  assert.equal(hostile.metrics.signature, null);
  assert.equal(hostile.metrics.topPhrase, null);
  assert.ok(hostile.roasts.roast.length >= 3);
});

test('docs/example.js reconciles multi-model totals, session counts, input volume, and LiteLLM valuations', () => {
  const r = globalThis.WrappedExample;
  const P = globalThis.WrappedPricing;
  const a = r.archive;
  const x = r.insights;

  // Session breakdown reconciliation
  assert.equal(r.sessions, 2190);
  assert.equal(r.createdSessions, 3818);
  assert.equal(x.createdSessions, r.createdSessions);
  assert.equal(a.sessions, 3818);
  assert.equal(a.totalSessions, 3818);
  assert.equal(a.userTextSessions, r.sessions);
  assert.equal(a.userTextSessions + a.nonTextSessions, a.totalSessions);
  assert.equal(a.delegatedSessions, x.delegatedSessions);
  assert.ok(a.withTokens <= a.withModel && a.withModel <= a.totalSessions);

  // User input volume reconciliation
  assert.equal(x.totalChars, 9067058);
  assert.equal(x.totalWords, 2234510);
  assert.equal(x.maxLength, 282131);
  assert.ok(Math.abs(x.avgLength - x.totalChars / r.total) < 0.01);

  // Empirical mix matches WrappedPricing.blendRatio
  const mix = a.empiricalMix;
  assert.ok(mix && mix.sampleTokens > 2e10);
  assert.ok(Math.abs(mix.input + mix.output + mix.cacheRead + mix.cacheWrite - 1) < 1e-9);
  assert.equal(mix.input, P.blendRatio.input);
  assert.equal(mix.cacheRead, P.blendRatio.cacheRead);
  assert.equal(mix.output, P.blendRatio.output);
  assert.equal(mix.cacheWrite, P.blendRatio.cacheWrite);

  // Multi-model totals & per-model LiteLLM valuation reconciliation
  assert.ok(Array.isArray(a.models) && a.models.length >= 30);
  const sumTokens = a.models.reduce((s, m) => s + m.tokens, 0);
  const sumSessions = a.models.reduce((s, m) => s + m.sessions, 0);
  assert.equal(sumTokens, a.tokens);
  assert.equal(sumSessions, a.withModel);

  let estActualTotal = 0;
  let estListTotal = 0;
  let storedActualTotal = 0;
  let storedListTotal = 0;
  for (const m of a.models) {
    assert.equal(m.count, m.sessions, `count should mirror sessions for ${m.name}`);
    storedActualTotal += m.costUsd;
    storedListTotal += m.listUsd;
    if (m.isOther) {
      assert.equal(m.costUsd, 0);
      continue;
    }
    const est = P.estimate({ model: m.name, tokens: m.tokens });
    assert.equal(est.matched, true, `example model ${m.name} must resolve in WrappedPricing`);
    assert.equal(est.family, m.family, `family mismatch for ${m.name}`);
    assert.equal(est.free, Boolean(m.free), `free flag mismatch for ${m.name}`);
    assert.equal(est.inputPerM, m.unitInPerM, `inputPerM mismatch for ${m.name}`);
    assert.equal(est.outputPerM, m.unitOutPerM, `outputPerM mismatch for ${m.name}`);
    assert.equal(est.cacheReadPerM, m.unitCachePerM, `cacheReadPerM mismatch for ${m.name}`);
    assert.ok(Math.abs(est.actualUsd - m.costUsd) <= 0.02, `costUsd mismatch for ${m.name}: ${est.actualUsd} vs ${m.costUsd}`);
    assert.ok(Math.abs(est.listUsd - m.listUsd) <= 0.02, `listUsd mismatch for ${m.name}: ${est.listUsd} vs ${m.listUsd}`);
    if (m.free) {
      assert.equal(m.costUsd, 0);
      if (est.inputPerM > 0 || est.outputPerM > 0) {
        assert.ok(m.listUsd > 0, `free promo model ${m.name} should preserve listUsd`);
      } else {
        assert.equal(m.listUsd, 0, `purely free $0 model ${m.name} should have listUsd 0`);
      }
    }
    estActualTotal += est.actualUsd;
    estListTotal += est.listUsd;
  }

  const spaceBunny = a.models.find(m => m.name === 'space-bunny');
  assert.ok(spaceBunny);
  assert.equal(spaceBunny.free, true);
  assert.equal(spaceBunny.costUsd, 0);
  assert.equal(spaceBunny.listUsd, 0);

  assert.equal(a.pricingSource, 'LiteLLM');
  assert.equal(a.totalCostUsd, 21573.68);
  assert.equal(a.totalListUsd, 21614.75);
  assert.equal(a.totalCostCny, 156409);
  assert.ok(Math.abs(storedActualTotal - a.totalCostUsd) <= 0.05, `stored cost sum ${storedActualTotal} vs ${a.totalCostUsd}`);
  assert.ok(Math.abs(estActualTotal - a.totalCostUsd) <= 0.05, `estimated cost sum ${estActualTotal} vs ${a.totalCostUsd}`);
  assert.ok(Math.abs(storedListTotal - a.totalListUsd) <= 0.05, `stored list sum ${storedListTotal} vs ${a.totalListUsd}`);
  assert.ok(Math.abs(estListTotal - a.totalListUsd) <= 0.05, `estimated list sum ${estListTotal} vs ${a.totalListUsd}`);
  assert.ok(a.totalListUsd > a.totalCostUsd);
  assert.ok(Math.abs(a.totalCostCny - Math.round(a.totalCostUsd * P.FX_CNY)) <= 2);

  // Strict privacy scan on published example.js
  const rawExample = readFileSync(new URL('../docs/example.js', import.meta.url), 'utf8');
  assert.doesNotMatch(rawExample, /\/Users\/|\/Volumes\/|\/home\/|\bsk-[a-z0-9]{10,}|\bghp_[a-z0-9]{10,}/i);
});

test('docs/example.js reconciles portfolio deliverables, flagship projects, and wordTraces attributions', () => {
  const r = globalThis.WrappedExample;
  const X = globalThis.WrappedXRay;
  const pf = r.portfolio;
  const wt = r.insights.wordTraces;

  assert.ok(pf && typeof pf === 'object');
  assert.equal(pf.publicProjects, true);
  assert.equal(pf.totalProjects, r.insights.projects);
  assert.ok(pf.deliverables.websites > 0);
  assert.ok(pf.deliverables.software > 0);
  assert.ok(pf.deliverables.agentTools > 0);
  assert.ok(pf.deliverables.mediaResearch > 0);

  // Reconcile 8 portfolio directions 1:1 against insights.radar
  const radarMap = new Map(r.insights.radar.map(d => [d.name, d.count]));
  assert.equal(pf.directions.length, radarMap.size);
  for (const dir of pf.directions) {
    assert.ok(radarMap.has(dir.name), `unknown portfolio direction ${dir.name}`);
    assert.equal(dir.inputs, radarMap.get(dir.name), `direction inputs mismatch for ${dir.name}`);
    assert.ok(dir.projects > 0 && dir.sessions > 0 && dir.sessions <= dir.inputs);
  }

  // Reconcile curated flagship projects
  const validCategories = new Set(['website', 'software', 'agent-tool', 'media-research']);
  const validTools = new Set(r.tools.map(t => t.name));
  const seenIds = new Set();
  const flagshipNames = new Set();
  assert.ok(Array.isArray(pf.projects) && pf.projects.length >= 10);
  let flagshipInputs = 0;
  let flagshipSessions = 0;
  for (const p of pf.projects) {
    assert.ok(p.id && !seenIds.has(p.id), `duplicate or missing project id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(p.name && p.summary && p.deliverableType);
    flagshipNames.add(p.name);
    assert.ok(validCategories.has(p.category), `invalid project category ${p.category}`);
    assert.ok(radarMap.has(p.direction), `invalid project direction ${p.direction}`);
    assert.ok(p.sessions > 0 && p.inputs > 0 && p.sessions <= p.inputs);
    flagshipInputs += p.inputs;
    flagshipSessions += p.sessions;
    assert.ok(Array.isArray(p.artifacts) && p.artifacts.length >= 1);
    assert.ok(Array.isArray(p.tools) && p.tools.length >= 1);
    let toolSum = 0;
    for (const t of p.tools) {
      assert.ok(validTools.has(t.name), `unknown tool ${t.name} on project ${p.name}`);
      assert.ok(t.count > 0);
      toolSum += t.count;
    }
    assert.ok(toolSum <= p.inputs, `tool counts exceed inputs on ${p.name}`);
    assert.ok(Array.isArray(p.models));
    for (const m of p.models) {
      assert.ok(m.name && m.count > 0 && m.count <= p.inputs);
    }
    if (p.url !== null) {
      assert.equal(typeof p.url, 'string');
      assert.match(p.url, /^https:\/\/[^\s"'<>`\\]+$/);
      assert.ok(X.safeHttps(p.url), `project url failed safeHttps: ${p.url}`);
    }
  }
  assert.ok(flagshipInputs <= r.total);
  assert.ok(flagshipSessions <= r.sessions);

  // Reconcile wordTraces: signature + all 6 top phrases + top 30 wordCloud keywords
  assert.ok(wt && typeof wt === 'object');
  const sig = r.signature;
  assert.ok(wt[sig.phrase], 'signature phrase must exist in wordTraces');
  assert.equal(wt[sig.phrase].count, sig.count);
  assert.equal(wt[sig.phrase].sessions, sig.sessions);

  assert.equal(r.insights.phrases.length, 6);
  for (const p of r.insights.phrases) {
    assert.ok(wt[p.name], `phrase ${p.name} missing from wordTraces`);
    assert.equal(wt[p.name].count, p.count, `phrase count mismatch for ${p.name}`);
  }
  for (const w of r.insights.wordCloud.slice(0, 30)) {
    assert.ok(wt[w.name], `top keyword ${w.name} missing from wordTraces`);
    assert.equal(wt[w.name].count, w.count, `keyword count mismatch for ${w.name}`);
  }

  const validIntents = new Set(r.insights.intents.map(i => i.name));
  const allowedTraceProjects = new Set([...flagshipNames, '其他工程']);
  for (const [word, t] of Object.entries(wt)) {
    assert.ok(t.count > 0 && t.sessions > 0 && t.sessions <= t.count, `invalid counts on trace ${word}`);
    assert.ok(t.followPct >= 0 && t.followPct <= 100);
    assert.ok(t.nightPct >= 0 && t.nightPct <= 100);
    assert.ok(t.modelMatchedSessions >= 0 && t.modelMatchedSessions <= t.sessions);
    assert.ok(t.topIntent === null || validIntents.has(t.topIntent), `invalid topIntent ${t.topIntent} on ${word}`);

    assert.ok(Array.isArray(t.tools) && t.tools.length >= 1 && t.tools.length <= 5);
    let tSum = 0;
    for (const item of t.tools) {
      assert.ok(validTools.has(item.name), `invalid trace tool ${item.name} on ${word}`);
      assert.ok(item.count > 0);
      tSum += item.count;
    }
    assert.ok(tSum <= t.count, `trace tool sum exceeds count on ${word}`);

    assert.ok(Array.isArray(t.models) && t.models.length >= 1 && t.models.length <= 5);
    for (const item of t.models) {
      assert.ok(item.name && item.count > 0 && item.count <= t.count);
    }

    assert.ok(Array.isArray(t.projects) && t.projects.length >= 1 && t.projects.length <= 5);
    let pSum = 0;
    for (const item of t.projects) {
      assert.ok(allowedTraceProjects.has(item.name), `unrecognized trace project ${item.name} on ${word}`);
      assert.ok(item.direction && item.count > 0);
      pSum += item.count;
    }
    assert.ok(pSum <= t.count, `trace project sum exceeds count on ${word}`);

    assert.ok(Array.isArray(t.domains) && t.domains.length >= 1 && t.domains.length <= 4);
    for (const item of t.domains) {
      assert.ok(radarMap.has(item.name), `invalid trace domain ${item.name} on ${word}`);
      assert.ok(item.count > 0 && item.count <= t.count);
    }
  }

  // Zero private paths or local IPs anywhere in portfolio / wordTraces
  const combined = JSON.stringify({ portfolio: pf, wordTraces: wt });
  assert.doesNotMatch(combined, /\/Users\/|\/Volumes\/|\/home\/|192\.168\.|127\.0\.0\.1|\bsk-[a-z0-9]{10,}/i);
});

test('MP4 rejects missing or reordered video and missing audio', () => {
  const make=(sound=false)=>WrappedMP4.create(720,1280,30,1,sound);
  const output=(mux,ts=0)=>mux.video({timestamp:ts,byteLength:1,copyTo:d=>{d[0]=1;},type:'key'},
    {decoderConfig:{description:new Uint8Array([1,2,3])}});
  assert.throws(()=>make().finish(),/video frames/);
  const reordered=make();
  output(reordered,1000);
  assert.throws(()=>reordered.finish(),/video frames/);
  const noAudio=make(true);
  output(noAudio);
  assert.throws(()=>noAudio.finish(),/AAC/);
  const silent=make();
  output(silent);
  assert.equal(silent.finish().type,'video/mp4');
});

test('WrappedStory renders Prompt Cache Hit Rate, per-model hit rates, savings, and honors pricingHidden', () => {
  const storyCode = readFileSync(new URL('../docs/story.js', import.meta.url), 'utf8');
  assert.doesNotMatch(storyCode, /\.innerHTML\s*=/);

  function makeNode(tag = 'div') {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const matchSelector = (n, sel) => {
      if (!n || !n.tagName) return false;
      if (sel === '[data-cost-mode]') return n.dataset && 'costMode' in n.dataset;
      if (sel === '[data-mix-kind]') return n.dataset && 'mixKind' in n.dataset;
      if (sel === '.model-board-head > span') return false;
      if (sel.startsWith('.')) return n.classList.contains(sel.slice(1));
      return false;
    };
    const walk = (root, sel, out = []) => {
      for (const ch of root.children || []) {
        if (matchSelector(ch, sel)) out.push(ch);
        walk(ch, sel, out);
      }
      return out;
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      dataset: {},
      style: { setProperty() {} },
      children: [],
      childNodes: [],
      _text: '',
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c); },
      classList: {
        add(...cs) { cs.forEach(c => classes.add(c)); },
        remove(...cs) { cs.forEach(c => classes.delete(c)); },
        toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
      get textContent() {
        return this.childNodes.length ? this.childNodes.map(c => c.textContent).join('') : this._text;
      },
      set textContent(v) {
        this._text = String(v ?? '');
        this.childNodes = [];
        this.children = [];
      },
      append(...items) {
        for (const item of items) {
          this.childNodes.push(item);
          if (item && item.tagName) this.children.push(item);
        }
      },
      replaceChildren(...items) {
        this._text = '';
        this.childNodes = [];
        this.children = [];
        this.append(...items);
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') this.className = v;
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          this.dataset[camel] = String(v);
        }
      },
      getAttribute(k) { return attrs.get(k); },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      toggleAttribute(k, force) {
        const on = force === undefined ? !attrs.has(k) : Boolean(force);
        if (on) attrs.set(k, '');
        else attrs.delete(k);
        return on;
      },
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      dispatch(type, event = {}) {
        for (const fn of listeners.get(type) || []) fn(event);
      },
      click() { this.dispatch('click', { target: this, preventDefault() {} }); },
      querySelectorAll(sel) { return walk(this, sel, []); },
      focus() {}
    };
    return node;
  }

  const ids = [
    'model-story', 'model-label', 'model-hero', 'model-copy', 'model-basis',
    'model-valuation', 'model-val-eyebrow', 'model-val-usd', 'model-val-cny', 'model-val-note',
    'token-mix', 'cache-band', 'cache-hit-eyebrow', 'cache-hit-val', 'cache-tier', 'cache-tier-label',
    'cache-formula', 'cache-matrix-wrap', 'cache-matrix-stat', 'cache-matrix',
    'cache-savings', 'cache-sav-eyebrow', 'cache-sav-val', 'cache-sav-sub',
    'cost-compare-toggle', 'cache-waterfall',
    'token-mix-total', 'token-mix-bar', 'token-mix-legend',
    'model-board-wrap', 'model-controls', 'model-sort-group', 'model-family-group', 'model-filter-status',
    'model-col-cost-head', 'model-board', 'all-models', 'model-method', 'model-method-body',
    'volume-strip', 'vol-sessions', 'vol-sessions-val', 'vol-sessions-sub',
    'vol-chars', 'vol-chars-val', 'vol-chars-sub', 'vol-tokens', 'vol-tokens-val', 'vol-tokens-sub',
    'vol-cost', 'vol-cost-val', 'vol-cost-sub',
    'words-title', 'signature', 'voice-count', 'voice-nudge', 'voice-chart', 'voice-caption',
    'follow-insight', 'depth-insight', 'archive-note', 'persona-studio', 'advice-list',
    'notes-title', 'reading-notes', 'observations', 'report-owner', 'overview-lede', 'report-mode-note',
    'month-title', 'month-narrative', 'rhythm-title', 'collab-title'
  ];
  const byId = new Map(ids.map(id => { const n = makeNode(); n.id = id; return [id, n]; }));
  const btnActual = makeNode('button');
  btnActual.dataset.costMode = 'actual';
  btnActual.setAttribute('aria-pressed', 'true');
  const btnNoCache = makeNode('button');
  btnNoCache.dataset.costMode = 'nocache';
  btnNoCache.setAttribute('aria-pressed', 'false');
  byId.get('cost-compare-toggle').append(btnActual, btnNoCache);
  byId.get('cache-waterfall').setAttribute('hidden', '');

  const document = {
    body: makeNode('body'),
    getElementById: id => byId.get(id) || null,
    querySelectorAll: sel => sel === '[data-cost-mode]' ? [btnActual, btnNoCache] : [],
    createElement: tag => makeNode(tag),
    createElementNS: (_, tag) => makeNode(tag),
    createTextNode: text => ({ textContent: String(text ?? '') })
  };
  const sandbox = {
    document,
    WrappedPricing: globalThis.WrappedPricing,
    WrappedPersona: globalThis.WrappedPersona,
    WrappedChapters: { tips: () => [] },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  runInNewContext(storyCode, sandbox);
  const Story = sandbox.WrappedStory;
  assert.ok(Story && typeof Story.draw === 'function' && typeof Story.summarizeModels === 'function');

  // 1. Harzva public empirical archive sample -> 98.1% empirical cache hit rate + large dollar savings
  const exSummary = Story.summarizeModels(globalThis.WrappedExample);
  assert.equal(exSummary.cacheHitMode, 'empirical');
  assert.ok(Math.abs(exSummary.cacheHitRate - 0.9778 / (0.9778 + 0.0187)) < 1e-6);
  assert.ok(exSummary.totalCacheSavedUsd > 100000);
  Story.draw(globalThis.WrappedExample);
  assert.equal(byId.get('cache-band').hidden, false);
  assert.equal(byId.get('cache-band').dataset.tier, 'high');
  assert.equal(byId.get('cache-hit-val').textContent, '98.1%');
  assert.equal(byId.get('cache-tier-label').textContent, '极高复用');
  assert.match(byId.get('cache-formula').textContent, /样本实测缓存命中率/);
  assert.equal(byId.get('cache-savings').hidden, false);
  assert.match(byId.get('cache-sav-val').textContent, /^\$[\d,]+$/);

  // Wave 5: 100-cell Cache Matrix, Cost Compression Waterfall, What-If toggle, Sort/Filter & Anatomy Drawer
  const matrixCells = byId.get('cache-matrix').children;
  assert.equal(matrixCells.length, 100);
  assert.equal(matrixCells.filter(c => c.classList.contains('is-cache-read')).length, 98);
  assert.equal(matrixCells.filter(c => c.classList.contains('is-input')).length, 2);
  assert.equal(byId.get('cache-waterfall').hidden, false);
  assert.equal(byId.get('cache-waterfall').hasAttribute('hidden'), false);
  assert.equal(byId.get('cache-waterfall').getAttribute('viewBox'), '0 0 420 74');
  assert.match(byId.get('cache-waterfall').textContent, /\$188,754/);
  assert.match(byId.get('cache-waterfall').textContent, /\$21,574/);
  assert.match(byId.get('cache-waterfall').textContent, /-\$167,180/);
  assert.equal(byId.get('cost-compare-toggle').hidden, false);
  assert.equal(byId.get('model-val-usd').textContent, '$21,574');

  // Legend hover/click sets and cleanly unpins data-mix-focus on #token-mix
  const firstLegend = byId.get('token-mix-legend').children[0];
  assert.ok(firstLegend && firstLegend.dataset.mixKind === 'cache-read');
  firstLegend.dispatch('mouseenter');
  assert.equal(byId.get('token-mix').dataset.mixFocus, 'cache-read');
  firstLegend.dispatch('mouseleave');
  assert.equal(byId.get('token-mix').dataset.mixFocus, undefined);
  firstLegend.click();
  assert.equal(firstLegend.getAttribute('aria-pressed'), 'true');
  assert.equal(byId.get('token-mix').dataset.mixFocus, 'cache-read');
  firstLegend.click();
  assert.equal(firstLegend.getAttribute('aria-pressed'), 'false');
  assert.equal(byId.get('token-mix').dataset.mixFocus, undefined);

  // What-If toggle: actual ($21,574) <-> nocache ($188,754, 8.7x)
  btnNoCache.click();
  assert.equal(btnNoCache.getAttribute('aria-pressed'), 'true');
  assert.equal(btnActual.getAttribute('aria-pressed'), 'false');
  assert.equal(byId.get('model-val-usd').textContent, '$188,754');
  assert.match(byId.get('model-val-note').textContent, /成本放大 8\.7×/);
  assert.match(byId.get('model-board').children[0].children[0].textContent, /\$41,303/);
  btnActual.click();
  assert.equal(byId.get('model-val-usd').textContent, '$21,574');
  assert.match(byId.get('model-board').children[0].children[0].textContent, /\$3,466/);

  // Interactive sort controls
  const sortBtns = byId.get('model-sort-group').children;
  assert.deepEqual(sortBtns.map(b => b.dataset.modelSort), ['tokens', 'cost', 'saved', 'sessions']);
  sortBtns.find(b => b.dataset.modelSort === 'cost').click();
  assert.equal(byId.get('model-board').children[0].dataset.model, 'gpt-6-astra');
  sortBtns.find(b => b.dataset.modelSort === 'saved').click();
  assert.equal(byId.get('model-board').children[0].dataset.model, 'gpt-6-astra');
  sortBtns.find(b => b.dataset.modelSort === 'sessions').click();
  assert.equal(byId.get('model-board').children[0].dataset.model, 'hy4-flash-free');
  sortBtns.find(b => b.dataset.modelSort === 'tokens').click();
  assert.equal(byId.get('model-board').children[0].dataset.model, 'gpt-6.2-sol');

  // Interactive family filter controls
  const famBtns = byId.get('model-family-group').children;
  famBtns.find(b => b.dataset.modelFamily === 'GPT').click();
  assert.equal(byId.get('model-board').children.length, 12);
  assert.equal(byId.get('model-filter-status').textContent, '当前显示 12 / 33 款模型');
  famBtns.find(b => b.dataset.modelFamily === 'DeepSeek').click();
  assert.equal(byId.get('model-board').children.length, 3);
  assert.equal(byId.get('model-filter-status').textContent, '当前显示 3 / 33 款模型');
  famBtns.find(b => b.dataset.modelFamily === '__free__').click();
  assert.equal(byId.get('model-board').children.length, 3);
  famBtns.find(b => b.dataset.modelFamily === 'all').click();
  assert.equal(byId.get('model-board').children.length, 8);

  // Inline Model Anatomy Drawer expand / single-open / collapse / Esc
  const rowWrap0 = byId.get('model-board').children[0];
  const rowWrap1 = byId.get('model-board').children[1];
  assert.equal(rowWrap0.children[1].hidden, true);
  rowWrap0.children[0].click();
  assert.equal(rowWrap0.children[0].getAttribute('aria-expanded'), 'true');
  assert.equal(rowWrap0.children[1].hidden, false);
  assert.match(rowWrap0.children[1].textContent, /单价阶梯标尺/);
  assert.match(rowWrap0.children[1].textContent, /无缓存全价/);
  rowWrap1.children[0].click();
  assert.equal(rowWrap0.children[1].hidden, true);
  assert.equal(rowWrap1.children[1].hidden, false);
  byId.get('model-board').dispatch('keydown', { key: 'Escape' });
  assert.equal(rowWrap1.children[1].hidden, true);

  // 2. Exact split local report with high & low hit-rate models + free model
  const exactReport = {
    ...globalThis.WrappedExample,
    archive: undefined,
    insights: {
      ...globalThis.WrappedExample.insights,
      models: [
        { name: 'gpt-5.4', count: 10, tokens: 1_020_000, inputTokens: 20_000, cacheReadTokens: 980_000, cacheWriteTokens: 0, outputTokens: 20_000 },
        { name: 'claude-sonnet-4-5', count: 5, tokens: 530_000, inputTokens: 180_000, cacheReadTokens: 300_000, cacheWriteTokens: 20_000, outputTokens: 30_000 },
        { name: 'hy4-flash-free', count: 4, tokens: 400_000, inputTokens: 40_000, cacheReadTokens: 360_000, cacheWriteTokens: 0, outputTokens: 0, free: true }
      ],
      tokenBreakdown: { input: 240_000, cacheRead: 1_640_000, cacheWrite: 20_000, output: 50_000 },
      modelSessions: 19,
      tokenSessions: 19,
      tokens: 1_950_000,
      peakTokens: 500_000
    }
  };
  Story.draw(exactReport);
  assert.equal(byId.get('cache-band').hidden, false);
  assert.equal(byId.get('cache-hit-val').textContent, '86.3%');
  assert.equal(byId.get('cache-band').dataset.tier, 'high');
  assert.match(byId.get('cache-formula').textContent, /实测缓存命中率/);
  assert.doesNotMatch(byId.get('cache-formula').textContent, /样本实测/);
  assert.equal(byId.get('cache-savings').hidden, false);
  const boardText = byId.get('model-board').textContent;
  assert.match(boardText, /缓存命中 98\.0%/);
  assert.match(boardText, /缓存命中 60\.0%/);
  assert.match(boardText, /缓存省 \$/);
  // Exact split report exposes 'cache' sort and splits cache-write cells in 100-cell matrix
  const exactSorts = byId.get('model-sort-group').children;
  assert.ok(exactSorts.some(b => b.dataset.modelSort === 'cache'));
  exactSorts.find(b => b.dataset.modelSort === 'cache').click();
  assert.equal(byId.get('model-board').children[0].dataset.model, 'gpt-5.4');
  const exactCells = byId.get('cache-matrix').children;
  assert.equal(exactCells.length, 100);
  assert.ok(exactCells.some(c => c.classList.contains('is-cache-write')));

  // 3. pricingHidden (e.g. #share-pricing unchecked) hides dollar savings, waterfall, what-if & cost sorts cleanly while keeping cache hit rate + matrix visible
  Story.draw({ ...exactReport, pricingHidden: true });
  assert.equal(byId.get('cache-band').hidden, false);
  assert.equal(byId.get('cache-hit-val').textContent, '86.3%');
  assert.equal(byId.get('cache-matrix').children.length, 100);
  assert.equal(byId.get('cache-savings').hidden, true);
  assert.equal(byId.get('cache-waterfall').hidden, true);
  assert.equal(byId.get('cache-waterfall').hasAttribute('hidden'), true);
  assert.equal(byId.get('cache-waterfall').children.length, 0);
  assert.equal(byId.get('cost-compare-toggle').hidden, true);
  assert.deepEqual(byId.get('model-sort-group').children.map(b => b.dataset.modelSort), ['tokens', 'sessions', 'cache']);
  assert.equal(byId.get('cache-band').classList.contains('is-savings-hidden'), true);
  assert.doesNotMatch(byId.get('cache-sav-val').textContent, /\$/);
  assert.match(byId.get('model-board').textContent, /缓存命中 98\.0%/);
  assert.doesNotMatch(byId.get('model-board').textContent, /\$/);

  // 4. Unsplit report with no empiricalMix hides cache band gracefully (zero fake numbers)
  const unsplitReport = {
    ...globalThis.WrappedExample,
    archive: undefined,
    insights: {
      ...globalThis.WrappedExample.insights,
      models: [{ name: 'gpt-5.4', count: 5, tokens: 500_000 }],
      tokenBreakdown: null,
      modelSessions: 5,
      tokenSessions: 5,
      tokens: 500_000,
      peakTokens: 200_000
    }
  };
  const unsplitSummary = Story.summarizeModels(unsplitReport);
  assert.equal(unsplitSummary.cacheHitRate, null);
  assert.equal(unsplitSummary.cacheHitMode, null);
  Story.draw(unsplitReport);
  assert.equal(byId.get('token-mix').hidden, true);
  assert.equal(byId.get('cache-band').hidden, true);
  assert.equal(byId.get('cache-waterfall').hidden, true);
  assert.equal(byId.get('cost-compare-toggle').hidden, true);
  assert.equal(byId.get('model-controls').hidden, true);
});
