// Extended editorial scenes (9 scenes) for the `toybox` ("漫游手账") yearbook theme.
// Pure Canvas2D vector rendering, zero network/storage access, balanced save/restore,
// static fillText baselines across frames 0..127, zero dark/army/olive green,
// and zero fabricated global percentiles or missing pricing.
(() => {
  'use strict';

  const W = 720, H = 1280;
  const TAU = Math.PI * 2;
  const KAPPA = 0.5522847498;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
  const MONO_FONT = '"SF Mono","Menlo","JetBrains Mono","PingFang SC",monospace';

  const SCENES = Object.freeze([
    'cloud',
    'radar',
    'hours',
    'depth',
    'phrase',
    'intent',
    'tools',
    'models',
    'advice'
  ]);

  const ALIAS_TO_SCENE = Object.freeze({
    cloud: 'cloud',
    wordcloud: 'cloud',
    words: 'cloud',
    radar: 'radar',
    persona: 'radar',
    portrait: 'radar',
    hours: 'hours',
    clock: 'hours',
    daynight: 'hours',
    depth: 'depth',
    writing: 'depth',
    length: 'depth',
    phrase: 'phrase',
    signature: 'phrase',
    quote: 'phrase',
    intent: 'intent',
    topics: 'intent',
    mix: 'intent',
    tools: 'tools',
    agents: 'tools',
    matrix: 'tools',
    models: 'models',
    model: 'models',
    tokens: 'models',
    usage: 'models',
    advice: 'advice',
    tips: 'advice',
    notes: 'advice'
  });

  const DEFAULT_PAGE_NUM = Object.freeze({
    cloud: '06',
    radar: '07',
    hours: '08',
    depth: '09',
    phrase: '10',
    intent: '11',
    tools: '12',
    models: '13',
    advice: '14'
  });

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = n => (Number.isFinite(Number(n)) ? Number(n) : 0);
  const int = n => Math.trunc(num(n));
  const ease = t => {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  };
  const seeded = idx => {
    const x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const numFmt = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
  const intFmt = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
  const fmt = n => numFmt.format(Math.max(0, num(n)));
  const fmtInt = n => intFmt.format(Math.max(0, Math.round(num(n))));
  const fontStr = (size, weight = 500, mono = false) => `${weight} ${size}px ${mono ? MONO_FONT : FONT}`;

  function canonicalScene(name) {
    if (typeof name !== 'string') return null;
    const key = name.trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(ALIAS_TO_SCENE, key) ? ALIAS_TO_SCENE[key] : null;
  }

  function isHandled(name) {
    return canonicalScene(name) !== null;
  }

  function formatTokens(n) {
    const v = Math.max(0, num(n));
    if (v >= 1e8) return `${(v / 1e8).toFixed(v >= 1e11 ? 0 : 1)} 亿`;
    if (v >= 1e4) return `${(v / 1e4).toFixed(v >= 1e7 ? 0 : 1)} 万`;
    return fmtInt(v);
  }

  function formatChars(n) {
    const v = Math.max(0, num(n));
    if (v >= 1e4) return `${(v / 1e4).toFixed(v >= 1e7 ? 0 : 1)} 万字`;
    return `${fmtInt(v)} 字`;
  }

  function pctStr(part, total) {
    if (!total || part <= 0) return '0%';
    const r = (part / total) * 100;
    if (r < 1) return '<1%';
    return `${Math.round(r)}%`;
  }

  function pageTag(sceneKey, label, index) {
    const n = index > 0 ? String(index + 1).padStart(2, '0') : (DEFAULT_PAGE_NUM[sceneKey] || '06');
    return `${n} / ${label}`;
  }

  // ---- Safe text & model sanitizers ----

  const SECRET_RE = /(?:^|[_:/-])(?:sk|pk|gh[pousr]|glpat|xox[baprs]|aiza|bearer)[_-]?[a-z0-9]{8,}/i;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const PATH_RE = /(?:^|[/\\~])(?:Users|Volumes|home|private|etc|var|tmp)(?:[/\\]|$)/i;

  function cleanPhraseText(raw, maxLen = 36) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim().replace(/[\r\n\t]+/g, ' ');
    if (!s || PATH_RE.test(s) || /[~/\\]/.test(s)) return '';
    const chars = [...s];
    return chars.length <= maxLen ? s : `${chars.slice(0, maxLen - 1).join('')}…`;
  }

  function cleanWord(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim().replace(/[\r\n\t]+/g, '');
    if (!s || s.length > 20 || PATH_RE.test(s) || /[~/\\<>]/.test(s)) return '';
    return s;
  }

  function cleanModelName(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 64) return '';
    if (/[\s\u0000-\u001f\u007f<>'"\\@?#&=]/.test(trimmed)) return '';
    if (trimmed.includes('://') || trimmed.includes('..') || /^[/.~]/.test(trimmed) || PATH_RE.test(trimmed)) return '';
    if (SECRET_RE.test(trimmed) || UUID_RE.test(trimmed)) return '';
    const P = globalThis.WrappedPricing;
    if (P && typeof P.cleanModel === 'function') {
      const cleaned = P.cleanModel(trimmed);
      if (cleaned) return cleaned.length <= 28 ? cleaned : `${cleaned.slice(0, 27)}…`;
    }
    const parts = trimmed.split('/');
    const tail = parts[parts.length - 1] || trimmed;
    return tail.length <= 28 ? tail : `${tail.slice(0, 27)}…`;
  }

  function inferModelFamily(rawFamily, name) {
    if (typeof rawFamily === 'string' && rawFamily.trim() && rawFamily.trim().length <= 16) {
      return rawFamily.trim();
    }
    const s = String(name || '').toLowerCase();
    if (/gpt|codex|o[134]/.test(s)) return 'GPT';
    if (/claude/.test(s)) return 'Claude';
    if (/gemini/.test(s)) return 'Gemini';
    if (/deepseek/.test(s)) return 'DeepSeek';
    if (/kimi|moonshot/.test(s)) return 'Kimi';
    if (/glm|chatglm/.test(s)) return 'GLM';
    if (/qwen|qwq/.test(s)) return 'Qwen';
    if (/hy\d|hunyuan/.test(s)) return 'Hunyuan';
    if (/grok/.test(s)) return 'Grok';
    if (/minimax/.test(s)) return 'MiniMax';
    return 'Other';
  }

  // ---- Pure Canvas2D drawing primitives (mock-safe, balanced save/restore) ----

  function setDashSafe(ctx, pattern) {
    if (typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(pattern);
    }
  }

  function ellipsePath(ctx, cx, cy, rx, ry, rot = 0) {
    const arx = Math.max(0.01, rx);
    const ary = Math.max(0.01, ry);
    if (typeof ctx.ellipse === 'function') {
      ctx.ellipse(cx, cy, arx, ary, rot, 0, TAU);
      return;
    }
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const ox = arx * KAPPA, oy = ary * KAPPA;
    const tx = (x, y) => cx + x * cos - y * sin;
    const ty = (x, y) => cy + x * sin + y * cos;
    ctx.moveTo(tx(0, -ary), ty(0, -ary));
    ctx.bezierCurveTo(tx(ox, -ary), ty(ox, -ary), tx(arx, -oy), ty(arx, -oy), tx(arx, 0), ty(arx, 0));
    ctx.bezierCurveTo(tx(arx, oy), ty(arx, oy), tx(ox, ary), ty(ox, ary), tx(0, ary), ty(0, ary));
    ctx.bezierCurveTo(tx(-ox, ary), ty(-ox, ary), tx(-arx, oy), ty(-arx, oy), tx(-arx, 0), ty(-arx, 0));
    ctx.bezierCurveTo(tx(-arx, -oy), ty(-arx, -oy), tx(-ox, -ary), ty(-ox, -ary), tx(0, -ary), ty(0, -ary));
    ctx.closePath();
  }

  function roundRectPath(ctx, x, y, w, h, radius) {
    let tl, tr, br, bl;
    if (Array.isArray(radius)) {
      [tl, tr, br, bl] = radius;
    } else {
      tl = tr = br = bl = Math.max(0, radius || 0);
    }
    const maxR = Math.max(0, Math.min(w / 2, h / 2));
    tl = clamp(tl, 0, maxR);
    tr = clamp(tr, 0, maxR);
    br = clamp(br, 0, maxR);
    bl = clamp(bl, 0, maxR);
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    if (tl > 0) ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  }

  function drawCard(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.5) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  function measureW(ctx, value, size, weight = 600, mono = false) {
    ctx.save();
    ctx.font = fontStr(size, weight, mono);
    const w = ctx.measureText(String(value ?? '')).width;
    ctx.restore();
    return w;
  }

  function drawText(ctx, value, x, y, size, color, weight = 500, align = 'left', alpha = 1, mono = false) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = fontStr(size, weight, mono);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(value ?? ''), x, y);
    ctx.restore();
  }

  function fitText(ctx, value, x, y, maxWidth, size, minSize = 13, color = '#171926', weight = 600, align = 'left', mono = false) {
    const str = String(value ?? '');
    let chosen = size;
    ctx.save();
    while (chosen > minSize) {
      ctx.font = fontStr(chosen, weight, mono);
      if (ctx.measureText(str).width <= maxWidth) break;
      chosen -= 1;
    }
    let out = str;
    ctx.font = fontStr(chosen, weight, mono);
    if (ctx.measureText(out).width > maxWidth && out.length > 2) {
      const chars = [...out];
      while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) {
        chars.pop();
      }
      out = `${chars.join('')}…`;
    }
    ctx.restore();
    drawText(ctx, out, x, y, chosen, color, weight, align, 1, mono);
    return chosen;
  }

  const KEEP_WITH_PREV = /^[。，、！？；：）】」』”’.,!?;:)]$/;
  const ONLY_KEEP_PUNCT = /^[。，、！？；：）】」』”’.,!?;:)]{1,2}$/;

  function wrapLines(ctx, text, maxWidth, size, weight = 500, maxLines = 3) {
    const str = String(text ?? '').trim();
    if (!str) return [];
    ctx.save();
    ctx.font = fontStr(size, weight);
    const chars = [...str];
    const lines = [];
    let cur = '';
    let i = 0;

    while (i < chars.length) {
      const ch = chars[i];
      const next = cur + ch;
      if (cur && ctx.measureText(next).width > maxWidth) {
        if (KEEP_WITH_PREV.test(ch)) {
          // If only 1–2 closing/trailing punctuation marks remain, hang them cleanly on current line
          const tail = chars.slice(i).join('');
          if (ONLY_KEEP_PUNCT.test(tail)) {
            cur += tail;
            i = chars.length;
            break;
          }
          // Otherwise pull the preceding char (or short ASCII/number/% cluster) down with this punctuation
          const curChars = [...cur];
          if (curChars.length >= 2) {
            let take = 1;
            while (
              take < Math.min(5, curChars.length - 1) &&
              /[A-Za-z0-9%.,+-]/.test(curChars[curChars.length - take]) &&
              /[A-Za-z0-9%.,+-]/.test(curChars[curChars.length - take - 1])
            ) {
              take += 1;
            }
            const moved = curChars.slice(curChars.length - take).join('');
            const kept = curChars.slice(0, curChars.length - take).join('');
            lines.push(kept);
            cur = moved + ch;
            i += 1;
          } else {
            lines.push(cur);
            cur = ch;
            i += 1;
          }
        } else {
          lines.push(cur);
          cur = ch;
          i += 1;
        }

        if (lines.length === maxLines - 1) {
          let rest = cur + chars.slice(i).join('');
          if (ONLY_KEEP_PUNCT.test(rest) && lines.length > 0) {
            lines[lines.length - 1] += rest;
            ctx.restore();
            return lines;
          }
          if (ctx.measureText(rest).width > maxWidth) {
            const rc = [...rest];
            while (rc.length > 1 && ctx.measureText(`${rc.join('')}…`).width > maxWidth) rc.pop();
            rest = `${rc.join('')}…`;
          }
          lines.push(rest);
          ctx.restore();
          return lines;
        }
      } else {
        cur = next;
        i += 1;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length >= 2 && ONLY_KEEP_PUNCT.test(lines[lines.length - 1])) {
      lines[lines.length - 2] += lines.pop();
    }
    ctx.restore();
    return lines.slice(0, maxLines);
  }

  function splitQuoteLines(ctx, phrase, maxWidth, size, weight = 800) {
    const clean = String(phrase ?? '').trim();
    const comma = clean.indexOf('，') >= 0 ? clean.indexOf('，') : clean.indexOf(',');
    if (comma > 1 && comma < clean.length - 2) {
      const l1 = `「${clean.slice(0, comma + 1)}`;
      const l2 = `${clean.slice(comma + 1)}」`;
      if (measureW(ctx, l1, size, weight) <= maxWidth && measureW(ctx, l2, size, weight) <= maxWidth) {
        return [l1, l2];
      }
    }
    const quoted = `「${clean}」`;
    const wrapped = wrapLines(ctx, quoted, maxWidth, size, weight, 3);
    // Avoid 2-char orphan tail like "化」" when 2 balanced lines fit
    if (wrapped.length === 2 && [...wrapped[1]].length <= 3 && [...quoted].length >= 8) {
      const chars = [...quoted];
      const mid = Math.ceil(chars.length / 2);
      const a = chars.slice(0, mid).join('');
      const b = chars.slice(mid).join('');
      if (measureW(ctx, a, size, weight) <= maxWidth && measureW(ctx, b, size, weight) <= maxWidth) {
        return [a, b];
      }
    }
    return wrapped;
  }

  function drawPillTag(ctx, label, x, y, opts = {}) {
    const size = opts.size || 18;
    const weight = opts.weight || 650;
    const padX = opts.padX || 16;
    const h = opts.height || Math.round(size * 1.9);
    const maxW = opts.maxWidth || 420;
    const tw = Math.min(maxW - padX * 2, measureW(ctx, label, size, weight));
    const w = Math.ceil(tw + padX * 2 + (opts.dotColor ? 16 : 0));
    const left = opts.align === 'right' ? x - w : (opts.align === 'center' ? x - w / 2 : x);
    drawCard(ctx, left, y, w, h, h / 2, opts.fill || '#e8ecff', opts.stroke || null, opts.lineWidth || 1);
    let tx = left + padX;
    if (opts.dotColor) {
      ctx.save();
      ctx.fillStyle = opts.dotColor;
      ctx.beginPath();
      ctx.arc(left + padX + 4, y + h / 2, 4.5, 0, TAU);
      ctx.fill();
      ctx.restore();
      tx += 15;
    }
    const textY = y + Math.round(h / 2 + size * 0.34);
    fitText(ctx, label, tx, textY, w - (tx - left) - padX + 4, size, Math.max(11, size - 5), opts.color || '#2338a8', weight, 'left');
    return { x: left, y, w, h };
  }

  function drawSparkle4(ctx, cx, cy, r, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    const inner = r * 0.28;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCornerTicks(ctx, w, h, color) {
    const m = 24, len = 14;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
    ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
    ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
    ctx.stroke();
    ctx.restore();
  }

  function drawTopBar(ctx, year, rightLabel, dark) {
    const ink = dark ? '#ffffff' : '#171926';
    const dotA = dark ? '#ffd859' : '#2338a8';
    const dotB = dark ? '#ff7aa2' : '#f05e9a';
    ctx.save();
    ctx.fillStyle = dotA;
    ctx.beginPath();
    ctx.arc(62, 68, 7.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dotB;
    ctx.beginPath();
    ctx.arc(75, 68, 5, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawText(ctx, 'Context Wrapped', 92, 75, 20, ink, 700, 'left', dark ? 0.94 : 1);
    drawPillTag(ctx, rightLabel || `${year} · 年度手账`, W - 52, 50, {
      align: 'right',
      size: 16,
      weight: 650,
      height: 34,
      padX: 14,
      fill: dark ? 'rgba(255,255,255,0.14)' : '#ece5d8',
      color: dark ? '#ffd859' : '#2338a8'
    });
    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : '#e4ddd0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(52, 102);
    ctx.lineTo(W - 52, 102);
    ctx.stroke();
    ctx.restore();
  }

  // ---- Backdrops (variety matching toybox-scenes.js) ----

  function paintCreamBackdrop(ctx, theme, w, h, t, idx, reduced) {
    const T = globalThis.WrappedThemes;
    const activeTheme = theme && theme.id === 'toybox' ? theme : T?.find?.('toybox');
    if (T && typeof T.paint === 'function' && activeTheme) {
      ctx.save();
      T.paint(ctx, activeTheme, w, h, reduced ? 0 : t, idx, 0);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e0d8c8';
    for (let y = 26; y < h; y += 26) {
      for (let x = 26; x < w; x += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, TAU);
        ctx.fill();
      }
    }
    drawCornerTicks(ctx, w, h, 'rgba(35, 56, 168, 0.26)');
    ctx.restore();
  }

  function paintSkyBackdrop(ctx, stops, glowConfig, w, h, t, idx, reduced, seedOffset = 100) {
    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    for (const [offset, color] of stops) bg.addColorStop(offset, color);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (glowConfig) {
      for (const g of glowConfig) {
        const rad = ctx.createRadialGradient(g.x * w, g.y * h, 16, g.x * w, g.y * h, g.r * Math.max(w, h));
        rad.addColorStop(0, g.c0);
        rad.addColorStop(1, g.c1);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);
      }
    }

    const starCols = ['#fff8dc', '#ffd859', '#ffbad4', '#b8dcff'];
    for (let i = 0; i < 54; i++) {
      const sx = seeded(i * 5 + seedOffset + idx * 7) * w;
      const sy = seeded(i * 5 + seedOffset + 313 + idx * 11) * h * 0.86;
      const sr = 0.9 + seeded(i + seedOffset + 77) * 1.6;
      const tw = reduced ? 0.68 : (0.30 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.11 + idx * 0.5)));
      ctx.globalAlpha = clamp(tw, 0.2, 0.92);
      ctx.fillStyle = starCols[i % starCols.length];
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }

    const sp = [
      { x: 0.11, y: 0.13, r: 7.5, c: '#ffd859', p: 0.3 },
      { x: 0.89, y: 0.16, r: 8.5, c: '#fff8dc', p: 1.4 },
      { x: 0.84, y: 0.78, r: 6.5, c: '#ffbad4', p: 2.5 },
      { x: 0.13, y: 0.74, r: 7.0, c: '#8ee6ff', p: 3.6 }
    ];
    for (let k = 0; k < sp.length; k++) {
      const a = reduced ? 0.74 : (0.42 + 0.48 * (0.5 + 0.5 * Math.sin(t * 1.6 + sp[k].p)));
      drawSparkle4(ctx, w * sp[k].x, h * sp[k].y, sp[k].r, sp[k].c, a);
    }

    drawCornerTicks(ctx, w, h, 'rgba(250, 247, 240, 0.22)');
    ctx.restore();
  }

  function paintCobaltBackdrop(ctx, w, h, t, idx, reduced) {
    const T = globalThis.WrappedThemes;
    if (T && typeof T.paintToyboxNight === 'function') {
      ctx.save();
      T.paintToyboxNight(ctx, w, h, reduced ? 0 : t, idx, 0, Boolean(reduced));
      ctx.restore();
      return;
    }
    paintSkyBackdrop(
      ctx,
      [[0, '#18267f'], [0.55, '#2135a6'], [1, '#2940c4']],
      [{ x: 0.5, y: 0.8, r: 0.6, c0: 'rgba(122,166,255,0.22)', c1: 'rgba(24,38,127,0)' }],
      w, h, t, idx, reduced, 700
    );
  }

  function drawMascotSafe(ctx, pose, cx, cy, size, options = {}) {
    const M = options.mascot || globalThis.WrappedToyboxMascot;
    if (M && typeof M.draw === 'function') {
      ctx.save();
      try {
        const mOpts = {
          t: options.reduced ? 0 : (options.t || 0),
          reduced: Boolean(options.reduced),
          accent: options.accent || '#ffd859',
          shadow: options.shadow !== false
        };
        if (options.eyeMode) mOpts.eyeMode = options.eyeMode;
        M.draw(ctx, pose, cx, cy, size, mOpts);
      } finally {
        ctx.restore();
      }
      return;
    }
    // Minimal glossy fallback when toybox-mascot.js is absent
    ctx.save();
    ctx.translate(cx, cy);
    const r = size * 0.34;
    const head = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    head.addColorStop(0, '#f8f4ff');
    head.addColorStop(1, '#c8bce3');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#242254';
    ctx.beginPath();
    ellipsePath(ctx, 0, r * 0.04, r * 0.68, r * 0.5, 0);
    ctx.fill();
    ctx.fillStyle = '#ffd859';
    ctx.beginPath();
    ctx.arc(-r * 0.25, 0, r * 0.11, 0, TAU);
    ctx.arc(r * 0.25, 0, r * 0.11, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---- Normalized data extractor across report, archive, insights & view ----

  function extractData(rawView, rawReport) {
    const view = rawView && typeof rawView === 'object' ? rawView : {};
    const rep = rawReport && typeof rawReport === 'object' ? rawReport : view;
    const ins = rep.insights && typeof rep.insights === 'object'
      ? rep.insights
      : (view.insights && typeof view.insights === 'object' ? view.insights : {});
    const arch = rep.archive && typeof rep.archive === 'object' ? rep.archive : null;

    const year = int(view.year ?? rep.year) || 2026;
    const total = Math.max(0, int(view.total ?? rep.total));
    const days = Math.max(0, int(view.days ?? rep.days));
    const sessions = Math.max(0, int(view.sessions ?? rep.sessions));
    const createdSessions = Math.max(sessions, int(arch?.totalSessions ?? arch?.sessions ?? rep.createdSessions ?? ins.createdSessions));
    const longest = Math.max(0, int(view.longest ?? rep.longest));
    const streak = Math.max(0, int(view.streak ?? rep.streak));

    // Hours 0..23
    const rawHours = Array.isArray(view.hours) ? view.hours : (Array.isArray(rep.hours) ? rep.hours : []);
    const hours = Array.from({ length: 24 }, (_, i) => Math.max(0, num(rawHours[i])));
    const hoursTotal = hours.reduce((s, v) => s + v, 0);
    const nightFromHours = hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4];
    const night = Math.max(0, int(view.night ?? ins.night ?? nightFromHours));

    // Word cloud + word traces
    const rawWords = Array.isArray(ins.wordCloud) ? ins.wordCloud : (Array.isArray(view.words) ? view.words : []);
    const wordCloud = rawWords
      .slice(0, 60)
      .map(w => ({
        name: cleanWord(w?.name),
        count: Math.max(0, int(w?.count)),
        group: int(w?.group)
      }))
      .filter(w => w.name && w.count > 0)
      .sort((a, b) => b.count - a.count);

    const wordTraces = ins.wordTraces && typeof ins.wordTraces === 'object' ? ins.wordTraces : {};

    // 8-axis radar
    const rawRadar = Array.isArray(ins.radar) ? ins.radar : (Array.isArray(view.radar) ? view.radar : []);
    const radar = rawRadar
      .slice(0, 8)
      .map(a => ({
        name: cleanPhraseText(a?.name, 10) || '维度',
        count: Math.max(0, int(a?.count))
      }));

    // Depth & writing volume
    const rawDepth = Array.isArray(rep.depth) ? rep.depth : (Array.isArray(view.depth) ? view.depth : []);
    const depth = [0, 1, 2, 3].map(i => Math.max(0, int(rawDepth[i])));
    const deepSessions = depth[3] || Math.max(0, int(view.deepSessions));
    const deepInputs = Math.max(0, int(ins.deepInputs ?? view.deepInputs));
    const deepShare = total > 0 && deepInputs > 0
      ? clamp(Math.round((deepInputs / total) * 1000) / 10, 0, 100)
      : clamp(num(view.deepShare), 0, 100);
    const totalChars = Math.max(0, Math.round(num(ins.totalChars ?? arch?.totalChars ?? rep.totalChars ?? view.totalChars)));
    const avgLength = Math.max(0, Math.round(num(ins.avgLength ?? view.avgLength)))
      || (totalChars > 0 && total > 0 ? Math.round(totalChars / total) : 0);
    const medianLength = Math.max(0, Math.round(num(ins.medianLength)));
    const median = Math.max(0, num(ins.median ?? view.median));

    // Signature & phrases
    const rawSig = rep.signature || view.signature || null;
    const sigText = cleanPhraseText(rawSig?.phrase, 36);
    const signature = sigText && int(rawSig?.count) > 0
      ? { phrase: sigText, count: int(rawSig.count), sessions: Math.max(0, int(rawSig.sessions)) }
      : null;

    const rawPhrases = Array.isArray(ins.phrases) ? ins.phrases : (Array.isArray(view.phrases) ? view.phrases : []);
    const phrases = rawPhrases
      .slice(0, 12)
      .map(p => ({ name: cleanPhraseText(p?.name, 16), count: Math.max(0, int(p?.count)) }))
      .filter(p => p.name && p.count > 0)
      .sort((a, b) => b.count - a.count);

    const nudges = Math.max(0, int(ins.nudges ?? view.nudgeCount));
    const multiDay = Math.max(0, int(ins.multiDay));
    const repeat = Math.max(0, int(ins.repeat));

    // Intents & topics
    const rawIntents = Array.isArray(ins.intents) ? ins.intents : (Array.isArray(view.intents) ? view.intents : []);
    const intents = rawIntents
      .slice(0, 10)
      .map(r => ({ name: cleanPhraseText(r?.name, 14), count: Math.max(0, int(r?.count)) }))
      .filter(r => r.name && r.count > 0)
      .sort((a, b) => b.count - a.count);

    const rawTopics = Array.isArray(ins.topics) ? ins.topics : (Array.isArray(view.topics) ? view.topics : []);
    const topics = rawTopics
      .slice(0, 10)
      .map(r => ({ name: cleanPhraseText(r?.name, 16), count: Math.max(0, int(r?.count)) }))
      .filter(r => r.name && r.count > 0)
      .sort((a, b) => b.count - a.count);

    const opening = ins.opening && ins.opening.name
      ? { name: cleanPhraseText(ins.opening.name, 14), count: Math.max(0, int(ins.opening.count)) }
      : null;
    const nextIntent = ins.next && ins.next.name
      ? { name: cleanPhraseText(ins.next.name, 14), count: Math.max(0, int(ins.next.count)) }
      : null;

    // Tools & agents
    const rawTools = Array.isArray(rep.tools) && rep.tools.length
      ? rep.tools
      : (Array.isArray(view.tools) ? view.tools : []);
    const tools = rawTools
      .slice(0, 24)
      .map(t => ({ name: cleanPhraseText(t?.name, 22), count: Math.max(0, int(t?.count ?? t?.sessions)) }))
      .filter(t => t.name && t.count > 0)
      .sort((a, b) => b.count - a.count);
    const agentsCount = Math.max(0, int(ins.agents));
    const toolTasks = Array.isArray(ins.toolTasks)
      ? ins.toolTasks.filter(x => x && x.tool && x.task).slice(0, 10)
      : [];

    // Models & Tokens (checks archive first like chapters.js, then insights, then view)
    const rawModelsList = (arch && Array.isArray(arch.models) && arch.models.length)
      ? arch.models
      : (Array.isArray(ins.models) && ins.models.length
        ? ins.models
        : (Array.isArray(view.topModels) && view.topModels.length
          ? view.topModels
          : (Array.isArray(view.models) ? view.models : [])));

    const modelsMap = new Map();
    for (const item of rawModelsList.slice(0, 80)) {
      if (!item || typeof item !== 'object' || item.isOther) continue;
      const name = cleanModelName(item.name || item.model);
      if (!name) continue;
      const count = Math.max(0, int(item.sessions ?? item.count));
      const tokensVal = Math.max(0, Math.round(num(item.tokens)));
      if (count === 0 && tokensVal === 0) continue;
      const prev = modelsMap.get(name);
      if (prev) {
        prev.count += count;
        prev.tokens += tokensVal;
      } else {
        modelsMap.set(name, {
          name,
          family: inferModelFamily(item.family, name),
          count,
          tokens: tokensVal,
          free: Boolean(item.free)
        });
      }
    }
    const models = [...modelsMap.values()]
      .sort((a, b) => (b.tokens - a.tokens) || (b.count - a.count) || a.name.localeCompare(b.name));

    const modelTotalCount = Math.max(models.length, int(arch?.modelTotalCount ?? view.modelTotalCount));
    const modelSessions = Math.max(0, int(arch?.withModel ?? ins.modelSessions ?? view.modelSessions));
    const tokenSessions = Math.max(0, int(arch?.withTokens ?? ins.tokenSessions ?? view.tokenSessions));
    const summedTokens = models.reduce((s, m) => s + m.tokens, 0);
    const tokens = Math.max(0, Math.round(num(arch?.tokens ?? ins.tokens ?? view.tokens))) || summedTokens;
    const peakTokens = Math.max(0, Math.round(num(arch?.peak ?? arch?.peakTokens ?? ins.peakTokens ?? view.peakTokens)));

    let cacheHitRate = null;
    if (view.cacheHitRate != null && Number.isFinite(Number(view.cacheHitRate))) {
      cacheHitRate = clamp(Number(view.cacheHitRate), 0, 1);
    } else if (arch?.empiricalMix && num(arch.empiricalMix.cacheRead) > 0) {
      const em = arch.empiricalMix;
      const denom = num(em.cacheRead) + num(em.input) + num(em.cacheWrite);
      if (denom > 0) cacheHitRate = clamp(num(em.cacheRead) / denom, 0, 1);
    } else if (ins.tokenBreakdown) {
      const tb = ins.tokenBreakdown;
      const cr = num(tb.cacheRead ?? tb.cacheReadTokens);
      const inp = num(tb.input ?? tb.inputTokens);
      const cw = num(tb.cacheWrite ?? tb.cacheWriteTokens);
      if (cr + inp + cw > 0) cacheHitRate = clamp(cr / (cr + inp + cw), 0, 1);
    }

    // Advice tips (derived concretely from real stats)
    const tips = buildConcreteTips({
      total, sessions, longest, depth, nudges, night, multiDay, repeat,
      externalTips: Array.isArray(ins.tips) ? ins.tips : (Array.isArray(view.tips) ? view.tips : null)
    });

    return {
      year, total, days, sessions, createdSessions, longest, streak,
      hours, hoursTotal, night,
      wordCloud, wordTraces,
      radar,
      depth, deepSessions, deepInputs, deepShare, totalChars, avgLength, medianLength, median,
      signature, phrases, nudges, multiDay, repeat,
      intents, topics, opening, nextIntent,
      tools, agentsCount, toolTasks,
      models, modelTotalCount, modelSessions, tokenSessions, tokens, peakTokens, cacheHitRate,
      isArchive: Boolean(arch),
      tips
    };
  }

  function buildConcreteTips({ total, sessions, longest, depth, nudges, night, multiDay, repeat, externalTips }) {
    const out = [];
    if (Array.isArray(externalTips) && externalTips.length) {
      for (const item of externalTips.slice(0, 4)) {
        if (Array.isArray(item) && item.length >= 3) {
          out.push({ title: String(item[0]), evidence: String(item[1]), body: String(item[2]) });
        } else if (item && typeof item === 'object' && item.title) {
          out.push({
            title: String(item.title),
            evidence: String(item.evidence || item.badge || '实测建议'),
            body: String(item.body || item.copy || item.text || '')
          });
        }
      }
      if (out.length >= 3) return out.slice(0, 4);
    }

    const pushUnique = (title, evidence, body) => {
      if (out.some(t => t.title === title)) return;
      out.push({ title, evidence, body });
    };

    if (nudges >= 3) {
      pushUnique(
        '给「继续」加一个终点',
        `${fmtInt(nudges)} 次简短续聊`,
        '下次补上验收条件，例如「继续改到手机端不换行，发我前后对比图」。'
      );
    }
    if (longest > 20) {
      pushUnique(
        '在长对话里留个书签',
        `最长 ${fmtInt(longest)} 轮`,
        '做完一个阶段，让 AI 写下已定结论与下一步，隔天直接无缝续上。'
      );
    }
    if (night >= 10 && total > 0 && night / total >= 0.16) {
      pushUnique(
        '把深夜收尾交给清单',
        `${pctStr(night, total)} 输入在深夜`,
        `23 点至次日 5 点前共 ${fmtInt(night)} 条输入。收工前先列明早必查的三件事。`
      );
    }
    if (multiDay >= 2) {
      pushUnique(
        '把跨日进度写在一起',
        `${fmtInt(multiDay)} 场跨日会话`,
        '每次收尾更新一份简短进度摘要，写清做到哪一步与本次新增变动。'
      );
    }
    if (repeat >= 3) {
      pushUnique(
        '把常用指令存成模板',
        `重复句式 ${fmtInt(repeat)} 次`,
        '把高频要求沉淀成固定模板，给目标、输入范围和交付格式各留空位。'
      );
    }
    if (sessions >= 5 && depth[0] / Math.max(1, sessions) > 0.55) {
      pushUnique(
        '把验收标准放进第一句',
        `${fmtInt(depth[0])} 场单轮速决`,
        '希望一次到位的请求，先讲清用途与对象，再附一个合格结果示例。'
      );
    }
    if (out.length < 3 && longest >= 6) {
      pushUnique(
        '复杂任务先定小提纲',
        `单场最多 ${fmtInt(longest)} 轮`,
        '把目标拆成 3 个可检查的小里程碑，每步先核对方向再展开细节。'
      );
    }
    if (out.length < 3) {
      pushUnique(
        '固定一份偏好便签',
        total > 0 ? `本年 ${fmtInt(total)} 条记录` : '开启协作手账',
        '把常用语言、代码风格和输出格式放进固定规则，少说重复铺垫。'
      );
    }
    if (out.length < 3) {
      pushUnique(
        '定期回头翻翻高光记录',
        '复盘沉淀',
        '每月挑 2 场最顺手的会话归档为可复用范例，明年起手更省力。'
      );
    }
    return out.slice(0, 4);
  }

  // =========================================================================
  // SCENE 1: cloud — 心智词云 (深邃靛蓝夜空 #1a236e -> #2c35a8)
  // =========================================================================

  function layoutCloudPills(ctx, words, box) {
    const placed = [];
    const maxCount = Math.max(1, words[0]?.count || 1);
    const minCount = Math.max(1, words[Math.min(words.length - 1, 25)]?.count || 1);
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const padMargin = 14;
    const gap = 9;

    const topColors = [
      { fill: '#ff6f9c', stroke: '#ffb3cb', text: '#ffffff', dot: '#fff3a1', glow: 'rgba(255,111,156,0.42)' },
      { fill: '#ffd859', stroke: '#fff0ad', text: '#1a2054', dot: '#f05e9a', glow: 'rgba(255,216,89,0.40)' },
      { fill: '#4cc3ff', stroke: '#a9e4ff', text: '#101d4f', dot: '#ffffff', glow: 'rgba(76,195,255,0.40)' },
      { fill: '#b388ff', stroke: '#dcc7ff', text: '#171547', dot: '#ffd859', glow: 'rgba(179,136,255,0.40)' }
    ];
    const midDots = ['#ffd859', '#ff7aa2', '#67e8ff', '#c5a3ff', '#ffb07c'];

    const limit = Math.min(words.length, 32);
    for (let i = 0; i < limit; i++) {
      const wObj = words[i];
      const norm = maxCount === minCount ? 1 : (wObj.count - minCount) / (maxCount - minCount);
      const tier = i < 4 ? 0 : (i < 12 ? 1 : 2);
      const fontSize = tier === 0
        ? Math.round(28 + norm * 8)
        : (tier === 1 ? Math.round(19 + norm * 5) : Math.round(15 + norm * 3));
      const weight = tier === 0 ? 800 : (tier === 1 ? 680 : 560);
      const countText = tier === 0 ? ` ${fmtInt(wObj.count)}` : '';
      const labelW = measureW(ctx, wObj.name, fontSize, weight);
      const countW = countText ? measureW(ctx, countText, Math.max(13, fontSize - 11), 700) : 0;
      const padX = tier === 0 ? 20 : (tier === 1 ? 15 : 12);
      const dotExtra = 14;
      const pw = Math.min(box.w - 36, Math.ceil(labelW + countW + padX * 2 + dotExtra));
      const ph = tier === 0 ? Math.round(fontSize * 1.72) : (tier === 1 ? Math.round(fontSize * 1.82) : Math.round(fontSize * 1.9));

      let found = null;
      if (i === 0) {
        found = { x: Math.round(cx - pw / 2), y: Math.round(cy - ph / 2) };
      } else {
        const startAngle = i * 2.3999632; // golden angle
        for (let step = 0; step < 360; step++) {
          const r = 10 + step * 1.75;
          const a = startAngle + step * 0.28;
          const tx = Math.round(cx + Math.cos(a) * r * 1.14 - pw / 2);
          const ty = Math.round(cy + Math.sin(a) * r * 0.90 - ph / 2);
          if (tx < box.x + padMargin || tx + pw > box.x + box.w - padMargin) continue;
          if (ty < box.y + padMargin || ty + ph > box.y + box.h - padMargin) continue;
          let hit = false;
          for (let j = 0; j < placed.length; j++) {
            const p = placed[j];
            if (tx < p.x + p.w + gap && tx + pw + gap > p.x && ty < p.y + p.h + gap && ty + ph + gap > p.y) {
              hit = true;
              break;
            }
          }
          if (!hit) {
            found = { x: tx, y: ty };
            break;
          }
        }
      }

      if (!found) continue;
      const style = tier === 0
        ? topColors[i % topColors.length]
        : (tier === 1
          ? { fill: 'rgba(255,255,255,0.15)', stroke: 'rgba(255,255,255,0.28)', text: '#ffffff', dot: midDots[i % midDots.length], glow: null }
          : { fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.16)', text: '#dce6ff', dot: midDots[i % midDots.length], glow: null });

      placed.push({
        x: found.x, y: found.y, w: pw, h: ph,
        name: wObj.name, count: wObj.count, countText,
        fontSize, weight, padX, tier, style
      });
    }
    return placed;
  }

  function renderCloud(ctx, data, opt) {
    const { t, reduced, index, mascot } = opt;
    paintSkyBackdrop(
      ctx,
      [[0, '#1a236e'], [0.5, '#222d8f'], [1, '#2c35a8']],
      [
        { x: 0.5, y: 0.44, r: 0.52, c0: 'rgba(130, 140, 255, 0.24)', c1: 'rgba(26, 35, 110, 0)' },
        { x: 0.82, y: 0.82, r: 0.44, c0: 'rgba(255, 118, 166, 0.16)', c1: 'rgba(44, 53, 168, 0)' }
      ],
      W, H, t, index, reduced, 111
    );
    drawTopBar(ctx, data.year, `${data.year} · 心智词云`, true);

    const words = data.wordCloud;
    const topWord = words[0] || null;

    drawPillTag(ctx, '高频词云 · 思维印记', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: 'rgba(255,255,255,0.14)', color: '#cfe4ff', dotColor: '#ff7aa2'
    });

    if (topWord) {
      fitText(ctx, `「${topWord.name}」`, 44, 232, 430, 62, 34, '#ffffff', 800, 'left');
      drawText(ctx, '最高频词', W - 52, 182, 16, '#b8cbff', 550, 'right');
      fitText(ctx, `${fmtInt(topWord.count)} 次`, W - 52, 232, 220, 44, 26, '#ffd859', 800, 'right');
      fitText(
        ctx,
        `本年共捕捉 ${fmtInt(words.length)} 个高频词，词泡大小对应真实提及频次`,
        52, 274, 616, 19, 14, '#d2dfff', 500, 'left'
      );
    } else {
      drawText(ctx, '年度高频词云', 52, 230, 52, '#ffffff', 800, 'left');
      drawText(ctx, '导入完整文本记录后，将自动点亮你的专属词云', 52, 274, 19, '#d2dfff', 500, 'left');
    }

    // Centerpiece word cloud container
    const box = { x: 44, y: 306, w: 632, h: 526 };
    drawCard(ctx, box.x, box.y, box.w, box.h, 28, 'rgba(12, 18, 68, 0.36)', 'rgba(255,255,255,0.18)', 1.4);

    if (words.length > 0) {
      const pills = layoutCloudPills(ctx, words, box);
      const pulse = reduced ? 1 : 0.88 + 0.12 * Math.sin(t * 2.4);

      for (let i = 0; i < pills.length; i++) {
        const p = pills[i];
        // Subtle halo glow behind top 4 glowing pills (no text movement!)
        if (p.style.glow) {
          ctx.save();
          ctx.globalAlpha = 0.65 * pulse;
          roundRectPath(ctx, p.x - 4, p.y - 4, p.w + 8, p.h + 8, (p.h + 8) / 2);
          ctx.fillStyle = p.style.glow;
          ctx.fill();
          ctx.restore();
        }
        drawCard(ctx, p.x, p.y, p.w, p.h, p.h / 2, p.style.fill, p.style.stroke, p.tier === 0 ? 1.8 : 1.1);

        // Glossy top specular strip on top-tier tactile pills
        if (p.tier === 0) {
          ctx.save();
          roundRectPath(ctx, p.x + 12, p.y + 4, Math.max(12, p.w - 24), Math.max(4, p.h * 0.22), 6);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fill();
          ctx.restore();
        }

        // Count dot on left
        ctx.save();
        ctx.fillStyle = p.style.dot;
        ctx.beginPath();
        ctx.arc(p.x + p.padX + 4, p.y + p.h / 2, p.tier === 0 ? 5.2 : 3.6, 0, TAU);
        ctx.fill();
        ctx.restore();

        // Static text baseline!
        const textX = p.x + p.padX + 14;
        const textY = p.y + Math.round(p.h / 2 + p.fontSize * 0.34);
        drawText(ctx, p.name, textX, textY, p.fontSize, p.style.text, p.weight, 'left');
        if (p.countText) {
          const nw = measureW(ctx, p.name, p.fontSize, p.weight);
          drawText(
            ctx,
            p.countText,
            textX + nw + 2,
            textY - 1,
            Math.max(13, p.fontSize - 11),
            p.style.text,
            700,
            'left',
            0.78
          );
        }
      }
    } else {
      drawText(ctx, '暂无可展示的词频明细', W / 2, box.y + box.h / 2 - 8, 26, '#ffffff', 700, 'center');
      drawText(ctx, '仅统计真实输入中的高频词，不生成占位词', W / 2, box.y + box.h / 2 + 32, 18, '#b8cbff', 500, 'center');
    }

    // Bottom TOP-3 Word-Trace Card + Magnify Mascot
    const traceY = 858;
    drawCard(ctx, 48, traceY, 468, 306, 24, 'rgba(255,255,255,0.11)', 'rgba(255,255,255,0.20)', 1.3);

    const traceEntry = topWord && data.wordTraces ? data.wordTraces[topWord.name] : null;
    const grow = reduced ? 1 : 0.25 + 0.75 * ease(t / 0.85);

    if (topWord && traceEntry && (Array.isArray(traceEntry.tools) || Array.isArray(traceEntry.domains))) {
      fitText(ctx, `词源流向追踪 · 「${topWord.name}」`, 70, traceY + 38, 424, 19, 15, '#ffd859', 750, 'left');
      const metaSub = [
        traceEntry.sessions ? `涉及 ${fmtInt(traceEntry.sessions)} 场对话` : '',
        traceEntry.topIntent ? `常伴「${traceEntry.topIntent}」` : '',
        traceEntry.nightPct ? `深夜 ${traceEntry.nightPct}%` : ''
      ].filter(Boolean).join(' · ') || '来自本机词源流向分析';
      fitText(ctx, metaSub, 70, traceY + 66, 424, 15, 13, '#c8d8ff', 500, 'left');

      const traceTools = (Array.isArray(traceEntry.tools) ? traceEntry.tools : []).slice(0, 3);
      const traceDomains = (Array.isArray(traceEntry.domains) ? traceEntry.domains : []).slice(0, 3);
      const barColors = ['#ff7aa2', '#4cc3ff', '#ffd859'];

      if (traceTools.length > 0) {
        drawText(ctx, 'TOP 3 流经工具', 70, traceY + 102, 14, '#a8bfff', 620, 'left');
        const maxT = Math.max(1, traceTools[0].count || 1);
        traceTools.forEach((tr, i) => {
          const ry = traceY + 132 + i * 42;
          fitText(ctx, tr.name, 70, ry, 132, 16, 13, '#ffffff', 650, 'left');
          const trackX = 208, trackW = 204, trackY = ry - 11;
          drawCard(ctx, trackX, trackY, trackW, 12, 6, 'rgba(255,255,255,0.12)', null);
          const fw = Math.max(10, Math.round((num(tr.count) / maxT) * trackW * grow));
          drawCard(ctx, trackX, trackY, fw, 12, 6, barColors[i % barColors.length], null);
          drawText(ctx, `${fmtInt(tr.count)}`, 494, ry, 15, '#e2ebff', 680, 'right');
        });
      }

      if (traceDomains.length > 0) {
        const dLine = traceDomains.map(d => d.name).join('  ·  ');
        drawCard(ctx, 70, traceY + 250, 424, 36, 12, 'rgba(255,255,255,0.09)', null);
        fitText(ctx, `主要流向方向：${dLine}`, 84, traceY + 274, 396, 15, 12, '#ffd859', 620, 'left');
      }
    } else {
      drawText(ctx, '高频词速览 · TOP 3', 70, traceY + 38, 19, '#ffd859', 750, 'left');
      const top3 = words.slice(0, 3);
      const barColors = ['#ff7aa2', '#4cc3ff', '#ffd859'];
      if (top3.length > 0) {
        const maxC = Math.max(1, top3[0].count);
        top3.forEach((wItem, i) => {
          const ry = traceY + 100 + i * 58;
          fitText(ctx, `${i + 1}. ${wItem.name}`, 70, ry, 160, 19, 14, '#ffffff', 700, 'left');
          const trackX = 236, trackW = 174;
          drawCard(ctx, trackX, ry - 13, trackW, 14, 7, 'rgba(255,255,255,0.12)', null);
          drawCard(ctx, trackX, ry - 13, Math.max(12, Math.round((wItem.count / maxC) * trackW * grow)), 14, 7, barColors[i], null);
          drawText(ctx, `${fmtInt(wItem.count)}`, 494, ry, 17, '#e2ebff', 700, 'right');
        });
      } else {
        drawText(ctx, '当前记录尚未包含分词追踪明细。', 70, traceY + 128, 17, '#d2dfff', 500, 'left');
        drawText(ctx, '保持记录后将自动呈现关键词与流向轨迹。', 70, traceY + 162, 16, '#a8bfff', 480, 'left');
      }
    }

    // Soft glowing pedestal halo + magnify mascot
    ctx.save();
    const glow = ctx.createRadialGradient(604, 1088, 10, 604, 1088, 86);
    glow.addColorStop(0, 'rgba(136, 180, 255, 0.30)');
    glow.addColorStop(1, 'rgba(26, 35, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ellipsePath(ctx, 604, 1088, 86, 36, 0);
    ctx.fill();
    ctx.restore();
    drawMascotSafe(ctx, 'magnify', 604, 1020, 178, { t, reduced, mascot, eyeMode: 'focus', accent: '#ffd859' });

    drawText(ctx, '按本机记录高频词提取 · 词泡大小对应真实频次', 52, 1222, 16, 'rgba(220,232,255,0.74)', 500, 'left');
    drawText(ctx, pageTag('cloud', '心智词云', index), W - 52, 1222, 16, 'rgba(220,232,255,0.78)', 620, 'right');
  }

  // =========================================================================
  // SCENE 2: radar — 八维画像 (米白点阵纸 #faf7f0)
  // =========================================================================

  function renderRadar(ctx, data, opt) {
    const { t, reduced, theme, index, mascot } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 八维画像`, false);

    const axes = data.radar.length >= 3
      ? data.radar
      : [
          { name: '智能体', count: 0 }, { name: '桌面系统', count: 0 },
          { name: '交互设计', count: 0 }, { name: '后端云端', count: 0 },
          { name: '移动设备', count: 0 }, { name: '模型评测', count: 0 },
          { name: '影音创作', count: 0 }, { name: '自动化', count: 0 }
        ];
    const sorted = axes.map((a, idx) => ({ ...a, idx })).sort((a, b) => b.count - a.count);
    const maxVal = Math.max(1, sorted[0]?.count || 0);
    const hasData = (sorted[0]?.count || 0) > 0;
    const top1 = sorted[0];
    const top2 = sorted[1] || sorted[0];
    const sumCounts = axes.reduce((s, a) => s + a.count, 0);

    drawPillTag(ctx, '协作画像 · 八维能力雷达', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: '#e8ecff', color: '#2338a8', dotColor: '#f05e9a'
    });
    fitText(
      ctx,
      hasData ? `主阵地：${top1.name}` : '八维协作能力图谱',
      52, 224, 616, 52, 32, '#171926', 800, 'left'
    );
    fitText(
      ctx,
      hasData
        ? `全年在 ${axes.length} 个协作方向留下足迹 · 单条消息可同时命中多维`
        : '导入含领域归类的完整记录后，将点亮你的八维协作轮廓',
      52, 266, 616, 18, 14, '#656c85', 500, 'left'
    );

    // Editorial sticker radar card
    const cardX = 48, cardY = 294, cardW = 624, cardH = 578;
    // Soft paper shadow
    drawCard(ctx, cardX + 4, cardY + 6, cardW, cardH, 28, 'rgba(35, 56, 168, 0.06)', null);
    drawCard(ctx, cardX, cardY, cardW, cardH, 28, '#ffffff', '#e4ddd0', 1.6);

    // Decorative corner tape sticker at top-right of radar card
    ctx.save();
    ctx.translate(cardX + cardW - 36, cardY + 12);
    ctx.rotate(0.45);
    roundRectPath(ctx, -34, -10, 68, 20, 4);
    ctx.fillStyle = 'rgba(255, 216, 89, 0.72)';
    ctx.fill();
    ctx.restore();

    const cx = 360, cy = 584, R = 172;
    const countN = axes.length;
    const angles = axes.map((_, i) => (i / countN) * TAU - Math.PI / 2);

    // Dotted concentric octagon web rings
    for (let ring = 4; ring >= 1; ring--) {
      const rr = (R * ring) / 4;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < countN; i++) {
        const px = cx + Math.cos(angles[i]) * rr;
        const py = cy + Math.sin(angles[i]) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (ring % 2 === 0) {
        ctx.fillStyle = 'rgba(109, 92, 231, 0.035)';
        ctx.fill();
      }
      ctx.strokeStyle = ring === 4 ? '#d4cde4' : '#e5e0ee';
      ctx.lineWidth = ring === 4 ? 1.5 : 1.1;
      setDashSafe(ctx, ring === 4 ? [] : [4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Radial spokes
    ctx.save();
    ctx.strokeStyle = '#e5e0ee';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < countN; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angles[i]) * R, cy + Math.sin(angles[i]) * R);
      ctx.stroke();
    }
    ctx.restore();

    // Animated bloom polygon fill (chart geometry animates; text labels remain 100% static!)
    const bloom = reduced ? 1 : 0.24 + 0.76 * ease(t / 0.85);
    const polyPts = axes.map((a, i) => {
      const ratio = hasData ? Math.max(0.12, Math.sqrt(a.count / maxVal)) : 0.22;
      const r = R * ratio * bloom;
      return {
        x: cx + Math.cos(angles[i]) * r,
        y: cy + Math.sin(angles[i]) * r,
        isTop: hasData && (i === top1.idx || i === top2.idx)
      };
    });

    ctx.save();
    ctx.beginPath();
    polyPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    const polyGrad = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    polyGrad.addColorStop(0, 'rgba(91, 75, 227, 0.30)');
    polyGrad.addColorStop(0.55, 'rgba(167, 139, 250, 0.26)');
    polyGrad.addColorStop(1, 'rgba(240, 94, 154, 0.32)');
    ctx.fillStyle = polyGrad;
    ctx.fill();
    ctx.strokeStyle = '#5b4be3';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Sticker vertex nodes
    polyPts.forEach((pt, i) => {
      const isTop1 = hasData && i === top1.idx;
      const isTop2 = hasData && i === top2.idx;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isTop1 ? 9 : (isTop2 ? 8 : 6.2), 0, TAU);
      ctx.fill();
      ctx.fillStyle = isTop1 ? '#f05e9a' : (isTop2 ? '#2338a8' : '#6d5ce7');
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isTop1 ? 5.6 : (isTop2 ? 4.8 : 3.6), 0, TAU);
      ctx.fill();
      ctx.restore();
    });

    // Static axis labels & exact scores cleanly positioned around the octagon
    for (let i = 0; i < countN; i++) {
      const a = angles[i];
      const cosA = Math.cos(a), sinA = Math.sin(a);
      const isTop1 = hasData && i === top1.idx;
      const isTop2 = hasData && i === top2.idx;

      let lx, ly, align;
      if (Math.abs(cosA) < 0.15) {
        align = 'center';
        lx = cx;
        ly = sinA < 0 ? cy - R - 38 : cy + R + 32;
      } else if (cosA > 0) {
        align = 'left';
        lx = cx + cosA * (R + 20);
        ly = cy + sinA * (R + 24) - 4;
      } else {
        align = 'right';
        lx = cx + cosA * (R + 20);
        ly = cy + sinA * (R + 24) - 4;
      }

      const nameCol = isTop1 ? '#d9387a' : (isTop2 ? '#2338a8' : '#242942');
      drawText(ctx, axes[i].name, lx, ly, isTop1 || isTop2 ? 20 : 18, nameCol, isTop1 || isTop2 ? 800 : 650, align);
      drawText(
        ctx,
        hasData ? fmtInt(axes[i].count) : '—',
        lx,
        ly + 24,
        16,
        isTop1 ? '#d9387a' : (isTop2 ? '#2338a8' : '#656c85'),
        isTop1 || isTop2 ? 720 : 550,
        align
      );
    }

    // Bottom Top-2 Strengths Card + Artist Mascot
    const botY = 894;
    drawCard(ctx, 48, botY, 468, 274, 24, 'rgba(255,255,255,0.92)', '#e4ddd0', 1.5);
    drawText(ctx, '最突出的两大协作优势', 70, botY + 36, 17, '#656c85', 700, 'left');

    const strengths = [
      { rank: 'TOP 1', item: top1, bg: '#eef1ff', stroke: '#cfd7ff', badgeBg: '#2338a8', textCol: '#2338a8' },
      { rank: 'TOP 2', item: top2, bg: '#fff0f6', stroke: '#ffcce0', badgeBg: '#e8528a', textCol: '#d9387a' }
    ];

    strengths.forEach((st, idx) => {
      const sy = botY + 56 + idx * 90;
      drawCard(ctx, 68, sy, 428, 76, 18, st.bg, st.stroke, 1.3);
      drawPillTag(ctx, st.rank, 82, sy + 22, {
        size: 13, weight: 800, height: 30, padX: 11,
        fill: st.badgeBg, color: '#ffffff'
      });
      fitText(ctx, st.item.name, 166, sy + 44, 176, 24, 17, '#171926', 800, 'left');
      drawText(
        ctx,
        hasData ? `${fmtInt(st.item.count)} 次` : '待统计',
        480, sy + 44, 21, st.textCol, 780, 'right'
      );
    });

    const bottomNote = hasData && sumCounts > 0
      ? `前两大方向合计 ${fmtInt(top1.count + (top2 !== top1 ? top2.count : 0))} 次命中，塑造了你的核心协作半径`
      : '累计更多领域记录后，自动提炼你的优势标签';
    fitText(ctx, bottomNote, 70, botY + 256, 424, 15, 12, '#656c85', 500, 'left');

    drawMascotSafe(ctx, 'artist', 604, 1038, 178, { t, reduced, mascot, accent: '#f05e9a' });

    drawText(ctx, '按八维协作频次实算 · 轴长采用平方根平滑呈现', 52, 1222, 16, '#656c85', 520, 'left');
    drawText(ctx, pageTag('radar', '八维画像', index), W - 52, 1222, 16, '#656c85', 620, 'right');
  }

  // =========================================================================
  // SCENE 3: hours — 24 小时昼夜作息 (暮色紫蓝星空 #211c5e -> #483896)
  // =========================================================================

  function drawCuteCrescent(ctx, cx, cy, r) {
    ctx.save();
    ctx.fillStyle = '#ffd859';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#262068';
    ctx.beginPath();
    ctx.arc(cx + r * 0.42, cy - r * 0.16, r * 0.84, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawCuteSun(ctx, cx, cy, r) {
    ctx.save();
    ctx.strokeStyle = '#ffd859';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3));
      ctx.lineTo(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7));
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd859';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    // Cute tiny smiling face
    ctx.fillStyle = '#5c3c10';
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.1, 1.4, 0, TAU);
    ctx.arc(cx + r * 0.3, cy - r * 0.1, 1.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#5c3c10';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.05, r * 0.32, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();
  }

  function renderHours(ctx, data, opt) {
    const { t, reduced, index, mascot } = opt;
    paintSkyBackdrop(
      ctx,
      [[0, '#211c5e'], [0.52, '#34297b'], [1, '#483896']],
      [
        { x: 0.5, y: 0.46, r: 0.50, c0: 'rgba(138, 114, 245, 0.24)', c1: 'rgba(33, 28, 94, 0)' },
        { x: 0.5, y: 0.90, r: 0.54, c0: 'rgba(255, 134, 156, 0.18)', c1: 'rgba(72, 56, 150, 0)' }
      ],
      W, H, t, index, reduced, 233
    );
    drawTopBar(ctx, data.year, `${data.year} · 昼夜作息`, true);

    const hours = data.hours;
    const hTotal = data.hoursTotal;
    const maxH = Math.max(1, ...hours);
    const peakHour = hTotal > 0 ? hours.reduce((b, v, i, all) => (v > all[b] ? i : b), 0) : 9;
    const peakVal = hours[peakHour] || 0;
    const nightDenom = hTotal > 0 ? hTotal : Math.max(1, data.total);
    const nightShare = hTotal > 0 || data.night > 0 ? Math.round((data.night / nightDenom) * 100) : 0;

    const morningSum = hours.slice(5, 12).reduce((s, v) => s + v, 0);
    const afternoonSum = hours.slice(12, 23).reduce((s, v) => s + v, 0);
    const lateNightSum = hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4];

    const isNightPeak = peakHour >= 23 || peakHour <= 4;
    const peakLabel = `${String(peakHour).padStart(2, '0')}:00`;

    drawPillTag(ctx, '24 小时节律 · 昼夜时钟', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: 'rgba(255,255,255,0.14)', color: '#e2d8ff', dotColor: '#ffd859'
    });
    fitText(
      ctx,
      hTotal > 0 ? `最爱在 ${String(peakHour).padStart(2, '0')} 时开工` : '24 小时昼夜时钟',
      52, 224, 460, 50, 30, '#ffffff', 800, 'left'
    );
    drawPillTag(ctx, `深夜占比 ${nightShare}%`, W - 52, 186, {
      align: 'right', size: 17, weight: 750, height: 38, padX: 16,
      fill: 'rgba(255, 122, 162, 0.24)', stroke: 'rgba(255, 160, 190, 0.55)',
      color: '#ffd4e4', dotColor: '#ff7aa2'
    });
    fitText(
      ctx,
      hTotal > 0
        ? `深夜 23:00–05:00 共留下 ${fmtInt(data.night)} 条输入 · 峰值小时 ${fmtInt(peakVal)} 条`
        : '导入含时间戳的对话记录后，将点亮完整 24 小时表盘',
      52, 268, 616, 19, 14, '#d9d0ff', 500, 'left'
    );

    // Centerpiece 24-hour Circular Day/Night Dial Clock
    const cx = 360, cy = 582;
    const innerR = 112, maxBarR = 100, ringR = 232;

    // Soft glass backdrop disk
    ctx.save();
    ctx.fillStyle = 'rgba(22, 17, 68, 0.34)';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR + 34, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle concentric guide rings
    setDashSafe(ctx, [4, 5]);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR + maxBarR * 0.5, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR + maxBarR, 0, TAU);
    ctx.stroke();
    setDashSafe(ctx, []);
    ctx.restore();

    // Day arc (06..18) sunshine gold & Night arc (23..05) coral-lavender along outer ring
    ctx.save();
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    // Daytime: 06h = 0 rad, 18h = PI rad (since 00h = -PI/2)
    ctx.strokeStyle = 'rgba(255, 216, 89, 0.52)';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR - 8, 0, Math.PI);
    ctx.stroke();
    // Late night: 23h (-PI/2 - PI/12) to 05h (-PI/2 + 5*PI/12)
    ctx.strokeStyle = 'rgba(255, 122, 162, 0.65)';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR - 8, -Math.PI / 2 - Math.PI / 12, -Math.PI / 2 + (5 * Math.PI) / 12);
    ctx.stroke();
    ctx.restore();

    // Cute crescent moon at 00h top & smiling sun at 12h bottom
    drawCuteCrescent(ctx, cx, cy - ringR - 14, 13);
    drawCuteSun(ctx, cx, cy + ringR + 14, 11);

    // 24 radial rounded bars
    const grow = reduced ? 1 : 0.24 + 0.76 * ease(t / 0.88);
    for (let h = 0; h < 24; h++) {
      const a = (h / 24) * TAU - Math.PI / 2;
      const val = hours[h] || 0;
      const ratio = hTotal > 0 ? val / maxH : (h % 3 === 0 ? 0.25 : 0.12);
      const len = Math.max(10, Math.round(maxBarR * ratio * grow));
      const isPeak = hTotal > 0 && h === peakHour;
      const isLateNight = h === 23 || h <= 4;
      const isDay = h >= 6 && h <= 17;

      const x0 = cx + Math.cos(a) * innerR;
      const y0 = cy + Math.sin(a) * innerR;
      const x1 = cx + Math.cos(a) * (innerR + len);
      const y1 = cy + Math.sin(a) * (innerR + len);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = isPeak ? 15 : 11;
      if (isPeak) {
        ctx.strokeStyle = isNightPeak ? '#ff7aa2' : '#ffd859';
      } else if (isLateNight) {
        ctx.strokeStyle = '#ff7fa8';
      } else if (isDay) {
        ctx.strokeStyle = h >= 8 && h <= 11 ? '#ffd859' : '#67d5ff';
      } else {
        ctx.strokeStyle = '#b39cff';
      }
      ctx.globalAlpha = isPeak ? 1 : (val > 0 ? 0.55 + 0.42 * ratio : 0.22);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (isPeak) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x1, y1, 4.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp static hour ticks around outer ring (03, 06, 09, 15, 18, 21 — leaving 00 & 12 for moon/sun + tidy text)
    const clockTicks = [
      { h: 0, text: '00', dx: 24, dy: -ringR - 8, align: 'left' },
      { h: 3, text: '03', dx: Math.cos(-Math.PI / 4) * (ringR + 18), dy: Math.sin(-Math.PI / 4) * (ringR + 18) + 6, align: 'left' },
      { h: 6, text: '06', dx: ringR + 16, dy: 6, align: 'left' },
      { h: 9, text: '09', dx: Math.cos(Math.PI / 4) * (ringR + 18), dy: Math.sin(Math.PI / 4) * (ringR + 18) + 8, align: 'left' },
      { h: 12, text: '12', dx: 24, dy: ringR + 20, align: 'left' },
      { h: 15, text: '15', dx: Math.cos((3 * Math.PI) / 4) * (ringR + 18), dy: Math.sin((3 * Math.PI) / 4) * (ringR + 18) + 8, align: 'right' },
      { h: 18, text: '18', dx: -(ringR + 16), dy: 6, align: 'right' },
      { h: 21, text: '21', dx: Math.cos(-(3 * Math.PI) / 4) * (ringR + 18), dy: Math.sin(-(3 * Math.PI) / 4) * (ringR + 18) + 6, align: 'right' }
    ];
    for (const tk of clockTicks) {
      drawText(ctx, tk.text, cx + tk.dx, cy + tk.dy, 15, '#d6ceff', 680, tk.align, 0.88, true);
    }

    // Center KPI medallion
    ctx.save();
    ctx.fillStyle = '#251e64';
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawText(ctx, '峰值时段', cx, cy - 40, 15, '#c9c0ff', 600, 'center');
    drawText(ctx, hTotal > 0 ? peakLabel : '--:--', cx, cy + 8, 42, '#ffd859', 800, 'center', 1, true);
    drawText(ctx, hTotal > 0 ? `${fmtInt(peakVal)} 条输入` : '等待数据', cx, cy + 38, 17, '#ffffff', 650, 'center');
    drawText(ctx, `深夜 ${nightShare}%`, cx, cy + 66, 15, '#ff99bc', 700, 'center');

    // Bottom Habit Card + Sleepy Mascot
    const botY = 890;
    drawCard(ctx, 48, botY, 468, 276, 24, 'rgba(255,255,255,0.11)', 'rgba(255,255,255,0.20)', 1.3);
    drawText(ctx, '三段作息能量分布', 70, botY + 38, 18, '#ffd859', 750, 'left');

    const bands = [
      { label: '早间 05–11', count: morningSum, color: '#ffd859' },
      { label: '午晚 12–22', count: afternoonSum, color: '#67d5ff' },
      { label: '深夜 23–04', count: lateNightSum, color: '#ff7aa2' }
    ];
    const bandDenom = Math.max(1, hTotal);
    bands.forEach((b, i) => {
      const by = botY + 80 + i * 44;
      drawText(ctx, b.label, 70, by, 16, '#ffffff', 620, 'left');
      const tx = 178, tw = 216;
      drawCard(ctx, tx, by - 11, tw, 12, 6, 'rgba(255,255,255,0.12)', null);
      const fw = hTotal > 0 ? Math.max(10, Math.round((b.count / bandDenom) * tw * grow)) : 12;
      drawCard(ctx, tx, by - 11, fw, 12, 6, b.color, null);
      drawText(ctx, pctStr(b.count, bandDenom), 494, by, 16, '#e8e2ff', 700, 'right');
    });

    const habitCaption = hTotal === 0
      ? '记录每一次提问时刻，就能看见你的灵感生物钟。'
      : (nightShare >= 20
        ? `你是典型的夜航型思考者：23–05 点留下了 ${fmtInt(data.night)} 条深夜记录，别忘了早点歇一歇。`
        : (morningSum >= lateNightSum
          ? `作息偏稳健：白天保持稳定推进，深夜仅占 ${nightShare}%。`
          : `全天候均衡发力，峰值落在 ${peakLabel}，灵感节奏清晰可控。`));
    const capLines = wrapLines(ctx, habitCaption, 424, 16, 500, 2);
    capLines.forEach((ln, idx) => {
      drawText(ctx, ln, 70, botY + 224 + idx * 24, 16, '#dcd4ff', 500, 'left');
    });

    drawMascotSafe(ctx, 'sleepy', 604, 1034, 180, { t, reduced, mascot, accent: '#ffd859' });

    drawText(ctx, '按 24 小时发送时刻统计 · 珊瑚色标出 23–05 深夜档', 52, 1222, 16, 'rgba(220,214,255,0.74)', 500, 'left');
    drawText(ctx, pageTag('hours', '昼夜作息', index), W - 52, 1222, 16, 'rgba(220,214,255,0.78)', 620, 'right');
  }

  // =========================================================================
  // SCENE 4: depth — 长对话与写作体量 (米白点阵纸 #faf7f0)
  // =========================================================================

  function draw3DBlock(ctx, x, y, w, h, palette) {
    const dx = 9, dy = 7;
    ctx.save();
    // Top extruded face
    ctx.beginPath();
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + dx + 4, y - dy);
    ctx.lineTo(x + w + dx - 4, y - dy);
    ctx.lineTo(x + w - 4, y);
    ctx.closePath();
    ctx.fillStyle = palette.top;
    ctx.fill();

    // Right extruded side face
    ctx.beginPath();
    ctx.moveTo(x + w, y + 4);
    ctx.lineTo(x + w + dx, y - dy + 4);
    ctx.lineTo(x + w + dx, y + h - dy - 4);
    ctx.lineTo(x + w, y + h - 4);
    ctx.closePath();
    ctx.fillStyle = palette.side;
    ctx.fill();

    // Front rounded glossy block face
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = palette.front;
    ctx.fill();

    // Subtle top specular edge
    roundRectPath(ctx, x + 8, y + 4, Math.max(8, w - 16), 4, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fill();
    ctx.restore();
  }

  function drawMiniBookStack(ctx, x, y) {
    const books = [
      { w: 74, h: 18, ox: 4, fill: '#f05e9a', spine: '#c93a75', page: '#fff8ea' },
      { w: 80, h: 19, ox: 0, fill: '#6d5ce7', spine: '#4c3bc4', page: '#fff8ea' },
      { w: 72, h: 18, ox: 6, fill: '#ffd859', spine: '#e5a424', page: '#fffdf5' }
    ];
    ctx.save();
    books.forEach((bk, i) => {
      const by = y + i * 21;
      roundRectPath(ctx, x + bk.ox, by, bk.w, bk.h, 5);
      ctx.fillStyle = bk.fill;
      ctx.fill();
      roundRectPath(ctx, x + bk.ox, by, 14, bk.h, [5, 0, 0, 5]);
      ctx.fillStyle = bk.spine;
      ctx.fill();
      ctx.fillStyle = bk.page;
      ctx.fillRect(x + bk.ox + bk.w - 8, by + 3, 5, bk.h - 6);
    });
    // Tiny coral bookmark ribbon peeking from top book
    ctx.fillStyle = '#ff6b81';
    ctx.beginPath();
    ctx.moveTo(x + 52, y - 8);
    ctx.lineTo(x + 62, y - 8);
    ctx.lineTo(x + 62, y + 8);
    ctx.lineTo(x + 57, y + 3);
    ctx.lineTo(x + 52, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderDepth(ctx, data, opt) {
    const { t, reduced, theme, index, mascot } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 对话深度`, false);

    const depth = data.depth;
    const sumDepth = depth.reduce((s, v) => s + v, 0);
    const hasDepth = sumDepth > 0;
    const maxBucket = Math.max(1, ...depth);
    const hasDeep = data.deepSessions > 0 && data.deepShare > 0;

    drawPillTag(ctx, '长短交错 · 积木体量', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: '#f1ecff', color: '#5b4be3', dotColor: '#f05e9a'
    });
    fitText(
      ctx,
      hasDeep ? `${fmt(data.deepShare)}% 来自 21+ 轮深聊` : (data.longest > 0 ? `单场最长 ${fmtInt(data.longest)} 轮` : '会话深度积木塔'),
      52, 224, 616, 48, 30, '#171926', 800, 'left'
    );
    fitText(
      ctx,
      data.sessions > 0
        ? `共 ${fmtInt(data.sessions)} 场文字对话 · 单场最长深入到 ${fmtInt(data.longest)} 轮`
        : '按会话消息轮次统计你的深度协作结构',
      52, 266, 616, 19, 14, '#656c85', 500, 'left'
    );

    // Stacked Pastel 3D Toy-Blocks Histogram Card
    const cardX = 48, cardY = 294, cardW = 624, cardH = 490;
    drawCard(ctx, cardX + 4, cardY + 6, cardW, cardH, 28, 'rgba(35,56,168,0.05)', null);
    drawCard(ctx, cardX, cardY, cardW, cardH, 28, '#ffffff', '#e4ddd0', 1.6);
    drawText(ctx, '会话轮次积木塔', cardX + 26, cardY + 40, 19, '#171926', 750, 'left');
    drawText(ctx, '按单场消息轮次分档', cardX + cardW - 26, cardY + 40, 15, '#656c85', 550, 'right');

    const buckets = [
      { label: '1 轮', sub: '单次速问', count: depth[0], pal: { top: '#8ed3ff', front: '#4ea8f5', side: '#3486d1' } },
      { label: '2–5 轮', sub: '轻量往返', count: depth[1], pal: { top: '#ffe88a', front: '#ffca45', side: '#de9d1e' } },
      { label: '6–20 轮', sub: '中等推进', count: depth[2], pal: { top: '#d0bcff', front: '#9d7ef7', side: '#7556d4' } },
      { label: '21+ 轮', sub: '深度长谈', count: depth[3], pal: { top: '#ffa6c3', front: '#f05e9a', side: '#c73a76' } }
    ];

    const baseY = cardY + 404;
    const colW = (cardW - 56) / 4;
    const blockW = 94, blockH = 26, blockGap = 6;
    const maxBlocks = 9;
    const grow = reduced ? 1 : 0.28 + 0.72 * ease(t / 0.85);

    // Subtle baseline shelf
    ctx.save();
    ctx.strokeStyle = '#e5ddd0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX + 26, baseY + 6);
    ctx.lineTo(cardX + cardW - 26, baseY + 6);
    ctx.stroke();
    ctx.restore();

    buckets.forEach((bk, i) => {
      const colCenter = cardX + 28 + i * colW + colW / 2;
      const bx = Math.round(colCenter - blockW / 2 - 4);
      const share = hasDepth ? bk.count / sumDepth : 0;
      const scaledBlocks = hasDepth && bk.count > 0
        ? clamp(Math.round(Math.pow(bk.count / maxBucket, 0.55) * maxBlocks), 2, maxBlocks)
        : (i === 0 ? 3 : 2);
      const visibleBlocks = Math.max(1, Math.round(scaledBlocks * grow));
      const finalTopY = baseY - scaledBlocks * (blockH + blockGap);

      for (let b = 0; b < visibleBlocks; b++) {
        const by = baseY - (b + 1) * (blockH + blockGap) + blockGap;
        draw3DBlock(ctx, bx, by, blockW, blockH, bk.pal);
      }

      // Static count text fixed above FINAL tower height so text baseline never moves!
      drawText(
        ctx,
        hasDepth ? `${fmtInt(bk.count)} 场` : '—',
        colCenter,
        finalTopY - 14,
        18,
        i === 3 ? '#d9387a' : '#171926',
        780,
        'center'
      );
      if (i === 3 && hasDeep) {
        drawPillTag(ctx, '深聊主力', colCenter, finalTopY - 62, {
          align: 'center', size: 13, weight: 750, height: 26, padX: 10,
          fill: '#ffe9f2', color: '#d9387a'
        });
      }

      // Static bucket labels below baseline
      drawText(ctx, bk.label, colCenter, baseY + 36, 18, '#171926', 760, 'center');
      drawText(
        ctx,
        hasDepth ? `${bk.sub} · ${pctStr(bk.count, sumDepth)}` : bk.sub,
        colCenter,
        baseY + 60,
        14,
        '#656c85',
        540,
        'center'
      );
    });

    // Middle Deep-Share Callout Banner
    const callY = 804;
    drawCard(ctx, 48, callY, 624, 114, 22, '#f5f1ff', '#dcd3fa', 1.5);
    if (hasDeep) {
      const deepSessionPct = data.sessions > 0 ? (data.deepSessions / data.sessions) * 100 : 0;
      fitText(ctx, `${fmt(data.deepShare)}%`, 76, callY + 74, 174, 52, 34, '#5b4be3', 800, 'left');
      fitText(
        ctx,
        `全部输入来自仅占 ${deepSessionPct < 1 ? '<1' : fmt(deepSessionPct)}% 的 21+ 轮深聊`,
        262, callY + 50, 386, 20, 15, '#171926', 750, 'left'
      );
      fitText(
        ctx,
        `${fmtInt(data.deepSessions)} 场深聊贡献 ${fmtInt(data.deepInputs)} 条输入 · 最长单场 ${fmtInt(data.longest)} 轮`,
        262, callY + 84, 386, 16, 13, '#585c78', 540, 'left'
      );
    } else {
      fitText(ctx, `${fmtInt(data.longest)} 轮`, 76, callY + 72, 180, 48, 30, '#5b4be3', 800, 'left');
      fitText(ctx, '最长单场深度协作纪录', 268, callY + 50, 380, 21, 16, '#171926', 750, 'left');
      fitText(
        ctx,
        `每场中位 ${fmt(data.median || 1)} 轮 · 累计 ${fmtInt(data.sessions)} 场对话`,
        268, callY + 84, 380, 16, 13, '#585c78', 540, 'left'
      );
    }

    // Bottom Book-Stack Writing Volume Card + Reading Mascot
    const botY = 938;
    drawCard(ctx, 48, botY, 468, 228, 24, '#fffaf0', '#eedcb8', 1.5);

    if (data.totalChars > 0) {
      drawMiniBookStack(ctx, 72, botY + 82);
      drawText(ctx, '年度累计输入字数', 176, botY + 46, 16, '#b86e18', 720, 'left');
      fitText(ctx, formatChars(data.totalChars), 176, botY + 94, 316, 40, 26, '#171926', 800, 'left');
      const novels = (data.totalChars / 100000).toFixed(data.totalChars >= 1e7 ? 0 : 1);
      drawPillTag(ctx, `≈ ${novels} 本 10 万字长篇`, 176, botY + 114, {
        size: 16, weight: 750, height: 36, padX: 14, maxWidth: 316,
        fill: '#ffe9f2', stroke: '#ffc7de', color: '#d9387a', dotColor: '#f05e9a'
      });
      const subParts = [
        data.avgLength > 0 ? `条均 ${fmtInt(data.avgLength)} 字` : '',
        data.medianLength > 0 ? `中位 ${fmtInt(data.medianLength)} 字` : ''
      ].filter(Boolean).join(' · ') || '仅统计用户发出的原文字符数';
      fitText(ctx, subParts, 176, botY + 188, 316, 16, 13, '#656c85', 520, 'left');
    } else {
      drawMiniBookStack(ctx, 72, botY + 82);
      drawText(ctx, '对话体量摘要', 176, botY + 46, 16, '#b86e18', 720, 'left');
      fitText(ctx, `${fmtInt(data.total)} 条输入`, 176, botY + 98, 316, 38, 24, '#171926', 800, 'left');
      fitText(
        ctx,
        `分布于 ${fmtInt(data.sessions)} 场对话 · 最长 ${fmtInt(data.longest)} 轮`,
        176, botY + 144, 316, 17, 13, '#42475e', 560, 'left'
      );
      fitText(ctx, '当前记录未附带字符总数统计', 176, botY + 182, 316, 15, 12, '#656c85', 500, 'left');
    }

    drawMascotSafe(ctx, 'reading', 604, 1052, 176, { t, reduced, mascot, accent: '#6d5ce7' });

    drawText(ctx, '按会话轮次分档 · 字数仅汇总本机真实输入原文', 52, 1222, 16, '#656c85', 520, 'left');
    drawText(ctx, pageTag('depth', '对话深度', index), W - 52, 1222, 16, '#656c85', 620, 'right');
  }

  // =========================================================================
  // SCENE 5: phrase — 口头禅与招牌金句 (晚霞珊瑚紫 #3a2266 -> #8a3d7f -> #d96d78)
  // =========================================================================

  function drawTornQuoteCard(ctx, x, y, w, h) {
    ctx.save();
    // Soft shadow under torn card
    ctx.fillStyle = 'rgba(30, 12, 54, 0.24)';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 10);
    ctx.lineTo(x + w + 6, y + 10);
    ctx.lineTo(x + w + 6, y + h - 4);
    ctx.lineTo(x + 8, y + h - 4);
    ctx.closePath();
    ctx.fill();

    // Warm ivory editorial sticky-note with serrated torn bottom edge
    ctx.beginPath();
    ctx.moveTo(x + 14, y);
    ctx.lineTo(x + w - 14, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + 14);
    ctx.lineTo(x + w, y + h - 14);
    const teeth = 26;
    const step = w / teeth;
    for (let i = teeth; i >= 0; i--) {
      const tx = x + i * step;
      const ty = y + h - (i % 2 === 0 ? 12 : 2);
      ctx.lineTo(tx, ty);
    }
    ctx.lineTo(x, y + 14);
    ctx.quadraticCurveTo(x, y, x + 14, y);
    ctx.closePath();
    ctx.fillStyle = '#fffbf2';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 198, 174, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtle notebook rules inside paper
    ctx.strokeStyle = 'rgba(218, 198, 176, 0.34)';
    ctx.lineWidth = 1;
    for (let ly = y + 92; ly < y + h - 38; ly += 42) {
      ctx.beginPath();
      ctx.moveTo(x + 28, ly);
      ctx.lineTo(x + w - 28, ly);
      ctx.stroke();
    }

    // Two translucent pastel washi-tape strips pinning top corners
    ctx.save();
    ctx.translate(x + 74, y + 4);
    ctx.rotate(-0.22);
    roundRectPath(ctx, -56, -13, 112, 26, 4);
    ctx.fillStyle = 'rgba(255, 216, 89, 0.78)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x + w - 74, y + 4);
    ctx.rotate(0.24);
    roundRectPath(ctx, -56, -13, 112, 26, 4);
    ctx.fillStyle = 'rgba(123, 212, 255, 0.74)';
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawSpeechBubble(ctx, x, y, w, h, fill, tailLeft = true) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 20);
    ctx.fillStyle = fill;
    ctx.fill();
    // Cute little speech-bubble tail triangle
    const tx = tailLeft ? x + 28 : x + w - 38;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 2);
    ctx.lineTo(tx + 14, y + h - 2);
    ctx.lineTo(tailLeft ? tx - 4 : tx + 18, y + h + 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderPhrase(ctx, data, opt) {
    const { t, reduced, index, mascot } = opt;
    paintSkyBackdrop(
      ctx,
      [[0, '#3a2266'], [0.42, '#693279'], [0.75, '#a84f7c'], [1, '#d96d78']],
      [
        { x: 0.78, y: 0.24, r: 0.48, c0: 'rgba(255, 198, 130, 0.24)', c1: 'rgba(105, 50, 121, 0)' },
        { x: 0.20, y: 0.84, r: 0.50, c0: 'rgba(255, 152, 166, 0.24)', c1: 'rgba(58, 34, 102, 0)' }
      ],
      W, H, t, index, reduced, 357
    );
    drawTopBar(ctx, data.year, `${data.year} · 招牌口头禅`, true);

    const sig = data.signature;
    const phrases = data.phrases;
    const topPhrase = phrases[0] || null;
    const heroText = sig ? sig.phrase : (topPhrase ? topPhrase.name : '明年，我们接着聊');
    const heroCount = sig ? sig.count : (topPhrase ? topPhrase.count : data.sessions);
    const heroKind = sig ? '年度招牌金句' : (topPhrase ? '最高频口头禅' : '年度对话起点');

    drawPillTag(ctx, '年度高频表达 · 你的说话方式', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: 'rgba(255,255,255,0.16)', color: '#fff3d6', dotColor: '#ffd859'
    });
    drawText(ctx, '最常挂在嘴边的话', 52, 218, 48, '#ffffff', 800, 'left');

    // Torn-edge taped editorial sticky-note quote card
    const cardX = 54, cardY = 258, cardW = 612, cardH = 398;
    drawTornQuoteCard(ctx, cardX, cardY, cardW, cardH);

    // Decorative oversized quote marks
    drawText(ctx, '“', cardX + 26, cardY + 114, 92, 'rgba(240, 94, 154, 0.20)', 800, 'left');
    drawText(ctx, '”', cardX + cardW - 26, cardY + cardH - 54, 92, 'rgba(240, 94, 154, 0.20)', 800, 'right');

    drawPillTag(ctx, heroKind, cardX + 36, cardY + 34, {
      size: 15, weight: 750, height: 32, padX: 14,
      fill: '#ffe9f2', color: '#d6366e', dotColor: '#f05e9a'
    });

    // Cleanly wrapped static hero quote (smart Chinese comma balancing!)
    const qSize = [...heroText].length <= 8 ? 52 : ([...heroText].length <= 16 ? 44 : 36);
    const qLines = splitQuoteLines(ctx, heroText, cardW - 88, qSize, 800);
    const lineStep = Math.round(qSize * 1.46);
    const startY = cardY + 162 + (qLines.length === 1 ? 34 : (qLines.length === 2 ? 12 : -8));
    qLines.forEach((ln, idx) => {
      fitText(ctx, ln, W / 2, startY + idx * lineStep, cardW - 76, qSize, 26, idx === 1 ? '#5b4be3' : '#1d1a38', 800, 'center');
    });

    // Bottom evidence row inside quote card
    const evY = cardY + cardH - 86;
    if (sig || topPhrase) {
      const p1 = drawPillTag(ctx, `出现 ${fmtInt(heroCount)} 次`, cardX + 38, evY, {
        size: 17, weight: 780, height: 38, padX: 16,
        fill: '#ffd859', color: '#1f1a3d'
      });
      const detailStr = sig && sig.sessions > 0
        ? `集中在 ${fmtInt(sig.sessions)} 场对话中`
        : '按本机高频短语实测计数';
      fitText(ctx, detailStr, p1.x + p1.w + 16, evY + 26, cardX + cardW - (p1.x + p1.w + 46), 18, 14, '#5a5575', 600, 'left');
    } else {
      drawText(ctx, `累计发起 ${fmtInt(data.sessions)} 场对话`, cardX + 38, evY + 26, 18, '#5a5575', 600, 'left');
    }

    // Playful speech-bubble rack for Top 6 phrases
    drawText(ctx, '口头禅气泡墙 · TOP 6', 52, 704, 19, '#fff2d6', 750, 'left');
    drawText(ctx, '按实际提及频次', W - 52, 704, 15, 'rgba(255,255,255,0.75)', 520, 'right');

    const bubblePal = ['#ffd859', '#8ee2ff', '#ffb58f', '#d4beff', '#ffaac9', '#fff4df'];
    const shownPhrases = phrases.slice(0, 6);
    if (shownPhrases.length > 0) {
      const colGap = 16, rowGap = 24;
      const bw = Math.floor((624 - colGap * 2) / 3);
      const bh = 90;
      shownPhrases.forEach((ph, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const bx = 48 + col * (bw + colGap);
        const by = 724 + row * (bh + rowGap);
        drawSpeechBubble(ctx, bx, by, bw, bh, bubblePal[i % bubblePal.length], i % 2 === 0);
        fitText(ctx, `「${ph.name}」`, bx + bw / 2, by + 42, bw - 20, 22, 15, '#1d1a38', 800, 'center');
        drawText(ctx, `${fmtInt(ph.count)} 次`, bx + bw / 2, by + 72, 16, '#483f6b', 700, 'center');
      });
    } else {
      drawCard(ctx, 48, 728, 624, 196, 22, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.24)', 1.2);
      drawText(ctx, '当前记录暂未检出重复口头禅', W / 2, 816, 22, '#ffffff', 700, 'center');
      drawText(ctx, '每次对话都用不同的表达开启新思路', W / 2, 854, 17, '#ffe6ee', 500, 'center');
    }

    // Bottom Nudge / Style Strip + Megaphone Mascot
    const botY = 976;
    drawCard(ctx, 48, botY, 462, 186, 24, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.24)', 1.3);
    if (data.nudges >= 3) {
      drawText(ctx, '简短续聊节奏', 70, botY + 40, 17, '#ffd859', 750, 'left');
      fitText(ctx, `${fmtInt(data.nudges)} 次「继续」类短句`, 70, botY + 84, 418, 28, 20, '#ffffff', 800, 'left');
      const noteLines = wrapLines(ctx, '先让 AI 跑出初版，再沿着结果层层把细节打磨到位。', 418, 17, 500, 2);
      noteLines.forEach((ln, idx) => drawText(ctx, ln, 70, botY + 124 + idx * 26, 17, '#ffe8f0', 500, 'left'));
    } else {
      drawText(ctx, '个人表达档案', 70, botY + 40, 17, '#ffd859', 750, 'left');
      fitText(ctx, `全年共发出 ${fmtInt(data.total)} 条指令`, 70, botY + 84, 418, 26, 18, '#ffffff', 800, 'left');
      const noteLines = wrapLines(ctx, '从第一句起手到最终收尾，都是你与 AI 默契磨合的印记。', 418, 17, 500, 2);
      noteLines.forEach((ln, idx) => drawText(ctx, ln, 70, botY + 124 + idx * 26, 17, '#ffe8f0', 500, 'left'));
    }

    drawMascotSafe(ctx, 'megaphone', 604, 1054, 180, { t, reduced, mascot, accent: '#ffd859' });

    drawText(ctx, '招牌金句与口头禅均提取自本机真实输入记录', 52, 1222, 16, 'rgba(255,240,245,0.78)', 500, 'left');
    drawText(ctx, pageTag('phrase', '招牌口头禅', index), W - 52, 1222, 16, 'rgba(255,240,245,0.82)', 620, 'right');
  }

  // =========================================================================
  // SCENE 6: intent — 意图与主题赛道 (米白点阵纸 #faf7f0)
  // =========================================================================

  function drawCandyJarBar(ctx, x, y, w, h, items, palette, grow) {
    const sum = items.reduce((s, r) => s + r.count, 0);
    ctx.save();
    roundRectPath(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = '#f2ece2';
    ctx.fill();
    ctx.clip();

    if (sum > 0) {
      let curX = x;
      const effW = w * grow;
      items.forEach((item, i) => {
        const segW = i === items.length - 1
          ? Math.max(0, x + effW - curX)
          : Math.max(10, Math.round((item.count / sum) * effW));
        ctx.fillStyle = palette[i % palette.length];
        ctx.fillRect(curX, y, segW, h);
        if (i > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(curX, y, 2.5, h);
        }
        curX += segW;
      });
    }

    // Glossy candy-jar glass specular highlight along upper edge
    roundRectPath(ctx, x + 10, y + 4, Math.max(10, w - 20), Math.max(5, h * 0.28), 6);
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fill();
    ctx.restore();

    // Subtle glass rim outline
    ctx.save();
    roundRectPath(ctx, x, y, w, h, h / 2);
    ctx.strokeStyle = 'rgba(23, 25, 38, 0.08)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function renderIntent(ctx, data, opt) {
    const { t, reduced, theme, index, mascot } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 意图与主题`, false);

    const intents = data.intents.slice(0, 5);
    const topics = data.topics.slice(0, 5);
    const topIntent = intents[0] || null;
    const topTopic = topics[0] || null;
    const grow = reduced ? 1 : 0.25 + 0.75 * ease(t / 0.85);

    drawPillTag(ctx, '双轨拆解 · 协作糖果罐', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: '#e8ecff', color: '#2338a8', dotColor: '#f05e9a'
    });

    const headline = topIntent && topTopic
      ? `${topIntent.name} × ${topTopic.name}`
      : (topIntent ? `最常请 AI：${topIntent.name}` : (topTopic ? `最聚焦：${topTopic.name}` : '意图与主题赛道'));
    fitText(ctx, headline, 52, 220, 616, 46, 26, '#171926', 800, 'left');
    fitText(ctx, '拆开看「怎么做（协作意图）」与「做什么（主题赛道）」两条主线', 52, 258, 616, 18, 14, '#656c85', 500, 'left');

    const intentColors = ['#2338a8', '#f05e9a', '#6d5ce7', '#2b95d6', '#ffaa4c'];
    const topicColors = ['#e8528a', '#5b4be3', '#3898ec', '#ff9457', '#ffca45'];

    // Module 1: Intents Card
    const m1Y = 282, m1H = 342;
    drawCard(ctx, 48, m1Y, 624, m1H, 26, '#ffffff', '#e4ddd0', 1.5);
    drawText(ctx, '协作意图 · 怎么用 AI', 74, m1Y + 38, 19, '#2338a8', 780, 'left');
    drawText(ctx, intents.length ? `TOP ${intents.length} 分布` : '暂无分类', 646, m1Y + 38, 15, '#656c85', 550, 'right');

    if (intents.length > 0) {
      drawCandyJarBar(ctx, 74, m1Y + 56, 572, 28, intents, intentColors, grow);
      const sumI = intents.reduce((s, r) => s + r.count, 0);
      const maxI = Math.max(1, intents[0].count);
      intents.forEach((row, i) => {
        const ry = m1Y + 122 + i * 44;
        ctx.save();
        ctx.fillStyle = intentColors[i % intentColors.length];
        ctx.beginPath();
        ctx.arc(82, ry - 6, 5.5, 0, TAU);
        ctx.fill();
        ctx.restore();
        fitText(ctx, row.name, 98, ry, 118, 18, 14, '#171926', 700, 'left');
        const bx = 224, bw = 286;
        drawCard(ctx, bx, ry - 15, bw, 16, 8, '#f4efe6', null);
        const fw = Math.max(12, Math.round((row.count / maxI) * bw * grow));
        drawCard(ctx, bx, ry - 15, fw, 16, 8, intentColors[i % intentColors.length], null);
        drawText(ctx, `${fmtInt(row.count)} · ${pctStr(row.count, sumI)}`, 646, ry, 16, '#42475e', 680, 'right');
      });
    } else {
      drawText(ctx, '当前记录尚未附带协作意图分类明细', 360, m1Y + 186, 18, '#656c85', 550, 'center');
    }

    // Module 2: Topics Card
    const m2Y = 640, m2H = 342;
    drawCard(ctx, 48, m2Y, 624, m2H, 26, '#ffffff', '#e4ddd0', 1.5);
    drawText(ctx, '主题赛道 · 聚焦哪些领域', 74, m2Y + 38, 19, '#d9387a', 780, 'left');
    drawText(ctx, topics.length ? `TOP ${topics.length} 赛道` : '暂无分类', 646, m2Y + 38, 15, '#656c85', 550, 'right');

    if (topics.length > 0) {
      drawCandyJarBar(ctx, 74, m2Y + 56, 572, 28, topics, topicColors, grow);
      const sumT = topics.reduce((s, r) => s + r.count, 0);
      const maxT = Math.max(1, topics[0].count);
      topics.forEach((row, i) => {
        const ry = m2Y + 122 + i * 44;
        ctx.save();
        ctx.fillStyle = topicColors[i % topicColors.length];
        ctx.beginPath();
        ctx.arc(82, ry - 6, 5.5, 0, TAU);
        ctx.fill();
        ctx.restore();
        fitText(ctx, row.name, 98, ry, 140, 18, 13, '#171926', 700, 'left');
        const bx = 246, bw = 264;
        drawCard(ctx, bx, ry - 15, bw, 16, 8, '#f4efe6', null);
        const fw = Math.max(12, Math.round((row.count / maxT) * bw * grow));
        drawCard(ctx, bx, ry - 15, fw, 16, 8, topicColors[i % topicColors.length], null);
        drawText(ctx, `${fmtInt(row.count)} · ${pctStr(row.count, sumT)}`, 646, ry, 16, '#42475e', 680, 'right');
      });
    } else {
      drawText(ctx, '当前记录尚未附带主题赛道统计明细', 360, m2Y + 186, 18, '#656c85', 550, 'center');
    }

    // Bottom Opening vs Next Rhythm Strip + Toolbox Mascot
    const botY = 1002;
    drawCard(ctx, 48, botY, 466, 166, 22, '#fff9ee', '#eed9b4', 1.5);
    drawText(ctx, '开场与追问节拍', 70, botY + 36, 16, '#b86e18', 750, 'left');
    if (data.opening || data.nextIntent) {
      let px = 70;
      if (data.opening) {
        const b1 = drawPillTag(ctx, `起手：${data.opening.name}`, px, botY + 54, {
          size: 16, weight: 720, height: 36, padX: 14, maxWidth: 210,
          fill: '#eef1ff', color: '#2338a8', dotColor: '#2338a8'
        });
        px += b1.w + 10;
      }
      if (data.nextIntent) {
        drawPillTag(ctx, `追问：${data.nextIntent.name}`, px, botY + 54, {
          size: 16, weight: 720, height: 36, padX: 14, maxWidth: 210,
          fill: '#fff0f6', color: '#d9387a', dotColor: '#f05e9a'
        });
      }
      const comboText = data.opening && data.nextIntent
        ? `先「${data.opening.name}」开局，再顺势「${data.nextIntent.name}」打磨收尾`
        : '按开场句与后续追问自动识别协作节奏';
      fitText(ctx, comboText, 70, botY + 132, 422, 16, 13, '#42475e', 540, 'left');
    } else {
      fitText(ctx, '双轨视角还原你的 AI 协作偏好与主力投入方向', 70, botY + 86, 422, 18, 14, '#171926', 650, 'left');
      fitText(ctx, '基于本机已归类消息实算', 70, botY + 124, 422, 15, 13, '#656c85', 500, 'left');
    }

    drawMascotSafe(ctx, 'toolbox', 604, 1084, 168, { t, reduced, mascot, accent: '#2b95d6' });

    drawText(ctx, '按输入内容自动归类 · 单条消息可命中多个赛道', 52, 1222, 16, '#656c85', 520, 'left');
    drawText(ctx, pageTag('intent', '意图与主题', index), W - 52, 1222, 16, '#656c85', 620, 'right');
  }

  // =========================================================================
  // SCENE 7: tools — 星际舰队 · 智能体协作 (钴蓝星空)
  // =========================================================================

  function renderTools(ctx, data, opt) {
    const { t, reduced, index, mascot } = opt;
    paintCobaltBackdrop(ctx, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 星际舰队`, true);

    const tools = data.tools;
    const totalToolSum = tools.reduce((s, r) => s + r.count, 0);
    const top6 = tools.slice(0, 6);
    const flagship = top6[0] || null;

    drawPillTag(ctx, '星际舰队 · 多智能体协同', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: 'rgba(255,255,255,0.14)', color: '#a8f0ff', dotColor: '#67e8ff'
    });
    fitText(
      ctx,
      tools.length > 1
        ? `${fmtInt(tools.length)} 款工具协同作战`
        : (flagship ? `主力搭档：${flagship.name}` : '智能体星际舰队'),
      52, 220, 616, 50, 30, '#ffffff', 800, 'left'
    );
    const subStr = flagship && totalToolSum > 0
      ? `旗舰 ${flagship.name} 占 ${((flagship.count / totalToolSum) * 100).toFixed(1)}%${tools.length > 1 ? ` · 其余 ${tools.length - 1} 款分担多端任务` : ''}`
      : '涵盖本地 CLI、IDE 与桌面工作台的多智能体协作分布';
    fitText(ctx, subStr, 52, 262, 616, 19, 14, '#d0e2ff', 500, 'left');

    // Centerpiece Orbital Fleet Map (static node labels, gentle orbiting stardust!)
    const ocx = 360, ocy = 462;
    const orbitRadii = [
      { rx: 112, ry: 66 },
      { rx: 186, ry: 106 },
      { rx: 256, ry: 142 }
    ];

    ctx.save();
    orbitRadii.forEach((orb, idx) => {
      ctx.strokeStyle = idx === 0 ? 'rgba(255, 216, 89, 0.36)' : 'rgba(168, 224, 255, 0.24)';
      ctx.lineWidth = idx === 0 ? 1.8 : 1.3;
      setDashSafe(ctx, idx === 0 ? [] : [6, 6]);
      ctx.beginPath();
      ellipsePath(ctx, ocx, ocy, orb.rx, orb.ry, 0);
      ctx.stroke();

      // Subtle animated comet spark gliding along each orbit (no text moves!)
      const sparkA = (reduced ? 0.5 : t * (0.55 - idx * 0.12)) + idx * 2.1;
      const sx = ocx + Math.cos(sparkA) * orb.rx;
      const sy = ocy + Math.sin(sparkA) * orb.ry;
      ctx.fillStyle = idx === 0 ? '#ffd859' : (idx === 1 ? '#ff7aa2' : '#67e8ff');
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, TAU);
      ctx.fill();
    });
    setDashSafe(ctx, []);
    ctx.restore();

    const fleetCols = ['#ffd859', '#ff7aa2', '#67e8ff', '#b59cff', '#ffaa66', '#8ec5ff'];

    // Central flagship planet
    ctx.save();
    const flagGlow = ctx.createRadialGradient(ocx, ocy, 12, ocx, ocy, 76);
    flagGlow.addColorStop(0, 'rgba(255, 216, 89, 0.45)');
    flagGlow.addColorStop(1, 'rgba(24, 38, 127, 0)');
    ctx.fillStyle = flagGlow;
    ctx.beginPath();
    ctx.arc(ocx, ocy, 76, 0, TAU);
    ctx.fill();

    const coreGrad = ctx.createRadialGradient(ocx - 14, ocy - 14, 6, ocx, ocy, 46);
    coreGrad.addColorStop(0, '#fff7c4');
    coreGrad.addColorStop(0.6, '#ffd859');
    coreGrad.addColorStop(1, '#f09a2b');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(ocx, ocy, 46, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    fitText(ctx, flagship ? flagship.name : '主力', ocx, ocy - 1, 78, 18, 12, '#1a2054', 800, 'center');
    drawText(
      ctx,
      flagship && totalToolSum > 0 ? pctStr(flagship.count, totalToolSum) : '—',
      ocx, ocy + 22, 16, '#3a2b70', 780, 'center'
    );

    // 5 fixed satellite positions on outer orbits (guaranteed inside frame & zero overlap!)
    const satSlots = [
      { orb: 1, a: -2.42, labelMode: 'left' },
      { orb: 1, a: -0.72, labelMode: 'right' },
      { orb: 2, a: 0.42, labelMode: 'below' },
      { orb: 2, a: 2.72, labelMode: 'below' },
      { orb: 2, a: 1.57, labelMode: 'below' }
    ];

    top6.slice(1, 6).forEach((tool, idx) => {
      const slot = satSlots[idx];
      const orb = orbitRadii[slot.orb];
      const nx = Math.round(ocx + Math.cos(slot.a) * orb.rx);
      const ny = Math.round(ocy + Math.sin(slot.a) * orb.ry);
      const r = clamp(12 + Math.sqrt(tool.count / Math.max(1, flagship?.count || 1)) * 16, 12, 22);
      const col = fleetCols[(idx + 1) % fleetCols.length];

      ctx.save();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(nx, ny, r + 6, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      const tagText = `${tool.name} ${pctStr(tool.count, totalToolSum)}`;
      const estW = Math.min(184, Math.ceil(measureW(ctx, tagText, 13, 700) + 22));
      if (slot.labelMode === 'below') {
        const clampedCenter = clamp(nx, 36 + estW / 2, W - 36 - estW / 2);
        drawPillTag(ctx, tagText, clampedCenter, ny + r + 8, {
          align: 'center', size: 13, weight: 700, height: 26, padX: 10, maxWidth: 184,
          fill: 'rgba(18, 28, 96, 0.86)', stroke: col, color: '#ffffff'
        });
      } else if (slot.labelMode === 'left') {
        const rightEdge = clamp(nx - r - 8, 36 + estW, W - 36);
        drawPillTag(ctx, tagText, rightEdge, ny - 13, {
          align: 'right', size: 13, weight: 700, height: 26, padX: 10, maxWidth: 170,
          fill: 'rgba(18, 28, 96, 0.86)', stroke: col, color: '#ffffff'
        });
      } else {
        const leftEdge = clamp(nx + r + 8, 36, W - 36 - estW);
        drawPillTag(ctx, tagText, leftEdge, ny - 13, {
          align: 'left', size: 13, weight: 700, height: 26, padX: 10, maxWidth: 170,
          fill: 'rgba(18, 28, 96, 0.86)', stroke: col, color: '#ffffff'
        });
      }
    });

    // Rounded Tabular Ranking Deck
    const deckY = 664, deckH = 344;
    drawCard(ctx, 48, deckY, 624, deckH, 26, 'rgba(255,255,255,0.11)', 'rgba(255,255,255,0.22)', 1.4);
    drawText(ctx, `主力舰队榜单 · TOP ${Math.max(1, top6.length)}`, 72, deckY + 38, 18, '#ffd859', 760, 'left');
    drawText(ctx, totalToolSum > 0 ? `共 ${fmtInt(totalToolSum)} 条输入` : '暂无细分', 648, deckY + 38, 15, '#cfe0ff', 550, 'right');

    const grow = reduced ? 1 : 0.24 + 0.76 * ease(t / 0.86);
    if (top6.length > 0) {
      const maxT = Math.max(1, top6[0].count);
      top6.forEach((row, i) => {
        const ry = deckY + 86 + i * 44;
        const col = fleetCols[i % fleetCols.length];
        drawPillTag(ctx, String(i + 1).padStart(2, '0'), 72, ry - 20, {
          size: 13, weight: 800, height: 26, padX: 9,
          fill: col, color: '#16205a'
        });
        fitText(ctx, row.name, 122, ry, 146, 17, 13, '#ffffff', 700, 'left');
        const bx = 276, bw = 228;
        drawCard(ctx, bx, ry - 12, bw, 13, 6.5, 'rgba(255,255,255,0.13)', null);
        const fw = Math.max(10, Math.round((row.count / maxT) * bw * grow));
        drawCard(ctx, bx, ry - 12, fw, 13, 6.5, col, null);
        drawText(
          ctx,
          `${fmtInt(row.count)} · ${pctStr(row.count, totalToolSum)}`,
          648, ry, 15, '#e6efff', 680, 'right'
        );
      });
    } else {
      drawText(ctx, '当前记录尚未区分具体工具来源', 360, deckY + 184, 20, '#ffffff', 700, 'center');
    }

    // Bottom Coverage Card + Pillar Mascot
    const botY = 1028;
    drawCard(ctx, 48, botY, 464, 140, 22, 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.20)', 1.3);
    drawText(ctx, '多智能体覆盖笔记', 70, botY + 36, 16, '#ffd859', 750, 'left');
    const covLine1 = tools.length > 0
      ? `跨 ${fmtInt(tools.length)} 款工具协同${data.agentsCount > 0 ? ` · 联动 ${fmtInt(data.agentsCount)} 个 Agent / Bot` : ''}`
      : '单入口记录 · 接入更多工具后自动汇入舰队';
    fitText(ctx, covLine1, 70, botY + 74, 420, 19, 14, '#ffffff', 720, 'left');
    const topTask = data.toolTasks[0];
    const covLine2 = topTask
      ? `代表分工：${topTask.tool} 常负责「${topTask.task}」等高频环节`
      : '按真实会话日志归并，不重复统计同一条消息';
    fitText(ctx, covLine2, 70, botY + 108, 420, 16, 13, '#cfe0ff', 500, 'left');

    drawMascotSafe(ctx, 'pillar', 604, 1090, 168, { t, reduced, mascot, eyeMode: 'star', accent: '#67e8ff' });

    drawText(ctx, '按本机可识别工具日志统计 · 覆盖终端与桌面工作台', 52, 1222, 16, 'rgba(220,235,255,0.74)', 500, 'left');
    drawText(ctx, pageTag('tools', '星际舰队', index), W - 52, 1222, 16, 'rgba(220,235,255,0.78)', 620, 'right');
  }

  // =========================================================================
  // SCENE 8: models — 算力舱 · 模型与 Token 账本 (深紫蓝星空 #1d1a64 -> #36309d)
  // =========================================================================

  function drawReceiptTicket(ctx, x, y, w, h, dividerY) {
    ctx.save();
    // Subtle holographic shadow behind ticket
    ctx.fillStyle = 'rgba(14, 10, 56, 0.36)';
    ctx.fillRect(x + 6, y + 10, w, h - 8);

    // Serrated receipt silhouette with left/right punch notches at dividerY
    const teeth = 28;
    const step = w / teeth;
    const notchR = 14;
    ctx.beginPath();
    // Top serrated edge
    for (let i = 0; i <= teeth; i++) {
      const tx = x + i * step;
      const ty = y + (i % 2 === 0 ? 0 : 7);
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    }
    // Right side with semicircular notch
    ctx.lineTo(x + w, dividerY - notchR);
    ctx.arc(x + w, dividerY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h);
    // Bottom serrated edge
    for (let i = teeth; i >= 0; i--) {
      const tx = x + i * step;
      const ty = y + h - (i % 2 === 0 ? 0 : 7);
      ctx.lineTo(tx, ty);
    }
    // Left side with semicircular notch
    ctx.lineTo(x, dividerY + notchR);
    ctx.arc(x, dividerY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();

    const face = ctx.createLinearGradient(x, y, x, y + h);
    face.addColorStop(0, '#fcfbff');
    face.addColorStop(1, '#f2efff');
    ctx.fillStyle = face;
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 174, 232, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Dashed perforation across dividerY
    ctx.strokeStyle = '#c8c2e6';
    ctx.lineWidth = 1.5;
    setDashSafe(ctx, [6, 6]);
    ctx.beginPath();
    ctx.moveTo(x + notchR + 8, dividerY);
    ctx.lineTo(x + w - notchR - 8, dividerY);
    ctx.stroke();
    setDashSafe(ctx, []);
    ctx.restore();
  }

  function renderModels(ctx, data, opt) {
    const { t, reduced, index, mascot } = opt;
    paintSkyBackdrop(
      ctx,
      [[0, '#1d1a64'], [0.5, '#292482'], [1, '#36309d']],
      [
        { x: 0.24, y: 0.25, r: 0.45, c0: 'rgba(103, 232, 255, 0.16)', c1: 'rgba(29, 26, 100, 0)' },
        { x: 0.78, y: 0.76, r: 0.50, c0: 'rgba(240, 94, 154, 0.18)', c1: 'rgba(54, 48, 157, 0)' }
      ],
      W, H, t, index, reduced, 521
    );
    drawTopBar(ctx, data.year, `${data.year} · 算力账本`, true);

    const top5 = data.models.slice(0, 5);
    const hasTokens = data.tokens > 0;
    const hasModels = top5.length > 0;

    drawPillTag(ctx, '算力舱 · 模型与 Token 账本', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: 'rgba(255,255,255,0.14)', color: '#a8f0ff', dotColor: '#67e8ff'
    });

    const headline = hasTokens
      ? `${formatTokens(data.tokens)} Token`
      : (hasModels ? `主力：${top5[0].name}` : '算力用量小票');
    fitText(ctx, headline, 52, 220, 616, 52, 30, '#ffffff', 800, 'left');

    const subBits = [
      data.peakTokens > 0 ? `单场峰值 ${formatTokens(data.peakTokens)}` : '',
      data.modelTotalCount > 0 ? `覆盖 ${fmtInt(data.modelTotalCount)} 款模型` : '',
      data.tokenSessions > 0 ? `已记录 ${fmtInt(data.tokenSessions)} 场用量` : ''
    ].filter(Boolean);
    fitText(
      ctx,
      subBits.length ? subBits.join(' · ') : '仅展示本机日志中真实记录的模型与 Token 字段',
      52, 260, 616, 19, 14, '#d2d7ff', 500, 'left'
    );

    // Centerpiece Sci-Fi Receipt Ticket Card
    const tx = 52, ty = 286, tw = 616, th = 682, divY = 720;
    drawReceiptTicket(ctx, tx, ty, tw, th, divY);

    // Receipt top strip
    drawText(ctx, `COMPUTE RECEIPT // ${data.year}`, tx + 28, ty + 42, 15, '#5b4be3', 760, 'left', 1, true);
    drawPillTag(ctx, hasModels || hasTokens ? '实测核验' : '待补充日志', tx + tw - 28, ty + 20, {
      align: 'right', size: 13, weight: 720, height: 28, padX: 12,
      fill: '#ece9ff', color: '#3b30b8'
    });
    ctx.save();
    ctx.strokeStyle = '#ddd8f2';
    ctx.lineWidth = 1.2;
    setDashSafe(ctx, [4, 4]);
    ctx.beginPath();
    ctx.moveTo(tx + 28, ty + 62);
    ctx.lineTo(tx + tw - 28, ty + 62);
    ctx.stroke();
    setDashSafe(ctx, []);
    ctx.restore();

    // Section 1: TOP 5 Models Bars
    drawText(ctx, 'TOP 5 模型用量明细', tx + 28, ty + 96, 18, '#171926', 800, 'left');
    drawText(ctx, hasTokens ? '按 Token 消耗排序' : '按调用会话排序', tx + tw - 28, ty + 96, 14, '#656c85', 550, 'right');

    const famColors = {
      GPT: { bg: '#e8ecff', text: '#2338a8', bar: '#4658e8' },
      Claude: { bg: '#fff0e6', text: '#c45b18', bar: '#ff8a5b' },
      DeepSeek: { bg: '#e6f6ff', text: '#1675b8', bar: '#36a2eb' },
      Gemini: { bg: '#f2ecff', text: '#6d44d9', bar: '#8f6bf5' },
      GLM: { bg: '#fff0f6', text: '#c93272', bar: '#f05e9a' },
      Hunyuan: { bg: '#fff6dc', text: '#b5740a', bar: '#f5b027' },
      Kimi: { bg: '#ebf2ff', text: '#3452c7', bar: '#6182f5' },
      Qwen: { bg: '#f5ecff', text: '#7e3bd6', bar: '#a76bf7' },
      Other: { bg: '#f0eef6', text: '#4e526b', bar: '#8c90ad' }
    };
    const grow = reduced ? 1 : 0.24 + 0.76 * ease(t / 0.86);

    if (hasModels) {
      const useTok = top5.some(m => m.tokens > 0);
      const maxMetric = Math.max(1, ...top5.map(m => (useTok ? m.tokens : m.count)));
      top5.forEach((m, i) => {
        const ry = ty + 140 + i * 56;
        const fc = famColors[m.family] || famColors.Other;
        const badge = drawPillTag(ctx, m.family, tx + 28, ry - 20, {
          size: 12, weight: 780, height: 24, padX: 9,
          fill: fc.bg, color: fc.text
        });
        fitText(ctx, m.name, badge.x + badge.w + 10, ry - 2, 310, 17, 13, '#171926', 720, 'left', true);
        const metricLabel = useTok && m.tokens > 0
          ? formatTokens(m.tokens)
          : `${fmtInt(m.count)} 场`;
        drawText(ctx, metricLabel, tx + tw - 28, ry - 2, 16, '#2338a8', 760, 'right');

        const barX = tx + 28, barW = tw - 56, barY = ry + 10;
        drawCard(ctx, barX, barY, barW, 10, 5, '#e8e4f6', null);
        const val = useTok ? m.tokens : m.count;
        const fw = val > 0 ? Math.max(10, Math.round((val / maxMetric) * barW * grow)) : 8;
        drawCard(ctx, barX, barY, fw, 10, 5, fc.bar, null);
      });
    } else {
      drawCard(ctx, tx + 28, ty + 132, tw - 56, 250, 18, '#f5f3fc', '#e2dcf4', 1.2);
      drawText(ctx, '当前记录暂缺模型维度字段', W / 2, ty + 242, 22, '#242942', 750, 'center');
      drawText(ctx, '支持从本地完整日志自动读取 Top 5 模型与 Token', W / 2, ty + 280, 16, '#656c85', 500, 'center');
    }

    // Section 2: 2x2 Receipt Token Stats Grid (below perforated divider)
    const gridY = divY + 28;
    const cellW = (tw - 70) / 2;
    const cellH = 82;
    const statCells = [
      {
        label: '累计实测 Token',
        value: hasTokens ? formatTokens(data.tokens) : '暂缺记录',
        col: '#2338a8'
      },
      {
        label: '单场峰值 Token',
        value: data.peakTokens > 0 ? formatTokens(data.peakTokens) : '暂缺记录',
        col: '#d9387a'
      },
      {
        label: '有用量记录会话',
        value: data.tokenSessions > 0
          ? `${fmtInt(data.tokenSessions)} / ${fmtInt(Math.max(data.createdSessions, data.tokenSessions))} 场`
          : '0 场',
        col: '#5b4be3'
      },
      data.cacheHitRate !== null
        ? { label: '样本缓存命中率', value: `${(data.cacheHitRate * 100).toFixed(1)}%`, col: '#2b95d6' }
        : { label: '有模型记录会话', value: `${fmtInt(data.modelSessions)} 场`, col: '#2b95d6' }
    ];

    statCells.forEach((sc, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = tx + 28 + col * (cellW + 14);
      const sy = gridY + row * (cellH + 12);
      drawCard(ctx, sx, sy, cellW, cellH, 14, '#ffffff', '#e4dff4', 1.2);
      drawText(ctx, sc.label, sx + 16, sy + 28, 14, '#656c85', 600, 'left');
      fitText(ctx, sc.value, sx + 16, sy + 64, cellW - 32, 26, 17, sc.col, 800, 'left');
    });

    // Receipt honest scope footer inside ticket
    drawText(
      ctx,
      '仅汇总含用量字段的会话 · 不虚构缺失单价或未记录消耗',
      W / 2,
      ty + th - 26,
      14,
      '#656c85',
      550,
      'center'
    );

    // Bottom Scope Note + Magnify Mascot
    const botY = 994;
    drawCard(ctx, 48, botY, 464, 170, 22, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.22)', 1.3);
    drawText(ctx, '账本口径说明', 70, botY + 38, 16, '#ffd859', 760, 'left');
    const coverageNote = data.tokenSessions > 0 && data.createdSessions > data.tokenSessions
      ? `原档 ${fmtInt(data.createdSessions)} 场会话中，${fmtInt(data.tokenSessions)} 场含用量日志（覆盖 ${pctStr(data.tokenSessions, data.createdSessions)}），未记录部分留白不估算。`
      : (hasTokens
        ? `全部 Token 汇总均来自本地实测日志，共覆盖 ${fmtInt(data.tokenSessions || data.sessions)} 场会话。`
        : '部分客户端默认不写入 Token 明细，本账本对未记录部分保持留白。');
    const scopeLines = wrapLines(ctx, coverageNote, 420, 17, 520, 3);
    scopeLines.forEach((ln, idx) => drawText(ctx, ln, 70, botY + 76 + idx * 27, 17, '#eef1ff', 520, 'left'));

    drawMascotSafe(ctx, 'magnify', 604, 1078, 172, { t, reduced, mascot, eyeMode: 'focus', accent: '#67e8ff' });

    drawText(ctx, '算力用量按本机日志实算 · 缺失单价与字段绝不虚构', 52, 1222, 16, 'rgba(218,224,255,0.74)', 500, 'left');
    drawText(ctx, pageTag('models', '算力账本', index), W - 52, 1222, 16, 'rgba(218,224,255,0.78)', 620, 'right');
  }

  // =========================================================================
  // SCENE 9: advice — 明年小纸条 · 行动建议手账 (米白点阵纸 #faf7f0)
  // =========================================================================

  function drawPushpin(ctx, cx, cy, color) {
    ctx.save();
    // Subtle pin shadow
    ctx.fillStyle = 'rgba(23, 25, 38, 0.18)';
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 3, 9, 0, TAU);
    ctx.fill();
    // Glossy pushpin cap
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 8.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Specular highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.arc(cx - 2.6, cy - 2.6, 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function renderAdvice(ctx, data, opt) {
    const { t, reduced, theme, index, mascot } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 明年小纸条`, false);

    const tips = data.tips.slice(0, 4);

    drawPillTag(ctx, '行动手账 · 给下一年的自己', 52, 126, {
      size: 17, weight: 650, height: 34, padX: 15,
      fill: '#fff0f6', color: '#d9387a', dotColor: '#ffd859'
    });
    drawText(ctx, '写给明年的小纸条', 52, 220, 50, '#171926', 800, 'left');
    fitText(ctx, '每一条都由今年真实习惯触发，挑最顺手的一张就能开始', 52, 260, 616, 19, 14, '#656c85', 500, 'left');

    // 4 pastel tilted pinned sticky-note strips (peach, sky, soft lavender, butter — ZERO dark/army/olive green!)
    const noteThemes = [
      { bg: '#fff1e6', border: '#f7cfb2', pin: '#f05e9a', badgeBg: '#ff8a5b', badgeTxt: '#ffffff', evBg: '#ffe0cc', evTxt: '#b54d1a', rot: -0.018 },
      { bg: '#eaf6ff', border: '#bedff8', pin: '#2338a8', badgeBg: '#2b95d6', badgeTxt: '#ffffff', evBg: '#d4eeff', evTxt: '#16659e', rot: 0.016 },
      { bg: '#f3eeff', border: '#d8cbfa', pin: '#6d5ce7', badgeBg: '#6d5ce7', badgeTxt: '#ffffff', evBg: '#e4dcff', evTxt: '#4d3ac2', rot: -0.014 },
      { bg: '#fff9dc', border: '#f0df9c', pin: '#f59e0b', badgeBg: '#e59a16', badgeTxt: '#ffffff', evBg: '#ffefc0', evTxt: '#9c620a', rot: 0.017 }
    ];

    const noteW = 602;
    const noteH = tips.length <= 3 ? 186 : 154;
    const noteGap = tips.length <= 3 ? 28 : 20;
    const startY = 294;

    tips.forEach((tip, i) => {
      const nt = noteThemes[i % noteThemes.length];
      const cx = W / 2;
      const cy = startY + i * (noteH + noteGap) + noteH / 2;

      // FIXED constant rotation across all frames so text baselines remain 100% static!
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(nt.rot);

      // Soft lifted paper shadow
      drawCard(ctx, -noteW / 2 + 4, -noteH / 2 + 6, noteW, noteH, 20, 'rgba(35, 42, 84, 0.08)', null);
      // Pastel sticky-note body
      drawCard(ctx, -noteW / 2, -noteH / 2, noteW, noteH, 20, nt.bg, nt.border, 1.6);

      // Subtle ruled margin accent bar on left
      drawCard(ctx, -noteW / 2 + 16, -noteH / 2 + 18, 6, noteH - 36, 3, nt.badgeBg, null);

      // Cute top pushpin
      drawPushpin(ctx, i % 2 === 0 ? -noteW / 2 + 296 : noteW / 2 - 296, -noteH / 2 + 4, nt.pin);

      // Header row: index pill + bold title + right evidence pill
      const topRowY = -noteH / 2 + 24;
      drawPillTag(ctx, `0${i + 1}`, -noteW / 2 + 34, topRowY, {
        size: 13, weight: 800, height: 28, padX: 10,
        fill: nt.badgeBg, color: nt.badgeTxt
      });

      const evPill = drawPillTag(ctx, tip.evidence, noteW / 2 - 22, topRowY, {
        align: 'right', size: 14, weight: 700, height: 28, padX: 12, maxWidth: 210,
        fill: nt.evBg, color: nt.evTxt
      });

      const titleMaxW = Math.max(180, evPill.x - (-noteW / 2 + 94) - 12);
      fitText(ctx, tip.title, -noteW / 2 + 92, topRowY + 21, titleMaxW, 23, 16, '#171926', 800, 'left');

      // Wrapped 2-3 line actionable body copy
      const bodyMaxLines = tips.length <= 3 ? 3 : 2;
      const bodyLines = wrapLines(ctx, tip.body, noteW - 68, 17, 520, bodyMaxLines);
      const bodyStartY = topRowY + 62;
      bodyLines.forEach((ln, li) => {
        drawText(ctx, ln, -noteW / 2 + 36, bodyStartY + li * 27, 17, '#3f445c', 520, 'left');
      });

      ctx.restore();
    });

    // Bottom Promise Card + Reading Mascot
    const botY = 1004;
    drawCard(ctx, 48, botY, 466, 164, 22, '#ffffff', '#e4ddd0', 1.5);
    drawPillTag(ctx, '明年小约定', 70, botY + 22, {
      size: 14, weight: 750, height: 28, padX: 12,
      fill: '#eef1ff', color: '#2338a8', dotColor: '#f05e9a'
    });
    const promLines = wrapLines(ctx, '不必一次全改，先挑最顺手的一张纸条贴在桌角试试看。', 422, 19, 680, 2);
    promLines.forEach((ln, idx) => drawText(ctx, ln, 70, botY + 84 + idx * 28, 19, '#171926', 680, 'left'));
    fitText(
      ctx,
      data.total > 0 ? `基于 ${data.year} 年 ${fmtInt(data.total)} 条真实记录整理` : '随时翻开手账，记录你的下一步',
      70, botY + 144, 422, 14, 12, '#656c85', 520, 'left'
    );

    drawMascotSafe(ctx, 'reading', 604, 1084, 170, { t, reduced, mascot, accent: '#f05e9a' });

    drawText(ctx, '行动建议均由本机实测习惯触发 · 仅供个人复盘参考', 52, 1222, 16, '#656c85', 520, 'left');
    drawText(ctx, pageTag('advice', '明年小纸条', index), W - 52, 1222, 16, '#656c85', 620, 'right');
  }

  // =========================================================================
  // Dispatch & Flexible Render Entrypoint
  // =========================================================================

  const HANDLERS = Object.freeze({
    cloud: renderCloud,
    radar: renderRadar,
    hours: renderHours,
    depth: renderDepth,
    phrase: renderPhrase,
    intent: renderIntent,
    tools: renderTools,
    models: renderModels,
    advice: renderAdvice
  });

  function isOptionsBag(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return (
      'report' in obj || 'theme' in obj || 'seconds' in obj || 'progress' in obj ||
      'elapsed' in obj || 't' in obj || 's' in obj || 'p' in obj ||
      'w' in obj || 'h' in obj || 'width' in obj || 'height' in obj ||
      'reduced' in obj || 'beat' in obj || 'index' in obj || 'badges' in obj || 'mascot' in obj
    );
  }

  function render(ctx, sceneName, view, arg4, arg5, arg6, arg7, arg8, arg9, arg10, arg11) {
    if (!ctx) return false;
    let scene = sceneName;
    let rawView = view;
    let opts = {};

    if (sceneName && typeof sceneName === 'object' && !Array.isArray(sceneName)) {
      // render(ctx, { scene, view, report, ... })
      opts = sceneName;
      scene = opts.scene || opts.name;
      rawView = opts.view || opts.report || view;
    } else if (typeof arg4 === 'number') {
      // render(ctx, name, view, seconds, progress, extra)
      opts = {
        ...(arg6 && typeof arg6 === 'object' ? arg6 : {}),
        seconds: arg4,
        progress: typeof arg5 === 'number' ? arg5 : 1
      };
    } else if (arguments.length >= 5) {
      // Positional 11-arg form: render(ctx, name, view, report, theme, w, h, s, p, beat, reduced)
      opts = {
        report: arg4,
        theme: arg5,
        w: arg6,
        h: arg7,
        s: arg8,
        p: arg9,
        beat: arg10,
        reduced: arg11
      };
    } else if (isOptionsBag(arg4)) {
      // Options bag form: render(ctx, sceneName, view, options)
      opts = arg4;
    } else if (arg4 && typeof arg4 === 'object') {
      // render(ctx, name, view, report)
      opts = { report: arg4 };
    }

    const key = canonicalScene(scene);
    if (!key) return false;

    const handler = HANDLERS[key];
    const reduced = Boolean(opts.reduced);
    const seconds = reduced ? 0 : Math.max(0, num(opts.seconds ?? opts.elapsed ?? opts.t ?? opts.s));
    const progress = clamp(num(opts.progress ?? opts.p ?? 1), 0, 1);
    const beat = reduced ? 0 : num(opts.beat);
    const index = Math.max(0, int(opts.index));
    const report = opts.report || rawView || {};
    const theme = opts.theme || globalThis.WrappedThemes?.find?.('toybox') || null;
    const data = extractData(rawView, report);

    const targetW = Math.max(1, num(opts.width ?? opts.w) || W);
    const targetH = Math.max(1, num(opts.height ?? opts.h) || H);

    ctx.save();
    try {
      if (targetW !== W || targetH !== H) {
        ctx.scale(targetW / W, targetH / H);
      }
      handler(ctx, data, {
        t: seconds,
        progress,
        beat,
        reduced,
        theme,
        index,
        badges: opts.badges || null,
        mascot: opts.mascot || null
      });
    } finally {
      ctx.restore();
    }
    return true;
  }

  globalThis.WrappedToyboxExtraScenes = Object.freeze({
    SCENES,
    isHandled,
    render
  });
})();
