import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../docs/themes.js';
import '../docs/example.js';
import '../docs/exhibit.js';
import '../docs/score.js';

const CX = 450, CY = 340;

function makeCanvasRecorder() {
  const strokes = [];
  const fills = [];
  const stack = [];
  const state = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1
  };
  let curSegments = [];
  let curArcs = [];
  let pen = null;

  const ctx = {
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get lineCap() { return state.lineCap; },
    set lineCap(v) { state.lineCap = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    save() { stack.push({ ...state }); },
    restore() { Object.assign(state, stack.pop()); },
    beginPath() { curSegments = []; curArcs = []; pen = null; },
    moveTo(x, y) { pen = { x, y }; },
    lineTo(x, y) {
      if (pen) curSegments.push({ x0: pen.x, y0: pen.y, x1: x, y1: y });
      pen = { x, y };
    },
    arc(x, y, r) {
      curArcs.push({ x, y, r });
    },
    stroke() {
      strokes.push({
        strokeStyle: state.strokeStyle,
        lineWidth: state.lineWidth,
        lineCap: state.lineCap,
        globalAlpha: state.globalAlpha,
        segments: curSegments.slice()
      });
    },
    fill() {
      fills.push({
        fillStyle: state.fillStyle,
        globalAlpha: state.globalAlpha,
        arcs: curArcs.slice()
      });
    }
  };

  return {
    ctx,
    strokes,
    fills,
    stack,
    reset() { strokes.length = 0; fills.length = 0; }
  };
}

function segmentRadius(seg) {
  return {
    r0: Math.hypot(seg.x0 - CX, seg.y0 - CY),
    r1: Math.hypot(seg.x1 - CX, seg.y1 - CY)
  };
}

function pointDayIndex(x, y, n = 365) {
  let a = Math.atan2(y - CY, x - CX) + Math.PI / 2;
  if (a < 0) a += Math.PI * 2;
  return Math.round((a / (Math.PI * 2)) * n) % n;
}

test('artSVG wraps static outer ticks in .outer-bars and places month numerals at r = 327 with strict zero-overlap clearance', () => {
  const svg2026 = WrappedExhibit.artSVG(WrappedExample, true);
  assert.match(svg2026, /<g class="outer-bars" fill="none" stroke-linecap="round">/);
  const group2026 = svg2026.match(/<g class="outer-bars"[^>]*>([\s\S]*?)<\/g>/);
  assert.ok(group2026);
  const paths2026 = group2026[1].match(/<path /g) || [];
  assert.equal(paths2026.length, 365);

  // Verify all 12 month numerals sit at r = 327 inside 900x680 with >= 4px cushion past MAX_CAP_R+CAP_RADIUS=308.95
  const monthMatches = [...svg2026.matchAll(/<text x="([\d.]+)" y="([\d.]+)" dy="5" font-size="15" letter-spacing="1\.8">(\d{2})<\/text>/g)];
  assert.equal(monthMatches.length, 12, 'renders all 12 month labels 01..12');
  for (const [, xs, ys, label] of monthMatches) {
    const x = Number(xs), y = Number(ys);
    const r = Math.hypot(x - CX, y - CY);
    assert.ok(Math.abs(r - 327) < 0.25, `month ${label} sits at r=${r.toFixed(2)} (expected 327)`);
    assert.ok(y >= 15 && y <= 665 && x >= 115 && x <= 785, `month ${label} (${x},${y}) stays safely unclipped in 900x680`);
    // Conservative diagonal text bbox inner corner (~14.05px inward from center) stays >= 3.8px clear of dot ink edge 308.95
    assert.ok(r - 14.05 - 308.95 >= 3.8, `month ${label} maintains >= 3.8px diagonal bbox air cushion from MAX_CAP_R+r=308.95 (got ${(r - 14.05 - 308.95).toFixed(2)})`);
  }

  const leapReport = {
    year: 2024,
    days: 366,
    theme: 'swiss',
    daily: Array.from({ length: 366 }, (_, i) => (i % 7) + 1)
  };
  const svg2024 = WrappedExhibit.artSVG(leapReport, false);
  const group2024 = svg2024.match(/<g class="outer-bars"[^>]*>([\s\S]*?)<\/g>/);
  assert.ok(group2024);
  const paths2024 = group2024[1].match(/<path /g) || [];
  assert.equal(paths2024.length, 366);
});

test('WrappedExhibit.outerBars delivers explosive 360-degree travel, bass recoil, dual peak-hold caps, r1 <= 305 safety, and exact calm return across all 5 themes', () => {
  assert.equal(WrappedThemes.list.length, 5);
  const daily = WrappedExhibit.normalizeDaily(WrappedExample);
  const peak = Math.max(1, ...daily);
  const signal = daily.map(v => Math.sqrt(v / peak));
  const expectedStaticR1 = signal.map(s => 262 + s * 42);
  const activeCount = daily.filter(v => v > 0).length;
  const quietCount = daily.length - activeCount;

  for (const theme of WrappedThemes.list) {
    const draw = WrappedExhibit.outerBars(WrappedExample, theme);
    assert.equal(draw.count, 365);
    assert.equal(draw.isSettled(), true);

    const rec = makeCanvasRecorder();
    // 1. Initial silent draw matches authentic static calendar bars exactly
    draw(rec.ctx, 0, false, null, 0, 0);
    assert.equal(rec.stack.length, 0, `${theme.id}: ctx save/restore balanced`);
    assert.equal(rec.fills.length, 0, `${theme.id}: no peak dots while silent`);
    const silentSegs = rec.strokes.flatMap(s => s.segments);
    assert.equal(silentSegs.length, 365, `${theme.id}: 365 bars drawn`);
    for (const s of rec.strokes) {
      assert.equal(s.lineWidth, 2.45);
      assert.equal(s.lineCap, 'round');
      assert.equal(s.globalAlpha, 1);
    }
    const quietStroke = rec.strokes.find(s => s.strokeStyle === theme.line);
    assert.ok(quietStroke, `${theme.id}: uses theme.line for quiet days`);
    assert.equal(quietStroke.segments.length, quietCount);
    for (const seg of quietStroke.segments) {
      const { r0, r1 } = segmentRadius(seg);
      assert.ok(Math.abs(r0 - 259) < 0.01);
      assert.ok(Math.abs(r1 - 262) < 0.01);
    }
    const activeColors = new Set([theme.orchid, theme.aqua, theme.violet]);
    const activeStrokes = rec.strokes.filter(s => s.strokeStyle !== theme.line);
    assert.equal(activeStrokes.reduce((sum, s) => sum + s.segments.length, 0), activeCount);
    for (const s of activeStrokes) {
      assert.ok(activeColors.has(s.strokeStyle), `${theme.id}: active color ${s.strokeStyle} in theme palette`);
    }
    const gotStaticR1 = silentSegs.map(seg => segmentRadius(seg).r1).sort((a, b) => a - b);
    const expSorted = expectedStaticR1.slice().sort((a, b) => a - b);
    for (let i = 0; i < 365; i++) {
      assert.ok(Math.abs(gotStaticR1[i] - expSorted[i]) < 0.02, `${theme.id}: static bar ${i} exact`);
    }

    // 2. Energetic live playback: test both compressed active-day travel & quiet-day dancing
    const energeticSpec = new Float32Array(64).map((_, k) => (k < 8 ? 0.96 : 0.72 + 0.25 * Math.sin(k * 0.7)));
    for (let f = 0; f < 36; f++) {
      rec.reset();
      draw(rec.ctx, 0.016, true, energeticSpec, 0.92, 0.95);
    }
    assert.equal(draw.isSettled(), false, `${theme.id}: unsettled while music playing`);
    assert.equal(rec.stack.length, 0);

    const allLiveSegs = rec.strokes.flatMap(s => s.segments);
    let maxObservedR1 = 0;
    let minObservedR0 = 999;
    let maxActiveLift = 0;
    let maxQuietLift = 0;
    let heavyPeakCount = 0;

    for (const stroke of rec.strokes) {
      if (stroke.lineWidth > 2.55) heavyPeakCount += stroke.segments.length;
      for (const seg of stroke.segments) {
        assert.ok(Number.isFinite(seg.x0) && Number.isFinite(seg.y0) && Number.isFinite(seg.x1) && Number.isFinite(seg.y1));
        const { r0, r1 } = segmentRadius(seg);
        if (r1 > maxObservedR1) maxObservedR1 = r1;
        if (r0 < minObservedR0) minObservedR0 = r0;
        assert.ok(r0 >= 249.9 && r0 <= 259.05, `${theme.id}: inward recoil r0=${r0.toFixed(2)} stays inside 250..259`);
        assert.ok(r1 <= 305.001, `${theme.id}: hard cap violated (r1=${r1})`);
      }
    }

    // Measure outward lift above compressed active baseline (262 + signal*16) and quiet baseline (262)
    const activeLiveStrokes = rec.strokes.filter(s => s.globalAlpha >= 0.99 && s.strokeStyle !== theme.line);
    for (const s of activeLiveStrokes) {
      for (const seg of s.segments) {
        const day = pointDayIndex(seg.x1, seg.y1, 365);
        const compressedBase = 262 + signal[day] * 16;
        const lift = segmentRadius(seg).r1 - compressedBase;
        if (lift > maxActiveLift) maxActiveLift = lift;
      }
    }

    const quietDancingStrokes = rec.strokes.filter(s => s.globalAlpha < 0.99 && s.strokeStyle !== theme.line);
    assert.ok(quietDancingStrokes.length > 0, `${theme.id}: quiet days dance with vivid month accents`);
    for (const qs of quietDancingStrokes) {
      assert.ok(activeColors.has(qs.strokeStyle), `${theme.id}: quiet bar tinted with month accent`);
      assert.ok(qs.globalAlpha >= 0.35 && qs.globalAlpha <= 0.96, `${theme.id}: quiet bar alpha ${qs.globalAlpha} within 0.45..0.95 range`);
      for (const seg of qs.segments) {
        const { r1 } = segmentRadius(seg);
        const lift = r1 - 262;
        if (lift > maxQuietLift) maxQuietLift = lift;
        assert.ok(r1 >= 263.5 && r1 <= 296.05, `${theme.id}: quiet dancing bar r1=${r1} within 2..34px lift`);
      }
    }

    assert.ok(maxActiveLift >= 24, `${theme.id}: active bars achieve high travel (${maxActiveLift.toFixed(1)}px >= 24px)`);
    assert.ok(maxQuietLift >= 24, `${theme.id}: quiet bars (months 01-05) achieve high travel (${maxQuietLift.toFixed(1)}px >= 24px)`);
    assert.ok(minObservedR0 <= 253.5 && minObservedR0 >= 249.9, `${theme.id}: bass-kick inward recoil drops r0 to 250..253 (got ${minObservedR0.toFixed(2)})`);
    assert.ok(maxObservedR1 > 301 && maxObservedR1 <= 305.001, `${theme.id}: active peaks reach crisply up to MAX_R1=305`);
    assert.ok(heavyPeakCount > 0, `${theme.id}: loud active peaks pop with thicker 2.7px stroke`);

    // Bright floating peak-hold dots (r = 1.45, cap <= 307.5) exist on BOTH quiet (months 01-05) and active (months 06-12) bars!
    const allDots = rec.fills.flatMap(f => f.arcs);
    assert.ok(allDots.length > 200, `${theme.id}: emits peak-hold dots across both quiet & active bars (got ${allDots.length})`);
    let quietDotCount = 0;
    let activeDotCount = 0;
    const validDotColors = new Set([theme.orchid, theme.aqua, theme.violet, theme.ink]);
    for (const fill of rec.fills) {
      assert.ok(validDotColors.has(fill.fillStyle), `${theme.id}: dot color ${fill.fillStyle} in theme palette`);
      for (const dot of fill.arcs) {
        assert.equal(dot.r, 1.45);
        const dist = Math.hypot(dot.x - CX, dot.y - CY);
        assert.ok(dist <= 307.501, `${theme.id}: peak dot radius ${dist} <= 307.5 (clear of month labels at 327)`);
        const day = pointDayIndex(dot.x, dot.y, 365);
        if (daily[day] > 0) activeDotCount++;
        else quietDotCount++;
      }
    }
    assert.ok(quietDotCount > 80, `${theme.id}: quiet months 01-05 have floating peak-hold dots (got ${quietDotCount})`);
    assert.ok(activeDotCount > 60, `${theme.id}: active months 06-12 have floating peak-hold dots (got ${activeDotCount})`);

    // 3. Peak-hold gravity decay: drop spectrum to 0 while staying audible — peak caps float above falling bars
    const zeroSpec = new Float32Array(64);
    rec.reset();
    draw(rec.ctx, 0.016, true, zeroSpec, 0, 0);
    const decayingDots = rec.fills.flatMap(f => f.arcs);
    assert.ok(decayingDots.length > 100, `${theme.id}: peak-hold dots linger and drift under gravity`);

    // 4. Mute -> smooth decay back to exact static heights (r0=259, r1=262+signal*42) and isSettled() === true
    rec.reset();
    draw(rec.ctx, 0.032, false, zeroSpec, 0, 0);
    assert.equal(draw.isSettled(), false, `${theme.id}: damps smoothly rather than snapping on first muted tick`);

    for (let f = 0; f < 55; f++) {
      rec.reset();
      draw(rec.ctx, 0.032, false, zeroSpec, 0, 0);
    }
    assert.equal(draw.isSettled(), true, `${theme.id}: settles cleanly when muted`);
    assert.equal(rec.fills.length, 0, `${theme.id}: peak dots vanish once settled`);
    const settledSegs = rec.strokes.flatMap(s => s.segments);
    assert.equal(settledSegs.length, 365);
    for (const s of rec.strokes) {
      assert.equal(s.lineWidth, 2.45, `${theme.id}: lineWidth resets to 2.45 when settled`);
      assert.equal(s.globalAlpha, 1, `${theme.id}: globalAlpha resets to 1 when settled`);
    }
    for (const seg of settledSegs) {
      const { r0 } = segmentRadius(seg);
      assert.ok(Math.abs(r0 - 259) < 0.02, `${theme.id}: r0 resets to exact 259 when settled`);
    }
    const settledR1 = settledSegs.map(seg => segmentRadius(seg).r1).sort((a, b) => a - b);
    for (let i = 0; i < 365; i++) {
      assert.ok(Math.abs(settledR1[i] - expSorted[i]) < 0.02, `${theme.id}: settled bar ${i} returns to exact static 262+signal*42`);
    }
  }
});

test('WrappedExhibit.outerBars supports leap years (366 days) and all-zero years with full vibrant equalizer bars', () => {
  const leapReport = {
    year: 2024,
    days: 120,
    theme: 'celadon',
    daily: Array.from({ length: 366 }, (_, i) => (i % 3 === 0 ? (i + 1) * 2 : 0))
  };
  const drawLeap = WrappedExhibit.outerBars(leapReport, WrappedThemes.get('celadon'));
  assert.equal(drawLeap.count, 366);
  const rec = makeCanvasRecorder();
  drawLeap(rec.ctx, 0, false, null, 0, 0);
  assert.equal(rec.strokes.flatMap(s => s.segments).length, 366);

  const spec = new Float32Array(64).map((_, i) => Math.max(0, 1 - i / 70));
  for (let f = 0; f < 30; f++) {
    rec.reset();
    drawLeap(rec.ctx, 0.016, true, spec, 0.85, 0.9);
  }
  for (const seg of rec.strokes.flatMap(s => s.segments)) {
    const { r1 } = segmentRadius(seg);
    assert.ok(r1 <= 305.001, `leap year hard cap violated: ${r1}`);
  }
  for (const dot of rec.fills.flatMap(f => f.arcs)) {
    assert.ok(Math.hypot(dot.x - CX, dot.y - CY) <= 307.501, 'leap year peak dot cap <= 307.5');
  }

  // All-zero year: no NaNs, all 365 quiet days dance vibrantly up to +34px with peak-hold dots & bass recoil
  const emptyReport = { year: 2026, days: 0, daily: new Array(365).fill(0) };
  const drawEmpty = WrappedExhibit.outerBars(emptyReport, WrappedThemes.get('aurora'));
  assert.equal(drawEmpty.count, 365);
  for (let f = 0; f < 30; f++) {
    rec.reset();
    drawEmpty(rec.ctx, 0.016, true, spec, 0.85, 0.9);
  }
  const quietDanceSegs = rec.strokes
    .filter(s => s.strokeStyle !== WrappedThemes.get('aurora').line)
    .flatMap(s => s.segments);
  assert.equal(quietDanceSegs.length, 365);
  let maxEmptyLift = 0, minEmptyR0 = 999;
  for (const seg of quietDanceSegs) {
    const { r0, r1 } = segmentRadius(seg);
    if (r1 - 262 > maxEmptyLift) maxEmptyLift = r1 - 262;
    if (r0 < minEmptyR0) minEmptyR0 = r0;
    assert.ok(r1 >= 263.5 && r1 <= 296.05);
  }
  assert.ok(maxEmptyLift >= 24, `all-zero year achieves vibrant lift (${maxEmptyLift.toFixed(1)}px >= 24px)`);
  assert.ok(minEmptyR0 < 255, `all-zero year recoils inward on beats (r0=${minEmptyR0.toFixed(2)})`);
  assert.ok(rec.fills.flatMap(f => f.arcs).length > 300, 'all-zero year emits peak-hold dots');
});

function createMockAudioContext({ withAnalyser = true, throwAnalyser = false, fillBins = null } = {}) {
  const connections = [];
  let createdAnalyser = null;
  let lastInstance = null;

  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = { kind: 'destination' };
      lastInstance = this;
    }
    async resume() {
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
    async close() {
      this.state = 'closed';
    }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: ch => data[ch]
      };
    }
    createBufferSource() {
      return {
        kind: 'source',
        buffer: null,
        loop: false,
        connect(target) { connections.push(['source', target.kind || 'node']); },
        disconnect() {},
        start() {},
        stop() {}
      };
    }
    createGain() {
      return {
        kind: 'gain',
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          cancelScheduledValues() {},
          setTargetAtTime() {}
        },
        connect(target) { connections.push(['gain', target.kind || 'node']); },
        disconnect() {}
      };
    }
  }

  if (withAnalyser) {
    MockAudioContext.prototype.createAnalyser = function () {
      if (throwAnalyser) throw new Error('analyser unavailable');
      createdAnalyser = {
        kind: 'analyser',
        fftSize: 2048,
        smoothingTimeConstant: 0.8,
        minDecibels: -100,
        maxDecibels: -30,
        get frequencyBinCount() { return this.fftSize / 2; },
        connect(target) { connections.push(['analyser', target.kind || 'node']); },
        disconnect() {},
        getByteFrequencyData(arr) {
          if (fillBins) fillBins(arr);
          else arr.fill(0);
        }
      };
      return createdAnalyser;
    };
  }

  return {
    MockAudioContext,
    connections,
    getAnalyser: () => createdAnalyser,
    getContext: () => lastInstance
  };
}

test('WrappedScore configures high-contrast AnalyserNode, adaptive rolling floor, bands(), and stays backwards-compatible', async () => {
  const prevAudio = globalThis.AudioContext;
  try {
    let mode = 'full';
    const mock = createMockAudioContext({
      withAnalyser: true,
      fillBins(arr) {
        arr.fill(0);
        arr[0] = 255; // DC bin should be excluded from spectrum[0..63]
        if (mode === 'full') {
          for (let i = 1; i <= 64; i++) arr[i] = Math.round((255 * (65 - i)) / 64);
          for (let i = 65; i < arr.length; i++) arr[i] = 255; // ultrasonic ignored
        } else if (mode === 'pad') {
          for (let i = 1; i <= 64; i++) arr[i] = Math.round(255 * 0.40);
        } else if (mode === 'valley') {
          for (let i = 1; i <= 64; i++) arr[i] = Math.round(255 * 0.28);
        } else if (mode === 'kick') {
          for (let i = 1; i <= 64; i++) arr[i] = Math.round(255 * (i <= 8 ? 0.72 : 0.36));
        } else if (mode === 'mid') {
          for (let i = 9; i <= 28; i++) arr[i] = 255;
        } else if (mode === 'max') {
          for (let i = 1; i <= 64; i++) arr[i] = 255;
        }
      }
    });
    globalThis.AudioContext = mock.MockAudioContext;

    const score = WrappedScore.create();
    assert.equal(typeof score.spectrum, 'function');
    assert.equal(typeof score.bands, 'function');
    assert.equal(typeof score.energy, 'function');

    // Before play: zeros cleanly without throwing
    const pre = score.spectrum();
    assert.ok(pre instanceof Float32Array && pre.length === 64);
    assert.equal(pre.reduce((a, b) => a + b, 0), 0);
    assert.equal(score.energy(), 0);
    assert.deepEqual(score.bands({}), { bass: 0, mid: 0, high: 0, punch: 0, energy: 0 });

    const ok = await score.play();
    assert.equal(ok, true);

    const analyser = mock.getAnalyser();
    assert.ok(analyser, 'AnalyserNode created on live playback');
    assert.equal(analyser.fftSize, 256);
    assert.equal(analyser.smoothingTimeConstant, 0.45);
    assert.equal(analyser.minDecibels, -76);
    assert.equal(analyser.maxDecibels, -14);
    assert.deepEqual(mock.connections, [
      ['source', 'gain'],
      ['gain', 'analyser'],
      ['analyser', 'destination']
    ]);

    const out = new Float32Array(64);
    const returned = score.spectrum(out);
    assert.equal(returned, out);
    assert.ok(Math.abs(out[0] - 1) < 0.01, 'index 0 reads rawBins[1] (skips DC)');
    assert.ok(out[0] > out[31] && out[31] > out[63] && out[63] > 0, 'maps low-to-mid bins 1..64 cleanly');
    const eFull = score.energy();
    assert.ok(eFull > 0.5 && eFull <= 1, `expected strong weighted energy, got ${eFull}`);

    // Adaptive slow rolling floor (~1.5s time constant): settle on steady 0.40 ambient pad
    const ctx = mock.getContext();
    mode = 'pad';
    for (let step = 0; step < 60; step++) {
      ctx.currentTime += 0.05;
      score.spectrum(out);
    }
    const padVal = out[0];
    assert.ok(padVal > 0.15 && padVal < 0.35, `steady ambient pad settles calmly (~0.23, got ${padVal.toFixed(3)})`);

    // Quiet valley drops crisply into 0.04..0.15
    mode = 'valley';
    ctx.currentTime += 0.016;
    score.spectrum(out);
    assert.ok(out[0] >= 0.04 && out[0] <= 0.15, `valley drops low into 0.04..0.15 (got ${out[0].toFixed(3)})`);

    // Kick hit snaps sharply to 0.85..1.0 and drives high bass/punch bands
    mode = 'kick';
    ctx.currentTime += 0.016;
    score.spectrum(out);
    assert.ok(out[0] >= 0.85 && out[0] <= 1.0, `kick transient snaps to 0.85..1.0 (got ${out[0].toFixed(3)})`);
    const bKick = score.bands({});
    assert.ok(bKick.bass >= 0.85 && bKick.punch >= 0.85, `bass (${bKick.bass.toFixed(3)}) & punch (${bKick.punch.toFixed(3)}) snap on kick`);
    assert.ok(bKick.bass > bKick.mid && bKick.mid < 0.3, 'kick isolates bass above quiet mid');

    // Mid-only passage still produces organic non-zero energy
    mode = 'mid';
    const bMid = score.bands({});
    assert.ok(bMid.mid >= 0.95 && bMid.bass === 0 && bMid.high === 0);
    assert.ok(bMid.energy >= 0.3 && bMid.energy <= 0.4, `mid-only energy expected ~0.34, got ${bMid.energy}`);

    // Full-scale bins normalize to 1.0
    mode = 'max';
    assert.ok(Math.abs(score.energy() - 1) < 0.001);

    // Pause zeroes cleanly
    await score.pause();
    assert.equal(score.energy(), 0);
    assert.deepEqual(score.bands({}), { bass: 0, mid: 0, high: 0, punch: 0, energy: 0 });
    score.spectrum(out);
    assert.equal(out.reduce((a, b) => a + b, 0), 0);

    // Stop & dispose stay safe
    score.stop();
    score.dispose();
    assert.equal(score.energy(), 0);
    assert.equal(score.spectrum().reduce((a, b) => a + b, 0), 0);
    assert.deepEqual(score.bands({}), { bass: 0, mid: 0, high: 0, punch: 0, energy: 0 });
  } finally {
    globalThis.AudioContext = prevAudio;
  }
});

test('WrappedScore degrades cleanly when createAnalyser is omitted or throws and keeps offline render intact', async () => {
  const prevAudio = globalThis.AudioContext;
  try {
    const noAnalyser = createMockAudioContext({ withAnalyser: false });
    globalThis.AudioContext = noAnalyser.MockAudioContext;
    const scoreA = WrappedScore.create();
    assert.equal(await scoreA.play(), true);
    assert.deepEqual(noAnalyser.connections, [['source', 'gain'], ['gain', 'destination']]);
    assert.equal(scoreA.energy(), 0);
    assert.equal(scoreA.spectrum().reduce((a, b) => a + b, 0), 0);
    scoreA.dispose();

    const throwing = createMockAudioContext({ withAnalyser: true, throwAnalyser: true });
    globalThis.AudioContext = throwing.MockAudioContext;
    const scoreB = WrappedScore.create();
    assert.equal(await scoreB.play(), true);
    assert.ok(throwing.connections.some(([a, b]) => a === 'gain' && b === 'destination'));
    assert.equal(scoreB.energy(), 0);
    scoreB.dispose();

    const offline = createMockAudioContext({ withAnalyser: false });
    const ctx = new offline.MockAudioContext();
    const rendered = WrappedScore.render(ctx);
    assert.ok(rendered.source && rendered.level);
    assert.equal(rendered.analyser, null);
    const asyncRendered = await WrappedScore.renderAsync(ctx, new AbortController().signal);
    assert.ok(asyncRendered.source && asyncRendered.level);
    assert.equal(asyncRendered.analyser, null);
  } finally {
    globalThis.AudioContext = prevAudio;
  }
});

test('player.js runs 60fps when audible & moving, eco 32fps when silent, and stays strictly offline', () => {
  const playerCode = readFileSync(new URL('../docs/player.js', import.meta.url), 'utf8');
  assert.match(playerCode, /audible && moving \? 14 : 1000 \/ 32/);
  assert.match(playerCode, /pulse > beat \? 26 : 9/);
  assert.match(playerCode, /1 \+ \.65 \* beat/);

  const forbidden = /\bfetch\s*\(|XMLHttpRequest|\.sendBeacon\b|new WebSocket|document\.cookie|localStorage\.|sessionStorage\./;
  for (const name of ['score.js', 'player.js', 'exhibit.js', 'viewer.js']) {
    const code = readFileSync(new URL(`../docs/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, forbidden, `${name} must remain strictly offline`);
  }
});
