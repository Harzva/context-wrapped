import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../docs/pricing.js';
import '../docs/themes.js';
import '../docs/badges.js';
import '../docs/toybox-mascot.js';
import '../docs/toybox-scenes.js';
import '../docs/toybox-extra-scenes.js';
import '../docs/chapters.js';
import '../docs/example.js';

const FAKE_PERCENTILE_RE = /前\s*\d|超越了|打败了|超过\s*\d+\s*%|全站排名/;
const FAKE_SCENE_PERCENTILE_RE = /前\s*\d+(?:\.\d+)?\s*%|超越了|打败了|超过\s*\d+(?:\.\d+)?\s*%|全站排名/;
const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;

function stripHonestDisclaimer(str) {
  return String(str).replace(/不含(?:正文读取与)?虚构全站排名/g, '');
}

function hexToHsl(hex) {
  const raw = hex.slice(1);
  let r, g, b;
  if (raw.length === 3 || raw.length === 4) {
    r = parseInt(raw[0] + raw[0], 16) / 255;
    g = parseInt(raw[1] + raw[1], 16) / 255;
    b = parseInt(raw[2] + raw[2], 16) / 255;
  } else if (raw.length === 6 || raw.length === 8) {
    r = parseInt(raw.slice(0, 2), 16) / 255;
    g = parseInt(raw.slice(2, 4), 16) / 255;
    b = parseInt(raw.slice(4, 6), 16) / 255;
  } else {
    return null;
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

function isBannedDarkOrOliveGreen(hsl) {
  if (!hsl) return false;
  return hsl.h >= 65 && hsl.h <= 165 && hsl.l < 0.35 && hsl.s > 0.15;
}

function createMockCanvas(width = 720, height = 1280) {
  const stack = [];
  const texts = [];
  const textCalls = [];
  const colors = [];
  let opsCount = 0;
  let saveCount = 0;
  let restoreCount = 0;
  let underflowCount = 0;

  const state = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '400 16px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    direction: 'ltr',
    filter: 'none',
    transform: [1, 0, 0, 1, 0, 0],
    lineDash: []
  };

  const makeGradient = () => ({
    addColorStop(offset, color) {
      opsCount++;
      if (typeof color === 'string') colors.push(color);
    }
  });

  const canvas = { width, height };
  const target = {
    canvas,
    save() {
      saveCount++;
      stack.push({
        ...state,
        transform: state.transform.slice(),
        lineDash: state.lineDash.slice()
      });
    },
    restore() {
      restoreCount++;
      if (!stack.length) {
        underflowCount++;
        return;
      }
      Object.assign(state, stack.pop());
    },
    translate(x, y) {
      opsCount++;
      state.transform = [...state.transform, 'T', x, y];
    },
    scale(x, y) {
      opsCount++;
      state.transform = [...state.transform, 'S', x, y];
    },
    rotate(rad) {
      opsCount++;
      state.transform = [...state.transform, 'R', rad];
    },
    transform(...args) {
      opsCount++;
      state.transform = [...state.transform, 'M', ...args];
    },
    setTransform(...args) {
      opsCount++;
      state.transform = args.length === 1 && typeof args[0] === 'object'
        ? [1, 0, 0, 1, 0, 0]
        : args.slice();
    },
    resetTransform() {
      opsCount++;
      state.transform = [1, 0, 0, 1, 0, 0];
    },
    getTransform() {
      return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    },
    setLineDash(segments) {
      opsCount++;
      state.lineDash = Array.isArray(segments) ? segments.slice() : [];
    },
    getLineDash() {
      return state.lineDash.slice();
    },
    beginPath() { opsCount++; },
    closePath() { opsCount++; },
    moveTo() { opsCount++; },
    lineTo() { opsCount++; },
    bezierCurveTo() { opsCount++; },
    quadraticCurveTo() { opsCount++; },
    arc() { opsCount++; },
    arcTo() { opsCount++; },
    ellipse() { opsCount++; },
    rect() { opsCount++; },
    roundRect() { opsCount++; },
    clip() { opsCount++; },
    fill() {
      opsCount++;
      if (typeof state.fillStyle === 'string') colors.push(state.fillStyle);
    },
    stroke() {
      opsCount++;
      if (typeof state.strokeStyle === 'string') colors.push(state.strokeStyle);
    },
    fillRect() {
      opsCount++;
      if (typeof state.fillStyle === 'string') colors.push(state.fillStyle);
    },
    strokeRect() {
      opsCount++;
      if (typeof state.strokeStyle === 'string') colors.push(state.strokeStyle);
    },
    clearRect() { opsCount++; },
    fillText(str, x, y) {
      opsCount++;
      const s = String(str);
      texts.push(s);
      textCalls.push([s, x, y, state.transform.slice(), state.font, state.textAlign, state.globalAlpha]);
      if (typeof state.fillStyle === 'string') colors.push(state.fillStyle);
    },
    strokeText(str) {
      opsCount++;
      texts.push(String(str));
      if (typeof state.strokeStyle === 'string') colors.push(state.strokeStyle);
    },
    measureText(str) {
      const text = String(str ?? '');
      const m = String(state.font).match(/(\d+(?:\.\d+)?)px/);
      const px = m ? parseFloat(m[1]) : 16;
      let units = 0;
      for (const ch of text) {
        units += ch.codePointAt(0) > 0x2e7f ? 1 : 0.58;
      }
      return {
        width: units * px,
        actualBoundingBoxAscent: px * 0.8,
        actualBoundingBoxDescent: px * 0.2,
        fontBoundingBoxAscent: px * 0.85,
        fontBoundingBoxDescent: px * 0.22
      };
    },
    createLinearGradient: makeGradient,
    createRadialGradient: makeGradient,
    createConicGradient: makeGradient,
    createPattern() { return {}; },
    isPointInPath() { return false; },
    isPointInStroke() { return false; },
    drawImage() { opsCount++; },
    createImageData(w = 1, h = 1) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) };
    },
    getImageData(x, y, w = 1, h = 1) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) };
    },
    putImageData() { opsCount++; }
  };

  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      if (prop in state) return state[prop];
      return () => {};
    },
    set(_, prop, value) {
      state[prop] = value;
      if ((prop === 'fillStyle' || prop === 'strokeStyle' || prop === 'shadowColor') && typeof value === 'string') {
        colors.push(value);
      }
      return true;
    }
  });

  canvas.getContext = () => ctx;
  return {
    canvas,
    ctx,
    state,
    stack,
    texts,
    textCalls,
    colors,
    stats() {
      return { opsCount, saveCount, restoreCount, underflowCount, stackDepth: stack.length };
    },
    reset() {
      texts.length = 0;
      textCalls.length = 0;
      colors.length = 0;
      opsCount = 0;
      saveCount = 0;
      restoreCount = 0;
      underflowCount = 0;
      stack.length = 0;
      state.globalAlpha = 1;
      state.transform = [1, 0, 0, 1, 0, 0];
    }
  };
}

test('WrappedThemes.list has 6 themes with first 5 unchanged and 6th toybox (漫游手账, alias o)', () => {
  const list = globalThis.WrappedThemes.list;
  assert.equal(Object.isFrozen(list), true);
  assert.equal(list.length, 6);
  assert.deepEqual(
    list.map(t => t.id),
    ['aurora', 'dusk', 'swiss', 'celadon', 'paper', 'toybox']
  );

  const expectedFirstFive = [
    { id: 'aurora', alias: undefined, name: '极光年轮', bg: '#21152f' },
    { id: 'dusk', alias: 'k', name: '暮色云海', bg: '#211e42' },
    { id: 'swiss', alias: 'l', name: '瑞士撞色', bg: '#f7f3eb' },
    { id: 'celadon', alias: 'm', name: '东方青绿', bg: '#eff5f2' },
    { id: 'paper', alias: 'n', name: '纸艺 Bento', bg: '#f9f5ee' }
  ];
  for (let i = 0; i < expectedFirstFive.length; i++) {
    const exp = expectedFirstFive[i];
    const got = list[i];
    assert.equal(Object.isFrozen(got), true);
    assert.equal(got.id, exp.id);
    assert.equal(got.alias, exp.alias);
    assert.equal(got.name, exp.name);
    assert.equal(got.bg.toLowerCase(), exp.bg);
  }

  const toybox = list[5];
  assert.equal(Object.isFrozen(toybox), true);
  assert.equal(toybox.id, 'toybox');
  assert.equal(toybox.alias, 'o');
  assert.equal(toybox.name, '漫游手账');
  assert.equal(WrappedThemes.find('toybox'), toybox);
  assert.equal(WrappedThemes.find('o'), toybox);
  assert.equal(WrappedThemes.find('漫游手账'), toybox);
  assert.equal(WrappedThemes.get('toybox'), toybox);
  assert.equal(typeof toybox.draw, 'function');
  assert.equal(Array.isArray(toybox.ring) && toybox.ring.length === 7, true);
  assert.equal(Array.isArray(toybox.swatch) && toybox.swatch.length === 3, true);
  assert.equal(Array.isArray(toybox.page) && toybox.page.length === 3, true);

  const mock = createMockCanvas();
  WrappedThemes.paint(mock.ctx, toybox, 720, 1280, 1.25, 0, 0.4);
  assert.equal(mock.stats().stackDepth, 0);
  assert.equal(mock.stats().underflowCount, 0);
  assert.ok(mock.stats().opsCount > 0);

  assert.equal(typeof WrappedThemes.paintToyboxNight, 'function');
  mock.reset();
  WrappedThemes.paintToyboxNight(mock.ctx, 720, 1280, 1.25, 1, 0.4, false);
  assert.equal(mock.stats().stackDepth, 0);
  assert.equal(mock.stats().underflowCount, 0);
  assert.ok(mock.stats().opsCount > 0);
});

test('Color redline static guard: zero dark-green, army-green, or olive hex colors across themes, mascot, scenes, extra-scenes, and badges', () => {
  // Verify the detector itself catches dark green, army green, and olive while allowing mint/yellow/cobalt.
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#1b4d2e')), true, 'detector must catch dark green');
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#4b5320')), true, 'detector must catch army green');
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#556b2f')), true, 'detector must catch dark olive green');
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#58c79b')), false, 'detector must allow bright spring mint');
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#ffd859')), false, 'detector must allow sunshine yellow');
  assert.equal(isBannedDarkOrOliveGreen(hexToHsl('#18267f')), false, 'detector must allow cobalt night');

  const files = [
    '../docs/themes.js',
    '../docs/toybox-mascot.js',
    '../docs/toybox-scenes.js',
    '../docs/toybox-extra-scenes.js',
    '../docs/badges.js'
  ];

  const violations = [];
  for (const rel of files) {
    const source = readFileSync(new URL(rel, import.meta.url), 'utf8');
    const matches = source.match(HEX_COLOR_RE) || [];
    assert.ok(matches.length > 0 || rel.endsWith('badges.js'), `${rel} should be readable`);
    for (const hex of matches) {
      const hsl = hexToHsl(hex);
      if (isBannedDarkOrOliveGreen(hsl)) {
        violations.push(
          `${rel}: ${hex} (H=${hsl.h.toFixed(1)}°, S=${(hsl.s * 100).toFixed(1)}%, L=${(hsl.l * 100).toFixed(1)}%)`
        );
      }
    }
  }
  assert.deepEqual(
    violations,
    [],
    `Banned dark-green / army-green / olive hex color(s) caught:\n${violations.join('\n')}`
  );
});

test('WrappedBadges.weekdaysFromDaily maps UTC dates to exact Monday-first indices including leap years', () => {
  const B = globalThis.WrappedBadges;
  assert.ok(B && typeof B === 'object');
  assert.deepEqual(B.WEEKDAY_LABELS, ['周一', '周二', '周三', '周四', '周五', '周六', '周日']);

  // 1. 2026-01-01 is Thursday -> Monday-first index 3
  const jan1 = Array(365).fill(0);
  jan1[0] = 19;
  const wJan1 = B.weekdaysFromDaily(jan1, 2026);
  assert.deepEqual(wJan1.counts, [0, 0, 0, 19, 0, 0, 0]);
  assert.equal(wJan1.peakIndex, 3);
  assert.equal(wJan1.peakLabel, '周四');
  assert.equal(wJan1.peakCount, 19);
  assert.equal(wJan1.weekendCount, 0);
  assert.equal(wJan1.weekendShare, 0);
  assert.equal(wJan1.total, 19);

  // 2. 2026-04-11 is day index 31 + 28 + 31 + 10 = 100 -> Saturday -> Monday-first index 5
  const apr11 = Array(365).fill(0);
  apr11[100] = 252;
  const wApr11 = B.weekdaysFromDaily(apr11, 2026);
  assert.deepEqual(wApr11.counts, [0, 0, 0, 0, 0, 252, 0]);
  assert.equal(wApr11.peakIndex, 5);
  assert.equal(wApr11.peakLabel, '周六');
  assert.equal(wApr11.peakCount, 252);
  assert.equal(wApr11.weekendCount, 252);
  assert.equal(wApr11.weekendShare, 1);
  assert.equal(wApr11.total, 252);

  // 3. Leap year 2024-02-29 is day index 31 + 28 = 59 -> Thursday -> Monday-first index 3
  const leap2024 = Array(366).fill(0);
  leap2024[59] = 88;
  const wLeap = B.weekdaysFromDaily(leap2024, 2024);
  assert.deepEqual(wLeap.counts, [0, 0, 0, 88, 0, 0, 0]);
  assert.equal(wLeap.peakIndex, 3);
  assert.equal(wLeap.peakLabel, '周四');
  assert.equal(wLeap.peakCount, 88);
  assert.equal(wLeap.total, 88);

  // 4. Negative, NaN, and empty inputs clamp safely to zero
  const dirty = [-10, Number.NaN, undefined, null, 'bad'];
  const wDirty = B.weekdaysFromDaily(dirty, 2026);
  assert.deepEqual(wDirty.counts, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(wDirty.total, 0);
  assert.equal(wDirty.weekendCount, 0);
  assert.equal(wDirty.weekendShare, 0);
});

test('WrappedBadges.evaluate outputs zero fake percentiles, non-empty verifiable basis, and handles all 5 edge cases', () => {
  const B = globalThis.WrappedBadges;

  function assertHonestEvaluation(res, label) {
    assert.ok(res && typeof res === 'object', `${label}: result object`);
    const payloadWithoutDisclaimer = JSON.stringify({ ...res, disclaimer: undefined });
    assert.doesNotMatch(
      payloadWithoutDisclaimer,
      FAKE_PERCENTILE_RE,
      `${label}: badges, seal, heroBadge, and summaryMetrics must contain ZERO fake global percentiles`
    );
    const fullSerialized = stripHonestDisclaimer(JSON.stringify(res));
    assert.doesNotMatch(fullSerialized, FAKE_PERCENTILE_RE, `${label}: full evaluation must contain ZERO fake global percentiles`);
    assert.doesNotMatch(fullSerialized, /\bNaN\b|\bInfinity\b/, `${label}: must contain zero NaN/Infinity`);

    assert.ok(res.seal && typeof res.seal.text === 'string' && res.seal.text.trim().length >= 2, `${label}: non-empty seal.text`);
    assert.ok(res.heroBadge && typeof res.heroBadge.label === 'string' && res.heroBadge.label.trim().length > 0, `${label}: non-empty heroBadge.label`);
    assert.ok(typeof res.disclaimer === 'string' && res.disclaimer.includes('本机'), `${label}: honest local disclaimer`);

    assert.ok(Array.isArray(res.badges) && res.badges.length >= 3 && res.badges.length <= 6, `${label}: 3..6 badges`);
    for (const badge of res.badges) {
      assert.ok(typeof badge.id === 'string' && badge.id.trim().length > 0, `${label}: badge.id`);
      assert.ok(typeof badge.label === 'string' && badge.label.trim().length > 0, `${label}: badge.label`);
      assert.ok(typeof badge.basis === 'string' && badge.basis.trim().length > 0, `${label}: badge.basis verifiable`);
      assert.doesNotMatch(badge.basis, FAKE_PERCENTILE_RE, `${label}: badge.basis free of fake rank`);
    }
  }

  // Baseline author example
  const exRes = B.evaluate(globalThis.WrappedExample);
  assertHonestEvaluation(exRes, 'WrappedExample');

  // 1. All-zero report
  const zeroReport = {
    year: 2026,
    total: 0,
    days: 0,
    sessions: 0,
    streak: 0,
    longest: 0,
    daily: Array(365).fill(0),
    hours: Array(24).fill(0),
    months: Array(12).fill(0),
    tools: []
  };
  const zeroRes = B.evaluate(zeroReport);
  assertHonestEvaluation(zeroRes, 'all-zero');
  assert.equal(zeroRes.weekdays.total, 0);
  assert.equal(zeroRes.projectCount, 0);

  // 2. Single-day report (2026-04-11 Saturday)
  const singleDaily = Array(365).fill(0);
  singleDaily[100] = 18;
  const singleMonths = Array(12).fill(0);
  singleMonths[3] = 18;
  const singleReport = {
    year: 2026,
    total: 18,
    days: 1,
    sessions: 3,
    streak: 1,
    longest: 9,
    daily: singleDaily,
    hours: [0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 6, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    months: singleMonths,
    tools: [{ name: 'Codex', count: 18 }]
  };
  const singleRes = B.evaluate(singleReport);
  assertHonestEvaluation(singleRes, 'single-day');
  assert.equal(singleRes.weekdays.peakIndex, 5);
  assert.equal(singleRes.summaryMetrics.peakCount, 18);

  // 3. Night-owl report (>= 18% between 23:00 and 04:59)
  const nightHours = Array(24).fill(0);
  nightHours[23] = 45;
  nightHours[1] = 55;
  nightHours[14] = 100;
  const nightDaily = Array(365).fill(0);
  for (let i = 10; i < 30; i++) nightDaily[i] = 10;
  const nightReport = {
    year: 2026,
    total: 200,
    days: 20,
    sessions: 25,
    streak: 20,
    longest: 15,
    daily: nightDaily,
    hours: nightHours,
    months: [200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    tools: [{ name: 'Claude Code', count: 200 }]
  };
  const nightRes = B.evaluate(nightReport);
  assertHonestEvaluation(nightRes, 'night-owl');
  assert.ok(
    nightRes.badges.some(b => b.id === 'night' || /深夜|23/.test(b.label + b.basis)),
    'night-owl report should trigger night badge'
  );

  // 4. Weekend-peak report (>= 30% on Sat/Sun)
  const wkDaily = Array(365).fill(0);
  wkDaily[100] = 120; // 2026-04-11 Sat
  wkDaily[101] = 80;  // 2026-04-12 Sun
  wkDaily[102] = 40;  // 2026-04-13 Mon
  const wkReport = {
    year: 2026,
    total: 240,
    days: 3,
    sessions: 14,
    streak: 3,
    longest: 24,
    daily: wkDaily,
    hours: Array(24).fill(10),
    months: [0, 0, 0, 240, 0, 0, 0, 0, 0, 0, 0, 0],
    tools: [{ name: 'Codex', count: 240 }]
  };
  const wkRes = B.evaluate(wkReport);
  assertHonestEvaluation(wkRes, 'weekend-peak');
  assert.ok(wkRes.weekdays.weekendShare > 0.8);
  assert.ok(
    wkRes.badges.some(b => b.id === 'weekend' || /周末/.test(b.label + b.basis)),
    'weekend-peak report should trigger weekend badge'
  );

  // 5. 105-project report
  const manyProjects = Array.from({ length: 105 }, (_, i) => ({
    name: `proj-${i + 1}`,
    sessions: 2,
    userInputs: 10
  }));
  const projReport = {
    ...singleReport,
    total: 1050,
    days: 42,
    streak: 16,
    projects: manyProjects,
    portfolio: { totalProjects: 105 }
  };
  const projRes = B.evaluate(projReport);
  assertHonestEvaluation(projRes, '105-projects');
  assert.equal(projRes.projectCount, 105);
  assert.ok(
    projRes.badges.some(b => b.id === 'projects' && /105/.test(b.basis + ' ' + (b.value ?? ''))),
    '105-project report should trigger projects badge citing 105'
  );
});

test('WrappedToyboxMascot draws all 12 POSES cleanly with balanced save/restore across reduced true and false', () => {
  const M = globalThis.WrappedToyboxMascot;
  assert.ok(M && typeof M === 'object');
  assert.equal(Object.isFrozen(M), true);
  assert.deepEqual(M.POSES, [
    'pillar', 'watering', 'cloud', 'rooftop', 'peek', 'cheer',
    'magnify', 'artist', 'sleepy', 'reading', 'megaphone', 'toolbox'
  ]);
  assert.equal(typeof M.draw, 'function');

  for (const pose of M.POSES) {
    for (const reduced of [false, true]) {
      for (const eyeMode of ['star', 'happy', 'focus']) {
        const mock = createMockCanvas();
        const sentinelTransform = ['OUTER_SENTINEL'];
        mock.state.transform = sentinelTransform.slice();
        mock.state.globalAlpha = 0.87;

        M.draw(mock.ctx, pose, 360, 640, 180, {
          t: 1.35,
          reduced,
          accent: '#ffd859',
          eyeMode,
          shadow: true
        });

        const st = mock.stats();
        assert.equal(st.underflowCount, 0, `${pose} (reduced=${reduced}): must not restore more than saved`);
        assert.equal(st.stackDepth, 0, `${pose} (reduced=${reduced}): save/restore must balance to 0`);
        assert.equal(st.saveCount, st.restoreCount, `${pose} (reduced=${reduced}): saveCount === restoreCount`);
        assert.ok(st.saveCount >= 1, `${pose} (reduced=${reduced}): must wrap drawing in save/restore`);
        assert.ok(st.opsCount > 15, `${pose} (reduced=${reduced}): must emit rich Canvas2D draw ops`);
        assert.deepEqual(mock.state.transform, sentinelTransform, `${pose}: outer ctx transform preserved`);
        assert.equal(mock.state.globalAlpha, 0.87, `${pose}: outer ctx globalAlpha preserved`);
      }
    }
  }
});

test('WrappedToyboxScenes and WrappedToyboxExtraScenes render all 15 scenes across reduced modes, sparse reports, and static baselines', () => {
  const S = globalThis.WrappedToyboxScenes;
  const E = globalThis.WrappedToyboxExtraScenes;
  assert.ok(S && typeof S === 'object' && Object.isFrozen(S));
  assert.ok(E && typeof E === 'object' && Object.isFrozen(E));

  assert.deepEqual(S.SCENES, ['cover', 'projects', 'rhythm', 'peak', 'year', 'close']);
  assert.deepEqual(E.SCENES, ['cloud', 'radar', 'hours', 'depth', 'phrase', 'intent', 'tools', 'models', 'advice']);
  assert.deepEqual(S.ALL_SCENES, [
    'cover', 'projects', 'rhythm', 'peak', 'year',
    'cloud', 'radar', 'hours', 'depth', 'phrase', 'intent', 'tools', 'models', 'advice',
    'close'
  ]);

  const toyboxTheme = WrappedThemes.get('toybox');

  for (const scene of S.ALL_SCENES) {
    assert.equal(S.isHandled(scene), true, `${scene} must be handled by WrappedToyboxScenes`);
    for (const reduced of [false, true]) {
      const mock = createMockCanvas();
      const handled = S.render(mock.ctx, scene, globalThis.WrappedExample, {
        report: globalThis.WrappedExample,
        theme: toyboxTheme,
        t: 0.8,
        progress: 0.5,
        reduced,
        w: 720,
        h: 1280
      });
      assert.equal(handled, true, `scene ${scene} (reduced=${reduced}) must return true`);
      assert.equal(mock.stats().underflowCount, 0, `scene ${scene}: no restore underflow`);
      assert.equal(mock.stats().stackDepth, 0, `scene ${scene}: balanced save/restore`);
      assert.ok(mock.stats().opsCount > 20, `scene ${scene}: must draw canvas primitives`);
      const allText = stripHonestDisclaimer(mock.texts.join(' | '));
      assert.doesNotMatch(allText, FAKE_SCENE_PERCENTILE_RE, `scene ${scene}: zero fake percentiles`);
      assert.doesNotMatch(allText, /\bNaN\b|\bundefined\b/, `scene ${scene}: zero NaN/undefined text`);
    }
  }

  // Scene aliases also render and return true
  for (const alias of ['intro', 'deliverables', 'weekday', 'busiest', 'calendar', 'finale', 'wordCloud', 'persona', 'clock', 'signature', 'usage', 'tips']) {
    assert.equal(S.isHandled(alias), true, `alias ${alias} must be handled`);
    const mock = createMockCanvas();
    assert.equal(S.render(mock.ctx, alias, globalThis.WrappedExample, { reduced: true }), true);
    assert.equal(mock.stats().stackDepth, 0);
  }

  // Sparse / zero-project report renders cleanly across all 15 scenes without throwing or showing NaN
  const sparseReport = {
    year: 2026,
    total: 0,
    days: 0,
    sessions: 4,
    streak: 0,
    longest: 0,
    daily: Array(365).fill(0),
    hours: Array(24).fill(0),
    months: Array(12).fill(0),
    tools: [],
    projects: []
  };
  for (const scene of S.ALL_SCENES) {
    for (const reduced of [false, true]) {
      const mock = createMockCanvas();
      const handled = S.render(mock.ctx, scene, sparseReport, { report: sparseReport, reduced });
      assert.equal(handled, true, `sparse ${scene} (reduced=${reduced}) must return true`);
      assert.equal(mock.stats().stackDepth, 0, `sparse ${scene}: balanced save/restore`);
      const allText = stripHonestDisclaimer(mock.texts.join(' | '));
      assert.doesNotMatch(allText, /\bNaN\b|\bundefined\b/, `sparse ${scene}: zero NaN/undefined`);
    }
  }

  // Unhandled scenes return false cleanly without mutating stack
  for (const unhandled of ['__nonexistent__', 'unknown_chapter', '', null]) {
    assert.equal(S.isHandled(unhandled), false, `unhandled scene "${unhandled}" must report isHandled=false`);
    assert.equal(E.isHandled(unhandled), false, `unhandled scene "${unhandled}" must report extra isHandled=false`);
    const mock = createMockCanvas();
    assert.equal(S.render(mock.ctx, unhandled, globalThis.WrappedExample, { reduced: false }), false);
    assert.equal(E.render(mock.ctx, unhandled, globalThis.WrappedExample, { reduced: false }), false);
    assert.equal(mock.stats().stackDepth, 0);
  }

  // Full end-to-end WrappedChapters 15-scene playback + --short 6-scene cut + static text baselines across frames
  globalThis.ringTraces = () => () => {};
  try {
    const fullReport = { ...globalThis.WrappedExample, theme: 'toybox' };
    const fullTimeline = WrappedChapters.plan(fullReport);
    assert.deepEqual(fullTimeline.scenes, S.ALL_SCENES);

    const shortTimeline = WrappedChapters.plan({ ...fullReport, short: true });
    assert.deepEqual(shortTimeline.scenes, S.SCENES);

    for (const reduced of [false, true]) {
      const mock = createMockCanvas();
      const draw = WrappedChapters.create(mock.canvas, fullReport, reduced);
      for (let i = 0; i < fullTimeline.scenes.length; i++) {
        let firstBaseline = null;
        for (const frame of [0, 16, 64, 127]) {
          mock.reset();
          const out = draw((i * 128 + frame) / 30);
          assert.equal(out.scene, i);
          assert.equal(mock.stats().stackDepth, 0, `WrappedChapters toybox scene ${fullTimeline.scenes[i]} stack balanced`);
          assert.ok(mock.texts.length > 0, `WrappedChapters toybox scene ${fullTimeline.scenes[i]} drew text`);
          assert.doesNotMatch(stripHonestDisclaimer(mock.texts.join(' ')), FAKE_SCENE_PERCENTILE_RE);
          if (frame === 0) firstBaseline = mock.textCalls.slice();
          else assert.deepEqual(mock.textCalls, firstBaseline, `toybox ${fullTimeline.scenes[i]} static text baseline at frame ${frame}`);
        }
      }
    }
  } finally {
    delete globalThis.ringTraces;
  }
});

test('Wiring sanity check: HTML pages, reader.mjs, share.js, and wrapped.mjs load badges, mascot, scenes, and extra-scenes before chapters.js', () => {
  const targets = [
    '../docs/index.html',
    '../local/index.html',
    '../docs/share/harzva/index.html',
    '../bin/reader.mjs',
    '../local/share.js',
    '../bin/wrapped.mjs'
  ];

  const orderedBeforeChapters = [
    'themes.js',
    'badges.js',
    'toybox-mascot.js',
    'toybox-scenes.js',
    'toybox-extra-scenes.js',
    'chapters.js'
  ];

  for (const rel of targets) {
    const content = readFileSync(new URL(rel, import.meta.url), 'utf8');
    const positions = orderedBeforeChapters.map(mod => {
      const idx = content.indexOf(mod);
      assert.ok(idx >= 0, `${rel}: must load ${mod}`);
      return { mod, idx };
    });

    const chaptersIdx = positions.at(-1).idx;
    for (let i = 0; i < positions.length - 1; i++) {
      assert.ok(
        positions[i].idx < chaptersIdx,
        `${rel}: ${positions[i].mod} (at ${positions[i].idx}) must appear BEFORE chapters.js (at ${chaptersIdx})`
      );
    }
    const scenesPos = positions.find(p => p.mod === 'toybox-scenes.js').idx;
    const extraPos = positions.find(p => p.mod === 'toybox-extra-scenes.js').idx;
    assert.ok(scenesPos < extraPos, `${rel}: toybox-extra-scenes.js must load right after toybox-scenes.js`);
  }
});
