// Interactive Word X-Ray & Projects/Deliverables Constellation engine.
// Strict offline IIFE: zero network, zero storage, pure DOM/SVG APIs, zero idle RAF.
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const MAX_FRAME_DT = 0.05;
  const PULSE_TTL_MS = 1250;
  const PULSE_MAX_CONCURRENT = 6;

  const CATEGORIES = Object.freeze([
    { id: 'all', label: '全部', short: '全部' },
    { id: 'website', label: '网站与 Web', short: '网站与 Web', glyph: 'website' },
    { id: 'software', label: '桌面与移动软件', short: '桌面/移动软件', glyph: 'software' },
    { id: 'agent-tool', label: '智能体与 CLI', short: '智能体与 CLI', glyph: 'agent-tool' },
    { id: 'media-research', label: '影音与研究', short: '影音与研究', glyph: 'media-research' }
  ]);

  const CATEGORY_MAP = new Map(CATEGORIES.map(c => [c.id, c]));

  const hasDom = () => typeof document !== 'undefined' && typeof window !== 'undefined';
  const get = id => (hasDom() ? document.getElementById(id) : null);
  const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const posNum = v => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const cleanStr = v => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
  const fmt = n => Math.round(posNum(n)).toLocaleString('zh-CN');

  function pctText(part, total) {
    const a = posNum(part);
    const b = posNum(total);
    if (!(a > 0) || !(b > 0)) return '0%';
    const p = (a * 100) / b;
    if (p < 0.1) return '<0.1%';
    return p < 10 ? p.toFixed(1) + '%' : Math.round(p) + '%';
  }

  function safeHttps(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed || !/^https:\/\/[^\s"'<>`\\]+$/i.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return '';
      return parsed.href;
    } catch {
      return '';
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function svgEl(parent, tag, attrs, text) {
    const node = document.createElementNS(NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (text != null) node.textContent = String(text);
    if (parent) parent.append(node);
    return node;
  }

  function isReducedMotion() {
    if (!hasDom() || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function isForcedColors() {
    if (!hasDom() || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(forced-colors: active)').matches;
  }

  function isDarkScheme() {
    if (!hasDom() || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // ─── Color Resolution (Theme-synced, WCAG AA, Zero Deep/Army Green) ───
  let probeCtx = null;
  let cachedPalette = null;
  let cachedPaletteKey = '';

  function parseHexOrRgb(str, fallbackRgb) {
    const c = cleanStr(str);
    let m = /^#([\da-f])([\da-f])([\da-f])$/i.exec(c);
    if (m) return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16)];
    m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(c);
    if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    m = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(c);
    if (m) return [clamp(Math.round(Number(m[1])), 0, 255), clamp(Math.round(Number(m[2])), 0, 255), clamp(Math.round(Number(m[3])), 0, 255)];
    return fallbackRgb;
  }

  function resolveRgb(cssColor, fallbackRgb) {
    const c = cleanStr(cssColor);
    if (!c) return fallbackRgb;
    if (/^(#|rgb)/i.test(c) && !/color-mix/i.test(c)) {
      return parseHexOrRgb(c, fallbackRgb);
    }
    if (hasDom()) {
      try {
        if (!probeCtx) {
          const canvas = document.createElement('canvas');
          canvas.width = 1;
          canvas.height = 1;
          probeCtx = canvas.getContext('2d', { willReadFrequently: true });
        }
        if (probeCtx) {
          probeCtx.clearRect(0, 0, 1, 1);
          probeCtx.fillStyle = `rgb(${fallbackRgb[0]},${fallbackRgb[1]},${fallbackRgb[2]})`;
          probeCtx.fillStyle = c;
          probeCtx.fillRect(0, 0, 1, 1);
          const data = probeCtx.getImageData(0, 0, 1, 1).data;
          if (data && data[3] > 0) return [data[0], data[1], data[2]];
        }
      } catch {
        // Fall through to fallback RGB
      }
    }
    return fallbackRgb;
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function invalidatePalette() {
    cachedPalette = null;
    cachedPaletteKey = '';
  }

  function readPalette() {
    const dark = isDarkScheme();
    const forced = isForcedColors();
    const skinId = (hasDom() && document.body?.dataset?.skin) || 'aurora';
    const key = `${skinId}|${dark ? 'd' : 'l'}|${forced ? 'f' : 'n'}`;
    if (cachedPalette && cachedPaletteKey === key) return cachedPalette;

    const themeObj = globalThis.WrappedThemes?.get ? globalThis.WrappedThemes.get(skinId) : null;
    const pageInks = Array.isArray(themeObj?.page) && themeObj.page.length === 3
      ? themeObj.page
      : ['#7641bd', '#43899d', '#ae419d'];

    const defaults = dark
      ? {
          page: '#111315',
          surface: '#181b1f',
          soft: '#24282c',
          selected: '#2b3034',
          heading: '#f4f4f2',
          ink: '#c8c9c8',
          muted: '#a0a2a3',
          focus: '#91b7ff',
          violet: '#ceabff',
          aqua: '#8fe5ee',
          orchid: '#ed86df',
          hairline: '#32373f'
        }
      : {
          page: '#ffffff',
          surface: '#f9f9f9',
          soft: '#f3f3f3',
          selected: '#eeefef',
          heading: '#231a31',
          ink: '#4e5052',
          muted: '#646669',
          focus: '#7146bd',
          violet: pageInks[0],
          aqua: pageInks[1],
          orchid: pageInks[2],
          hairline: '#dcdfe3'
        };

    let cs = null;
    if (hasDom() && typeof window.getComputedStyle === 'function' && document.body) {
      cs = window.getComputedStyle(document.body);
    }
    const readVar = (name, fb) => {
      const val = cs ? cleanStr(cs.getPropertyValue(name)) : '';
      return val || fb;
    };

    const page = forced ? 'Canvas' : readVar('--page', defaults.page);
    const surface = forced ? 'Canvas' : readVar('--surface', defaults.surface);
    const soft = forced ? 'Canvas' : readVar('--soft', defaults.soft);
    const selected = forced ? 'Canvas' : readVar('--selected', defaults.selected);
    const heading = forced ? 'CanvasText' : readVar('--heading', defaults.heading);
    const ink = forced ? 'CanvasText' : readVar('--ink', defaults.ink);
    const muted = forced ? 'GrayText' : readVar('--muted', defaults.muted);
    const focus = forced ? 'Highlight' : readVar('--focus', defaults.focus);
    const violet = forced ? 'Highlight' : readVar('--violet', defaults.violet);
    const aqua = forced ? 'Highlight' : readVar('--aqua', defaults.aqua);
    const orchid = forced ? 'Highlight' : readVar('--orchid', defaults.orchid);
    const hairline = forced ? 'CanvasText' : defaults.hairline;

    const pal = {
      dark,
      forced,
      skinId,
      page,
      surface,
      soft,
      selected,
      heading,
      ink,
      muted,
      focus,
      violet,
      aqua,
      orchid,
      hairline,
      pageRgb: resolveRgb(page, dark ? [17, 19, 21] : [255, 255, 255]),
      headingRgb: resolveRgb(heading, dark ? [244, 244, 242] : [35, 26, 49]),
      mutedRgb: resolveRgb(muted, dark ? [160, 162, 163] : [100, 102, 105]),
      violetRgb: resolveRgb(violet, dark ? [206, 171, 255] : [118, 65, 189]),
      aquaRgb: resolveRgb(aqua, dark ? [143, 229, 238] : [67, 137, 157]),
      orchidRgb: resolveRgb(orchid, dark ? [237, 134, 223] : [174, 65, 157]),
      hairlineRgb: resolveRgb(hairline, dark ? [50, 55, 63] : [220, 223, 227])
    };

    cachedPalette = pal;
    cachedPaletteKey = key;
    return pal;
  }

  // ─── Text Fitting (CJK-aware, Zero Overflow) ───
  let measureCtx = null;

  function estimateWidth(str, fontSize) {
    if (hasDom()) {
      try {
        if (!measureCtx) {
          const c = document.createElement('canvas');
          measureCtx = c.getContext('2d');
        }
        if (measureCtx) {
          measureCtx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Inter", sans-serif`;
          return measureCtx.measureText(str).width;
        }
      } catch {
        // Fallback to heuristic
      }
    }
    let w = 0;
    for (const ch of str) {
      const code = ch.codePointAt(0) || 0;
      if (code >= 0x2e80) w += fontSize * 0.98;
      else if (/[A-ZMW]/.test(ch)) w += fontSize * 0.68;
      else if (/[ilI1.,:;|!']/.test(ch)) w += fontSize * 0.34;
      else w += fontSize * 0.56;
    }
    return w;
  }

  function shortModelLabel(raw) {
    const s = cleanStr(raw);
    if (!s) return '';
    return s.replace(/^(?:google\/models\/|kimi-code\/|deepseek\/|codex\/|openai\/|anthropic\/)/i, '');
  }

  function fitLabel(text, maxPx, fontSize) {
    const raw = cleanStr(text);
    if (!raw) return '';
    if (estimateWidth(raw, fontSize) <= maxPx) return raw;
    const chars = Array.from(raw);
    const ell = '…';
    const ellW = estimateWidth(ell, fontSize);
    let out = '';
    for (const ch of chars) {
      if (estimateWidth(out + ch, fontSize) + ellW > maxPx) break;
      out += ch;
    }
    return (out || chars[0] || '') + ell;
  }

  function splitRootPhrase(phrase, maxPx, fontSize) {
    const raw = cleanStr(phrase);
    if (!raw) return [''];
    if (estimateWidth(raw, fontSize) <= maxPx) return [raw];
    // Prefer splitting right after Chinese punctuation if present
    const puncIdx = raw.search(/[，、。！？；,]/);
    if (puncIdx >= 2 && puncIdx < raw.length - 1) {
      const a = raw.slice(0, puncIdx + 1);
      const b = raw.slice(puncIdx + 1).trim();
      if (b) return [fitLabel(a, maxPx, fontSize), fitLabel(b, maxPx, fontSize)];
    }
    const chars = Array.from(raw);
    let line1 = '';
    let i = 0;
    while (i < chars.length && estimateWidth(line1 + chars[i], fontSize) <= maxPx) {
      line1 += chars[i];
      i += 1;
    }
    const rest = chars.slice(i).join('').trim();
    if (!rest) return [line1];
    return [line1, fitLabel(rest, maxPx, fontSize)];
  }

  // ─── UI-KB Recipe 1: Event-Driven Bounded PulseField (Zero Idle RAF) ───
  class PulseField {
    constructor({ ttlMs = PULSE_TTL_MS, maxAgeMs = 15000, maxConcurrent = PULSE_MAX_CONCURRENT, maxSeen = 128 } = {}) {
      this.ttlMs = ttlMs;
      this.maxAgeMs = maxAgeMs;
      this.maxConcurrent = maxConcurrent;
      this.maxSeen = maxSeen;
      this.seen = new Set();
      this.pulses = new Map();
    }

    ingest(ev, now = nowMs(), sampleTsMs = now, allowMotion = true) {
      if (!ev || !ev.id || this.seen.has(ev.id)) return false;
      this.seen.add(ev.id);
      if (this.seen.size > this.maxSeen) {
        this.seen.delete(this.seen.values().next().value);
      }
      const age = sampleTsMs - (ev.at != null ? ev.at : sampleTsMs);
      if (!allowMotion || age < -1000 || age > this.maxAgeMs) return false;
      const delayMs = clamp(Number(ev.delayMs) || 0, 0, 420);
      this.pulses.set(ev.id, { ev, startMs: now + delayMs });
      if (this.pulses.size > this.maxConcurrent) {
        this.pulses.delete(this.pulses.keys().next().value);
      }
      return true;
    }

    phase(id, now = nowMs()) {
      const item = this.pulses.get(id);
      if (!item) return null;
      if (now < item.startMs) return -1; // Scheduled stagger within bounded wave
      const t = (now - item.startMs) / this.ttlMs;
      if (t >= 1) {
        this.pulses.delete(id);
        return null;
      }
      return Math.max(0, t);
    }

    entries(now = nowMs()) {
      const active = [];
      for (const id of [...this.pulses.keys()]) {
        const t = this.phase(id, now);
        if (t !== null && t >= 0) {
          const item = this.pulses.get(id);
          if (item) active.push({ id, ev: item.ev, t });
        }
      }
      return active;
    }

    hasActive(now = nowMs()) {
      for (const id of [...this.pulses.keys()]) {
        this.phase(id, now);
      }
      return this.pulses.size > 0;
    }

    clear() {
      this.pulses.clear();
    }
  }

  // ─── UI-KB Recipe 2: Pixel-Locked Canvas2D + SVG Sync ResizeObserver ───
  function bindSyncStage(stageEl, canvas, svg, computeLayout, drawFrame) {
    if (!stageEl || !canvas) return { sync() {}, destroy() {} };
    let destroyed = false;

    const sync = () => {
      if (destroyed) return;
      const rect = stageEl.getBoundingClientRect ? stageEl.getBoundingClientRect() : { width: 0, height: 0 };
      const w = Math.round(stageEl.clientWidth || rect.width || 0);
      const h = Math.round(stageEl.clientHeight || rect.height || 0);
      if (w < 4 || h < 4) return;
      const dpr = Math.min((hasDom() && window.devicePixelRatio) || 1, 2);
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      if (svg) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const layout = computeLayout(w, h);
      // Synchronous paint inside the exact same resize frame — zero white flash
      drawFrame(layout, dpr, nowMs(), true);
    };

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(sync);
      ro.observe(stageEl);
    }
    const onResize = () => sync();
    if (hasDom()) window.addEventListener('resize', onResize, { passive: true });
    sync();

    return {
      sync,
      destroy() {
        destroyed = true;
        if (ro) {
          ro.disconnect();
          ro = null;
        }
        if (hasDom()) window.removeEventListener('resize', onResize);
      }
    };
  }

  // ─── UI-KB Recipe 3: PointerFocusGuard (Hover Never Steals Keyboard Focus) ───
  function createPointerFocusGuard() {
    let px = NaN;
    let py = NaN;
    let lastMove = 0;
    let lastShift = 0;
    let modality = 'pointer';

    const onMove = e => {
      if (!e || !e.isTrusted) return;
      if (Number.isNaN(px) || Math.hypot(e.clientX - px, e.clientY - py) > 0.25) {
        px = e.clientX;
        py = e.clientY;
        lastMove = nowMs();
        modality = 'pointer';
      }
    };
    const onKey = e => {
      if (e && /^(Tab|Arrow|Enter| |Home|End|Escape)/.test(e.key)) {
        modality = 'keyboard';
      }
    };
    const onShift = () => {
      lastShift = nowMs();
    };

    if (hasDom()) {
      window.addEventListener('pointermove', onMove, { capture: true, passive: true });
      window.addEventListener('keydown', onKey, { capture: true });
      window.addEventListener('scroll', onShift, { capture: true, passive: true });
      window.addEventListener('resize', onShift, { passive: true });
    }

    return {
      isGenuineHover(e) {
        if (!e || !e.isTrusted) return false;
        const t = nowMs();
        return (t - lastShift > 120) && (t - lastMove < 140);
      },
      modality() {
        return modality;
      },
      activeTarget({ hovered, focused, selected }) {
        return modality === 'keyboard'
          ? (focused || selected || hovered || null)
          : (hovered || focused || selected || null);
      },
      destroy() {
        if (!hasDom()) return;
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('scroll', onShift, true);
        window.removeEventListener('resize', onShift);
      }
    };
  }

  // ─── UI-KB Recipe 4: Single Tab-Stop Roving Tabindex ───
  function setRovingFocus(nodes, nextIndex, focusNow = true) {
    if (!nodes || !nodes.length) return;
    const clamped = clamp(nextIndex, 0, nodes.length - 1);
    for (let i = 0; i < nodes.length; i += 1) {
      nodes[i].setAttribute('tabindex', i === clamped ? '0' : '-1');
    }
    if (focusNow && nodes[clamped] && typeof nodes[clamped].focus === 'function') {
      nodes[clamped].focus({ preventScroll: true });
    }
  }

  // ─── Cubic Bézier Helper ───
  function cubicPoint(c, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    return {
      x: mt2 * mt * c.sx + 3 * mt2 * t * c.cp1x + 3 * mt * t2 * c.cp2x + t2 * t * c.ex,
      y: mt2 * mt * c.sy + 3 * mt2 * t * c.cp1y + 3 * mt * t2 * c.cp2y + t2 * t * c.ey
    };
  }

  function makeCubic(sx, sy, ex, ey) {
    const dx = ex - sx;
    return {
      sx,
      sy,
      cp1x: sx + dx * 0.46,
      cp1y: sy,
      cp2x: ex - dx * 0.46,
      cp2y: ey,
      ex,
      ey
    };
  }

  // ─── Geometric SVG Shape Glyphs (Pure DOM, Shape + Label, Never Color-Only) ───
  function appendXRayGlyph(parent, kind, color, innerInk) {
    const g = svgEl(parent, 'g', { 'aria-hidden': 'true' });
    if (kind === 'root') {
      svgEl(g, 'circle', { cx: 0, cy: 0, r: 6.5, fill: 'none', stroke: color, 'stroke-width': 1.7 });
      svgEl(g, 'circle', { cx: 0, cy: 0, r: 2.6, fill: color });
    } else if (kind === 'tool') {
      svgEl(g, 'rect', { x: -5.5, y: -5.5, width: 11, height: 11, rx: 2.5, fill: 'none', stroke: color, 'stroke-width': 1.65 });
      svgEl(g, 'circle', { cx: -2, cy: 0, r: 1.1, fill: color });
      svgEl(g, 'circle', { cx: 2, cy: 0, r: 1.1, fill: color });
    } else if (kind === 'model') {
      svgEl(g, 'polygon', { points: '0,-6.5 6.5,0 0,6.5 -6.5,0', fill: 'none', stroke: color, 'stroke-width': 1.65, 'stroke-linejoin': 'round' });
      svgEl(g, 'circle', { cx: 0, cy: 0, r: 1.8, fill: color });
    } else if (kind === 'project') {
      svgEl(g, 'polygon', { points: '0,-6.4 5.6,-3.2 5.6,3.2 0,6.4 -5.6,3.2 -5.6,-3.2', fill: 'none', stroke: color, 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
      svgEl(g, 'path', { d: 'M-5.2 -3 L0 0 L5.2 -3 M0 0 V6', fill: 'none', stroke: color, 'stroke-width': 1.25 });
    } else if (kind === 'direction') {
      svgEl(g, 'circle', { cx: 0, cy: 0, r: 6, fill: 'none', stroke: color, 'stroke-width': 1.55 });
      svgEl(g, 'polygon', { points: '2.8,-2.8 0.9,0.9 -2.8,2.8 -0.9,-0.9', fill: color });
    } else {
      svgEl(g, 'circle', { cx: 0, cy: 0, r: 5, fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-dasharray': '3 2.5' });
      if (innerInk) {
        svgEl(g, 'circle', { cx: 0, cy: 0, r: 1.4, fill: color });
      }
    }
    return g;
  }

  function appendCategoryGlyph(parent, category, color, scale = 1) {
    const g = svgEl(parent, 'g', {
      'aria-hidden': 'true',
      transform: scale !== 1 ? `scale(${scale.toFixed(2)})` : undefined
    });
    const strokeAttrs = {
      fill: 'none',
      stroke: color,
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    };
    if (category === 'website') {
      svgEl(g, 'circle', Object.assign({ cx: 0, cy: 0, r: 7 }, strokeAttrs));
      svgEl(g, 'path', Object.assign({ d: 'M-6.8 0 H6.8 M0 -7 C2.4 -4.8 3.2 -2.4 3.2 0 C3.2 2.4 2.4 4.8 0 7 C-2.4 4.8 -3.2 2.4 -3.2 0 C-3.2 -2.4 -2.4 -4.8 0 -7 Z' }, strokeAttrs, { 'stroke-width': 1.35 }));
    } else if (category === 'software') {
      svgEl(g, 'rect', Object.assign({ x: -7, y: -5.8, width: 14, height: 11.6, rx: 2.2 }, strokeAttrs));
      svgEl(g, 'path', Object.assign({ d: 'M-7 -2 H7 M-2.2 -2 V5.8' }, strokeAttrs, { 'stroke-width': 1.4 }));
    } else if (category === 'agent-tool') {
      svgEl(g, 'rect', Object.assign({ x: -7, y: -5.8, width: 14, height: 11.6, rx: 2.2 }, strokeAttrs));
      svgEl(g, 'path', Object.assign({ d: 'M-4.2 -1.2 L-1.8 1.2 L-4.2 3.4 M0.4 3.4 H4.2' }, strokeAttrs, { 'stroke-width': 1.55 }));
    } else {
      // media-research
      svgEl(g, 'circle', Object.assign({ cx: 0, cy: 0, r: 7 }, strokeAttrs));
      svgEl(g, 'polygon', { points: '3.4,-3.4 1.1,1.1 -3.4,3.4 -1.1,-1.1', fill: color });
    }
    return g;
  }

  // ─── Shared Inspector Bar Builder (Pure DOM APIs) ───
  function buildMiniBars(rows, { unit = '条', barTone = 'violet', maxItems = 4, rowClass = 'insp' } = {}) {
    const isSpine = rowClass === 'spine';
    const wrap = el('div', isSpine ? 'spine-bars' : 'insp-bars');
    const clean = (Array.isArray(rows) ? rows : []).filter(r => r && cleanStr(r.name) && posNum(r.count) > 0).slice(0, maxItems);
    if (!clean.length) return null;
    const peak = Math.max(1, ...clean.map(r => posNum(r.count)));
    const colorMap = { violet: 'var(--violet)', aqua: 'var(--aqua)', orchid: 'var(--orchid)' };
    for (const item of clean) {
      const row = el('div', isSpine ? 'spine-row' : 'insp-bar-row');
      const label = el('span', isSpine ? 'spine-label' : 'insp-bar-label', cleanStr(item.name));
      label.title = cleanStr(item.fullName || item.name);
      const val = el('span', isSpine ? 'spine-val' : 'insp-bar-val', fmt(item.count) + (unit ? ' ' + unit : ''));
      const track = el('span', isSpine ? 'spine-track' : 'insp-bar-track');
      track.setAttribute('aria-hidden', 'true');
      const fill = el('i', isSpine ? 'spine-fill' : 'insp-bar-fill');
      fill.style.setProperty('--bar-width', (posNum(item.count) / peak * 100).toFixed(1) + '%');
      if (colorMap[barTone]) fill.style.setProperty('--bar-color', colorMap[barTone]);
      track.append(fill);
      // Grid order: Row 1 = [label, val], Row 2 (grid-column: 1/-1) = [track]
      row.append(label, val, track);
      wrap.append(row);
    }
    return wrap;
  }

  function buildMetricGrid(items) {
    const grid = el('div', 'insp-metrics');
    for (const item of items) {
      const box = el('div', 'insp-stat');
      box.append(el('span', 'insp-stat-k', item.k), el('strong', 'insp-stat-v', item.v));
      grid.append(box);
    }
    return grid;
  }

  // ─── Global Lifecycle State ───
  let globalBound = false;
  let globalGuard = null;
  let globalPrefs = { projects: true, pricing: true, traces: true };
  let colorSchemeMq = null;
  let reducedMotionMq = null;
  let forcedColorsMq = null;

  // ─── Word X-Ray State ───
  const xray = {
    report: null,
    rawTraces: null,
    wordKeys: [],
    pillKeys: [],
    activeWord: '',
    selectedNodeId: null, // null -> root summary; otherwise 'tool:...' | 'model:...' | 'project:...' | 'direction:...'
    hoveredNodeId: null,
    focusedNodeIdx: 0,
    layout: null,
    stageEl: null,
    canvas: null,
    ctx: null,
    svg: null,
    stageBinding: null,
    svgListenersBound: false,
    pulseField: new PulseField({ ttlMs: PULSE_TTL_MS, maxConcurrent: PULSE_MAX_CONCURRENT }),
    pulseSeq: 0,
    rafId: null,
    lastFrameMs: 0,
    nodeEls: [],
    nodeMap: new Map(),
    prefs: { projects: true, pricing: true, traces: true }
  };

  // ─── Portfolio Constellation & Bento Gallery State ───
  const pf = {
    report: null,
    data: null,
    activeCategory: 'all',
    sortBy: 'inputs', // 'inputs' | 'sessions'
    selectedId: null, // project id or null (overview)
    expandedId: null, // currently expanded bento card drawer id or null
    hoveredId: null,
    focusedNodeIdx: 0,
    layout: null,
    stageEl: null,
    canvas: null,
    ctx: null,
    svg: null,
    stageBinding: null,
    svgListenersBound: false,
    pulseField: new PulseField({ ttlMs: PULSE_TTL_MS, maxConcurrent: PULSE_MAX_CONCURRENT }),
    pulseSeq: 0,
    rafId: null,
    lastFrameMs: 0,
    nodeEls: [],
    nodeMap: new Map(),
    listButtons: new Map(),
    cardRefs: new Map(),
    prefs: { projects: true, pricing: true, traces: true }
  };

  // ─── Shared Helpers for Prefs Resolution ───
  function resolvePrefs(report, options) {
    const src = (options && options.prefs) || (report && report.sharePrefs) || null;
    if (!src || typeof src !== 'object') {
      return {
        projects: report?.portfolio?.projectsRedacted ? false : true,
        pricing: report?.pricingHidden ? false : true,
        traces: true
      };
    }
    return {
      projects: src.projects !== false && !report?.portfolio?.projectsRedacted,
      pricing: src.pricing !== false && !report?.pricingHidden,
      traces: src.traces !== false
    };
  }

  // ─── Stage Canvas + SVG Element Mount/Reuse ───
  function ensureStageLayers(stageEl, canvasClass, svgClass, ariaLabel) {
    if (!stageEl) return { canvas: null, ctx: null, svg: null };
    let canvas = stageEl.querySelector(`canvas.${canvasClass}`);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = canvasClass;
      canvas.setAttribute('aria-hidden', 'true');
      stageEl.prepend(canvas);
    }
    let svg = stageEl.querySelector(`svg.${svgClass}`);
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', svgClass);
      svg.setAttribute('role', 'group');
      svg.setAttribute('aria-label', ariaLabel);
      stageEl.append(svg);
    }
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    return { canvas, ctx, svg };
  }

  // =========================================================================
  // EXPERIENCE 1: WORD & PHRASE X-RAY (4-Column Flow Stage + 300px Inspector)
  // =========================================================================

  function extractWordTraces(report) {
    if (!report || typeof report !== 'object') return null;
    const raw = report.insights?.wordTraces || report.archive?.wordTraces || report.wordTraces;
    if (!raw || typeof raw !== 'object') return null;
    const normalized = new Map();
    for (const [k, v] of Object.entries(raw)) {
      const key = cleanStr(k);
      if (!key || !v || typeof v !== 'object') continue;
      const count = Math.trunc(posNum(v.count));
      if (!(count > 0)) continue;
      const normList = arr => (Array.isArray(arr) ? arr : [])
        .map(item => ({
          name: cleanStr(item?.name),
          count: Math.trunc(posNum(item?.count ?? item?.sessions ?? item?.inputs)),
          direction: cleanStr(item?.direction || '')
        }))
        .filter(item => item.name && item.count > 0)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      normalized.set(key, {
        word: key,
        count,
        sessions: Math.trunc(posNum(v.sessions)) || 1,
        followPct: clamp(Math.round(posNum(v.followPct)), 0, 100),
        nightPct: clamp(Math.round(posNum(v.nightPct)), 0, 100),
        topIntent: cleanStr(v.topIntent || v.intent || ''),
        modelMatchedSessions: Math.trunc(posNum(v.modelMatchedSessions ?? v.matchedSessions)),
        tools: normList(v.tools),
        models: normList(v.models),
        projects: normList(v.projects),
        domains: normList(v.domains)
      });
    }
    return normalized.size ? normalized : null;
  }

  function buildPillOrder(report, tracesMap) {
    const ordered = [];
    const seen = new Set();
    const push = key => {
      const k = cleanStr(key);
      if (!k || seen.has(k) || !tracesMap.has(k)) return;
      seen.add(k);
      ordered.push(k);
    };

    // 1. Top spoken phrases first (继续, 看看, 再就是, continue, 直接, 帮我)
    const phrases = Array.isArray(report?.insights?.phrases) ? report.insights.phrases : [];
    for (const p of phrases.slice(0, 6)) push(p?.name);

    // 2. Author signature quote if traced
    if (report?.signature?.phrase) push(report.signature.phrase);

    // 3. Top traced keywords from word cloud up to 12 curated quick tabs
    const cloud = Array.isArray(report?.insights?.wordCloud) ? report.insights.wordCloud : [];
    for (const w of cloud) {
      if (ordered.length >= 12) break;
      push(w?.name);
    }

    // 4. Fallback: any remaining traced keys sorted by count
    if (ordered.length < 10) {
      const rest = [...tracesMap.values()].sort((a, b) => b.count - a.count);
      for (const item of rest) {
        if (ordered.length >= 12) break;
        push(item.word);
      }
    }
    return ordered;
  }

  function resolveWordKey(word, tracesMap) {
    if (!tracesMap || !tracesMap.size) return '';
    const cleaned = cleanStr(word).replace(/^[「『"']+|[」』"']+$/g, '').replace(/\s*\n\s*/g, '').trim();
    if (!cleaned) return '';
    if (tracesMap.has(cleaned)) return cleaned;
    const lower = cleaned.toLowerCase();
    for (const k of tracesMap.keys()) {
      if (k.toLowerCase() === lower) return k;
    }
    return '';
  }

  function xrayUsesDirections(trace) {
    if (!trace) return true;
    if (!xray.prefs.projects) return true;
    if (xray.report?.portfolio?.projectsRedacted) return true;
    return !trace.projects || trace.projects.length === 0;
  }

  function stopXRayRaf() {
    if (xray.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(xray.rafId);
    }
    xray.rafId = null;
    if (xray.stageEl) {
      xray.stageEl.dataset.rafActive = 'false';
      xray.stageEl.dataset.activePulses = '0';
    }
  }

  function startXRayRafIfNeeded() {
    if (!hasDom() || typeof requestAnimationFrame !== 'function') {
      stopXRayRaf();
      return;
    }
    const hidden = typeof document !== 'undefined' && Boolean(document.hidden);
    if (isReducedMotion() || hidden || !xray.layout || !xray.pulseField.hasActive(nowMs())) {
      stopXRayRaf();
      return;
    }
    if (xray.rafId !== null) return;
    if (xray.stageEl) xray.stageEl.dataset.rafActive = 'true';
    xray.lastFrameMs = nowMs();

    const tick = ts => {
      xray.rafId = null;
      const dt = Math.min(MAX_FRAME_DT, Math.max(0, (ts - xray.lastFrameMs) / 1000));
      xray.lastFrameMs = ts;
      void dt;
      const isHidden = typeof document !== 'undefined' && Boolean(document.hidden);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (isReducedMotion() || isHidden || !xray.layout || !xray.pulseField.hasActive(ts)) {
        if (xray.layout) drawXRayCanvas(xray.layout, dpr, ts);
        stopXRayRaf();
        return;
      }
      drawXRayCanvas(xray.layout, dpr, ts);
      xray.rafId = requestAnimationFrame(tick);
    };
    xray.rafId = requestAnimationFrame(tick);
  }

  function computeXRayLayout(w, h) {
    const trace = xray.rawTraces?.get(xray.activeWord);
    if (!trace) return null;

    const useDir = xrayUsesDirections(trace);
    const tools = trace.tools.slice(0, 5);
    const models = trace.models.slice(0, 5);
    const targets = (useDir ? trace.domains : trace.projects).slice(0, 5);

    const padX = clamp(Math.round(w * 0.02), 12, 20);
    const availW = Math.max(360, w - padX * 2);
    const nodeW = clamp(Math.floor(availW * 0.19), 110, 166);
    const colGap = Math.max(24, (availW - nodeW * 4) / 3);
    const colX = [
      padX + nodeW * 0.5,
      padX + nodeW * 1.5 + colGap,
      padX + nodeW * 2.5 + colGap * 2,
      padX + nodeW * 3.5 + colGap * 3
    ];

    const headerY = 22;
    const topY = 44;
    const botY = h - 16;
    const usableH = Math.max(200, botY - topY);

    const nodes = [];
    const byCol = [[], [], [], []];

    // Col 0: Root Word / Phrase Anchor
    const rootH = trace.word.length > 6 ? 84 : 74;
    const rootNode = {
      id: 'root',
      col: 0,
      kind: 'root',
      name: trace.word,
      count: trace.count,
      sub: `${fmt(trace.count)} 条 · ${fmt(trace.sessions)} 场`,
      share: 1,
      x: colX[0],
      y: topY + usableH * 0.5,
      w: nodeW,
      h: rootH,
      data: trace
    };
    nodes.push(rootNode);
    byCol[0].push(rootNode);

    function placeColumn(colIdx, items, kind, unit, emptyLabel) {
      const list = items.length ? items : [{ name: emptyLabel, count: 0, empty: true }];
      const n = list.length;
      const gap = n >= 5 ? 9 : 12;
      const cardH = clamp(Math.floor((usableH - gap * (n - 1)) / n), 44, 58);
      const totalH = cardH * n + gap * (n - 1);
      const startY = topY + (usableH - totalH) * 0.5 + cardH * 0.5;
      const maxC = Math.max(1, ...list.map(it => posNum(it.count)));
      const sumC = list.reduce((s, it) => s + posNum(it.count), 0) || 1;

      list.forEach((it, i) => {
        const node = {
          id: it.empty ? `${kind}:empty` : `${kind}:${it.name}`,
          col: colIdx,
          kind: it.empty ? 'empty' : kind,
          name: it.name,
          count: posNum(it.count),
          direction: it.direction || '',
          sub: it.empty ? '当前日志未包含' : `${fmt(it.count)} ${unit} · ${pctText(it.count, (kind === 'tool' || kind === 'model') ? trace.count : sumC)}`,
          share: it.empty ? 0 : posNum(it.count) / maxC,
          empty: Boolean(it.empty),
          x: colX[colIdx],
          y: startY + i * (cardH + gap),
          w: nodeW,
          h: cardH,
          data: it
        };
        nodes.push(node);
        byCol[colIdx].push(node);
      });
    }

    placeColumn(1, tools, 'tool', '条', '未识别智能体');
    placeColumn(2, models, 'model', '条', '未记录模型');
    placeColumn(3, targets, useDir ? 'direction' : 'project', '条', useDir ? '未匹配方向' : '未记录工程');

    // Build weighted cubic Bézier ribbons (clean editorial fan, zero spaghetti)
    const edges = [];
    const addEdge = (fromNode, toNode, weight, tone) => {
      if (!fromNode || !toNode || fromNode.empty || toNode.empty) return;
      const id = `${fromNode.id}->${toNode.id}`;
      const curve = makeCubic(
        fromNode.x + fromNode.w * 0.5,
        fromNode.y,
        toNode.x - toNode.w * 0.5,
        toNode.y
      );
      edges.push({ id, from: fromNode.id, to: toNode.id, colFrom: fromNode.col, weight: clamp(weight, 0.1, 1), tone, curve });
    };

    // Col 0 -> Col 1: root fans cleanly to all active tools
    for (const tNode of byCol[1]) {
      addEdge(rootNode, tNode, tNode.share, 'violet');
    }

    // Col 1 -> Col 2 & Col 2 -> Col 3: rank-aligned spine + top cross-links (truthful marginal flow, <= 8 ribbons/gap)
    function connectAdjacentCols(leftNodes, rightNodes, tone) {
      const L = leftNodes.filter(n => !n.empty);
      const R = rightNodes.filter(n => !n.empty);
      if (!L.length || !R.length) return;
      const seenPairs = new Set();
      const link = (a, b) => {
        const key = `${a.id}|${b.id}`;
        if (seenPairs.has(key)) return;
        seenPairs.add(key);
        addEdge(a, b, Math.sqrt(a.share * b.share), tone);
      };
      // Primary top-to-top anchor links
      for (let i = 0; i < L.length; i += 1) {
        const rIdx = Math.min(R.length - 1, Math.round(i * (R.length - 1) / Math.max(1, L.length - 1)));
        link(L[i], R[rIdx]);
        if (i === 0 && R.length > 1) link(L[0], R[1]);
        if (i === 1 && R.length > 0) link(L[1], R[0]);
      }
      // Ensure every right node has at least one incoming ribbon
      for (let j = 0; j < R.length; j += 1) {
        const hasIn = edges.some(e => e.to === R[j].id);
        if (!hasIn) {
          const lIdx = Math.min(L.length - 1, Math.round(j * (L.length - 1) / Math.max(1, R.length - 1)));
          link(L[lIdx], R[j]);
        }
      }
    }

    connectAdjacentCols(byCol[1], byCol[2], 'aqua');
    connectAdjacentCols(byCol[2], byCol[3], 'orchid');

    const colLabels = ['选中词条', '智能体 / 工具', '主力模型', useDir ? '协作方向' : '落地工程'];
    return { w, h, headerY, colX, colLabels, nodeW, nodes, byCol, edges, useDir, trace };
  }

  function getActiveXRayTargetId() {
    const focusedEl = xray.nodeEls[xray.focusedNodeIdx];
    const focusedId = (hasDom() && xray.svg && xray.svg.contains(document.activeElement) && focusedEl)
      ? focusedEl.dataset.nodeId
      : null;
    if (globalGuard) {
      return globalGuard.activeTarget({
        hovered: xray.hoveredNodeId,
        focused: focusedId,
        selected: xray.selectedNodeId
      });
    }
    return xray.hoveredNodeId || xray.selectedNodeId || null;
  }

  function computeHighlightedXRaySets(layout, targetId) {
    const activeNodes = new Set();
    const activeEdges = new Set();
    if (!layout || !targetId || targetId === 'root') {
      return { filtering: false, activeNodes, activeEdges };
    }
    activeNodes.add('root');
    activeNodes.add(targetId);
    // Walk incident edges forward and backward cleanly
    for (const e of layout.edges) {
      if (e.from === targetId || e.to === targetId) {
        activeEdges.add(e.id);
        activeNodes.add(e.from);
        activeNodes.add(e.to);
      }
    }
    // Also highlight root -> col1 bridge if target is in col2 or col3
    for (const e of layout.edges) {
      if (e.from === 'root' && activeNodes.has(e.to)) {
        activeEdges.add(e.id);
      } else if (activeNodes.has(e.from) && activeNodes.has(e.to)) {
        activeEdges.add(e.id);
      }
    }
    return { filtering: true, activeNodes, activeEdges };
  }

  function drawXRayCanvas(layout, dpr, now) {
    const ctx = xray.ctx;
    if (!layout || !ctx) return;
    const pal = readPalette();
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, layout.w, layout.h);

    // Subtle editorial header rule (flat, zero gradients, zero shadowBlur)
    ctx.strokeStyle = rgba(pal.hairlineRgb, pal.dark ? 0.65 : 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, 33.5);
    ctx.lineTo(layout.w - 12, 33.5);
    ctx.stroke();

    const targetId = getActiveXRayTargetId();
    const hl = computeHighlightedXRaySets(layout, targetId);

    const toneRgb = tone => (tone === 'aqua' ? pal.aquaRgb : tone === 'orchid' ? pal.orchidRgb : pal.violetRgb);

    // Draw weighted cubic Bézier ribbons
    for (const edge of layout.edges) {
      const rgb = toneRgb(edge.tone);
      const isLit = !hl.filtering || hl.activeEdges.has(edge.id);
      const baseAlpha = edge.colFrom === 0 ? (0.24 + edge.weight * 0.34) : (0.16 + edge.weight * 0.26);
      const alpha = hl.filtering ? (isLit ? Math.min(0.84, baseAlpha + 0.32) : 0.08) : baseAlpha;
      const lw = (1.3 + edge.weight * 3.8) + (hl.filtering && isLit ? 0.85 : 0);

      ctx.save();
      ctx.strokeStyle = pal.forced ? (isLit ? 'Highlight' : 'GrayText') : rgba(rgb, alpha);
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(edge.curve.sx, edge.curve.sy);
      ctx.bezierCurveTo(
        edge.curve.cp1x, edge.curve.cp1y,
        edge.curve.cp2x, edge.curve.cp2y,
        edge.curve.ex, edge.curve.ey
      );
      ctx.stroke();

      // Subtle directional arrival dot at target port
      if (isLit) {
        ctx.fillStyle = pal.forced ? 'Highlight' : rgba(rgb, Math.min(0.92, alpha + 0.2));
        ctx.beginPath();
        ctx.arc(edge.curve.ex - 1.5, edge.curve.ey, Math.min(3.2, 1.8 + edge.weight * 1.1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw bounded comet pulses (0..0.72 curve travel, 0.72..1.0 single arrival ring, ZERO shadowBlur)
    const activePulses = xray.pulseField.entries(now);
    if (xray.stageEl) xray.stageEl.dataset.activePulses = String(activePulses.length);

    const edgeById = new Map(layout.edges.map(e => [e.id, e]));
    for (const item of activePulses) {
      const edge = edgeById.get(item.ev.edgeId);
      if (!edge) continue;
      const rgb = toneRgb(edge.tone);
      const color = pal.forced ? 'Highlight' : rgba(rgb, 0.96);
      const t = item.t;
      if (t <= 0.72) {
        const u = t / 0.72;
        const head = cubicPoint(edge.curve, u);
        const mid = cubicPoint(edge.curve, Math.max(0, u - 0.09));
        const tail = cubicPoint(edge.curve, Math.max(0, u - 0.18));

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = pal.forced ? 'Highlight' : rgba(rgb, 0.35);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(mid.x, mid.y);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(mid.x, mid.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();

        ctx.fillStyle = pal.forced ? 'Highlight' : pal.page;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        const rp = (t - 0.72) / 0.28;
        ctx.save();
        ctx.strokeStyle = pal.forced ? 'Highlight' : rgba(rgb, Math.max(0, 1 - rp));
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(edge.curve.ex, edge.curve.ey, 3.5 + rp * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function updateXRaySvgStyles() {
    const layout = xray.layout;
    if (!layout || !xray.svg) return;
    const pal = readPalette();
    const targetId = getActiveXRayTargetId();
    const hl = computeHighlightedXRaySets(layout, targetId);

    for (const g of xray.nodeEls) {
      const id = g.dataset.nodeId;
      const node = xray.nodeMap.get(id);
      if (!node) continue;
      const rect = g.querySelector('rect.xray-node-bg');
      if (!rect) continue;

      const isSelected = xray.selectedNodeId === id || (xray.selectedNodeId === null && id === 'root');
      const isHovered = xray.hoveredNodeId === id;
      const isLit = !hl.filtering || hl.activeNodes.has(id);

      const accent = node.kind === 'model' ? pal.aqua
        : (node.kind === 'project' || node.kind === 'direction') ? pal.orchid
        : node.kind === 'empty' ? pal.hairline
        : pal.violet;

      const fill = isSelected ? pal.selected : (isHovered ? pal.soft : pal.page);
      const stroke = isSelected ? accent : (isHovered ? accent : (node.kind === 'root' ? accent : pal.hairline));
      const sw = isSelected ? 2 : (isHovered || node.kind === 'root' ? 1.5 : 1);

      rect.setAttribute('fill', fill);
      rect.setAttribute('stroke', stroke);
      rect.setAttribute('stroke-width', String(sw));
      g.setAttribute('aria-pressed', String(xray.selectedNodeId === id));
      g.style.opacity = isLit ? '1' : '0.76';
    }
  }

  function renderXRaySvg(layout) {
    const svg = xray.svg;
    if (!svg || !layout) return;
    const hadFocus = hasDom() && svg.contains(document.activeElement);
    const pal = readPalette();
    svg.setAttribute('viewBox', `0 0 ${layout.w} ${layout.h}`);
    svg.replaceChildren();
    xray.nodeEls = [];
    xray.nodeMap.clear();

    // Column headers
    const headG = svgEl(svg, 'g', { 'aria-hidden': 'true' });
    layout.colLabels.forEach((label, ci) => {
      svgEl(headG, 'text', {
        x: layout.colX[ci],
        y: layout.headerY,
        'text-anchor': 'middle',
        fill: ci === 0 ? pal.violet : pal.muted,
        'font-size': 11,
        'font-weight': ci === 0 ? 640 : 580,
        'letter-spacing': '0.03em'
      }, label);
    });

    const interactiveNodes = layout.nodes.filter(n => !n.empty);
    xray.focusedNodeIdx = clamp(xray.focusedNodeIdx, 0, Math.max(0, interactiveNodes.length - 1));
    const innerInk = pal.dark ? '#111315' : '#ffffff';

    let interIdx = 0;
    for (const node of layout.nodes) {
      const rx = node.x - node.w * 0.5;
      const ry = node.y - node.h * 0.5;
      const accent = node.kind === 'model' ? pal.aqua
        : (node.kind === 'project' || node.kind === 'direction') ? pal.orchid
        : node.kind === 'empty' ? pal.hairline
        : pal.violet;

      if (node.empty) {
        const eg = svgEl(svg, 'g', { 'aria-hidden': 'true' });
        svgEl(eg, 'rect', {
          x: rx, y: ry, width: node.w, height: node.h, rx: 4,
          fill: pal.surface, stroke: pal.hairline, 'stroke-width': 1, 'stroke-dasharray': '4 3'
        });
        svgEl(eg, 'text', {
          x: node.x, y: node.y - 3, 'text-anchor': 'middle',
          fill: pal.muted, 'font-size': 12, 'font-weight': 520
        }, fitLabel(node.name, node.w - 16, 12));
        svgEl(eg, 'text', {
          x: node.x, y: node.y + 13, 'text-anchor': 'middle',
          fill: pal.muted, 'font-size': 10
        }, node.sub);
        continue;
      }

      const myIdx = interIdx;
      interIdx += 1;
      const roleDesc = node.kind === 'root' ? '词条起点'
        : node.kind === 'tool' ? '智能体'
        : node.kind === 'model' ? '模型'
        : node.kind === 'project' ? '工程' : '协作方向';
      const aria = `${roleDesc} ${node.name}，${node.sub}，按回车查看详情`;

      const g = svgEl(svg, 'g', {
        class: 'xray-node',
        role: 'button',
        tabindex: myIdx === xray.focusedNodeIdx ? '0' : '-1',
        'data-node-id': node.id,
        'data-node-idx': myIdx,
        'data-col': node.col,
        'aria-label': aria,
        'aria-pressed': String(xray.selectedNodeId === node.id)
      });

      svgEl(g, 'rect', {
        class: 'xray-node-bg',
        x: rx, y: ry, width: node.w, height: node.h, rx: 4,
        fill: pal.page, stroke: pal.hairline, 'stroke-width': 1
      });

      if (node.kind === 'root') {
        const glyphHost = svgEl(g, 'g', { transform: `translate(${node.x}, ${ry + 16})` });
        appendXRayGlyph(glyphHost, 'root', accent, innerInk);
        const lines = splitRootPhrase('「' + node.name + '」', node.w - 18, 13.5);
        if (lines.length === 1) {
          svgEl(g, 'text', {
            x: node.x, y: ry + 41, 'text-anchor': 'middle',
            fill: pal.heading, 'font-size': 13.5, 'font-weight': 660
          }, lines[0]);
          svgEl(g, 'text', {
            x: node.x, y: ry + 60, 'text-anchor': 'middle',
            fill: pal.muted, 'font-size': 10.5
          }, fitLabel(node.sub, node.w - 14, 10.5));
        } else {
          svgEl(g, 'text', {
            x: node.x, y: ry + 37, 'text-anchor': 'middle',
            fill: pal.heading, 'font-size': 12.5, 'font-weight': 660
          }, lines[0]);
          svgEl(g, 'text', {
            x: node.x, y: ry + 53, 'text-anchor': 'middle',
            fill: pal.heading, 'font-size': 12.5, 'font-weight': 660
          }, lines[1]);
          svgEl(g, 'text', {
            x: node.x, y: ry + 71, 'text-anchor': 'middle',
            fill: pal.muted, 'font-size': 10
          }, fitLabel(node.sub, node.w - 14, 10));
        }
      } else {
        const glyphHost = svgEl(g, 'g', { transform: `translate(${rx + 15}, ${node.y - 2})` });
        appendXRayGlyph(glyphHost, node.kind, accent, innerInk);

        const textX = rx + 27;
        const maxTextW = Math.max(48, node.w - 40);
        const cardLabel = node.kind === 'model' ? shortModelLabel(node.name) : node.name;
        svgEl(g, 'text', {
          x: textX, y: ry + node.h * 0.43,
          fill: pal.heading, 'font-size': 12.5, 'font-weight': 600
        }, fitLabel(cardLabel, maxTextW, 12.5));
        svgEl(g, 'text', {
          x: textX, y: ry + node.h * 0.74,
          fill: pal.muted, 'font-size': 10.5
        }, fitLabel(node.sub, maxTextW, 10.5));

        // Clean proportional micro-bar along bottom edge
        const barW = Math.max(4, (node.w - 12) * clamp(node.share, 0.05, 1));
        svgEl(g, 'rect', {
          x: rx + 6, y: ry + node.h - 4.5, width: barW, height: 2.2, rx: 1,
          fill: accent, opacity: 0.72, 'aria-hidden': 'true'
        });
      }

      xray.nodeEls.push(g);
      xray.nodeMap.set(node.id, node);
    }

    updateXRaySvgStyles();

    if (hadFocus && xray.nodeEls[xray.focusedNodeIdx]) {
      xray.nodeEls[xray.focusedNodeIdx].focus({ preventScroll: true });
    }
  }

  function launchXRayWave(layout) {
    if (!layout || isReducedMotion() || (hasDom() && document.hidden)) return;
    xray.pulseField.clear();
    const t0 = nowMs();
    // Pick top 2 weighted ribbons per column gap (<= 6 concurrent total)
    for (let col = 0; col <= 2; col += 1) {
      const colEdges = layout.edges
        .filter(e => e.colFrom === col)
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 2);
      colEdges.forEach((edge, i) => {
        xray.pulseSeq += 1;
        xray.pulseField.ingest({
          id: `xray-${xray.pulseSeq}`,
          edgeId: edge.id,
          delayMs: col * 145 + i * 55,
          at: t0
        }, t0, t0, true);
      });
    }
    startXRayRafIfNeeded();
  }

  function launchXRayNodePulse(layout, nodeId) {
    if (!layout || !nodeId || isReducedMotion() || (hasDom() && document.hidden)) return;
    xray.pulseField.clear();
    const t0 = nowMs();
    const incident = layout.edges
      .filter(e => e.from === nodeId || e.to === nodeId)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, PULSE_MAX_CONCURRENT);
    incident.forEach((edge, i) => {
      xray.pulseSeq += 1;
      xray.pulseField.ingest({
        id: `xray-node-${xray.pulseSeq}`,
        edgeId: edge.id,
        delayMs: i * 45,
        at: t0
      }, t0, t0, true);
    });
    startXRayRafIfNeeded();
  }

  function bindXRaySvgEvents() {
    const svg = xray.svg;
    if (!svg || xray.svgListenersBound) return;
    xray.svgListenersBound = true;

    svg.addEventListener('click', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-node-id]') : null;
      if (!nodeEl) return;
      const id = nodeEl.dataset.nodeId;
      const idx = Number(nodeEl.dataset.nodeIdx) || 0;
      xray.focusedNodeIdx = idx;
      setRovingFocus(xray.nodeEls, idx, false);
      if (id === 'root' || xray.selectedNodeId === id) {
        xray.selectedNodeId = null;
      } else {
        xray.selectedNodeId = id;
        launchXRayNodePulse(xray.layout, id);
      }
      updateXRaySvgStyles();
      renderXRayInspector();
      if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
    });

    svg.addEventListener('pointermove', e => {
      if (!globalGuard || !globalGuard.isGenuineHover(e)) return;
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-node-id]') : null;
      const nextId = nodeEl ? nodeEl.dataset.nodeId : null;
      if (nextId === xray.hoveredNodeId) return;
      xray.hoveredNodeId = nextId;
      // Mutate SVG attributes in place — NEVER rebuild DOM or steal keyboard focus
      updateXRaySvgStyles();
      if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
    });

    svg.addEventListener('pointerleave', () => {
      if (xray.hoveredNodeId !== null) {
        xray.hoveredNodeId = null;
        updateXRaySvgStyles();
        if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      }
    });

    svg.addEventListener('focusin', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-node-id]') : null;
      if (!nodeEl) return;
      const idx = Number(nodeEl.dataset.nodeIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < xray.nodeEls.length) {
        xray.focusedNodeIdx = idx;
        setRovingFocus(xray.nodeEls, idx, false);
        updateXRaySvgStyles();
        if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      }
    });

    svg.addEventListener('keydown', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-node-id]') : null;
      if (!nodeEl || !xray.nodeEls.length || !xray.layout) return;
      const curIdx = Number(nodeEl.dataset.nodeIdx) || 0;
      const curCol = Number(nodeEl.dataset.col) || 0;
      const total = xray.nodeEls.length;

      const moveTo = nextIdx => {
        e.preventDefault();
        xray.focusedNodeIdx = clamp(nextIdx, 0, total - 1);
        setRovingFocus(xray.nodeEls, xray.focusedNodeIdx, true);
        updateXRaySvgStyles();
        if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      };

      if (e.key === 'ArrowDown') {
        moveTo((curIdx + 1) % total);
      } else if (e.key === 'ArrowUp') {
        moveTo((curIdx - 1 + total) % total);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        // Jump across populated columns cleanly
        for (let step = 1; step <= 4; step += 1) {
          const targetCol = (curCol + dir * step + 4) % 4;
          const colMatches = xray.nodeEls.filter(elNode => Number(elNode.dataset.col) === targetCol);
          if (colMatches.length) {
            const targetEl = colMatches[0];
            moveTo(Number(targetEl.dataset.nodeIdx) || 0);
            break;
          }
        }
      } else if (e.key === 'Home') {
        moveTo(0);
      } else if (e.key === 'End') {
        moveTo(total - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const id = nodeEl.dataset.nodeId;
        xray.selectedNodeId = (id === 'root' || xray.selectedNodeId === id) ? null : id;
        if (xray.selectedNodeId) launchXRayNodePulse(xray.layout, xray.selectedNodeId);
        updateXRaySvgStyles();
        renderXRayInspector();
        if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      } else if (e.key === 'Escape') {
        e.preventDefault();
        xray.selectedNodeId = null;
        xray.focusedNodeIdx = 0;
        setRovingFocus(xray.nodeEls, 0, true);
        updateXRaySvgStyles();
        renderXRayInspector();
        if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      }
    });
  }

  function renderXRayInspector() {
    const host = get('xray-inspector');
    const trace = xray.rawTraces?.get(xray.activeWord);
    if (!host || !trace) return;
    host.replaceChildren();

    const useDir = xrayUsesDirections(trace);
    const node = xray.selectedNodeId ? xray.nodeMap.get(xray.selectedNodeId) : null;

    if (!node || node.kind === 'root') {
      host.append(
        el('p', 'insp-eyebrow', 'WORD X-RAY · 词条穿透'),
        el('h4', 'insp-title', '「' + trace.word + '」'),
        el('p', 'insp-sub', trace.topIntent
          ? `高频关联动作：${trace.topIntent} · 覆盖 ${fmt(trace.sessions)} 场会话`
          : `共命中 ${fmt(trace.count)} 条输入，覆盖 ${fmt(trace.sessions)} 场会话`)
      );

      host.append(buildMetricGrid([
        { k: '命中消息', v: fmt(trace.count) + ' 条' },
        { k: '涉及会话', v: fmt(trace.sessions) + ' 场' },
        { k: '追问占比', v: trace.followPct + '%' },
        { k: '夜间占比', v: trace.nightPct + '%' }
      ]));

      const addGroup = (title, items, unit, tone, colKey) => {
        const bars = buildMiniBars(items, { unit, barTone: tone, maxItems: 3 });
        if (!bars) return;
        const g = el('div', 'insp-group');
        g.dataset.col = colKey;
        g.append(el('h5', 'insp-group-title', title), bars);
        host.append(g);
      };

      addGroup('主要智能体', trace.tools, '条', 'violet', 'tools');
      addGroup('高频模型', trace.models, '条', 'aqua', 'models');
      addGroup(useDir ? '协作方向' : '落地工程', useDir ? trace.domains : trace.projects, '条', 'orchid', useDir ? 'domains' : 'projects');

      let noteText = '';
      if (trace.modelMatchedSessions > 0 && trace.sessions > 0) {
        noteText = `模型归因覆盖 ${fmt(trace.modelMatchedSessions)} / ${fmt(trace.sessions)} 场会话（${pctText(trace.modelMatchedSessions, trace.sessions)}）。`;
      } else if (!trace.models.length) {
        noteText = '当前记录未包含会话级模型日志，仅展示智能体与主题分布。';
      }
      if (useDir && !xray.prefs.projects) {
        noteText += (noteText ? ' ' : '') + '已隐藏具体工程名，右列自动切换为协作方向。';
      } else {
        noteText += (noteText ? ' ' : '') + '点左侧任意节点可原地切换节点详情。';
      }
      host.append(el('p', 'insp-note', noteText));
      return;
    }

    // Node-focused Swap-In Inspector View (300px constant width, ΔcanvasWidth === 0px)
    const eyebrowMap = {
      tool: 'AGENT NODE · 智能体节点',
      model: 'MODEL NODE · 模型节点',
      project: 'PROJECT NODE · 工程节点',
      direction: 'DIRECTION NODE · 方向节点'
    };
    host.append(
      el('p', 'insp-eyebrow', eyebrowMap[node.kind] || 'NODE DETAIL'),
      el('h4', 'insp-title', node.name)
    );

    const actions = el('div', 'insp-actions');
    const resetBtn = el('button', 'text-button insp-reset', `← 返回「${fitLabel(trace.word, 120, 12)}」总览`);
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      xray.selectedNodeId = null;
      updateXRaySvgStyles();
      renderXRayInspector();
      if (xray.layout) drawXRayCanvas(xray.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
    });
    actions.append(resetBtn);
    host.append(actions);

    const unit = '条';
    const denom = Math.max(1, trace.count);

    const stats = [
      { k: `在「${fitLabel(trace.word, 58, 11)}」中`, v: fmt(node.count) + ' ' + unit },
      { k: '词条内占比', v: pctText(node.count, denom) }
    ];

    // Enrich Project node from portfolio when public & matching
    if (node.kind === 'project' && pf.data && xray.prefs.projects) {
      const matchedProj = pf.data.projects.find(p => p.name === node.name || p.id === node.name);
      if (matchedProj) {
        if (matchedProj.summary) host.append(el('p', 'insp-sub', matchedProj.summary));
        stats.push(
          { k: '全年总输入', v: fmt(matchedProj.inputs) + ' 次' },
          { k: '协作方向', v: matchedProj.direction || node.direction || '综合' }
        );
      } else if (node.direction) {
        stats.push({ k: '所属方向', v: node.direction });
      }
    } else if (node.kind === 'model' && globalThis.WrappedPricing?.lookup) {
      const rate = WrappedPricing.lookup(node.name);
      if (rate && rate.family) stats.push({ k: '模型家族', v: rate.family });
      if (rate && rate.free && xray.prefs.pricing) stats.push({ k: '公开档位', v: '免费档' });
    } else {
      stats.push(
        { k: '词条总追问', v: trace.followPct + '%' },
        { k: '词条总夜间', v: trace.nightPct + '%' }
      );
    }

    host.append(buildMetricGrid(stats));

    // Show sibling context cleanly
    const peerGroup = node.kind === 'tool'
      ? { title: '同词条高频模型', items: trace.models, unit: '条', tone: 'aqua' }
      : node.kind === 'model'
        ? { title: '同词条主要智能体', items: trace.tools, unit: '条', tone: 'violet' }
        : { title: '同词条主要智能体', items: trace.tools, unit: '条', tone: 'violet' };
    const peerBars = buildMiniBars(peerGroup.items, { unit: peerGroup.unit, barTone: peerGroup.tone, maxItems: 3 });
    if (peerBars) {
      const g = el('div', 'insp-group');
      g.append(el('h5', 'insp-group-title', peerGroup.title), peerBars);
      host.append(g);
    }

    // Safe public link if matched project has valid https URL
    if (node.kind === 'project' && pf.data && xray.prefs.projects) {
      const matchedProj = pf.data.projects.find(p => p.name === node.name);
      const href = safeHttps(matchedProj?.url);
      if (href) {
        const a = el('a', 'insp-link', '查看公开项目页 ↗');
        a.href = href;
        a.target = '_blank';
        a.rel = 'noreferrer';
        host.append(a);
      }
    }

    host.append(el('p', 'insp-note', '按 Esc 或点上方按钮可返回词条总览；右侧宽度恒定 300px，不挤压左侧图谱。'));
  }

  function renderXRaySpine() {
    const spine = get('xray-spine');
    const trace = xray.rawTraces?.get(xray.activeWord);
    if (!spine || !trace) return;
    spine.replaceChildren();

    const useDir = xrayUsesDirections(trace);
    const head = el('div', 'spine-head');
    head.append(el('h3', '', '「' + trace.word + '」'));
    const metrics = el('div', 'spine-metrics');
    const addMetric = (label, val) => {
      const span = el('span');
      span.append(document.createTextNode(label + ' '), el('strong', '', val));
      metrics.append(span);
    };
    addMetric('命中', fmt(trace.count) + ' 条');
    addMetric('会话', fmt(trace.sessions) + ' 场');
    addMetric('追问', trace.followPct + '%');
    addMetric('夜间', trace.nightPct + '%');
    if (trace.topIntent) addMetric('动作', trace.topIntent);
    head.append(metrics);
    spine.append(head);

    const groups = [
      { idx: '01', colKey: 'tools', title: '智能体 / 工具', items: trace.tools, unit: '条', tone: 'violet', empty: '未识别智能体' },
      { idx: '02', colKey: 'models', title: '主力模型', items: trace.models, unit: '条', tone: 'aqua', empty: '当前记录未含模型日志' },
      { idx: '03', colKey: useDir ? 'domains' : 'projects', title: useDir ? '协作方向' : '落地工程', items: useDir ? trace.domains : trace.projects, unit: '条', tone: 'orchid', empty: useDir ? '未匹配方向' : '未记录工程' }
    ];

    for (const grp of groups) {
      const col = el('div', 'spine-col');
      col.dataset.col = grp.colKey;
      col.append(el('h4', 'spine-col-title', `${grp.idx} · ${grp.title}`));
      const bars = buildMiniBars(grp.items, { unit: grp.unit, barTone: grp.tone, maxItems: 5, rowClass: 'spine' });
      if (bars) {
        col.append(bars);
      } else {
        col.append(el('p', 'insp-note', grp.empty));
      }
      spine.append(col);
    }
  }

  function renderXRayPills() {
    const host = get('xray-pills');
    if (!host || !xray.rawTraces) return;
    host.replaceChildren();

    const list = xray.pillKeys.slice();
    if (xray.activeWord && !list.includes(xray.activeWord) && xray.rawTraces.has(xray.activeWord)) {
      list.push(xray.activeWord);
    }

    for (const word of list) {
      const trace = xray.rawTraces.get(word);
      if (!trace) continue;
      const btn = el('button', 'xray-pill');
      btn.type = 'button';
      btn.dataset.word = word;
      btn.setAttribute('aria-pressed', String(word === xray.activeWord));
      btn.append(document.createTextNode(word));
      btn.append(el('span', 'xray-pill-count', fmt(trace.count)));
      btn.addEventListener('click', () => {
        if (xray.activeWord !== word) {
          selectWord(word);
        }
      });
      host.append(btn);
    }
  }

  function syncXRayNotes() {
    const trace = xray.rawTraces?.get(xray.activeWord);
    if (!trace) return;
    const statusEl = get('xray-status');
    if (statusEl) {
      statusEl.textContent = `当前穿透「${trace.word}」：${fmt(trace.count)} 条输入，跨越 ${fmt(trace.sessions)} 场会话。`;
    }
    const noteEl = get('xray-note');
    if (noteEl) {
      const useDir = xrayUsesDirections(trace);
      const cov = trace.modelMatchedSessions > 0
        ? `模型日志覆盖 ${fmt(trace.modelMatchedSessions)} / ${fmt(trace.sessions)} 场会话（${pctText(trace.modelMatchedSessions, trace.sessions)}）。`
        : '本地记录若不含模型字段，模型列会如实留空。';
      noteEl.textContent = cov + (useDir
        ? ' 当前右列按协作方向展示（不暴露工程路径或未公开项目名）。'
        : ' 点击任意词条、词云或下方流向节点，即可查看智能体 → 模型 → 工程的完整穿透。');
    }
  }

  function clearXRayDom() {
    stopXRayRaf();
    xray.pulseField.clear();
    if (xray.ctx && xray.canvas) {
      xray.ctx.clearRect(0, 0, xray.canvas.width, xray.canvas.height);
    }
    if (xray.svg) xray.svg.replaceChildren();
    xray.nodeEls = [];
    xray.nodeMap.clear();
    xray.layout = null;
    for (const id of ['xray-pills', 'xray-inspector', 'xray-spine']) {
      get(id)?.replaceChildren();
    }
  }

  function refreshXRayView({ firePulse = false } = {}) {
    const panel = get('word-xray-panel');
    if (!xray.rawTraces || !xray.rawTraces.size || !xray.prefs.traces) {
      clearXRayDom();
      if (panel) panel.hidden = true;
      return;
    }
    if (!xray.activeWord || !xray.rawTraces.has(xray.activeWord)) {
      xray.activeWord = xray.pillKeys[0] || xray.rawTraces.keys().next().value || '';
    }
    if (!xray.activeWord) {
      clearXRayDom();
      if (panel) panel.hidden = true;
      return;
    }

    if (panel) panel.hidden = false;
    renderXRayPills();
    renderXRaySpine();
    syncXRayNotes();

    if (xray.stageBinding) {
      xray.stageBinding.sync();
    }
    // Render inspector after SVG nodeMap is updated
    renderXRayInspector();

    if (firePulse && xray.layout) {
      launchXRayWave(xray.layout);
      drawXRayCanvas(xray.layout, Math.min((hasDom() && window.devicePixelRatio) || 1, 2), nowMs());
    }
  }

  function mountWordXRay(report, options = {}) {
    ensureGlobalListeners();
    xray.report = report || null;
    xray.prefs = resolvePrefs(report, options);
    globalPrefs = Object.assign({}, globalPrefs, xray.prefs);
    xray.rawTraces = extractWordTraces(report);
    xray.wordKeys = xray.rawTraces ? [...xray.rawTraces.keys()] : [];
    xray.pillKeys = xray.rawTraces ? buildPillOrder(report, xray.rawTraces) : [];
    xray.selectedNodeId = null;
    xray.hoveredNodeId = null;
    xray.focusedNodeIdx = 0;
    xray.pulseField.clear();
    stopXRayRaf();

    if (!xray.rawTraces || !xray.wordKeys.length || !xray.prefs.traces) {
      xray.activeWord = '';
      if (hasDom()) {
        clearXRayDom();
        const panel = get('word-xray-panel');
        if (panel) panel.hidden = true;
      }
      return { mounted: false, count: 0 };
    }

    const requested = options?.word ? resolveWordKey(options.word, xray.rawTraces) : '';
    xray.activeWord = requested || (xray.activeWord && xray.rawTraces.has(xray.activeWord) ? xray.activeWord : xray.pillKeys[0]);

    if (!hasDom()) {
      return { mounted: true, count: xray.wordKeys.length, activeWord: xray.activeWord };
    }

    const panel = get('word-xray-panel');
    const stageEl = get('xray-stage');
    if (panel) panel.hidden = false;

    if (stageEl) {
      if (xray.stageEl !== stageEl || !xray.stageBinding) {
        if (xray.stageBinding) xray.stageBinding.destroy();
        xray.stageEl = stageEl;
        xray.svgListenersBound = false;
        const layers = ensureStageLayers(stageEl, 'xray-canvas', 'xray-svg', '词条穿透流向图：选中词条到智能体、模型与工程');
        xray.canvas = layers.canvas;
        xray.ctx = layers.ctx;
        xray.svg = layers.svg;
        bindXRaySvgEvents();
        xray.stageBinding = bindSyncStage(
          stageEl,
          xray.canvas,
          xray.svg,
          (w, h) => {
            xray.layout = computeXRayLayout(w, h);
            return xray.layout;
          },
          (layout, dpr, ts, rebuilt) => {
            if (rebuilt) renderXRaySvg(layout);
            drawXRayCanvas(layout, dpr, ts);
          }
        );
      }
    }

    refreshXRayView({ firePulse: false });
    return { mounted: true, count: xray.wordKeys.length, activeWord: xray.activeWord };
  }

  function selectWord(word, options = {}) {
    if (!xray.rawTraces || !xray.rawTraces.size || !xray.prefs.traces) return false;
    const key = resolveWordKey(word, xray.rawTraces);
    if (!key) {
      const statusEl = get('xray-status');
      const cleaned = cleanStr(word);
      if (statusEl && cleaned) {
        statusEl.textContent = `「${cleaned}」未收录在穿透追踪样本中（当前支持常用短语与前 30 高频词）。`;
      }
      return false;
    }

    xray.activeWord = key;
    xray.selectedNodeId = null;
    xray.hoveredNodeId = null;
    xray.focusedNodeIdx = 0;

    if (hasDom()) {
      refreshXRayView({ firePulse: true });
      if (options && options.scroll) {
        const panel = get('word-xray-panel');
        if (panel && typeof panel.scrollIntoView === 'function') {
          panel.scrollIntoView({
            behavior: isReducedMotion() ? 'auto' : 'smooth',
            block: 'nearest'
          });
        }
      }
    }
    return true;
  }

  // =========================================================================
  // EXPERIENCE 2: PROJECTS & SHIPPED DELIVERABLES STUDIO (Constellation)
  // =========================================================================

  function extractPortfolio(report) {
    if (!report || typeof report !== 'object') return null;
    const raw = report.portfolio || report.insights?.portfolio || report.archive?.portfolio;
    if (!raw || typeof raw !== 'object') return null;

    const normPairs = arr => (Array.isArray(arr) ? arr : [])
      .map(it => ({ name: cleanStr(it?.name), count: Math.trunc(posNum(it?.count ?? it?.sessions ?? it?.inputs)) }))
      .filter(it => it.name && it.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const projects = (Array.isArray(raw.projects) ? raw.projects : [])
      .map((p, idx) => {
        const name = cleanStr(p?.name);
        if (!name) return null;
        const rawCat = cleanStr(p?.category).toLowerCase();
        const category = CATEGORY_MAP.has(rawCat) && rawCat !== 'all' ? rawCat : 'software';
        const artifacts = (Array.isArray(p?.artifacts) ? p.artifacts : [])
          .map(a => cleanStr(a))
          .filter(Boolean)
          .slice(0, 6);
        return {
          id: cleanStr(p?.id) || `proj-${idx + 1}`,
          name,
          category,
          deliverableType: cleanStr(p?.deliverableType || p?.type) || (CATEGORY_MAP.get(category)?.short || '工程'),
          direction: cleanStr(p?.direction) || '智能体',
          sessions: Math.trunc(posNum(p?.sessions)),
          inputs: Math.trunc(posNum(p?.inputs)),
          tools: normPairs(p?.tools),
          models: normPairs(p?.models),
          summary: cleanStr(p?.summary),
          url: safeHttps(p?.url),
          artifacts
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.inputs - a.inputs || b.sessions - a.sessions || a.name.localeCompare(b.name));

    const directions = (Array.isArray(raw.directions) ? raw.directions : [])
      .map(d => ({
        name: cleanStr(d?.name),
        projects: Math.trunc(posNum(d?.projects)),
        inputs: Math.trunc(posNum(d?.inputs ?? d?.count)),
        sessions: Math.trunc(posNum(d?.sessions))
      }))
      .filter(d => d.name && (d.projects > 0 || d.inputs > 0 || d.sessions > 0))
      .sort((a, b) => b.inputs - a.inputs || b.projects - a.projects);

    const dRaw = raw.deliverables && typeof raw.deliverables === 'object' ? raw.deliverables : {};
    const deliverables = {
      websites: Math.trunc(posNum(dRaw.websites)),
      software: Math.trunc(posNum(dRaw.software)),
      agentTools: Math.trunc(posNum(dRaw.agentTools ?? dRaw.tools)),
      mediaResearch: Math.trunc(posNum(dRaw.mediaResearch ?? dRaw.media))
    };

    const totalProjects = Math.max(Math.trunc(posNum(raw.totalProjects)), projects.length);
    const hasAnything = totalProjects > 0 || projects.length > 0 || directions.length > 0 ||
      (deliverables.websites + deliverables.software + deliverables.agentTools + deliverables.mediaResearch) > 0;
    if (!hasAnything) return null;

    return {
      totalProjects,
      publicProjects: raw.publicProjects !== false && projects.length > 0,
      projectsRedacted: Boolean(raw.projectsRedacted),
      deliverables,
      deliverableNotes: raw.deliverableNotes && typeof raw.deliverableNotes === 'object' ? raw.deliverableNotes : {},
      directions,
      projects
    };
  }

  function isPortfolioRedacted() {
    if (!pf.data) return true;
    if (!pf.prefs.projects) return true;
    if (pf.data.projectsRedacted) return true;
    return pf.data.projects.length === 0;
  }

  function classifyBentoTier(index, total) {
    if (!(total > 0) || index < 0 || index >= total) return 'standard';
    if (total === 1) return 'lead';
    if (total % 2 === 1) return index === 0 ? 'lead' : 'standard';
    return index < 2 ? 'featured' : 'standard';
  }

  function categoryToneName(cat) {
    if (cat === 'website') return 'aqua';
    if (cat === 'agent-tool') return 'orchid';
    return 'violet';
  }

  function safeDomToken(raw, idx = 0) {
    const cleaned = cleanStr(raw).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    return cleaned || `item-${idx + 1}`;
  }

  function getFilteredProjects() {
    if (!pf.data || isPortfolioRedacted()) return [];
    if (pf.activeCategory === 'all') return pf.data.projects;
    return pf.data.projects.filter(p => p.category === pf.activeCategory);
  }

  function getSortedFilteredProjects() {
    const list = getFilteredProjects().slice();
    if (pf.sortBy === 'sessions') {
      list.sort((a, b) => b.sessions - a.sessions || b.inputs - a.inputs || a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => b.inputs - a.inputs || b.sessions - a.sessions || a.name.localeCompare(b.name));
    }
    return list;
  }

  function stopPortfolioRaf() {
    if (pf.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pf.rafId);
    }
    pf.rafId = null;
    if (pf.stageEl) {
      pf.stageEl.dataset.rafActive = 'false';
      pf.stageEl.dataset.activePulses = '0';
    }
  }

  function startPortfolioRafIfNeeded() {
    if (!hasDom() || typeof requestAnimationFrame !== 'function') {
      stopPortfolioRaf();
      return;
    }
    const hidden = typeof document !== 'undefined' && Boolean(document.hidden);
    if (isReducedMotion() || hidden || !pf.layout || !pf.pulseField.hasActive(nowMs())) {
      stopPortfolioRaf();
      return;
    }
    if (pf.rafId !== null) return;
    if (pf.stageEl) pf.stageEl.dataset.rafActive = 'true';
    pf.lastFrameMs = nowMs();

    const tick = ts => {
      pf.rafId = null;
      const dt = Math.min(MAX_FRAME_DT, Math.max(0, (ts - pf.lastFrameMs) / 1000));
      pf.lastFrameMs = ts;
      void dt;
      const isHidden = typeof document !== 'undefined' && Boolean(document.hidden);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (isReducedMotion() || isHidden || !pf.layout || !pf.pulseField.hasActive(ts)) {
        if (pf.layout) drawPortfolioCanvas(pf.layout, dpr, ts);
        stopPortfolioRaf();
        return;
      }
      drawPortfolioCanvas(pf.layout, dpr, ts);
      pf.rafId = requestAnimationFrame(tick);
    };
    pf.rafId = requestAnimationFrame(tick);
  }

  function renderDeliverablesStrip() {
    if (!pf.data) return;
    const d = pf.data.deliverables;
    const notes = pf.data.deliverableNotes || {};
    const redacted = isPortfolioRedacted();
    const activeDirs = pf.data.directions.filter(x => x.inputs > 0 || x.projects > 0).length;

    const setCell = (id, valText, subText, show) => {
      const cell = get(id);
      if (!cell) return;
      cell.hidden = !show;
      const vEl = get(id + '-val');
      const sEl = get(id + '-sub');
      if (vEl) vEl.textContent = valText;
      if (sEl) sEl.textContent = subText;
    };

    setCell(
      'pf-projects',
      fmt(pf.data.totalProjects) + ' 个',
      redacted
        ? (activeDirs > 0 ? `已隐藏工程名 · 覆盖 ${activeDirs} 个协作方向` : '已隐藏具体工程名')
        : (notes.projects || `公开展示 ${pf.data.projects.length} 个核心代表工程`),
      pf.data.totalProjects > 0
    );
    setCell(
      'pf-websites',
      fmt(d.websites) + ' 个',
      notes.websites || '公开在线 Web 站点与互动页面',
      d.websites > 0 || pf.data.totalProjects > 0
    );
    setCell(
      'pf-software',
      fmt(d.software) + ' 款',
      notes.software || '桌面端、移动端与小程序软件',
      d.software > 0 || pf.data.totalProjects > 0
    );
    setCell(
      'pf-tools',
      fmt(d.agentTools) + ' 套',
      notes.tools || 'CLI、MCP 服务、智能体技能与开源仓库',
      d.agentTools > 0 || pf.data.totalProjects > 0
    );
  }

  function renderRedactedDirections() {
    const directEl = get('pf-directions');
    const dirHost = directEl || get('pf-list') || get('portfolio-list');
    if (!dirHost || !pf.data) return;
    dirHost.replaceChildren();
    dirHost.hidden = false;

    const dirs = pf.data.directions || [];
    const tones = ['violet', 'aqua', 'orchid'];

    if (dirs.length) {
      const useInputs = dirs.some(d => d.inputs > 0);
      const totalVal = Math.max(1, dirs.reduce((s, d) => s + (useInputs ? posNum(d.inputs) : posNum(d.projects)), 0));
      const maxVal = Math.max(1, ...dirs.map(d => (useInputs ? posNum(d.inputs) : posNum(d.projects))));

      const grid = el('div', 'pf-directions-bento portfolio-bento is-redacted is-full');
      grid.setAttribute('role', 'list');
      grid.setAttribute('aria-label', '按协作方向分布');
      grid.dataset.count = String(dirs.length);
      grid.dataset.parity = dirs.length % 2 === 1 ? 'odd' : 'even';

      dirs.forEach((d, idx) => {
        const tier = classifyBentoTier(idx, dirs.length);
        const tone = tones[idx % tones.length];
        const metricVal = useInputs ? posNum(d.inputs) : posNum(d.projects);

        const card = el('article', 'portfolio-card is-direction');
        card.setAttribute('role', 'listitem');
        if (tier === 'lead') card.classList.add('is-lead');
        else if (tier === 'featured') card.classList.add('is-featured');
        card.dataset.tier = tier;
        card.dataset.tone = tone;
        card.style.setProperty('--card-accent', `var(--${tone})`);

        const head = el('div', 'portfolio-card-head');
        const kicker = el('div', 'portfolio-card-kicker');
        const cat = el('span', 'portfolio-card-cat');
        const dot = el('i', 'portfolio-card-dot');
        dot.setAttribute('aria-hidden', 'true');
        cat.append(dot, el('span', 'portfolio-card-cat-label', '协作方向'));
        kicker.append(
          el('span', 'portfolio-card-index', String(idx + 1).padStart(2, '0')),
          cat
        );

        const metric = el('div', 'portfolio-card-metric');
        metric.append(
          el('strong', 'portfolio-card-hero-val', useInputs ? `${fmt(d.inputs)} 次` : `${fmt(d.projects)} 个`),
          el('span', 'portfolio-card-sub-val', d.sessions > 0 ? `${fmt(d.sessions)} 场` : (d.projects > 0 ? `${fmt(d.projects)} 工程` : pctText(metricVal, totalVal)))
        );
        head.append(kicker, metric);

        const body = el('div', 'portfolio-card-body');
        body.append(el('h4', 'portfolio-card-title', d.name));
        const parts = [];
        if (d.projects > 0) parts.push(`覆盖 ${fmt(d.projects)} 个工程`);
        if (d.sessions > 0) parts.push(`${fmt(d.sessions)} 场会话`);
        parts.push(`占比 ${pctText(metricVal, totalVal)}`);
        body.append(el('p', 'portfolio-card-desc', parts.join(' · ')));

        const bar = el('div', 'portfolio-card-bar');
        bar.setAttribute('aria-hidden', 'true');
        bar.dataset.tone = tone;
        const fill = el('i', 'portfolio-card-bar-fill');
        fill.style.setProperty('--bar-width', clamp((metricVal / maxVal) * 100, 3, 100).toFixed(1) + '%');
        fill.style.setProperty('--bar-color', `var(--${tone})`);
        bar.append(fill);
        body.append(bar);

        card.append(head, body);
        grid.append(card);
      });

      dirHost.append(grid);
    }

    // Deliverable morphology breakdown (zero project names, spans full width)
    const delivCard = el('div', 'pf-dist-item pf-dist-morph is-full');
    delivCard.append(el('h4', 'insp-group-title', '按交付形态分布'));
    const d = pf.data.deliverables;
    const morphRows = [
      { name: '网站与 Web', count: d.websites },
      { name: '桌面与移动软件', count: d.software },
      { name: '智能体与 CLI', count: d.agentTools },
      { name: '影音与研究', count: d.mediaResearch }
    ].filter(r => r.count > 0);
    const morphBars = buildMiniBars(morphRows, { unit: '项', barTone: 'aqua', maxItems: 4 });
    if (morphBars) {
      delivCard.append(morphBars);
    } else {
      delivCard.append(el('p', 'insp-note', '当前记录仅汇总总工程计数，未细分交付形态。'));
    }
    delivCard.append(el('p', 'insp-note', '本视图严格遵循本地隐私边界，不包含任何具体工程名、本地路径或链接。'));
    dirHost.append(delivCard);
  }

  function renderPortfolioFilters() {
    const host = get('pf-filters');
    if (!host || !pf.data) return;
    host.replaceChildren();

    const counts = new Map();
    counts.set('all', pf.data.projects.length);
    for (const p of pf.data.projects) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }

    for (const cat of CATEGORIES) {
      const cnt = counts.get(cat.id) || 0;
      const btn = el('button', 'pf-filter');
      btn.type = 'button';
      btn.dataset.category = cat.id;
      btn.setAttribute('aria-pressed', String(pf.activeCategory === cat.id));
      btn.append(document.createTextNode(cat.label));
      btn.append(el('span', 'pf-filter-count', String(cnt)));
      btn.addEventListener('click', () => {
        if (pf.activeCategory === cat.id) return;
        pf.activeCategory = cat.id;
        pf.hoveredId = null;
        pf.focusedNodeIdx = 0;
        const vis = getSortedFilteredProjects();
        if (!vis.some(p => p.id === pf.selectedId)) {
          pf.selectedId = vis[0]?.id || null;
        }
        if (!vis.some(p => p.id === pf.expandedId)) {
          pf.expandedId = null;
        }
        renderPortfolioFilters();
        renderPortfolioList();
        if (pf.stageBinding) pf.stageBinding.sync();
        renderPortfolioInspector();
        if (pf.layout) {
          launchPortfolioWave(pf.layout);
          drawPortfolioCanvas(pf.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
        }
      });
      host.append(btn);
    }
  }

  function computePortfolioLayout(w, h) {
    const visible = getFilteredProjects();
    const cx = w * 0.5;
    const cy = h * 0.5;
    if (!visible.length) {
      return { w, h, cx, cy, hubs: [], nodes: [], links: [], empty: true };
    }

    const maxInputs = Math.max(1, ...visible.map(p => posNum(p.inputs) || 1));
    const groupByCategory = pf.activeCategory === 'all';
    const groupsMap = new Map();
    for (const p of visible) {
      const gKey = groupByCategory ? p.category : (p.direction || p.deliverableType);
      if (!groupsMap.has(gKey)) groupsMap.set(gKey, []);
      groupsMap.get(gKey).push(p);
    }

    // Order clusters by member count desc so largest clusters alternate across opposing quadrants
    const groupKeys = [...groupsMap.keys()].sort((a, b) => {
      const lenDiff = (groupsMap.get(b)?.length || 0) - (groupsMap.get(a)?.length || 0);
      if (lenDiff !== 0) return lenDiff;
      const sumA = groupsMap.get(a).reduce((s, p) => s + p.inputs, 0);
      const sumB = groupsMap.get(b).reduce((s, p) => s + p.inputs, 0);
      return sumB - sumA || a.localeCompare(b);
    });

    const gCount = groupKeys.length;
    const padX = clamp(Math.round(w * 0.08), 64, 92);
    const topSafe = 54;
    const botSafe = 60;
    const safeW = Math.max(180, w - padX * 2);
    const safeH = Math.max(160, h - topSafe - botSafe);

    const hubs = [];
    const nodes = [];
    const links = [];

    // Balanced diagonal sector presets: biggest top-left, 2nd bottom-right, 3rd top-right, 4th bottom-left
    const sectorPresets = gCount === 1
      ? [{ fx: 0.5, fy: 0.5 }]
      : gCount === 2
        ? [{ fx: 0.30, fy: 0.48 }, { fx: 0.72, fy: 0.52 }]
        : gCount === 3
          ? [{ fx: 0.28, fy: 0.36 }, { fx: 0.74, fy: 0.34 }, { fx: 0.52, fy: 0.68 }]
          : [
              { fx: 0.31, fy: 0.33 },
              { fx: 0.73, fy: 0.66 },
              { fx: 0.75, fy: 0.26 },
              { fx: 0.23, fy: 0.70 }
            ];

    groupKeys.forEach((gKey, gi) => {
      const items = groupsMap.get(gKey) || [];
      const preset = sectorPresets[gi] || {
        fx: 0.5 + 0.26 * Math.cos((gi / gCount) * Math.PI * 2 - Math.PI * 0.5),
        fy: 0.5 + 0.24 * Math.sin((gi / gCount) * Math.PI * 2 - Math.PI * 0.5)
      };
      const hx = padX + preset.fx * safeW;
      const hy = topSafe + preset.fy * safeH;
      const catMeta = CATEGORY_MAP.get(gKey);
      const hub = {
        id: `hub:${gKey}`,
        key: gKey,
        label: catMeta ? catMeta.short : gKey,
        category: catMeta ? catMeta.id : (items[0]?.category || 'software'),
        x: hx,
        y: hy,
        count: items.length
      };
      hubs.push(hub);

      const n = items.length;
      const baseOrbitX = gCount === 1 ? Math.min(safeW * 0.34, 185) : Math.min(safeW * (n >= 5 ? 0.26 : 0.17), n >= 5 ? 195 : 122);
      const baseOrbitY = gCount === 1 ? Math.min(safeH * 0.32, 112) : Math.min(safeH * (n >= 5 ? 0.24 : 0.16), n >= 5 ? 90 : 62);

      items.forEach((p, pi) => {
        const weight = Math.sqrt(posNum(p.inputs) / maxInputs);
        const r = clamp(16 + weight * 14, 16, 30);
        let nx = hx;
        let ny = hy;
        if (n === 1 && gCount > 1) {
          nx = hx;
          ny = hy;
        } else {
          const startAngle = gCount === 1 ? -Math.PI * 0.65 : (-Math.PI * 0.85 + gi * 0.52);
          const angle = startAngle + (pi / Math.max(1, n)) * Math.PI * 2;
          const ringScale = pi === 0 && n >= 5 ? 0.42 : 1.0;
          nx = hx + Math.cos(angle) * baseOrbitX * ringScale;
          ny = hy + Math.sin(angle) * baseOrbitY * ringScale;
        }
        const node = {
          id: p.id,
          hubId: hub.id,
          project: p,
          r,
          x: clamp(nx, padX, w - padX),
          y: clamp(ny, topSafe + r, h - botSafe - r)
        };
        nodes.push(node);
      });
    });

    // Deterministic 40-iteration asymmetric box relaxation (accounts for 30px label block below every orb)
    const labelHalfW = 58;
    const labelBelow = 34;
    for (let iter = 0; iter < 40; iter += 1) {
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const a = nodes[i];
          const b = nodes[j];
          const ax1 = a.x - Math.max(a.r + 8, labelHalfW);
          const ax2 = a.x + Math.max(a.r + 8, labelHalfW);
          const ay1 = a.y - a.r - 8;
          const ay2 = a.y + a.r + labelBelow;
          const bx1 = b.x - Math.max(b.r + 8, labelHalfW);
          const bx2 = b.x + Math.max(b.r + 8, labelHalfW);
          const by1 = b.y - b.r - 8;
          const by2 = b.y + b.r + labelBelow;
          const overlapX = Math.min(ax2, bx2) - Math.max(ax1, bx1);
          const overlapY = Math.min(ay2, by2) - Math.max(ay1, by1);
          if (overlapX > 0 && overlapY > 0) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            if (overlapX < overlapY * 1.15) {
              const pushX = (overlapX * 0.52 + 1) * (dx >= 0 ? 1 : -1);
              a.x -= pushX;
              b.x += pushX;
            } else {
              const pushY = (overlapY * 0.52 + 1) * (dy >= 0 ? 1 : -1);
              a.y -= pushY;
              b.y += pushY;
            }
          }
        }
      }
      for (const n of nodes) {
        n.x = clamp(n.x, 66 + n.r, w - 66 - n.r);
        n.y = clamp(n.y, topSafe + n.r, h - botSafe - n.r);
      }
    }

    // Re-center hubs toward their cluster centroids while keeping every anchor dot clear of all node orbs & 2-line labels
    const hubById = new Map(hubs.map(hb => [hb.id, hb]));
    const hubOverlapCost = (hx, hy) => {
      let cost = 0;
      for (const n of nodes) {
        const halfW = Math.max(n.r + 12, 62);
        const top = n.y - n.r - 10;
        const bot = n.y + n.r + 38;
        if (hx >= n.x - halfW && hx <= n.x + halfW && hy >= top && hy <= bot) {
          const dx = Math.min(hx - (n.x - halfW), (n.x + halfW) - hx);
          const dy = Math.min(hy - top, bot - hy);
          cost += Math.min(dx, dy) + 1;
        }
      }
      return cost;
    };
    const minHubX = 28;
    const maxHubX = Math.max(minHubX + 1, w - 28);
    const minHubY = topSafe - 8;
    const maxHubY = Math.max(minHubY + 1, h - 22);

    for (const hub of hubs) {
      const members = nodes.filter(n => n.hubId === hub.id);
      if (members.length >= 2) {
        const mx = members.reduce((s, n) => s + n.x, 0) / members.length;
        const my = members.reduce((s, n) => s + n.y, 0) / members.length;
        hub.x = clamp(hub.x * 0.35 + mx * 0.65, minHubX, maxHubX);
        hub.y = clamp(hub.y * 0.35 + my * 0.65, minHubY, maxHubY);
      } else if (members.length === 1) {
        hub.x = clamp(members[0].x, minHubX, maxHubX);
        hub.y = clamp(members[0].y - members[0].r - 18, minHubY, maxHubY);
      }

      if (hubOverlapCost(hub.x, hub.y) > 0) {
        let bestX = hub.x;
        let bestY = hub.y;
        let bestCost = hubOverlapCost(hub.x, hub.y);
        const radii = [16, 28, 42, 58, 76, 96];
        outer: for (const rad of radii) {
          for (let ai = 0; ai < 16; ai += 1) {
            const ang = (ai / 16) * Math.PI * 2;
            const cx = clamp(hub.x + Math.cos(ang) * rad, minHubX, maxHubX);
            const cy = clamp(hub.y + Math.sin(ang) * rad, minHubY, maxHubY);
            const c = hubOverlapCost(cx, cy);
            if (c === 0) {
              bestX = cx;
              bestY = cy;
              bestCost = 0;
              break outer;
            }
            if (c < bestCost) {
              bestCost = c;
              bestX = cx;
              bestY = cy;
            }
          }
        }
        hub.x = bestX;
        hub.y = bestY;
      }
    }

    // Spoke links from hub to each project node
    for (const node of nodes) {
      const hub = hubById.get(node.hubId);
      if (!hub) continue;
      const sx = hub.x;
      const sy = hub.y;
      const ex = node.x;
      const ey = node.y;
      const mx = (sx + ex) * 0.5;
      const my = (sy + ey) * 0.5;
      // Gentle orthogonal bend for visual grace
      const bend = ((node.x - hub.x) >= 0 ? -1 : 1) * 10;
      const curve = {
        sx, sy,
        cp1x: mx + bend * 0.5, cp1y: my - 8,
        cp2x: mx + bend * 0.5, cp2y: my - 8,
        ex, ey
      };
      links.push({
        id: `${hub.id}->${node.id}`,
        hubId: hub.id,
        nodeId: node.id,
        category: node.project.category,
        curve
      });
    }

    // Sort nodes deterministically by rank (inputs desc) for clean keyboard Tab/Arrow traversal
    nodes.sort((a, b) => b.project.inputs - a.project.inputs || a.project.name.localeCompare(b.project.name));

    return { w, h, cx, cy, hubs, nodes, links, empty: false };
  }

  function categoryToneRgb(cat, pal) {
    if (cat === 'website') return pal.aquaRgb;
    if (cat === 'agent-tool') return pal.orchidRgb;
    return pal.violetRgb;
  }

  function categoryToneCss(cat, pal) {
    if (cat === 'website') return pal.aqua;
    if (cat === 'agent-tool') return pal.orchid;
    return pal.violet;
  }

  function getActivePortfolioTargetId() {
    const focusedEl = pf.nodeEls[pf.focusedNodeIdx];
    const focusedId = (hasDom() && pf.svg && pf.svg.contains(document.activeElement) && focusedEl)
      ? focusedEl.dataset.projectId
      : null;
    if (globalGuard) {
      return globalGuard.activeTarget({
        hovered: pf.hoveredId,
        focused: focusedId,
        selected: pf.selectedId
      });
    }
    return pf.hoveredId || pf.selectedId || null;
  }

  function drawPortfolioCanvas(layout, dpr, now) {
    const ctx = pf.ctx;
    if (!layout || !ctx) return;
    const pal = readPalette();
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, layout.w, layout.h);

    if (layout.empty) {
      ctx.restore();
      return;
    }

    // Architectural concentric orbital guide ellipses (subtle, flat, zero shadowBlur)
    ctx.save();
    ctx.strokeStyle = pal.forced ? 'GrayText' : rgba(pal.hairlineRgb, pal.dark ? 0.45 : 0.72);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    const rx1 = Math.min(layout.w * 0.42, 340);
    const ry1 = Math.min(layout.h * 0.40, 175);
    ctx.beginPath();
    ctx.ellipse(layout.cx, layout.cy, rx1, ry1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(layout.cx, layout.cy, rx1 * 0.56, ry1 * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const activeId = getActivePortfolioTargetId();

    // Draw spoke links from hubs to project nodes
    for (const link of layout.links) {
      const rgb = categoryToneRgb(link.category, pal);
      const isLit = !activeId || link.nodeId === activeId;
      ctx.save();
      ctx.strokeStyle = pal.forced
        ? (isLit ? 'Highlight' : 'GrayText')
        : rgba(rgb, link.nodeId === activeId ? 0.78 : (activeId ? 0.14 : 0.28));
      ctx.lineWidth = link.nodeId === activeId ? 2.1 : 1.2;
      ctx.beginPath();
      ctx.moveTo(link.curve.sx, link.curve.sy);
      ctx.bezierCurveTo(
        link.curve.cp1x, link.curve.cp1y,
        link.curve.cp2x, link.curve.cp2y,
        link.curve.ex, link.curve.ey
      );
      ctx.stroke();
      ctx.restore();
    }

    // Draw bounded arrival pulses (0..0.72 comet, 0.72..1.0 arrival ripple, ZERO shadowBlur)
    const activePulses = pf.pulseField.entries(now);
    if (pf.stageEl) pf.stageEl.dataset.activePulses = String(activePulses.length);

    const linkById = new Map(layout.links.map(l => [l.id, l]));
    const nodeById = new Map(layout.nodes.map(n => [n.id, n]));
    for (const item of activePulses) {
      const link = linkById.get(item.ev.linkId);
      const node = link ? nodeById.get(link.nodeId) : null;
      if (!link || !node) continue;
      const rgb = categoryToneRgb(link.category, pal);
      const color = pal.forced ? 'Highlight' : rgba(rgb, 0.96);
      const t = item.t;
      if (t <= 0.72) {
        const u = t / 0.72;
        const head = cubicPoint(link.curve, u);
        const tail = cubicPoint(link.curve, Math.max(0, u - 0.16));
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();

        ctx.fillStyle = pal.forced ? 'Highlight' : pal.page;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        const rp = (t - 0.72) / 0.28;
        ctx.save();
        ctx.strokeStyle = pal.forced ? 'Highlight' : rgba(rgb, Math.max(0, 1 - rp));
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.r + 2 + rp * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function updatePortfolioSvgStyles() {
    const layout = pf.layout;
    if (!layout || !pf.svg) return;
    const pal = readPalette();
    const activeId = getActivePortfolioTargetId();

    for (const g of pf.nodeEls) {
      const id = g.dataset.projectId;
      const node = pf.nodeMap.get(id);
      if (!node) continue;
      const circle = g.querySelector('circle.pf-node-body');
      const halo = g.querySelector('circle.pf-node-ring');
      if (!circle) continue;
      const isSelected = pf.selectedId === id;
      const isHovered = pf.hoveredId === id;
      const isDim = Boolean(activeId && activeId !== id);
      const accent = categoryToneCss(node.project.category, pal);

      circle.setAttribute('fill', isSelected ? pal.selected : (isHovered ? pal.soft : pal.page));
      circle.setAttribute('stroke', accent);
      circle.setAttribute('stroke-width', isSelected ? '2.4' : (isHovered ? '2.0' : '1.4'));
      if (halo) {
        halo.setAttribute('opacity', isSelected ? '0.9' : (isHovered ? '0.45' : '0'));
      }
      g.setAttribute('aria-pressed', String(isSelected));
      g.style.opacity = isDim ? '0.92' : '1';
    }
  }

  function renderPortfolioSvg(layout) {
    const svg = pf.svg;
    if (!svg || !layout) return;
    const hadFocus = hasDom() && svg.contains(document.activeElement);
    const pal = readPalette();
    svg.setAttribute('viewBox', `0 0 ${layout.w} ${layout.h}`);
    svg.replaceChildren();
    pf.nodeEls = [];
    pf.nodeMap.clear();

    if (layout.empty) {
      svgEl(svg, 'text', {
        x: layout.w * 0.5, y: layout.h * 0.5,
        'text-anchor': 'middle', fill: pal.muted, 'font-size': 13
      }, '该分类下暂无公开工程');
      return;
    }

    // Clean top architectural glyph legend (guaranteed zero overlap with orbs)
    const legendG = svgEl(svg, 'g', { 'aria-hidden': 'true' });
    svgEl(legendG, 'line', {
      x1: 14, y1: 31.5, x2: layout.w - 14, y2: 31.5,
      stroke: pal.hairline, 'stroke-width': 1, opacity: pal.dark ? 0.65 : 0.85
    });
    const legendItems = layout.hubs.slice(0, 6);
    const slotW = Math.min(185, (layout.w - 28) / Math.max(1, legendItems.length));
    const startLegendX = (layout.w - slotW * legendItems.length) * 0.5;
    legendItems.forEach((hub, hi) => {
      const lx = startLegendX + hi * slotW + 14;
      const accent = categoryToneCss(hub.category, pal);
      const iconHost = svgEl(legendG, 'g', { transform: `translate(${lx}, 17)` });
      appendCategoryGlyph(iconHost, hub.category, accent, 0.72);
      svgEl(legendG, 'text', {
        x: lx + 12, y: 20.5,
        fill: pal.muted, 'font-size': 11, 'font-weight': 580
      }, fitLabel(`${hub.label} · ${hub.count}`, slotW - 22, 11));
    });

    // Subtle non-interactive cluster anchor dots
    const hubG = svgEl(svg, 'g', { 'aria-hidden': 'true' });
    for (const hub of layout.hubs) {
      const accent = categoryToneCss(hub.category, pal);
      svgEl(hubG, 'circle', {
        cx: hub.x, cy: hub.y, r: 3.5,
        fill: pal.surface, stroke: accent, 'stroke-width': 1.3
      });
    }

    pf.focusedNodeIdx = clamp(pf.focusedNodeIdx, 0, Math.max(0, layout.nodes.length - 1));

    layout.nodes.forEach((node, idx) => {
      const p = node.project;
      const accent = categoryToneCss(p.category, pal);
      const aria = `${p.name}，${p.deliverableType}，${p.direction}方向，${fmt(p.inputs)} 次输入，${fmt(p.sessions)} 场会话`;
      const g = svgEl(svg, 'g', {
        class: 'pf-node',
        role: 'button',
        tabindex: idx === pf.focusedNodeIdx ? '0' : '-1',
        'data-project-id': node.id,
        'data-node-idx': idx,
        'aria-label': aria,
        'aria-pressed': String(pf.selectedId === node.id)
      });

      // Transparent >= 44px hit circle for effortless touch/pointer targeting
      svgEl(g, 'circle', {
        cx: node.x, cy: node.y, r: Math.max(22, node.r + 6),
        fill: 'transparent'
      });

      // Selection accent outer ring (flat crisp stroke, zero glow blur)
      svgEl(g, 'circle', {
        class: 'pf-node-ring',
        cx: node.x, cy: node.y, r: node.r + 4.5,
        fill: 'none', stroke: accent, 'stroke-width': 1.4,
        'stroke-dasharray': '3 3', opacity: 0
      });

      // Main proportional circle body
      svgEl(g, 'circle', {
        class: 'pf-node-body',
        cx: node.x, cy: node.y, r: node.r,
        fill: pal.page, stroke: accent, 'stroke-width': 1.4
      });

      // Category geometric glyph centered inside orb
      const glyphScale = clamp(node.r / 20, 0.82, 1.18);
      const glyphHost = svgEl(g, 'g', { transform: `translate(${node.x}, ${node.y})` });
      appendCategoryGlyph(glyphHost, p.category, accent, glyphScale);

      // Halo-backed crisp project title & input count below orb
      svgEl(g, 'text', {
        x: node.x, y: node.y + node.r + 14,
        'text-anchor': 'middle',
        fill: pal.heading,
        'font-size': 11.5,
        'font-weight': 620,
        stroke: pal.page,
        'stroke-width': 4,
        'paint-order': 'stroke'
      }, fitLabel(p.name, 114, 11.5));

      svgEl(g, 'text', {
        x: node.x, y: node.y + node.r + 27,
        'text-anchor': 'middle',
        fill: pal.muted,
        'font-size': 10,
        stroke: pal.page,
        'stroke-width': 3.5,
        'paint-order': 'stroke'
      }, `${fmt(p.inputs)} 次`);

      pf.nodeEls.push(g);
      pf.nodeMap.set(node.id, node);
    });

    updatePortfolioSvgStyles();

    if (hadFocus && pf.nodeEls[pf.focusedNodeIdx]) {
      pf.nodeEls[pf.focusedNodeIdx].focus({ preventScroll: true });
    }
  }

  function launchPortfolioWave(layout, onlyNodeId = null) {
    if (!layout || layout.empty || isReducedMotion() || (hasDom() && document.hidden)) return;
    pf.pulseField.clear();
    const t0 = nowMs();
    const candidates = onlyNodeId
      ? layout.links.filter(l => l.nodeId === onlyNodeId)
      : layout.links.slice(0, PULSE_MAX_CONCURRENT);
    candidates.forEach((link, i) => {
      pf.pulseSeq += 1;
      pf.pulseField.ingest({
        id: `pf-${pf.pulseSeq}`,
        linkId: link.id,
        delayMs: i * 65,
        at: t0
      }, t0, t0, true);
    });
    startPortfolioRafIfNeeded();
  }

  function syncPortfolioCardStates() {
    for (const [id, ref] of pf.cardRefs.entries()) {
      const isActive = id === pf.selectedId;
      const isExpanded = id === pf.expandedId;
      ref.card.classList.toggle('is-active', isActive);
      ref.card.classList.toggle('is-expanded', isExpanded);
      ref.trigger.setAttribute('aria-expanded', String(isExpanded));
      if (ref.drawer) ref.drawer.hidden = !isExpanded;
      if (ref.cue) ref.cue.textContent = isExpanded ? '收起 ▴' : '明细 ▾';
    }
    for (const [id, btn] of pf.listButtons.entries()) {
      if (!pf.cardRefs.has(id)) {
        btn.setAttribute('aria-pressed', String(id === pf.selectedId));
      }
    }
  }

  function selectPortfolioProject(projectId, { firePulse = true, keepDrawer = false } = {}) {
    pf.selectedId = projectId || null;
    if (!keepDrawer && pf.expandedId && pf.expandedId !== pf.selectedId) {
      pf.expandedId = null;
    }
    const idx = pf.nodeEls.findIndex(elNode => elNode.dataset.projectId === projectId);
    if (idx >= 0) {
      pf.focusedNodeIdx = idx;
      setRovingFocus(pf.nodeEls, idx, false);
    }
    syncPortfolioCardStates();
    updatePortfolioSvgStyles();
    renderPortfolioInspector();
    if (pf.layout) {
      if (firePulse && pf.selectedId) launchPortfolioWave(pf.layout, pf.selectedId);
      drawPortfolioCanvas(pf.layout, Math.min((hasDom() && window.devicePixelRatio) || 1, 2), nowMs());
    }
  }

  function togglePortfolioDrawer(projectId) {
    if (!projectId) return;
    if (pf.expandedId === projectId) {
      pf.expandedId = null;
      syncPortfolioCardStates();
      return;
    }
    pf.expandedId = projectId;
    selectPortfolioProject(projectId, { firePulse: true, keepDrawer: true });
  }

  function locatePortfolioInConstellation(projectId) {
    if (!projectId) return;
    selectPortfolioProject(projectId, { firePulse: true, keepDrawer: true });
    if (!hasDom()) return;
    const stage = get('pf-stage') || get('portfolio-stage');
    const stageRect = stage && typeof stage.getBoundingClientRect === 'function' ? stage.getBoundingClientRect() : null;
    const stageVisible = Boolean(stageRect && stageRect.width > 0 && stageRect.height > 0);
    const scrollTarget = stageVisible ? stage : (get('pf-workbench') || get('portfolio-studio'));
    if (scrollTarget && typeof scrollTarget.scrollIntoView === 'function') {
      scrollTarget.scrollIntoView({
        behavior: isReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
    }
    if (stageVisible) {
      const idx = pf.nodeEls.findIndex(elNode => elNode.dataset.projectId === projectId);
      if (idx >= 0) {
        pf.focusedNodeIdx = idx;
        setRovingFocus(pf.nodeEls, idx, true);
      }
    }
  }

  function bindPortfolioSvgEvents() {
    const svg = pf.svg;
    if (!svg || pf.svgListenersBound) return;
    pf.svgListenersBound = true;

    svg.addEventListener('click', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-project-id]') : null;
      if (!nodeEl) return;
      const id = nodeEl.dataset.projectId;
      selectPortfolioProject(id, { firePulse: true });
    });

    svg.addEventListener('pointermove', e => {
      if (!globalGuard || !globalGuard.isGenuineHover(e)) return;
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-project-id]') : null;
      const nextId = nodeEl ? nodeEl.dataset.projectId : null;
      if (nextId === pf.hoveredId) return;
      pf.hoveredId = nextId;
      updatePortfolioSvgStyles();
      if (pf.layout) drawPortfolioCanvas(pf.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
    });

    svg.addEventListener('pointerleave', () => {
      if (pf.hoveredId !== null) {
        pf.hoveredId = null;
        updatePortfolioSvgStyles();
        if (pf.layout) drawPortfolioCanvas(pf.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      }
    });

    svg.addEventListener('focusin', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-project-id]') : null;
      if (!nodeEl) return;
      const idx = Number(nodeEl.dataset.nodeIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < pf.nodeEls.length) {
        pf.focusedNodeIdx = idx;
        setRovingFocus(pf.nodeEls, idx, false);
        updatePortfolioSvgStyles();
        if (pf.layout) drawPortfolioCanvas(pf.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      }
    });

    svg.addEventListener('keydown', e => {
      const nodeEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-project-id]') : null;
      if (!nodeEl || !pf.nodeEls.length) return;
      const curIdx = Number(nodeEl.dataset.nodeIdx) || 0;
      const total = pf.nodeEls.length;

      const moveTo = nextIdx => {
        e.preventDefault();
        pf.focusedNodeIdx = clamp(nextIdx, 0, total - 1);
        setRovingFocus(pf.nodeEls, pf.focusedNodeIdx, true);
        updatePortfolioSvgStyles();
        if (pf.layout) drawPortfolioCanvas(pf.layout, Math.min(window.devicePixelRatio || 1, 2), nowMs());
      };

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        moveTo((curIdx + 1) % total);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        moveTo((curIdx - 1 + total) % total);
      } else if (e.key === 'Home') {
        moveTo(0);
      } else if (e.key === 'End') {
        moveTo(total - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const id = nodeEl.dataset.projectId;
        selectPortfolioProject(id, { firePulse: true });
      } else if (e.key === 'Escape') {
        e.preventDefault();
        selectPortfolioProject(null, { firePulse: false });
        if (pf.nodeEls[pf.focusedNodeIdx]) pf.nodeEls[pf.focusedNodeIdx].focus({ preventScroll: true });
      }
    });
  }

  function renderPortfolioInspector() {
    const host = get('pf-inspector');
    if (!host || !pf.data || isPortfolioRedacted()) return;
    host.replaceChildren();

    const visible = getFilteredProjects();
    const project = pf.selectedId ? visible.find(p => p.id === pf.selectedId) : null;

    if (!project) {
      const catLabel = CATEGORY_MAP.get(pf.activeCategory)?.label || '全部';
      const totalInputs = visible.reduce((s, p) => s + p.inputs, 0);
      const totalSessions = visible.reduce((s, p) => s + p.sessions, 0);
      const dirs = new Set(visible.map(p => p.direction).filter(Boolean));

      host.append(
        el('p', 'insp-eyebrow', 'PORTFOLIO OVERVIEW · 工程总览'),
        el('h4', 'insp-title', catLabel === '全部' ? '公开代表工程总览' : catLabel),
        el('p', 'insp-sub', `当前筛选包含 ${visible.length} 个公开工程，覆盖 ${dirs.size || 1} 个核心方向。`)
      );
      host.append(buildMetricGrid([
        { k: '展示工程', v: fmt(visible.length) + ' 个' },
        { k: '合计输入', v: fmt(totalInputs) + ' 次' },
        { k: '协作会话', v: fmt(totalSessions) + ' 场' },
        { k: '覆盖方向', v: fmt(dirs.size) + ' 个' }
      ]));

      const dirRows = pf.data.directions.slice(0, 4).map(d => ({ name: d.name, count: d.inputs || d.projects }));
      const bars = buildMiniBars(dirRows, { unit: '次', barTone: 'violet', maxItems: 4 });
      if (bars) {
        const g = el('div', 'insp-group');
        g.append(el('h5', 'insp-group-title', '全年活跃方向'), bars);
        host.append(g);
      }
      host.append(el('p', 'insp-note', '点选左侧星云节点或下方目录项，即可在此原地查看智能体、模型与产出形态。'));
      return;
    }

    host.append(
      el('p', 'insp-eyebrow', `${project.deliverableType} · ${project.direction}`),
      el('h4', 'insp-title', project.name)
    );
    if (project.summary) {
      host.append(el('p', 'insp-sub', project.summary));
    }

    host.append(buildMetricGrid([
      { k: '协作输入', v: fmt(project.inputs) + ' 次' },
      { k: '关联会话', v: fmt(project.sessions) + ' 场' }
    ]));

    if (project.tools.length) {
      const bars = buildMiniBars(project.tools, { unit: '条', barTone: 'violet', maxItems: 3 });
      if (bars) {
        const g = el('div', 'insp-group');
        g.append(el('h5', 'insp-group-title', '主力智能体'), bars);
        host.append(g);
      }
    }

    if (project.models.length) {
      const bars = buildMiniBars(project.models, { unit: '条', barTone: 'aqua', maxItems: 3 });
      if (bars) {
        const g = el('div', 'insp-group');
        g.dataset.col = 'models';
        g.append(el('h5', 'insp-group-title', '高频模型'), bars);
        host.append(g);
      }
    }

    if (project.artifacts.length) {
      const tags = el('ul', 'insp-tags');
      tags.setAttribute('aria-label', '交付形态：' + project.artifacts.join('、'));
      for (const art of project.artifacts) {
        tags.append(el('li', '', art));
      }
      host.append(tags);
    }

    const actions = el('div', 'insp-actions');
    const safeUrl = safeHttps(project.url);
    if (safeUrl) {
      const a = el('a', 'insp-link', '访问公开主页 ↗');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noreferrer';
      actions.append(a);
    }
    const overviewBtn = el('button', 'text-button insp-reset', '查看分类总览');
    overviewBtn.type = 'button';
    overviewBtn.addEventListener('click', () => {
      selectPortfolioProject(null, { firePulse: false });
    });
    actions.append(overviewBtn);
    host.append(actions);
  }

  function renderPortfolioSortControls() {
    const listWrap = get('pf-list-wrap');
    const headEl = listWrap && typeof listWrap.querySelector === 'function' ? listWrap.querySelector('.pf-list-head') : null;
    const listEl = get('pf-list') || get('portfolio-list');
    const hostParent = headEl || (listEl && listEl.parentNode) || null;
    if (!hostParent) return;

    let sortWrap = get('pf-sort');
    if (!sortWrap) {
      sortWrap = el('div', 'portfolio-sort');
      sortWrap.id = 'pf-sort';
      sortWrap.setAttribute('role', 'group');
      sortWrap.setAttribute('aria-label', '工程排序');
      const sortOpts = [
        { id: 'inputs', label: '按输入量' },
        { id: 'sessions', label: '按会话数' }
      ];
      for (const opt of sortOpts) {
        const btn = el('button', 'text-button portfolio-sort-btn', opt.label);
        btn.type = 'button';
        btn.dataset.sort = opt.id;
        btn.setAttribute('aria-pressed', String(pf.sortBy === opt.id));
        btn.addEventListener('click', () => {
          if (pf.sortBy === opt.id) return;
          pf.sortBy = opt.id;
          renderPortfolioSortControls();
          renderPortfolioList();
        });
        sortWrap.append(btn);
      }
      if (headEl) {
        headEl.append(sortWrap);
      } else if (listEl && listEl.parentNode) {
        listEl.parentNode.insertBefore(sortWrap, listEl);
      }
      return;
    }

    const buttons = typeof sortWrap.querySelectorAll === 'function' ? sortWrap.querySelectorAll('[data-sort]') : [];
    for (const btn of buttons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.sort === pf.sortBy));
    }
  }

  function buildPortfolioDrawer(p, { drawerId, portfolioTotalInputs, portfolioTotalSessions }) {
    const drawer = el('div', 'portfolio-card-drawer');
    drawer.id = drawerId;
    drawer.setAttribute('role', 'region');
    drawer.setAttribute('aria-label', `${p.name} 工程明细`);
    drawer.hidden = p.id !== pf.expandedId;

    // 4-cell even metric grid (ZERO orphan risk on 2-col or 4-col layouts)
    const catMeta = CATEGORY_MAP.get(p.category);
    const sharePct = pctText(p.inputs, portfolioTotalInputs);
    const sessionSharePct = pctText(p.sessions, portfolioTotalSessions);
    const statsGrid = el('div', 'portfolio-drawer-stats');
    const statItems = [
      { k: '分类与形态', v: p.deliverableType || (catMeta ? catMeta.short : '工程') },
      { k: '协作方向', v: p.direction || '综合' },
      { k: '工程投入占比', v: `${sharePct}（${fmt(p.inputs)} 次）` },
      { k: '关联会话', v: `${fmt(p.sessions)} 场（${sessionSharePct}）` }
    ];
    for (const s of statItems) {
      const cell = el('div', 'portfolio-drawer-stat');
      cell.append(
        el('span', 'portfolio-drawer-stat-k', s.k),
        el('strong', 'portfolio-drawer-stat-v', s.v)
      );
      statsGrid.append(cell);
    }
    drawer.append(statsGrid);

    // Tool/Agent & Top Model distribution bars
    const hasTools = p.tools.length > 0;
    const hasModels = p.models.length > 0;
    if (hasTools || hasModels) {
      const barsGrid = el('div', 'portfolio-drawer-grid');
      if (!(hasTools && hasModels)) barsGrid.classList.add('is-single');

      if (hasTools) {
        const col = el('div', 'portfolio-drawer-col');
        col.dataset.col = 'tools';
        if (!hasModels) col.classList.add('is-full');
        col.append(el('h5', 'portfolio-drawer-title', '主力智能体分布'));
        const bars = buildMiniBars(p.tools, { unit: '条', barTone: 'violet', maxItems: 4 });
        if (bars) col.append(bars);
        barsGrid.append(col);
      }

      if (hasModels) {
        const col = el('div', 'portfolio-drawer-col');
        col.dataset.col = 'models';
        if (!hasTools) col.classList.add('is-full');
        col.append(el('h5', 'portfolio-drawer-title', '高频模型分布'));
        const modelRows = p.models.map(m => ({
          name: shortModelLabel(m.name),
          fullName: m.name,
          count: m.count
        }));
        const bars = buildMiniBars(modelRows, { unit: '条', barTone: 'aqua', maxItems: 4 });
        if (bars) col.append(bars);
        barsGrid.append(col);
      }

      drawer.append(barsGrid);
    }

    // Representative artifacts (clean dot-separated typographic strip, zero pill-badge clutter)
    if (p.artifacts.length) {
      const artWrap = el('div', 'portfolio-drawer-artifacts');
      artWrap.append(el('span', 'portfolio-drawer-artifacts-label', '代表产物'));
      const artList = el('ul', 'insp-tags portfolio-drawer-artifacts-list');
      artList.setAttribute('aria-label', '代表产物：' + p.artifacts.join('、'));
      for (const art of p.artifacts) {
        artList.append(el('li', '', art));
      }
      artWrap.append(artList);
      drawer.append(artWrap);
    }

    // Drawer action row: external https link (if public) + Locate in Constellation button
    const actions = el('div', 'portfolio-drawer-actions');
    const safeUrl = safeHttps(p.url);
    if (safeUrl) {
      const link = el('a', 'portfolio-drawer-link', '访问 ↗');
      link.href = safeUrl;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.setAttribute('aria-label', `访问 ${p.name} 公开页面`);
      link.addEventListener('click', e => {
        e.stopPropagation();
      });
      actions.append(link);
    }
    const locateBtn = el('button', 'text-button portfolio-drawer-locate', '定位星图 ↑');
    locateBtn.type = 'button';
    locateBtn.dataset.projectId = p.id;
    locateBtn.setAttribute('aria-label', `在上方星图中定位 ${p.name}`);
    locateBtn.addEventListener('click', e => {
      e.stopPropagation();
      locatePortfolioInConstellation(p.id);
    });
    actions.append(locateBtn);
    drawer.append(actions);

    return drawer;
  }

  function renderPortfolioList() {
    const listEl = get('pf-list') || get('portfolio-list');
    if (!listEl || !pf.data) return;
    listEl.replaceChildren();
    listEl.classList.add('portfolio-bento');
    pf.listButtons.clear();
    pf.cardRefs.clear();

    const visible = getSortedFilteredProjects();
    listEl.dataset.count = String(visible.length);
    listEl.dataset.parity = visible.length % 2 === 1 ? 'odd' : 'even';
    listEl.dataset.sort = pf.sortBy;

    const titleEl = get('pf-list-title');
    if (titleEl) {
      const catLabel = CATEGORY_MAP.get(pf.activeCategory)?.label || '全部';
      titleEl.textContent = pf.activeCategory === 'all'
        ? `全部 ${visible.length} 个代表工程`
        : `${catLabel} · ${visible.length} 个工程`;
    }
    const hintEl = get('pf-list-hint');
    if (hintEl) {
      hintEl.textContent = pf.sortBy === 'sessions'
        ? '按会话数排序 · 点击展开明细并联动上方星图'
        : '按输入量排序 · 点击展开明细并联动上方星图';
    }
    renderPortfolioSortControls();

    if (!visible.length) {
      listEl.append(el('p', 'empty-chart portfolio-empty', '该分类下暂无公开展示的工程。'));
      return;
    }

    const sortMetric = p => (pf.sortBy === 'sessions' ? posNum(p.sessions) : posNum(p.inputs));
    const maxMetric = Math.max(1, ...visible.map(sortMetric));
    const portfolioTotalInputs = Math.max(1, pf.data.projects.reduce((s, x) => s + posNum(x.inputs), 0));
    const portfolioTotalSessions = Math.max(1, pf.data.projects.reduce((s, x) => s + posNum(x.sessions), 0));
    const isListTag = listEl.tagName === 'UL' || listEl.tagName === 'OL';
    const cardTag = isListTag ? 'li' : 'article';

    visible.forEach((p, idx) => {
      const tier = classifyBentoTier(idx, visible.length);
      const tone = categoryToneName(p.category);
      const isActive = p.id === pf.selectedId;
      const isExpanded = p.id === pf.expandedId;
      const drawerId = `pf-drawer-${idx + 1}-${safeDomToken(p.id, idx)}`;

      const card = el(cardTag, 'portfolio-card');
      if (!isListTag) card.setAttribute('role', 'listitem');
      if (tier === 'lead') card.classList.add('is-lead');
      else if (tier === 'featured') card.classList.add('is-featured');
      if (isActive) card.classList.add('is-active');
      if (isExpanded) card.classList.add('is-expanded');

      card.dataset.projectId = p.id;
      card.dataset.category = p.category;
      card.dataset.tier = tier;
      card.dataset.tone = tone;
      card.style.setProperty('--card-accent', `var(--${tone})`);

      // Clickable surface wrapper (never wraps sibling drawer or traps external link clicks)
      const surface = el('div', 'portfolio-card-surface');

      // 1. Card Header: index + category dot & label + direction | hero metric + secondary metric
      const head = el('div', 'portfolio-card-head');
      const kicker = el('div', 'portfolio-card-kicker');
      const catSpan = el('span', 'portfolio-card-cat');
      const dot = el('i', 'portfolio-card-dot');
      dot.setAttribute('aria-hidden', 'true');
      catSpan.append(dot, el('span', 'portfolio-card-cat-label', p.deliverableType));
      kicker.append(
        el('span', 'portfolio-card-index', String(idx + 1).padStart(2, '0')),
        catSpan,
        el('span', 'portfolio-card-dir', p.direction)
      );

      const metric = el('div', 'portfolio-card-metric');
      const heroValText = pf.sortBy === 'sessions' ? `${fmt(p.sessions)} 场` : `${fmt(p.inputs)} 次`;
      const subValText = pf.sortBy === 'sessions' ? `${fmt(p.inputs)} 次` : `${fmt(p.sessions)} 场`;
      metric.append(
        el('strong', 'portfolio-card-hero-val', heroValText),
        el('span', 'portfolio-card-sub-val', subValText)
      );
      head.append(kicker, metric);

      // 2. Card Body: accessible title trigger button + summary + relative weight bar
      const body = el('div', 'portfolio-card-body');
      const titleH4 = el('h4', 'portfolio-card-title');
      const trigger = el('button', 'portfolio-card-trigger', p.name);
      trigger.type = 'button';
      trigger.dataset.projectId = p.id;
      trigger.setAttribute('aria-expanded', String(isExpanded));
      trigger.setAttribute('aria-controls', drawerId);
      trigger.setAttribute('aria-label', `第 ${idx + 1} 位，${p.name}，${p.deliverableType}，${fmt(p.inputs)} 次输入，${fmt(p.sessions)} 场会话`);
      trigger.addEventListener('click', () => {
        togglePortfolioDrawer(p.id);
      });
      titleH4.append(trigger);

      const desc = el('p', 'portfolio-card-desc', p.summary || `${p.direction}方向代表工程`);

      const bar = el('div', 'portfolio-card-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.dataset.tone = tone;
      const barFill = el('i', 'portfolio-card-bar-fill');
      const ratio = clamp((sortMetric(p) / maxMetric) * 100, 3, 100);
      barFill.style.setProperty('--bar-width', ratio.toFixed(1) + '%');
      barFill.style.setProperty('--bar-color', `var(--${tone})`);
      bar.append(barFill);

      body.append(titleH4, desc, bar);

      // 3. Card Footer / Meta Strip: top 1-2 tools + top 1-2 models (typographic micro-metadata) + cue + sibling <a>
      const foot = el('div', 'portfolio-card-foot');
      const meta = el('div', 'portfolio-card-meta');

      const topTools = p.tools.slice(0, 2).map(t => t.name);
      const topModels = p.models.slice(0, 2).map(m => shortModelLabel(m.name)).filter(Boolean);

      if (topTools.length) {
        const tSpan = el('span', 'portfolio-meta-group', topTools.join(' · '));
        tSpan.dataset.meta = 'tools';
        meta.append(tSpan);
      }
      if (topModels.length) {
        const mSpan = el('span', 'portfolio-meta-group', topModels.join(' · '));
        mSpan.dataset.meta = 'models';
        meta.append(mSpan);
      }
      if (!topTools.length && !topModels.length) {
        const fText = p.artifacts.length ? p.artifacts.slice(0, 2).join(' · ') : `${p.direction}方向`;
        const fSpan = el('span', 'portfolio-meta-group', fText);
        fSpan.dataset.meta = 'fallback';
        meta.append(fSpan);
      }

      const footEnd = el('div', 'portfolio-card-foot-end');
      const cue = el('span', 'portfolio-card-cue', isExpanded ? '收起 ▴' : '明细 ▾');
      cue.setAttribute('aria-hidden', 'true');
      footEnd.append(cue);

      const safeUrl = safeHttps(p.url);
      if (safeUrl) {
        const link = el('a', 'portfolio-card-link', '访问 ↗');
        link.href = safeUrl;
        link.target = '_blank';
        link.rel = 'noreferrer';
        link.setAttribute('aria-label', `访问 ${p.name} 公开页面`);
        link.addEventListener('click', e => {
          e.stopPropagation();
        });
        footEnd.append(link);
      }

      foot.append(meta, footEnd);
      surface.append(head, body, foot);

      // Clicking card surface outside sibling <a>/<button> toggles drawer without hijacking text selection
      surface.addEventListener('click', e => {
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('a, button')) return;
        const sel = hasDom() && typeof window.getSelection === 'function' ? window.getSelection()?.toString() : '';
        if (sel) return;
        togglePortfolioDrawer(p.id);
      });

      card.addEventListener('keydown', e => {
        if (e.key === 'Escape' && pf.expandedId === p.id) {
          e.preventDefault();
          pf.expandedId = null;
          syncPortfolioCardStates();
          if (typeof trigger.focus === 'function') trigger.focus();
        }
      });

      // 4. In-place expandable drawer (sibling right below surface)
      const drawer = buildPortfolioDrawer(p, {
        drawerId,
        portfolioTotalInputs,
        portfolioTotalSessions
      });

      card.append(surface, drawer);
      pf.listButtons.set(p.id, trigger);
      pf.cardRefs.set(p.id, { card, trigger, drawer, cue });
      listEl.append(card);
    });
  }

  function clearPortfolioProjectDom() {
    stopPortfolioRaf();
    pf.pulseField.clear();
    if (pf.ctx && pf.canvas) {
      pf.ctx.clearRect(0, 0, pf.canvas.width, pf.canvas.height);
    }
    if (pf.svg) pf.svg.replaceChildren();
    pf.nodeEls = [];
    pf.nodeMap.clear();
    pf.listButtons.clear();
    pf.cardRefs.clear();
    pf.expandedId = null;
    pf.layout = null;
    get('pf-sort')?.remove?.();
    for (const id of ['pf-filters', 'pf-inspector', 'pf-list', 'portfolio-list']) {
      get(id)?.replaceChildren();
    }
  }

  function refreshPortfolioView() {
    const studio = get('portfolio-studio');
    if (!pf.data) {
      clearPortfolioProjectDom();
      get('pf-directions')?.replaceChildren();
      if (studio) studio.hidden = true;
      return;
    }
    if (studio) studio.hidden = false;

    renderDeliverablesStrip();

    const redacted = isPortfolioRedacted();
    const privacyNote = get('pf-privacy-note');
    const filtersEl = get('pf-filters');
    const workbenchEl = get('pf-workbench');
    const directionsEl = get('pf-directions');
    const listWrapEl = get('pf-list-wrap');
    const listEl = get('pf-list') || get('portfolio-list');

    if (redacted) {
      clearPortfolioProjectDom();
      if (privacyNote) {
        privacyNote.hidden = false;
        privacyNote.textContent = (!pf.prefs.projects || pf.data.projectsRedacted)
          ? '已按用户选择隐藏具体工程名，仅展示方向与形态分布'
          : '本机汇总未导出具体工程名，仅展示方向与形态分布';
      }
      if (filtersEl) filtersEl.hidden = true;
      if (workbenchEl) workbenchEl.hidden = true;
      if (listWrapEl) listWrapEl.hidden = true;
      else if (listEl && directionsEl) listEl.hidden = true;
      renderRedactedDirections();
      return;
    }

    if (privacyNote) privacyNote.hidden = true;
    if (directionsEl) {
      directionsEl.hidden = true;
      directionsEl.replaceChildren();
    }
    if (filtersEl) filtersEl.hidden = false;
    if (workbenchEl) workbenchEl.hidden = false;
    if (listWrapEl) listWrapEl.hidden = false;
    if (listEl) listEl.hidden = false;

    const visible = getSortedFilteredProjects();
    if (!visible.some(p => p.id === pf.selectedId)) {
      pf.selectedId = visible[0]?.id || null;
    }
    if (!visible.some(p => p.id === pf.expandedId)) {
      pf.expandedId = null;
    }

    renderPortfolioFilters();
    renderPortfolioList();
    if (pf.stageBinding) pf.stageBinding.sync();
    renderPortfolioInspector();
  }

  function mountPortfolio(report, options = {}) {
    ensureGlobalListeners();
    pf.report = report || null;
    pf.prefs = resolvePrefs(report, options);
    globalPrefs = Object.assign({}, globalPrefs, pf.prefs);
    pf.data = extractPortfolio(report);
    pf.activeCategory = 'all';
    pf.sortBy = 'inputs';
    pf.expandedId = null;
    pf.hoveredId = null;
    pf.focusedNodeIdx = 0;
    pf.pulseField.clear();
    stopPortfolioRaf();

    if (!pf.data) {
      pf.selectedId = null;
      if (hasDom()) {
        clearPortfolioProjectDom();
        get('pf-directions')?.replaceChildren();
        const studio = get('portfolio-studio');
        if (studio) studio.hidden = true;
      }
      return { mounted: false, projects: 0, redacted: true };
    }

    const redacted = isPortfolioRedacted();
    pf.selectedId = redacted ? null : (pf.data.projects[0]?.id || null);

    if (!hasDom()) {
      return {
        mounted: true,
        projects: redacted ? 0 : pf.data.projects.length,
        totalProjects: pf.data.totalProjects,
        redacted
      };
    }

    const studio = get('portfolio-studio');
    if (studio) studio.hidden = false;

    const stageEl = get('pf-stage') || get('portfolio-stage');
    if (stageEl) {
      if (pf.stageEl !== stageEl || !pf.stageBinding) {
        if (pf.stageBinding) pf.stageBinding.destroy();
        pf.stageEl = stageEl;
        pf.svgListenersBound = false;
        const layers = ensureStageLayers(stageEl, 'pf-canvas', 'pf-svg', '工程版图与交付形态星云');
        pf.canvas = layers.canvas;
        pf.ctx = layers.ctx;
        pf.svg = layers.svg;
        bindPortfolioSvgEvents();
        pf.stageBinding = bindSyncStage(
          stageEl,
          pf.canvas,
          pf.svg,
          (w, h) => {
            pf.layout = computePortfolioLayout(w, h);
            return pf.layout;
          },
          (layout, dpr, ts, rebuilt) => {
            if (rebuilt) renderPortfolioSvg(layout);
            drawPortfolioCanvas(layout, dpr, ts);
          }
        );
      }
    }

    refreshPortfolioView();
    return {
      mounted: true,
      projects: redacted ? 0 : pf.data.projects.length,
      totalProjects: pf.data.totalProjects,
      redacted
    };
  }

  // =========================================================================
  // THEME SYNC, LIVE PRIVACY PREFS, & CLEAN TEARDOWN
  // =========================================================================

  function refreshTheme() {
    invalidatePalette();
    if (!hasDom()) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ts = nowMs();

    if (xray.layout && xray.svg && xray.ctx) {
      renderXRaySvg(xray.layout);
      drawXRayCanvas(xray.layout, dpr, ts);
    }
    if (pf.layout && pf.svg && pf.ctx && !isPortfolioRedacted()) {
      renderPortfolioSvg(pf.layout);
      drawPortfolioCanvas(pf.layout, dpr, ts);
    }
  }

  function applyPrefs(prefs) {
    if (!prefs || typeof prefs !== 'object') return;
    const next = {
      projects: prefs.projects !== false,
      pricing: prefs.pricing !== false,
      traces: prefs.traces !== false
    };
    globalPrefs = next;
    xray.prefs = Object.assign({}, next);
    pf.prefs = Object.assign({}, next);

    if (!hasDom()) return;
    if (xray.rawTraces) {
      xray.selectedNodeId = null;
      refreshXRayView({ firePulse: false });
    }
    if (pf.data) {
      refreshPortfolioView();
    }
  }

  function onThemeEvent() {
    refreshTheme();
  }

  function onVisibilityChange() {
    if (!hasDom()) return;
    if (document.hidden) {
      stopXRayRaf();
      stopPortfolioRaf();
    } else {
      startXRayRafIfNeeded();
      startPortfolioRafIfNeeded();
    }
  }

  function onReducedMotionChange() {
    if (isReducedMotion()) {
      xray.pulseField.clear();
      pf.pulseField.clear();
      stopXRayRaf();
      stopPortfolioRaf();
      refreshTheme();
    }
  }

  function ensureGlobalListeners() {
    if (globalBound || !hasDom()) return;
    globalBound = true;
    globalGuard = createPointerFocusGuard();
    document.addEventListener('wrapped-style', onThemeEvent);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (typeof window.matchMedia === 'function') {
      colorSchemeMq = window.matchMedia('(prefers-color-scheme: dark)');
      reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
      forcedColorsMq = window.matchMedia('(forced-colors: active)');
      colorSchemeMq.addEventListener?.('change', onThemeEvent);
      forcedColorsMq.addEventListener?.('change', onThemeEvent);
      reducedMotionMq.addEventListener?.('change', onReducedMotionChange);
    }
  }

  function destroy() {
    stopXRayRaf();
    stopPortfolioRaf();
    xray.pulseField.clear();
    pf.pulseField.clear();

    if (xray.stageBinding) {
      xray.stageBinding.destroy();
      xray.stageBinding = null;
    }
    if (pf.stageBinding) {
      pf.stageBinding.destroy();
      pf.stageBinding = null;
    }
    if (globalGuard) {
      globalGuard.destroy();
      globalGuard = null;
    }
    if (globalBound && hasDom()) {
      document.removeEventListener('wrapped-style', onThemeEvent);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      colorSchemeMq?.removeEventListener?.('change', onThemeEvent);
      forcedColorsMq?.removeEventListener?.('change', onThemeEvent);
      reducedMotionMq?.removeEventListener?.('change', onReducedMotionChange);
      globalBound = false;
    }

    xray.stageEl = null;
    xray.canvas = null;
    xray.ctx = null;
    xray.svg = null;
    xray.svgListenersBound = false;
    xray.layout = null;
    xray.nodeEls = [];
    xray.nodeMap.clear();
    xray.selectedNodeId = null;
    xray.hoveredNodeId = null;

    pf.stageEl = null;
    pf.canvas = null;
    pf.ctx = null;
    pf.svg = null;
    pf.svgListenersBound = false;
    pf.layout = null;
    pf.nodeEls = [];
    pf.nodeMap.clear();
    pf.listButtons.clear();
    pf.cardRefs.clear();
    pf.selectedId = null;
    pf.expandedId = null;
    pf.sortBy = 'inputs';
    pf.hoveredId = null;

    invalidatePalette();
  }

  globalThis.WrappedXRay = Object.freeze({
    mountWordXRay,
    mountPortfolio,
    selectWord,
    selectPortfolioProject,
    applyPrefs,
    refreshTheme,
    destroy,
    safeHttps,
    classifyBentoTier
  });
})();
