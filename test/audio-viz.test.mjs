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

test('artSVG wraps static outer ticks in .outer-bars group for standard and leap years', () => {
  const svg2026 = WrappedExhibit.artSVG(WrappedExample, true);
  assert.match(svg2026, /<g class="outer-bars" fill="none" stroke-linecap="round">/);
  const group2026 = svg2026.match(/<g class="outer-bars"[^>]*>([\s\S]*?)<\/g>/);
  assert.ok(group2026);
  const paths2026 = group2026[1].match(/<path /g) || [];
  assert.equal(paths2026.length, 365);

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

test('WrappedExhibit.outerBars renders exact static heights, dances smoothly under FFT, enforces r1 <= 304 cap, and settles cleanly across all 5 themes', () => {
  assert.equal(WrappedThemes.list.length, 5);
  const daily = WrappedExhibit.normalizeDaily(WrappedExample);
  const peak = Math.max(1, ...daily);
  const expectedStaticR1 = daily.map(v => 262 + Math.sqrt(v / peak) * 42);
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
    // Check sorted static lengths match expectedStaticR1 exactly
    const gotStaticR1 = silentSegs.map(seg => segmentRadius(seg).r1).sort((a, b) => a - b);
    const expSorted = expectedStaticR1.slice().sort((a, b) => a - b);
    for (let i = 0; i < 365; i++) {
      assert.ok(Math.abs(gotStaticR1[i] - expSorted[i]) < 0.02, `${theme.id}: static bar ${i} exact`);
    }

    // 2. Active music playback with full-scale FFT spectrum (stress-testing hard cap r1 <= 304)
    const maxSpec = new Float32Array(64).fill(1);
    for (let f = 0; f < 30; f++) {
      rec.reset();
      draw(rec.ctx, 0.032, true, maxSpec, 1, 1);
    }
    assert.equal(draw.isSettled(), false, `${theme.id}: unsettled while music playing`);
    assert.equal(rec.stack.length, 0);

    const allLiveSegs = rec.strokes.flatMap(s => s.segments);
    assert.ok(allLiveSegs.length > 365, `${theme.id}: quiet days emit tinted musical ripples in addition to base ticks`);
    let maxObservedR1 = 0;
    for (const seg of allLiveSegs) {
      assert.ok(Number.isFinite(seg.x0) && Number.isFinite(seg.y0) && Number.isFinite(seg.x1) && Number.isFinite(seg.y1));
      const { r0, r1 } = segmentRadius(seg);
      assert.ok(Math.abs(r0 - 259) < 0.02);
      if (r1 > maxObservedR1) maxObservedR1 = r1;
      assert.ok(r1 <= 304.001, `${theme.id}: hard cap violated (r1=${r1})`);
    }
    assert.ok(maxObservedR1 > 300 && maxObservedR1 <= 304.001, `${theme.id}: active bars lift cleanly up to cap`);

    // Quiet-day tinted ripples have low alpha (0.22..0.55) and extend 2..13px (r1 in 264..275)
    const rippleStrokes = rec.strokes.filter(s => s.globalAlpha < 0.99);
    assert.ok(rippleStrokes.length > 0, `${theme.id}: quiet days ripple with month accent colors`);
    for (const rs of rippleStrokes) {
      assert.ok(activeColors.has(rs.strokeStyle), `${theme.id}: quiet ripple tinted with month accent`);
      assert.ok(rs.globalAlpha >= 0.15 && rs.globalAlpha <= 0.56, `${theme.id}: ripple alpha ${rs.globalAlpha} within 0.22..0.55`);
      for (const seg of rs.segments) {
        const { r1 } = segmentRadius(seg);
        assert.ok(r1 >= 263.5 && r1 <= 275.05, `${theme.id}: quiet ripple r1=${r1} within 2..13px lift`);
      }
    }

    // Floating peak-hold micro-dots exist, have 1.8px diameter (r=0.9), and obey cap <= 305.5
    const allDots = rec.fills.flatMap(f => f.arcs);
    assert.ok(allDots.length > 0, `${theme.id}: active bars emit floating peak-hold micro-dots`);
    for (const dot of allDots) {
      assert.equal(dot.r, 0.9);
      const dist = Math.hypot(dot.x - CX, dot.y - CY);
      assert.ok(dist <= 305.501, `${theme.id}: peak micro-dot radius ${dist} <= 305.5`);
    }

    // 3. Peak-hold gravity decay: drop spectrum to 0 while staying audible — peak cap stays above falling bar
    const zeroSpec = new Float32Array(64);
    rec.reset();
    draw(rec.ctx, 0.032, true, zeroSpec, 0, 0);
    const decayingDots = rec.fills.flatMap(f => f.arcs);
    assert.ok(decayingDots.length > 0, `${theme.id}: peak-hold micro-dots linger and drift with gravity`);

    // 4. Mute -> smooth decay back to exact static heights and isSettled() === true
    rec.reset();
    draw(rec.ctx, 0.032, false, zeroSpec, 0, 0);
    assert.equal(draw.isSettled(), false, `${theme.id}: damps smoothly rather than snapping on first muted tick`);

    for (let f = 0; f < 45; f++) {
      rec.reset();
      draw(rec.ctx, 0.032, false, zeroSpec, 0, 0);
    }
    assert.equal(draw.isSettled(), true, `${theme.id}: settles cleanly when muted`);
    assert.equal(rec.fills.length, 0, `${theme.id}: peak micro-dots vanish once settled`);
    const settledSegs = rec.strokes.flatMap(s => s.segments);
    assert.equal(settledSegs.length, 365);
    const settledR1 = settledSegs.map(seg => segmentRadius(seg).r1).sort((a, b) => a - b);
    for (let i = 0; i < 365; i++) {
      assert.ok(Math.abs(settledR1[i] - expSorted[i]) < 0.02, `${theme.id}: settled bar ${i} returns to exact static height`);
    }
  }
});

test('WrappedExhibit.outerBars supports leap years (366 days) and all-zero years safely', () => {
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
  for (let f = 0; f < 20; f++) {
    rec.reset();
    drawLeap(rec.ctx, 0.032, true, spec, 0.75, 0.8);
  }
  for (const seg of rec.strokes.flatMap(s => s.segments)) {
    const { r1 } = segmentRadius(seg);
    assert.ok(r1 <= 304.001, `leap year hard cap violated: ${r1}`);
  }

  // All-zero year: no NaNs, all 365 quiet days softly ripple when music plays
  const emptyReport = { year: 2026, days: 0, daily: new Array(365).fill(0) };
  const drawEmpty = WrappedExhibit.outerBars(emptyReport, WrappedThemes.get('aurora'));
  assert.equal(drawEmpty.count, 365);
  for (let f = 0; f < 15; f++) {
    rec.reset();
    drawEmpty(rec.ctx, 0.032, true, spec, 0.6, 0.5);
  }
  const rippleSegs = rec.strokes.filter(s => s.globalAlpha < 0.99).flatMap(s => s.segments);
  assert.equal(rippleSegs.length, 365);
  for (const seg of rippleSegs) {
    const { r1 } = segmentRadius(seg);
    assert.ok(r1 >= 263 && r1 <= 275.05);
  }
});

function createMockAudioContext({ withAnalyser = true, throwAnalyser = false, fillBins = null } = {}) {
  const connections = [];
  let createdAnalyser = null;

  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = { kind: 'destination' };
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
    getAnalyser: () => createdAnalyser
  };
}

test('WrappedScore exposes real WebAudio AnalyserNode spectrum() and energy() and stays backwards-compatible', async () => {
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
    assert.equal(typeof score.energy, 'function');

    // Before play: zeros cleanly without throwing
    const pre = score.spectrum();
    assert.ok(pre instanceof Float32Array && pre.length === 64);
    assert.equal(pre.reduce((a, b) => a + b, 0), 0);
    assert.equal(score.energy(), 0);

    const ok = await score.play();
    assert.equal(ok, true);

    const analyser = mock.getAnalyser();
    assert.ok(analyser, 'AnalyserNode created on live playback');
    assert.equal(analyser.fftSize, 256);
    assert.equal(analyser.smoothingTimeConstant, 0.78);
    assert.equal(analyser.minDecibels, -88);
    assert.equal(analyser.maxDecibels, -18);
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

    // Mid-only passage still produces organic non-zero energy
    mode = 'mid';
    const eMid = score.energy();
    assert.ok(Math.abs(eMid - 0.35) < 0.01, `mid-only weighted energy expected ~0.35, got ${eMid}`);

    // Full-scale bins normalize to 1.0
    mode = 'max';
    assert.ok(Math.abs(score.energy() - 1) < 0.001);

    // Pause zeroes cleanly
    await score.pause();
    assert.equal(score.energy(), 0);
    score.spectrum(out);
    assert.equal(out.reduce((a, b) => a + b, 0), 0);

    // Stop & dispose stay safe
    score.stop();
    score.dispose();
    assert.equal(score.energy(), 0);
    assert.equal(score.spectrum().reduce((a, b) => a + b, 0), 0);
  } finally {
    globalThis.AudioContext = prevAudio;
  }
});

test('WrappedScore degrades cleanly when createAnalyser is omitted or throws and keeps offline render intact', async () => {
  const prevAudio = globalThis.AudioContext;
  try {
    // 1. No createAnalyser on AudioContext
    const noAnalyser = createMockAudioContext({ withAnalyser: false });
    globalThis.AudioContext = noAnalyser.MockAudioContext;
    const scoreA = WrappedScore.create();
    assert.equal(await scoreA.play(), true);
    assert.deepEqual(noAnalyser.connections, [['source', 'gain'], ['gain', 'destination']]);
    assert.equal(scoreA.energy(), 0);
    assert.equal(scoreA.spectrum().reduce((a, b) => a + b, 0), 0);
    scoreA.dispose();

    // 2. Throwing createAnalyser falls back safely to direct gain -> destination
    const throwing = createMockAudioContext({ withAnalyser: true, throwAnalyser: true });
    globalThis.AudioContext = throwing.MockAudioContext;
    const scoreB = WrappedScore.create();
    assert.equal(await scoreB.play(), true);
    assert.ok(throwing.connections.some(([a, b]) => a === 'gain' && b === 'destination'));
    assert.equal(scoreB.energy(), 0);
    scoreB.dispose();

    // 3. Offline render() & renderAsync() stay 100% compatible without AnalyserNode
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

test('modified audio visualizer modules stay strictly offline with zero network/storage calls', () => {
  const forbidden = /\bfetch\s*\(|XMLHttpRequest|\.sendBeacon\b|new WebSocket|document\.cookie|localStorage\.|sessionStorage\./;
  for (const name of ['score.js', 'player.js', 'exhibit.js', 'viewer.js']) {
    const code = readFileSync(new URL(`../docs/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, forbidden, `${name} must remain strictly offline`);
  }
});
