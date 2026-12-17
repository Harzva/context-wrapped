import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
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
