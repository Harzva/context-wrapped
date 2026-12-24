// Read-only editorial scenes for the `toybox` ("漫游手账") yearbook theme.
// Pure Canvas2D vector rendering, zero network/storage access, balanced save/restore,
// static text baselines across frames, and zero fake global percentiles.
(() => {
  'use strict';

  const W = 720, H = 1280;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
  const WEEKDAYS = Object.freeze(['周一', '周二', '周三', '周四', '周五', '周六', '周日']);
  const FALLBACK_DISCLAIMER = '称号均基于本机记录实算，不含虚构全站排名';

  const SCENES = Object.freeze(['cover', 'projects', 'rhythm', 'peak', 'year', 'close']);
  const ALL_SCENES = Object.freeze([
    'cover', 'projects', 'rhythm', 'peak', 'year',
    'cloud', 'radar', 'hours', 'depth', 'phrase', 'intent', 'tools', 'models', 'advice',
    'close'
  ]);

  const ALIAS_TO_SCENE = Object.freeze({
    cover: 'cover',
    intro: 'cover',
    overview: 'cover',
    projects: 'projects',
    builds: 'projects',
    deliverables: 'projects',
    rhythm: 'rhythm',
    weekday: 'rhythm',
    week: 'rhythm',
    hours: 'rhythm',
    peak: 'peak',
    busiest: 'peak',
    spike: 'peak',
    record: 'peak',
    year: 'year',
    heatmap: 'year',
    calendar: 'year',
    days: 'year',
    close: 'close',
    end: 'close',
    finale: 'close',
    card: 'close',
    share: 'close'
  });

  // 5x7 blocky pixel-inspired bitmap font for iconic year display numerals (0-9).
  const PIXEL_DIGITS = Object.freeze({
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110']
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
  const fmt = n => numFmt.format(Math.max(0, num(n)));
  const fontStr = (size, weight = 500) => `${weight} ${size}px ${FONT}`;

  function extraModule() {
    const ext = globalThis.WrappedToyboxExtraScenes;
    return ext && typeof ext.render === 'function' ? ext : null;
  }

  function canonicalScene(name) {
    if (typeof name !== 'string') return null;
    const key = name.trim().toLowerCase();
    // When extended scenes are loaded, 'hours' belongs to the dedicated 24h day/night clock scene.
    if (key === 'hours' && extraModule()?.isHandled?.('hours')) return null;
    return Object.prototype.hasOwnProperty.call(ALIAS_TO_SCENE, key) ? ALIAS_TO_SCENE[key] : null;
  }

  function isHandled(name) {
    if (canonicalScene(name) !== null) return true;
    const ext = extraModule();
    return Boolean(ext && typeof ext.isHandled === 'function' && ext.isHandled(name));
  }

  function safeByline(raw, fallback = '我的年报') {
    if (typeof raw !== 'string') return fallback;
    const s = raw.trim();
    if (!s || s.length > 20) return fallback;
    if (/[~/\\]|(?:^|\s)(?:Users|Volumes)(?:\s|$)/i.test(s)) return fallback;
    return /^[\p{L}\p{N}_ .-]{1,20}$/u.test(s) ? s : fallback;
  }

  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }

  function monthStarts(year) {
    const starts = [];
    for (let m = 0; m <= 12; m++) {
      starts.push((Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000);
    }
    return starts;
  }

  function deriveProjectCount(report, view, badges) {
    if (badges && Number.isFinite(Number(badges.projectCount)) && Number(badges.projectCount) > 0) {
      return Math.max(0, int(badges.projectCount));
    }
    const pf = report?.portfolio || report?.insights?.portfolio || report?.archive?.portfolio || view?.portfolio;
    if (pf && Number(pf.totalProjects) > 0) return Math.max(0, int(pf.totalProjects));
    if (Array.isArray(pf?.projects) && pf.projects.length > 0) return pf.projects.length;
    const raw = report?.projects ?? view?.projects;
    if (typeof raw === 'number' && raw > 0) return Math.max(0, int(raw));
    if (Array.isArray(raw)) return raw.length;
    if (raw && typeof raw === 'object') {
      if (Number(raw.count) > 0) return Math.max(0, int(raw.count));
      if (Number(raw.total) > 0) return Math.max(0, int(raw.total));
      if (Number(raw.summary?.count) > 0) return Math.max(0, int(raw.summary.count));
      if (Array.isArray(raw.items)) return raw.items.length;
      if (Array.isArray(raw.list)) return raw.list.length;
    }
    return 0;
  }

  function fallbackWeekdays(daily, year, reportWeekdays) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    let hasDaily = false;
    if (Array.isArray(daily) && daily.length > 0) {
      for (let i = 0; i < daily.length; i++) {
        const v = Math.max(0, num(daily[i]));
        if (v > 0) {
          hasDaily = true;
          const d = new Date(Date.UTC(year, 0, i + 1)).getUTCDay();
          counts[(d + 6) % 7] += v;
        }
      }
    }
    if (!hasDaily && Array.isArray(reportWeekdays) && reportWeekdays.length === 7) {
      for (let i = 0; i < 7; i++) counts[i] = Math.max(0, num(reportWeekdays[i]));
    }
    const total = counts.reduce((s, v) => s + v, 0);
    let peakIndex = 0;
    for (let i = 1; i < 7; i++) {
      if (counts[i] > counts[peakIndex]) peakIndex = i;
    }
    const weekendCount = counts[5] + counts[6];
    return {
      counts,
      peakIndex,
      peakLabel: WEEKDAYS[peakIndex],
      peakCount: counts[peakIndex],
      weekendCount,
      weekendShare: total > 0 ? weekendCount / total : 0,
      total
    };
  }

  function evalBadgesSafe(report, norm) {
    const B = globalThis.WrappedBadges;
    if (B && typeof B.evaluate === 'function') {
      try {
        const res = B.evaluate(report || norm, norm);
        if (res && typeof res === 'object') {
          const weekdays = res.weekdays && Array.isArray(res.weekdays.counts) && res.weekdays.counts.length === 7
            ? res.weekdays
            : fallbackWeekdays(norm.daily, norm.year, report?.weekdays);
          return {
            ...res,
            weekdays,
            projectCount: deriveProjectCount(report, norm, res),
            heroBadge: res.heroBadge || { label: `活跃 ${fmt(norm.days)} 天`, detail: '', tone: 'cobalt' },
            seal: res.seal || { text: norm.streak >= 14 ? '连击王' : norm.total > 0 ? '常驻派' : '起步中', reason: '基于本机年度记录实算' },
            badges: Array.isArray(res.badges) && res.badges.length
              ? res.badges
              : [{ id: 'steady', label: '稳步积累', value: `${fmt(norm.days)} 天`, basis: `全年共活跃 ${fmt(norm.days)} 天`, tone: 'cobalt' }],
            disclaimer: typeof res.disclaimer === 'string' && res.disclaimer ? res.disclaimer : FALLBACK_DISCLAIMER
          };
        }
      } catch {
        // Fall through to deterministic local fallback.
      }
    }

    const weekdays = fallbackWeekdays(norm.daily, norm.year, report?.weekdays);
    const projectCount = deriveProjectCount(report, norm, null);
    const badges = [];
    if (norm.streak >= 14) {
      badges.push({ id: 'streak', label: '连击之王', value: `${fmt(norm.streak)} 天`, basis: `最长连续 ${fmt(norm.streak)} 天保持协作`, tone: 'coral' });
    } else if (norm.streak >= 5) {
      badges.push({ id: 'streak', label: '稳定推进', value: `${fmt(norm.streak)} 天`, basis: `最长连续 ${fmt(norm.streak)} 天活跃`, tone: 'amber' });
    }
    if (projectCount >= 10) {
      badges.push({ id: 'projects', label: '项目种植户', value: `${fmt(projectCount)} 个`, basis: `共推进 ${fmt(projectCount)} 个工程`, tone: 'mint' });
    } else if (projectCount >= 3) {
      badges.push({ id: 'projects', label: '多线开花', value: `${fmt(projectCount)} 个`, basis: `共推进 ${fmt(projectCount)} 个工程`, tone: 'mint' });
    }
    if (norm.longest >= 21) {
      badges.push({ id: 'deep', label: '长谈拍档', value: `${fmt(norm.longest)} 轮`, basis: `单场最长 ${fmt(norm.longest)} 轮`, tone: 'violet' });
    }
    if (norm.total > 0 && norm.night / norm.total >= 0.18) {
      const pct = Math.round((norm.night / norm.total) * 100);
      badges.push({ id: 'night', label: '深夜常客', value: `${pct}%`, basis: `23–05 点占 ${pct}%`, tone: 'cobalt' });
    }
    if (badges.length < 3) {
      badges.push({ id: 'steady', label: '稳步积累', value: `${fmt(norm.days)} 天`, basis: `本机实测活跃 ${fmt(norm.days)} 天`, tone: 'cobalt' });
    }
    const heroBadge = norm.streak >= 5
      ? { label: `连击 ${fmt(norm.streak)} 天`, detail: `全年活跃 ${fmt(norm.days)} 天`, tone: 'coral' }
      : norm.days > 0
        ? { label: `活跃 ${fmt(norm.days)} 天`, detail: `累计 ${fmt(norm.total)} 次输入`, tone: 'cobalt' }
        : { label: `累计 ${fmt(norm.total)} 次`, detail: '刚刚启程', tone: 'cobalt' };
    const seal = norm.streak >= 30 && norm.days >= 60
      ? { text: '独一档', reason: `全年活跃 ${fmt(norm.days)} 天，最长连击 ${fmt(norm.streak)} 天` }
      : norm.streak >= 14
        ? { text: '连击王', reason: `最长连续 ${fmt(norm.streak)} 天协作` }
        : projectCount >= 10
          ? { text: '种树王', reason: `累计推进 ${fmt(projectCount)} 个工程` }
          : norm.days >= 30
            ? { text: '常驻派', reason: `全年记录 ${fmt(norm.days)} 个活跃日` }
            : { text: '起步中', reason: '每一次提问都是新的起点' };

    return {
      weekdays,
      projectCount,
      heroBadge,
      seal,
      badges: badges.slice(0, 6),
      disclaimer: FALLBACK_DISCLAIMER
    };
  }

  function normalizeData(rawView, rawReport) {
    const src = rawView && typeof rawView === 'object' ? rawView : (rawReport || {});
    const rep = rawReport && typeof rawReport === 'object' ? rawReport : src;
    const year = int(src.year ?? rep.year) || 2026;
    const daysInYear = isLeapYear(year) ? 366 : 365;
    const rawDaily = Array.isArray(src.daily) ? src.daily : (Array.isArray(rep.daily) ? rep.daily : []);
    const daily = Array.from({ length: daysInYear }, (_, i) => Math.max(0, num(rawDaily[i])));
    const rawMonths = Array.isArray(src.months) ? src.months : (Array.isArray(rep.months) ? rep.months : []);
    const months = Array.from({ length: 12 }, (_, i) => Math.max(0, num(rawMonths[i])));
    const monthSum = months.reduce((s, v) => s + v, 0);
    if (monthSum === 0 && daily.some(v => v > 0)) {
      const starts = monthStarts(year);
      for (let m = 0; m < 12; m++) {
        let sum = 0;
        for (let d = starts[m]; d < starts[m + 1]; d++) sum += daily[d] || 0;
        months[m] = sum;
      }
    }
    const rawHours = Array.isArray(src.hours) ? src.hours : (Array.isArray(rep.hours) ? rep.hours : []);
    const hours = Array.from({ length: 24 }, (_, i) => Math.max(0, num(rawHours[i])));
    const dailyTotal = daily.reduce((s, v) => s + v, 0);
    const total = Math.max(0, int(src.total ?? rep.total)) || Math.round(dailyTotal) || Math.round(months.reduce((s, v) => s + v, 0));
    const activeFromDaily = daily.filter(v => v > 0).length;
    const days = Math.max(0, int(src.days ?? rep.days)) || activeFromDaily;
    const sessions = Math.max(0, int(src.sessions ?? rep.sessions));
    const streak = Math.max(0, int(src.streak ?? rep.streak));
    const longest = Math.max(0, int(src.longest ?? rep.longest));
    const night = Math.max(0, int(src.night ?? rep.insights?.night ?? (hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4])));

    let peakDay = src.peakDay != null ? int(src.peakDay) : (rep.insights?.peakDay != null ? int(rep.insights.peakDay) : -1);
    if (peakDay < 0 || peakDay >= daily.length || !daily[peakDay]) {
      let best = -1;
      for (let i = 0; i < daily.length; i++) {
        if (daily[i] > 0 && (best < 0 || daily[i] > daily[best])) best = i;
      }
      peakDay = best;
    }
    const peakCount = peakDay >= 0 ? daily[peakDay] : Math.max(0, int(src.peakCount));
    const maxMonth = Math.max(0, ...months);
    const peakMonthIdx = maxMonth > 0 ? months.indexOf(maxMonth) : 0;

    const rawTools = Array.isArray(src.tools) ? src.tools : (Array.isArray(rep.tools) ? rep.tools : []);
    const tools = rawTools
      .slice(0, 16)
      .map(row => ({
        name: typeof row?.name === 'string' ? row.name.trim().slice(0, 24) : '',
        count: Math.max(0, int(row?.count ?? row?.sessions))
      }))
      .filter(row => row.name && row.count > 0)
      .sort((a, b) => b.count - a.count);

    const pfRaw = src.portfolio || rep.portfolio || rep.insights?.portfolio || rep.archive?.portfolio || null;
    const portfolio = pfRaw && typeof pfRaw === 'object' ? {
      totalProjects: Math.max(0, int(pfRaw.totalProjects)),
      websites: Math.max(0, int(pfRaw.websites ?? pfRaw.deliverables?.websites)),
      software: Math.max(0, int(pfRaw.software ?? pfRaw.deliverables?.software)),
      agentTools: Math.max(0, int(pfRaw.agentTools ?? pfRaw.deliverables?.agentTools ?? pfRaw.deliverables?.tools))
    } : null;

    const byline = safeByline(
      src.byline ?? rep.byline ?? (rep.archive ? 'Harzva' : '我的年报'),
      rep.archive ? 'Harzva' : '我的年报'
    );

    const norm = {
      year, daysInYear, total, days, sessions, streak, longest, night,
      daily, months, hours, peakDay, peakCount, maxMonth, peakMonthIdx,
      tools, portfolio, byline
    };
    const badgeInfo = evalBadgesSafe(rep, norm);
    return { ...norm, badgeInfo, projectCount: badgeInfo.projectCount };
  }

  // ---- Pure Canvas2D drawing primitives (always balanced save/restore) ----

  function roundRectPath(ctx, x, y, w, h, radius) {
    let tl, tr, br, bl;
    if (Array.isArray(radius)) {
      [tl, tr, br, bl] = radius;
    } else {
      tl = tr = br = bl = Math.max(0, radius || 0);
    }
    const maxR = Math.min(w / 2, h / 2);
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

  function drawText(ctx, value, x, y, size, color, weight = 500, align = 'left', alpha = 1) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = fontStr(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(value ?? ''), x, y);
    ctx.restore();
  }

  function fitText(ctx, value, x, y, maxWidth, size, minSize = 14, color = '#171926', weight = 600, align = 'left') {
    const str = String(value ?? '');
    let chosen = size;
    ctx.save();
    while (chosen > minSize) {
      ctx.font = fontStr(chosen, weight);
      if (ctx.measureText(str).width <= maxWidth) break;
      chosen -= 1;
    }
    ctx.restore();
    drawText(ctx, str, x, y, chosen, color, weight, align);
    return chosen;
  }

  function measureW(ctx, value, size, weight = 600) {
    ctx.save();
    ctx.font = fontStr(size, weight);
    const w = ctx.measureText(String(value ?? '')).width;
    ctx.restore();
    return w;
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
      ctx.arc(left + padX + 4, y + h / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      tx += 15;
    }
    const textY = y + Math.round(h / 2 + size * 0.34);
    fitText(ctx, label, tx, textY, w - (tx - left) - padX + 4, size, Math.max(12, size - 5), opts.color || '#2338a8', weight, 'left');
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

  function paintCreamBackdrop(ctx, theme, w, h, t, idx, reduced) {
    const T = globalThis.WrappedThemes;
    const activeTheme = theme && theme.id === 'toybox' ? theme : T?.find?.('toybox');
    if (T && typeof T.paint === 'function' && activeTheme) {
      ctx.save();
      T.paint(ctx, activeTheme, w, h, reduced ? 0 : t, idx, 0);
      ctx.restore();
      return;
    }
    // Safe fallback cream dot-grid paper
    ctx.save();
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e0d8c8';
    for (let y = 24; y < h; y += 26) {
      for (let x = 24; x < w; x += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#2338a8';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    const m = 24, len = 14;
    ctx.beginPath();
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
    ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
    ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
    ctx.stroke();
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
    // Safe fallback cobalt starry night
    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#18267f');
    bg.addColorStop(0.55, '#2135a6');
    bg.addColorStop(1, '#2940c4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.78, 20, w * 0.5, h * 0.78, w * 0.72);
    glow.addColorStop(0, 'rgba(122, 166, 255, 0.24)');
    glow.addColorStop(1, 'rgba(24, 38, 127, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const starColors = ['#ffffff', '#ffd859', '#ffb8d4', '#a8f0ff'];
    for (let i = 0; i < 58; i++) {
      const sx = seeded(i * 3 + 11 + idx * 7) * w;
      const sy = seeded(i * 3 + 53 + idx * 13) * h * 0.72;
      const sr = 1.1 + seeded(i + 91) * 2.1;
      const tw = reduced ? 0.75 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.13)));
      ctx.globalAlpha = tw * 0.85;
      ctx.fillStyle = starColors[i % starColors.length];
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function paintIndigoBackdrop(ctx, w, h, t, idx, reduced) {
    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1a1659');
    bg.addColorStop(0.48, '#282282');
    bg.addColorStop(1, '#3a34a8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle moonlit aurora behind skyline
    const aura = ctx.createRadialGradient(w * 0.54, h * 0.58, 30, w * 0.54, h * 0.58, w * 0.65);
    aura.addColorStop(0, 'rgba(247, 59, 149, 0.20)');
    aura.addColorStop(0.45, 'rgba(109, 92, 231, 0.18)');
    aura.addColorStop(1, 'rgba(26, 22, 89, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Crisp pixel-style stars
    const colors = ['#ffffff', '#ffd859', '#ff9ce3', '#67e8ff'];
    for (let i = 0; i < 54; i++) {
      const sx = Math.round(seeded(i * 5 + 17 + idx) * w);
      const sy = Math.round(seeded(i * 5 + 89 + idx) * h * 0.58);
      const tw = reduced ? 0.8 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 0.87)));
      ctx.globalAlpha = tw * 0.9;
      ctx.fillStyle = colors[i % colors.length];
      if (i % 7 === 0) {
        ctx.fillRect(sx - 4, sy - 1, 9, 2);
        ctx.fillRect(sx - 1, sy - 4, 2, 9);
      } else {
        const s = i % 3 === 0 ? 4 : 2.5;
        ctx.fillRect(sx, sy, s, s);
      }
    }
    ctx.restore();
  }

  function drawMascotSafe(ctx, pose, cx, cy, size, options = {}) {
    const M = globalThis.WrappedToyboxMascot;
    if (M && typeof M.draw === 'function') {
      ctx.save();
      try {
        M.draw(ctx, pose, cx, cy, size, {
          t: options.reduced ? 0 : (options.t || 0),
          reduced: Boolean(options.reduced),
          accent: options.accent || '#ffd859',
          eyeMode: options.eyeMode || 'star',
          shadow: options.shadow !== false
        });
      } finally {
        ctx.restore();
      }
      return;
    }
    // Graceful minimal glossy fallback when toybox-mascot.js is absent in legacy test harnesses
    ctx.save();
    ctx.translate(cx, cy);
    const r = size * 0.34;
    const head = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    head.addColorStop(0, '#f8f4ff');
    head.addColorStop(1, '#c8bce3');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#242254';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.04, r * 0.68, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd859';
    ctx.beginPath();
    ctx.arc(-r * 0.25, 0, r * 0.11, 0, Math.PI * 2);
    ctx.arc(r * 0.25, 0, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTopBar(ctx, year, rightLabel, dark) {
    const ink = dark ? '#ffffff' : '#171926';
    const dotA = dark ? '#ffd859' : '#2338a8';
    const dotB = dark ? '#ff7aa2' : '#f05e9a';
    ctx.save();
    ctx.fillStyle = dotA;
    ctx.beginPath();
    ctx.arc(62, 68, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dotB;
    ctx.beginPath();
    ctx.arc(75, 68, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawText(ctx, 'Context Wrapped', 92, 75, 20, ink, 700, 'left', dark ? 0.92 : 1);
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

  // ---- SCENE 1: 封面总览 (cover) ----

  function renderCover(ctx, data, opt) {
    const { t, reduced, theme, index } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 年度手账`, false);

    const b = data.badgeInfo;
    const peakMonthLabel = data.maxMonth > 0 ? `${data.peakMonthIdx + 1}月` : '—';
    const peakWeekdayLabel = b.weekdays.total > 0 ? b.weekdays.peakLabel : '—';
    const topToolName = data.tools[0]?.name || '多工具';

    // Left hero block
    drawPillTag(ctx, b.heroBadge.label || `活跃 ${fmt(data.days)} 天`, 52, 126, {
      size: 18,
      weight: 700,
      height: 36,
      padX: 16,
      fill: '#e8ecff',
      color: '#2338a8',
      dotColor: '#f05e9a'
    });
    drawText(ctx, `我的 ${data.year}`, 52, 240, 62, '#171926', 800, 'left');
    fitText(ctx, `年度手账 · @${data.byline}`, 54, 282, 310, 21, 15, '#42475e', 520, 'left');

    // Right hero numeral block (huge bold tabular total right-aligned)
    drawText(ctx, '全年累计输入', W - 52, 156, 18, '#656c85', 550, 'right');
    fitText(ctx, fmt(data.total), W - 52, 244, 304, 80, 42, '#2338a8', 800, 'right');
    fitText(ctx, `${fmt(data.sessions)} 场对话 · ${fmt(data.days)} 活跃天`, W - 52, 282, 310, 19, 14, '#42475e', 520, 'right');

    // Monthly pastel-gradient bar chart card + mascot standing on peak bar
    const cardX = 48, cardY = 316, cardW = 624, cardH = 368;
    drawCard(ctx, cardX, cardY, cardW, cardH, 24, 'rgba(255,255,255,0.82)', '#e4ddd0', 1.5);
    const peakTagText = data.maxMonth > 0 ? `峰值 ${data.peakMonthIdx + 1}月 · ${fmt(data.maxMonth)}` : '等待记录第一笔';
    if (data.maxMonth > 0 && data.peakMonthIdx >= 7) {
      drawText(ctx, '月度活跃节拍', cardX + 24, cardY + 38, 18, '#42475e', 650, 'left');
      fitText(ctx, peakTagText, cardX + 150, cardY + 38, 250, 17, 13, '#e8528a', 700, 'left');
    } else {
      drawText(ctx, '月度活跃节拍', cardX + 24, cardY + 38, 18, '#42475e', 650, 'left');
      fitText(ctx, peakTagText, cardX + cardW - 24, cardY + 38, 260, 17, 13, '#e8528a', 700, 'right');
    }

    const chartLeft = cardX + 26;
    const chartW = cardW - 52;
    const baseY = cardY + 318;
    const maxBarH = 158;
    const slotW = chartW / 12;
    const barW = 30;
    const grow = reduced ? 1 : 0.22 + 0.78 * ease(t / 0.85);

    // Delicate dashed reference gridlines
    ctx.save();
    ctx.strokeStyle = '#ebe4d6';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const frac of [0.5, 1]) {
      const gy = baseY - maxBarH * frac;
      ctx.beginPath();
      ctx.moveTo(chartLeft, gy);
      ctx.lineTo(chartLeft + chartW, gy);
      ctx.stroke();
    }
    ctx.restore();

    const pastelPairs = [
      ['#ffd859', '#ffaa4c'],
      ['#ff9eb5', '#ff6b81'],
      ['#7ce0b8', '#44bdd2'],
      ['#a78bfa', '#6d5ce7'],
      ['#79c2ff', '#3b82f6'],
      ['#ffb870', '#ff7b7b']
    ];
    const peakIdx = data.maxMonth > 0 ? data.peakMonthIdx : 5;
    let peakTopY = baseY - 40;
    let peakCx = chartLeft + peakIdx * slotW + slotW / 2;

    for (let m = 0; m < 12; m++) {
      const val = data.months[m] || 0;
      const isPeak = data.maxMonth > 0 && m === peakIdx;
      const fullH = data.maxMonth > 0
        ? (val > 0 ? Math.max(14, (val / data.maxMonth) * maxBarH) : 8)
        : (m === peakIdx ? 42 : 12);
      const curH = val > 0 || isPeak ? Math.max(8, fullH * grow) : 8;
      const bx = chartLeft + m * slotW + (slotW - barW) / 2;
      const by = baseY - curH;

      if (isPeak || (data.maxMonth === 0 && m === peakIdx)) {
        peakCx = bx + barW / 2;
        peakTopY = baseY - fullH;
      }

      ctx.save();
      const grad = ctx.createLinearGradient(bx, by, bx, baseY);
      if (isPeak) {
        grad.addColorStop(0, '#f05e9a');
        grad.addColorStop(0.55, '#6d5ce7');
        grad.addColorStop(1, '#2338a8');
      } else if (val > 0) {
        const pair = pastelPairs[m % pastelPairs.length];
        grad.addColorStop(0, pair[0]);
        grad.addColorStop(1, pair[1]);
      } else {
        grad.addColorStop(0, '#eee7da');
        grad.addColorStop(1, '#e4ddd0');
      }
      roundRectPath(ctx, bx, by, barW, curH, [12, 12, 5, 5]);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // Static month labels below baseline
      drawText(ctx, String(m + 1), bx + barW / 2, baseY + 26, 15, isPeak ? '#2338a8' : '#656c85', isPeak ? 750 : 550, 'center');
    }

    // Mascot standing proudly atop peak month bar (boots flush on peak bar top, crisp air cushion below header)
    const mascotX = clamp(peakCx, cardX + 76, cardX + cardW - 76);
    const mascotY = clamp(peakTopY - 46, cardY + 114, baseY - 62);
    drawMascotSafe(ctx, 'pillar', mascotX, mascotY, 108, { t, reduced, eyeMode: 'star' });

    // 4-column stat row
    const statY = 702;
    drawCard(ctx, 48, statY, 624, 106, 20, 'rgba(255,255,255,0.88)', '#e4ddd0', 1.5);
    const stats4 = [
      { label: '活跃天数', value: `${fmt(data.days)} 天`, color: '#2338a8' },
      { label: '最忙月份', value: peakMonthLabel, color: '#e8528a' },
      { label: '最忙星期', value: peakWeekdayLabel, color: '#6d5ce7' },
      data.projectCount > 0
        ? { label: '活跃工程', value: `${fmt(data.projectCount)} 个`, color: '#2b95d6' }
        : { label: '主力工具', value: topToolName, color: '#2b95d6' }
    ];
    const colW = 624 / 4;
    stats4.forEach((item, i) => {
      const cx = 48 + i * colW;
      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = '#ebe4d6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, statY + 20);
        ctx.lineTo(cx, statY + 86);
        ctx.stroke();
        ctx.restore();
      }
      fitText(ctx, item.value, cx + colW / 2, statY + 52, colW - 18, 28, 16, item.color, 750, 'center');
      drawText(ctx, item.label, cx + colW / 2, statY + 84, 16, '#656c85', 520, 'center');
    });

    // Horizontal segmented tool proportion bar + clean legend
    const toolY = 826;
    drawCard(ctx, 48, toolY, 624, 134, 20, 'rgba(255,255,255,0.88)', '#e4ddd0', 1.5);
    drawText(ctx, '工具协作占比', 72, toolY + 36, 18, '#171926', 700, 'left');
    drawText(
      ctx,
      data.tools.length > 0 ? `共 ${data.tools.length} 款工具` : '暂无细分工具',
      648,
      toolY + 36,
      16,
      '#656c85',
      520,
      'right'
    );

    const segX = 72, segY = toolY + 54, segW = 576, segH = 24;
    const segPalette = ['#2338a8', '#f05e9a', '#ffaa4c', '#2b95d6', '#c56cf0'];
    const totalToolCount = data.tools.reduce((s, r) => s + r.count, 0);
    const segItems = [];
    if (totalToolCount > 0) {
      const top4 = data.tools.slice(0, 4);
      const rest = data.tools.slice(4).reduce((s, r) => s + r.count, 0);
      top4.forEach((r, idx) => segItems.push({ name: r.name, count: r.count, color: segPalette[idx] }));
      if (rest > 0) segItems.push({ name: '其他', count: rest, color: segPalette[4] });
    }

    ctx.save();
    roundRectPath(ctx, segX, segY, segW, segH, 12);
    ctx.clip();
    ctx.fillStyle = '#ece5d8';
    ctx.fillRect(segX, segY, segW, segH);
    if (segItems.length > 0) {
      let curX = segX;
      segItems.forEach((seg, idx) => {
        const w = idx === segItems.length - 1
          ? Math.max(0, segX + segW - curX)
          : Math.max(6, Math.round((seg.count / totalToolCount) * segW));
        ctx.fillStyle = seg.color;
        ctx.fillRect(curX, segY, w, segH);
        if (idx > 0) {
          ctx.fillStyle = '#faf7f0';
          ctx.fillRect(curX, segY, 2, segH);
        }
        curX += w;
      });
    }
    ctx.restore();

    // Legend row (proportionally measured so every label has crisp breathing room)
    if (segItems.length > 0) {
      const shown = segItems.slice(0, 4);
      const entries = shown.map(seg => {
        const pct = Math.max(1, Math.round((seg.count / totalToolCount) * 100));
        const label = `${seg.name} ${pct}%`;
        return { color: seg.color, label };
      });
      let legSize = 15;
      const gapX = 16;
      while (legSize > 12) {
        const need = entries.reduce((sum, e, idx) => sum + 14 + measureW(ctx, e.label, legSize, 580) + (idx ? gapX : 0), 0);
        if (need <= segW) break;
        legSize -= 1;
      }
      let lx = segX;
      entries.forEach(entry => {
        const wText = measureW(ctx, entry.label, legSize, 580);
        const maxItemW = Math.max(40, segX + segW - lx - 14);
        ctx.save();
        ctx.fillStyle = entry.color;
        ctx.beginPath();
        ctx.arc(lx + 5, toolY + 106, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        fitText(ctx, entry.label, lx + 14, toolY + 111, maxItemW, legSize, 11, '#42475e', 580, 'left');
        lx += 14 + Math.min(wText, maxItemW) + gapX;
      });
    } else {
      drawText(ctx, '按本机导入记录统计，当前未附带工具明细。', segX, toolY + 112, 16, '#656c85', 480, 'left');
    }

    // Bottom badge card + tilted coral-red square stamp seal
    const botY = 980;
    const primaryBadge = b.badges[0] || { label: '稳步积累', value: `${fmt(data.days)} 天`, basis: `全年活跃 ${fmt(data.days)} 天` };
    drawCard(ctx, 48, botY, 452, 180, 22, '#fff9ee', '#eed7a8', 1.5);
    drawText(ctx, '年度实算徽章', 72, botY + 34, 16, '#c46c14', 700, 'left');
    fitText(
      ctx,
      `${primaryBadge.label}${primaryBadge.value ? ' · ' + primaryBadge.value : ''}`,
      72,
      botY + 76,
      404,
      29,
      18,
      '#171926',
      800,
      'left'
    );
    fitText(ctx, primaryBadge.basis || b.seal.reason, 72, botY + 110, 404, 18, 13, '#42475e', 500, 'left');

    // Secondary badge mini pills inside badge card
    let pillX = 72;
    for (const extra of b.badges.slice(1, 3)) {
      if (pillX > 360) break;
      const box = drawPillTag(ctx, extra.label, pillX, botY + 128, {
        size: 14,
        weight: 650,
        height: 30,
        padX: 12,
        maxWidth: 180,
        fill: '#ffffff',
        stroke: '#e8d9b8',
        color: '#242942'
      });
      pillX += box.w + 10;
    }

    // Crisp tilted coral-red square stamp seal (FIXED rotation across all frames!)
    const sealCx = 594, sealCy = botY + 90;
    ctx.save();
    ctx.translate(sealCx, sealCy);
    ctx.rotate(-0.15);
    roundRectPath(ctx, -64, -64, 128, 128, 14);
    ctx.fillStyle = 'rgba(226, 74, 74, 0.08)';
    ctx.fill();
    ctx.strokeStyle = '#dc4444';
    ctx.lineWidth = 4;
    ctx.stroke();
    roundRectPath(ctx, -55, -55, 110, 110, 10);
    ctx.strokeStyle = 'rgba(220, 68, 68, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Seal text with matching constant rotation
    ctx.save();
    ctx.translate(sealCx, sealCy);
    ctx.rotate(-0.15);
    drawText(ctx, '本机实算', 0, -28, 13, '#c83434', 700, 'center');
    fitText(ctx, b.seal.text || '常驻派', 0, 14, 96, 33, 20, '#d63636', 800, 'center');
    drawText(ctx, String(data.year), 0, 42, 14, '#c83434', 700, 'center');
    ctx.restore();

    // Honest footer
    drawText(ctx, '称号基于本机实算 · 不含虚构排行', 52, 1220, 16, '#656c85', 520, 'left');
    drawText(ctx, '01 / 封面总览', W - 52, 1220, 16, '#656c85', 620, 'right');
  }

  // ---- SCENE 2: 花海山坡 · 工程版图 (projects) ----

  function drawGeometricFlower(ctx, x, y, scale, kind, petalColor, centerColor, sway) {
    ctx.save();
    ctx.translate(x, y);
    const stemH = 38 * scale;
    // Delicate pale spring-mint stem (high lightness, zero dark green)
    ctx.strokeStyle = 'rgba(225, 255, 240, 0.78)';
    ctx.lineWidth = Math.max(1.8, 2.6 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, stemH);
    ctx.quadraticCurveTo(sway * 0.5, stemH * 0.45, sway, 0);
    ctx.stroke();

    // Tiny bright mint leaf
    ctx.fillStyle = '#9bf2cf';
    ctx.beginPath();
    ctx.ellipse(sway * 0.45 + 6 * scale, stemH * 0.56, 6 * scale, 3 * scale, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(sway, 0);
    const r = 13.5 * scale;
    ctx.fillStyle = petalColor;
    if (kind === 0) {
      // 5-petal geometric daisy
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.56, r * 0.38, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 1) {
      // 4-petal plump tulip/clover bloom
      for (let p = 0; p < 4; p++) {
        const a = (p * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.54, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 6-petal crisp star-blossom
      for (let p = 0; p < 6; p++) {
        const a = (p * Math.PI) / 3;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.52, r * 0.30, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = centerColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPinkBlossomBranch(ctx) {
    ctx.save();
    // Rosy plum-taupe branch tucked bottom-left (zero dark green!)
    ctx.strokeStyle = '#8b5e7a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 1212);
    ctx.quadraticCurveTo(64, 1140, 178, 1082);
    ctx.stroke();

    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(58, 1152);
    ctx.quadraticCurveTo(108, 1158, 152, 1188);
    ctx.stroke();

    const blooms = [
      { x: 42, y: 1148, r: 19 },
      { x: 96, y: 1118, r: 22 },
      { x: 152, y: 1094, r: 17 },
      { x: 184, y: 1080, r: 14 },
      { x: 128, y: 1172, r: 16 }
    ];
    for (const bl of blooms) {
      ctx.save();
      ctx.translate(bl.x, bl.y);
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - 0.3;
        ctx.fillStyle = p % 2 === 0 ? '#ffd1e3' : '#ff9ec4';
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * bl.r * 0.62, Math.sin(a) * bl.r * 0.62, bl.r * 0.56, bl.r * 0.42, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff5fa';
      ctx.beginPath();
      ctx.arc(0, 0, bl.r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.arc(0, 0, bl.r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderProjects(ctx, data, opt) {
    const { t, reduced, index } = opt;
    paintCobaltBackdrop(ctx, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 工程版图`, true);

    const hasProjects = data.projectCount > 0;
    const countValue = hasProjects ? data.projectCount : (data.sessions > 0 ? data.sessions : 0);
    const unitNoun = hasProjects ? '个工程' : '场对话';
    const headline = hasProjects
      ? `${fmt(data.projectCount)} 个活跃工程`
      : (data.sessions > 0 ? `${fmt(data.sessions)} 场对话` : '待播下的花种');

    // Compute clean deterministic legend unit so flower count sits nicely in 18..52 (or 14 buds if 0)
    let unit = 1;
    let flowerCount = 16;
    if (countValue > 0) {
      const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500];
      unit = steps.find(u => Math.ceil(countValue / u) <= 46) || Math.ceil(countValue / 40);
      flowerCount = clamp(Math.ceil(countValue / unit), 14, 48);
    }

    drawPillTag(ctx, '花海山坡 · 年度足迹', 52, 128, {
      size: 17,
      weight: 650,
      height: 36,
      padX: 16,
      fill: 'rgba(255,255,255,0.14)',
      color: '#a8f0ff',
      dotColor: '#7ce0b8'
    });
    fitText(ctx, headline, 52, 248, 616, 68, 38, '#ffffff', 800, 'left');
    const legendText = countValue > 0
      ? `花海图例：一朵小花 = ${fmt(unit)} ${unitNoun}`
      : '每一次立项与对话，都会在这里开出一朵花';
    fitText(ctx, legendText, 54, 298, 612, 23, 16, '#d6e4ff', 520, 'left');

    // Optional deliverable chips when portfolio has concrete deliverable counts
    const pf = data.portfolio;
    if (pf && (pf.websites > 0 || pf.software > 0 || pf.agentTools > 0)) {
      const chips = [
        pf.websites > 0 ? `站点 ${fmt(pf.websites)}` : '',
        pf.software > 0 ? `软件 ${fmt(pf.software)}` : '',
        pf.agentTools > 0 ? `工具 ${fmt(pf.agentTools)}` : ''
      ].filter(Boolean);
      let cx = 52;
      for (const chip of chips) {
        const box = drawPillTag(ctx, chip, cx, 326, {
          size: 16,
          weight: 620,
          height: 34,
          padX: 14,
          fill: 'rgba(255,255,255,0.13)',
          color: '#ffffff'
        });
        cx += box.w + 10;
      }
    }

    // Back spring mint-aqua hill (STRICTLY bright fresh mint-aqua, ZERO dark/army/olive green!)
    ctx.save();
    const backHill = ctx.createLinearGradient(0, 620, 0, 1180);
    backHill.addColorStop(0, '#58c79b');
    backHill.addColorStop(1, '#3eb092');
    ctx.fillStyle = backHill;
    ctx.beginPath();
    ctx.moveTo(0, 694);
    ctx.quadraticCurveTo(210, 616, 456, 682);
    ctx.quadraticCurveTo(610, 718, W, 650);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Front sweeping fresh spring mint-aqua meadow hill
    ctx.save();
    const frontHill = ctx.createLinearGradient(0, 670, 0, H);
    frontHill.addColorStop(0, '#7ce0b8');
    frontHill.addColorStop(0.48, '#58c79b');
    frontHill.addColorStop(1, '#3eb092');
    ctx.fillStyle = frontHill;
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.bezierCurveTo(185, 674, 415, 782, W, 716);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Soft sunlit highlight rim along hill crest
    ctx.strokeStyle = 'rgba(255, 252, 224, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.bezierCurveTo(185, 674, 415, 782, W, 716);
    ctx.stroke();
    ctx.restore();

    // Mascot watering flowers perched on left-center hill crest (pours water rightward across meadow!)
    const mascotCx = 198, mascotCy = 618;
    drawMascotSafe(ctx, 'watering', mascotCx, mascotCy, 204, { t, reduced, eyeMode: 'happy' });

    // Subtle mist sparkles landing on meadow flowers rightward of watering stream
    ctx.save();
    for (let d = 0; d < 8; d++) {
      const phase = reduced ? (d + 0.3) / 8 : ((t * 1.05 + d / 8) % 1);
      const dx = 312 + phase * 110 + Math.sin(d * 2.3) * 14;
      const dy = 700 + phase * 82 + Math.cos(d * 1.9) * 8;
      const dr = 2.4 + (1 - phase) * 2.4;
      ctx.globalAlpha = (1 - phase * 0.6) * 0.82;
      ctx.fillStyle = d % 2 === 0 ? '#a8f4ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Deterministic field of colorful geometric flowers in 4 perspective rows
    const petalColors = ['#ff7aa2', '#ffd859', '#ffffff', '#ff9f68', '#b59cff', '#75dcff'];
    const centerColors = ['#ffd859', '#ff6b81', '#ffaa4c', '#2338a8', '#ffffff', '#ff7aa2'];
    const rows = [
      { y: 780, scale: 0.72, xMin: 56, xMax: 668 },
      { y: 868, scale: 0.90, xMin: 52, xMax: 672 },
      { y: 970, scale: 1.08, xMin: 68, xMax: 668 },
      { y: 1084, scale: 1.24, xMin: 194, xMax: 656 }
    ];
    let placed = 0;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const remaining = flowerCount - placed;
      const inRow = r === rows.length - 1
        ? Math.max(4, remaining)
        : Math.max(4, Math.round(flowerCount * [0.27, 0.28, 0.26, 0.19][r]));
      for (let j = 0; j < inRow && placed < flowerCount; j++) {
        const frac = inRow === 1 ? 0.5 : j / (inRow - 1);
        const jitterX = (seeded(placed * 7 + 13) - 0.5) * 28;
        const jitterY = (seeded(placed * 7 + 41) - 0.5) * 32;
        const fx = clamp(row.xMin + frac * (row.xMax - row.xMin) + jitterX, row.xMin, row.xMax);
        const fy = row.y + jitterY;
        const sway = reduced ? 0 : Math.sin(t * 1.8 + placed * 0.7) * 3.2 * row.scale;
        drawGeometricFlower(
          ctx,
          fx,
          fy,
          row.scale * (0.9 + seeded(placed + 3) * 0.22),
          placed % 3,
          petalColors[placed % petalColors.length],
          centerColors[(placed + 2) % centerColors.length],
          sway
        );
        placed += 1;
      }
    }

    // Delicate pink blossom branch tucked bottom-left
    drawPinkBlossomBranch(ctx);

    // High-contrast frosted indigo footer pill over bright meadow
    drawCard(ctx, 48, 1188, 624, 52, 26, 'rgba(24, 38, 127, 0.76)', 'rgba(255,255,255,0.22)', 1);
    fitText(
      ctx,
      hasProjects ? `共记录 ${fmt(data.projectCount)} 个工程 · 本机实算` : `共记录 ${fmt(data.sessions)} 场对话 · 本机实算`,
      74,
      1220,
      410,
      16,
      13,
      '#ffffff',
      580,
      'left'
    );
    drawText(ctx, '02 / 工程版图', W - 74, 1220, 16, '#ffd859', 680, 'right');
  }

  // ---- SCENE 3: 毛绒圆顶 · 星期节奏 (rhythm) ----

  function renderRhythm(ctx, data, opt) {
    const { t, reduced, index } = opt;
    paintCobaltBackdrop(ctx, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 星期节奏`, true);

    const wd = data.badgeInfo.weekdays;
    const peakIdx = wd.peakIndex || 0;
    const peakLabel = wd.total > 0 ? wd.peakLabel : '周一';
    const peakCount = wd.peakCount || 0;
    const maxVal = Math.max(1, ...wd.counts);
    const weekendPct = wd.total > 0 ? Math.round(wd.weekendShare * 100) : 0;

    drawPillTag(ctx, '每周节拍 · 毛绒圆顶', 52, 128, {
      size: 17,
      weight: 650,
      height: 36,
      padX: 16,
      fill: 'rgba(255,255,255,0.14)',
      color: '#ffd859',
      dotColor: '#ff7aa2'
    });
    drawText(ctx, wd.total > 0 ? peakLabel : '等待点亮', 52, 246, 74, '#ffffff', 800, 'left');
    fitText(
      ctx,
      wd.total > 0
        ? `一周里最活跃的是 ${peakLabel}，累计 ${fmt(peakCount)} 次输入`
        : '暂未记录按星期的活跃分布',
      54,
      296,
      612,
      24,
      16,
      '#dbe6ff',
      520,
      'left'
    );
    fitText(
      ctx,
      wd.total > 0 ? `周末（周六、周日）占全周 ${weekendPct}% · 周一至周日实算` : '开始协作后将自动绘制每周节拍',
      54,
      334,
      612,
      18,
      14,
      '#a9c4ff',
      500,
      'left'
    );

    // 7 tall plush/felt-textured rounded-top vertical bars (ZERO dark/army/olive green!)
    const plushColors = [
      { top: '#ff968f', bot: '#f25c6e', hi: '#ffd1cc' }, // Mon coral
      { top: '#ffe478', bot: '#f5b72f', hi: '#fff6c2' }, // Tue sunshine
      { top: '#78e6c8', bot: '#3cb99e', hi: '#c2faea' }, // Wed bright mint-teal
      { top: '#c3a6ff', bot: '#8565f2', hi: '#e6d9ff' }, // Thu lavender
      { top: '#7dd3ff', bot: '#3995f0', hi: '#c7ecff' }, // Fri sky blue
      { top: '#ff8cc2', bot: '#e84d95', hi: '#ffd1e8' }, // Sat hot pink
      { top: '#ffc294', bot: '#f28752', hi: '#ffe3cc' }  // Sun soft peach
    ];

    const barW = 68, gap = 20, x0 = 62;
    const baseY = 1094;
    const maxBarH = 420;
    const grow = reduced ? 1 : 0.24 + 0.76 * ease(t / 0.9);

    let peakBarCx = x0 + peakIdx * (barW + gap) + barW / 2;
    let peakFullTopY = baseY - maxBarH;

    for (let i = 0; i < 7; i++) {
      const val = wd.counts[i] || 0;
      const isPeak = wd.total > 0 && i === peakIdx;
      const fullH = wd.total > 0
        ? Math.max(84, (val / maxVal) * maxBarH)
        : 120 + (i % 3) * 36;
      const curH = Math.max(68, fullH * grow);
      const bx = x0 + i * (barW + gap);
      const by = baseY - curH;
      const pal = plushColors[i];

      if (isPeak || (wd.total === 0 && i === 5)) {
        peakBarCx = bx + barW / 2;
        peakFullTopY = baseY - fullH;
      }

      ctx.save();
      // Peak halo glow
      if (isPeak) {
        roundRectPath(ctx, bx - 4, by - 4, barW + 8, curH + 8, [38, 38, 20, 20]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Rounded arch dome top plush body
      const grad = ctx.createLinearGradient(bx, by, bx + barW, baseY);
      grad.addColorStop(0, pal.top);
      grad.addColorStop(1, pal.bot);
      roundRectPath(ctx, bx, by, barW, curH, [34, 34, 16, 16]);
      ctx.fillStyle = grad;
      ctx.fill();

      // Clip to bar for inner plush dome highlight + soft felt stipple fuzz dots
      ctx.clip();
      ctx.strokeStyle = pal.hi;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(bx + barW / 2, by + 34, 24, Math.PI * 1.12, Math.PI * 1.65);
      ctx.stroke();

      // Subtle tactile felt stipple fuzz dots
      const dots = Math.min(48, Math.max(14, Math.round(curH / 9)));
      for (let d = 0; d < dots; d++) {
        const dx = bx + 6 + seeded(i * 97 + d * 13) * (barW - 12);
        const dy = by + 12 + seeded(i * 97 + d * 29 + 5) * (curH - 22);
        ctx.fillStyle = d % 3 === 0 ? 'rgba(255,255,255,0.26)' : 'rgba(28,22,74,0.10)';
        ctx.beginPath();
        ctx.arc(dx, dy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Weekday pill cap below baseline (static!)
      drawCard(
        ctx,
        bx + 2,
        baseY + 16,
        barW - 4,
        32,
        16,
        isPeak ? '#ffd859' : 'rgba(255,255,255,0.16)',
        isPeak ? '#fff2b2' : null,
        1.5
      );
      drawText(ctx, WEEKDAYS[i], bx + barW / 2, baseY + 38, 16, isPeak ? '#171926' : '#ffffff', isPeak ? 750 : 600, 'center');
      fitText(ctx, fmt(val), bx + barW / 2, baseY + 72, barW + 8, 15, 11, isPeak ? '#ffd859' : 'rgba(255,255,255,0.82)', isPeak ? 700 : 520, 'center');
    }

    // Mascot holding fluffy cloud floating right atop tallest weekday bar
    const mascotX = clamp(peakBarCx, 134, W - 134);
    const mascotY = clamp(peakFullTopY - 62, 540, 640);
    drawMascotSafe(ctx, 'cloud', mascotX, mascotY, 148, { t, reduced, eyeMode: 'happy' });

    // Static crisp count tag pill pointing cleanly to peak mascot/bar (zero overlap with mascot!)
    const tagText = wd.total > 0 ? `${peakLabel} · ${fmt(peakCount)}` : '待点亮峰值';
    const tagLeftSide = mascotX > W * 0.5;
    const pillAnchorX = tagLeftSide ? Math.max(52, mascotX - 240) : Math.min(W - 52, mascotX + 240);
    const pillBox = drawPillTag(ctx, tagText, pillAnchorX, 386, {
      align: tagLeftSide ? 'left' : 'right',
      size: 20,
      weight: 750,
      height: 42,
      padX: 18,
      fill: '#ffffff',
      color: '#18267f',
      dotColor: '#ff6fa8'
    });
    // Crisp dotted pointer from count pill toward peak bar top
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    const startX = tagLeftSide ? pillBox.x + pillBox.w : pillBox.x;
    const startY = pillBox.y + pillBox.h / 2;
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo((startX + mascotX) / 2, startY, mascotX, mascotY - 62);
    ctx.stroke();
    ctx.restore();

    drawText(ctx, '按本机自然日（周一至周日）实算', 52, 1226, 16, 'rgba(255,255,255,0.72)', 500, 'left');
    drawText(ctx, '03 / 星期节奏', W - 52, 1226, 16, 'rgba(255,255,255,0.82)', 620, 'right');
  }

  // ---- SCENE 4: 像素高楼 · 火力全开的一天 (peak) ----

  function renderPeak(ctx, data, opt) {
    const { t, reduced, index } = opt;
    paintIndigoBackdrop(ctx, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 峰值纪录`, true);

    const wd = data.badgeInfo.weekdays;
    const avgPerDay = data.days > 0 ? data.total / data.days : 0;
    const ratioNum = avgPerDay > 0 && data.peakCount > 0 ? data.peakCount / avgPerDay : 0;

    let peakDateStr = '暂无单日峰值';
    let peakTowerIdx = wd.peakIndex || 0;
    if (data.peakDay >= 0 && data.peakCount > 0) {
      const dt = new Date(Date.UTC(data.year, 0, data.peakDay + 1));
      const m = dt.getUTCMonth() + 1;
      const d = dt.getUTCDate();
      peakTowerIdx = (dt.getUTCDay() + 6) % 7;
      peakDateStr = `${m}月${d}日（${WEEKDAYS[peakTowerIdx]}）`;
    }

    drawPillTag(ctx, '火力全开的一天', 52, 128, {
      size: 18,
      weight: 700,
      height: 36,
      padX: 16,
      fill: 'rgba(247, 59, 149, 0.26)',
      color: '#ffd0ea',
      dotColor: '#ffd859'
    });
    fitText(ctx, `${fmt(data.peakCount)} 次`, 52, 250, 616, 84, 44, '#ffffff', 800, 'left');
    const ratioLine = data.peakCount > 0 && ratioNum > 0
      ? `${peakDateStr} · 日均的 ${ratioNum.toFixed(1)} 倍`
      : peakDateStr;
    fitText(ctx, ratioLine, 54, 304, 612, 25, 16, '#ffd859', 680, 'left');
    fitText(
      ctx,
      data.days > 0 ? `活跃日均 ${fmt(avgPerDay)} 次 / 天 · 全年最高冲刺日` : '等待记录你的高能冲刺日',
      54,
      344,
      612,
      19,
      14,
      '#c9d0ff',
      500,
      'left'
    );

    // 7 pop-art geometric pixel-window skyscrapers representing Mon–Sun
    const towerW = 74, gap = 15, x0 = 56;
    const groundY = 1110;
    const maxTowerH = 436;
    const maxWd = Math.max(1, ...wd.counts);
    const grow = reduced ? 1 : 0.25 + 0.75 * ease(t / 0.9);

    const towerThemes = [
      { body: '#4a6bff', roof: '#85a3ff', win: '#fff3a8', style: 'step' },
      { body: '#ff7b89', roof: '#ffb8c0', win: '#ffffff', style: 'slant' },
      { body: '#3ac8d6', roof: '#9bf0f8', win: '#fff4b8', style: 'spire' },
      { body: '#b07cff', roof: '#d8c2ff', win: '#ffd859', style: 'flat' },
      { body: '#ff9f43', roof: '#ffd19c', win: '#ffffff', style: 'tier' },
      { body: '#f73b95', roof: '#ffd859', win: '#4be3ff', style: 'crown' },
      { body: '#6b7cff', roof: '#b5c0ff', win: '#ffe58f', style: 'dome' }
    ];

    let peakCx = x0 + peakTowerIdx * (towerW + gap) + towerW / 2;
    let peakTopY = groundY - maxTowerH;

    for (let i = 0; i < 7; i++) {
      const val = wd.counts[i] || 0;
      const isPeak = i === peakTowerIdx;
      const fullH = isPeak
        ? maxTowerH
        : (wd.total > 0 ? Math.max(122, Math.min(maxTowerH - 96, (val / maxWd) * (maxTowerH - 76))) : 150 + (i % 3) * 44);
      const curH = Math.max(90, fullH * grow);
      const tx = x0 + i * (towerW + gap);
      const ty = groundY - curH;
      const pal = towerThemes[i];

      if (isPeak) {
        peakCx = tx + towerW / 2;
        peakTopY = groundY - fullH;
      }

      ctx.save();
      if (isPeak) {
        // Bold pop-art magenta / gold / cyan checkerboard pixel skyscraper!
        const cell = 14.8;
        const cols = 5;
        const rows = Math.max(6, Math.floor(curH / cell));
        const actualH = rows * cell;
        const topY = groundY - actualH;
        const checkerPalette = ['#f73b95', '#ffd859', '#4be3ff', '#2b247c', '#ff7aa2'];

        // Stepped parapet rooftop
        ctx.fillStyle = '#ffd859';
        ctx.fillRect(tx + 10, topY - 14, towerW - 20, 14);
        ctx.fillStyle = '#4be3ff';
        ctx.fillRect(tx + 20, topY - 22, towerW - 40, 8);

        // Tower base
        ctx.fillStyle = '#241c6b';
        ctx.fillRect(tx, topY, towerW, actualH);

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const pick = (r * 3 + c * 2 + (r % 2)) % checkerPalette.length;
            const lit = (r + c) % 2 === 0 || seeded(r * 11 + c * 7) > 0.38;
            ctx.fillStyle = lit ? checkerPalette[pick] : '#2b247c';
            ctx.fillRect(tx + c * cell + 1.4, topY + r * cell + 1.4, cell - 2.8, cell - 2.8);
          }
        }
        // Crisp bright outline on peak skyscraper
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx, topY, towerW, actualH);
      } else {
        // Geometric pop-art skyline silhouette
        ctx.fillStyle = pal.roof;
        if (pal.style === 'step') {
          ctx.fillRect(tx + 14, ty - 14, towerW - 28, 14);
        } else if (pal.style === 'slant') {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + towerW, ty - 18);
          ctx.lineTo(tx + towerW, ty);
          ctx.closePath();
          ctx.fill();
        } else if (pal.style === 'spire') {
          ctx.fillRect(tx + 12, ty - 12, 14, 12);
          ctx.fillRect(tx + towerW - 26, ty - 12, 14, 12);
        } else if (pal.style === 'tier') {
          ctx.fillRect(tx + 8, ty - 10, towerW - 16, 10);
          ctx.fillRect(tx + 22, ty - 20, towerW - 44, 10);
        } else if (pal.style === 'dome') {
          ctx.beginPath();
          ctx.arc(tx + towerW / 2, ty, towerW * 0.34, Math.PI, 0);
          ctx.fill();
        }

        ctx.fillStyle = pal.body;
        ctx.fillRect(tx, ty, towerW, curH);

        // Pixel window grid
        const winCols = 4;
        const padX = 9, gapW = 5;
        const winW = (towerW - padX * 2 - gapW * (winCols - 1)) / winCols;
        const winH = 11, rowStep = 18;
        const winRows = Math.max(2, Math.floor((curH - 20) / rowStep));
        for (let r = 0; r < winRows; r++) {
          for (let c = 0; c < winCols; c++) {
            const on = seeded(i * 131 + r * 17 + c * 5) > 0.34;
            ctx.fillStyle = on ? pal.win : 'rgba(20, 18, 66, 0.44)';
            ctx.globalAlpha = on ? 0.92 : 0.72;
            ctx.fillRect(tx + padX + c * (winW + gapW), ty + 14 + r * rowStep, winW, winH);
          }
        }
      }
      ctx.restore();

      // Static Mon–Sun tower legend below ground line
      drawText(ctx, WEEKDAYS[i], tx + towerW / 2, groundY + 34, 17, isPeak ? '#ffd859' : '#d6dcff', isPeak ? 800 : 600, 'center');
      fitText(ctx, fmt(val), tx + towerW / 2, groundY + 60, towerW + 10, 15, 11, isPeak ? '#ffffff' : '#a8b2e6', isPeak ? 700 : 520, 'center');
    }

    // Glowing city baseline horizon strip
    ctx.save();
    const baseGrad = ctx.createLinearGradient(48, groundY, W - 48, groundY);
    baseGrad.addColorStop(0, '#4be3ff');
    baseGrad.addColorStop(0.5, '#f73b95');
    baseGrad.addColorStop(1, '#ffd859');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(48, groundY, W - 96, 4);
    ctx.restore();

    // Mascot perched right on top of the peak tower parapet with starry eyes!
    const mascotX = clamp(peakCx, 128, W - 128);
    const mascotY = clamp(peakTopY - 72, 546, 624);
    drawSparkle4(ctx, mascotX - 78, mascotY - 38, 12, '#ffd859', 0.9);
    drawSparkle4(ctx, mascotX + 78, mascotY - 26, 9, '#4be3ff', 0.85);
    drawMascotSafe(ctx, 'rooftop', mascotX, mascotY, 144, { t, reduced, eyeMode: 'star' });

    drawText(ctx, '单日峰值与分星期汇总均来自本机实算', 52, 1226, 16, 'rgba(255,255,255,0.72)', 500, 'left');
    drawText(ctx, '04 / 火力全开', W - 52, 1226, 16, '#ff9ce3', 650, 'right');
  }

  // ---- SCENE 5: 暖色圆角 · 12 个月热力图 (year) ----

  function heatColor(value, maxVal) {
    if (!(value > 0) || !(maxVal > 0)) return '#efe9de';
    const ratio = value / maxVal;
    if (ratio <= 0.2) return '#ffd859';
    if (ratio <= 0.4) return '#ffaa4c';
    if (ratio <= 0.62) return '#ff6b81';
    if (ratio <= 0.82) return '#c56cf0';
    return '#2338a8';
  }

  function renderYear(ctx, data, opt) {
    const { t, reduced, theme, index } = opt;
    paintCreamBackdrop(ctx, theme, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, `${data.year} · 年度热力`, false);

    const avgPerDay = data.days > 0 ? data.total / data.days : 0;

    // Header summary
    fitText(ctx, `${fmt(data.total)} 次输入`, 52, 184, 410, 56, 34, '#171926', 800, 'left');
    fitText(
      ctx,
      `${data.year} 年共活跃 ${fmt(data.days)} 天 · 活跃日均 ${fmt(avgPerDay)} 次`,
      54,
      224,
      612,
      21,
      15,
      '#42475e',
      540,
      'left'
    );

    // Compact warm color ramp legend top-right
    const ramp = ['#efe9de', '#ffd859', '#ffaa4c', '#ff6b81', '#c56cf0', '#2338a8'];
    drawText(ctx, '少', 514, 178, 14, '#656c85', 550, 'right');
    for (let i = 0; i < ramp.length; i++) {
      drawCard(ctx, 522 + i * 19, 164, 14, 14, 4, ramp[i], i === 0 ? '#ded6c8' : null, 1);
    }
    drawText(ctx, '多', 644, 178, 14, '#656c85', 550, 'left');

    // Crisp 3x4 grid of 12 mini rounded-square calendar heatmaps (1月..12月)
    const gridX = 48, gridY = 250;
    const cardW = 196, cardH = 164, colGap = 18, rowGap = 13;
    const starts = monthStarts(data.year);
    const maxDayVal = Math.max(1, ...data.daily);
    const cell = 17, cellGap = 4;

    let peakAnchor = null;

    for (let m = 0; m < 12; m++) {
      const col = m % 3;
      const row = Math.floor(m / 3);
      const cx = gridX + col * (cardW + colGap);
      const cy = gridY + row * (cardH + rowGap);
      const isPeakMonth = data.maxMonth > 0 && m === data.peakMonthIdx;

      drawCard(ctx, cx, cy, cardW, cardH, 16, 'rgba(255,255,255,0.88)', isPeakMonth ? '#2338a8' : '#e4ddd0', isPeakMonth ? 1.8 : 1.2);
      drawText(ctx, `${m + 1}月`, cx + 14, cy + 23, 15, isPeakMonth ? '#2338a8' : '#242942', 750, 'left');
      drawText(ctx, fmt(data.months[m] || 0), cx + cardW - 14, cy + 23, 13, '#656c85', 550, 'right');

      const firstDayIdx = starts[m];
      const daysCount = starts[m + 1] - firstDayIdx;
      const firstDow = (new Date(Date.UTC(data.year, m, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
      const cellsX0 = cx + Math.round((cardW - (7 * cell + 6 * cellGap)) / 2);
      const cellsY0 = cy + 33;

      for (let d = 0; d < daysCount; d++) {
        const dayIdx = firstDayIdx + d;
        const val = data.daily[dayIdx] || 0;
        const slot = firstDow + d;
        const dc = slot % 7;
        const dr = Math.floor(slot / 7);
        if (dr >= 6) continue;
        const dx = cellsX0 + dc * (cell + cellGap);
        const dy = cellsY0 + dr * (cell + cellGap);
        const isPeak = dayIdx === data.peakDay && data.peakCount > 0;
        const fill = isPeak ? '#2338a8' : heatColor(val, maxDayVal);

        ctx.save();
        roundRectPath(ctx, dx, dy, cell, cell, 4.5);
        ctx.fillStyle = fill;
        ctx.fill();
        if (isPeak) {
          ctx.strokeStyle = '#ff6b81';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = '#ffd859';
          ctx.beginPath();
          ctx.arc(dx + cell / 2, dy + cell / 2, 3.2, 0, Math.PI * 2);
          ctx.fill();
          peakAnchor = { x: dx + cell / 2, y: dy + cell / 2, row, col, cardX: cx, cardY: cy };
        }
        ctx.restore();
      }
    }

    // Floating dark callout badge highlighting exact peak date with clean pointer line
    if (peakAnchor && data.peakDay >= 0 && data.peakCount > 0) {
      const dt = new Date(Date.UTC(data.year, 0, data.peakDay + 1));
      const badgeLabel = `峰值 ${dt.getUTCMonth() + 1}月${dt.getUTCDate()}日 · ${fmt(data.peakCount)}次`;
      const pillW = Math.min(276, Math.ceil(measureW(ctx, badgeLabel, 16, 700) + 46));
      const pillH = 34;
      const placeAbove = peakAnchor.row >= 2;
      const pillY = placeAbove
        ? clamp(peakAnchor.cardY - pillH + 3, gridY - 6, 926)
        : clamp(peakAnchor.cardY + cardH - 3, gridY + 120, 944);
      const pillX = clamp(Math.round(peakAnchor.x - pillW / 2), 52, W - 52 - pillW);

      // Clean dark pointer line from callout pill to peak cell
      ctx.save();
      ctx.strokeStyle = '#1b2148';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const lineStartY = placeAbove ? pillY + pillH : pillY;
      ctx.moveTo(clamp(peakAnchor.x, pillX + 20, pillX + pillW - 20), lineStartY);
      ctx.lineTo(peakAnchor.x, peakAnchor.y);
      ctx.stroke();
      ctx.fillStyle = '#1b2148';
      ctx.beginPath();
      ctx.arc(peakAnchor.x, peakAnchor.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.arc(peakAnchor.x, peakAnchor.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawPillTag(ctx, badgeLabel, pillX, pillY, {
        size: 15,
        weight: 700,
        height: pillH,
        padX: 14,
        fill: '#1b2148',
        stroke: '#faf7f0',
        lineWidth: 2.5,
        color: '#ffffff',
        dotColor: '#ff6b81'
      });
    }

    // Bottom KPI strip (left-aligned to give mascot clean peeking stage bottom-right!)
    const kpiY = 988;
    drawCard(ctx, 48, kpiY, 474, 152, 22, 'rgba(255,255,255,0.90)', '#e4ddd0', 1.5);
    const kpis = [
      { label: '活跃天数', value: `${fmt(data.days)} 天`, color: '#2338a8' },
      { label: '活跃日均', value: `${fmt(avgPerDay)}`, color: '#e8528a' },
      { label: '最长连击', value: `${fmt(data.streak)} 天`, color: '#6d5ce7' }
    ];
    const kpiColW = 474 / 3;
    kpis.forEach((k, i) => {
      const kx = 48 + i * kpiColW;
      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = '#ebe4d6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(kx, kpiY + 26);
        ctx.lineTo(kx, kpiY + 126);
        ctx.stroke();
        ctx.restore();
      }
      fitText(ctx, k.value, kx + kpiColW / 2, kpiY + 76, kpiColW - 18, 34, 18, k.color, 800, 'center');
      drawText(ctx, k.label, kx + kpiColW / 2, kpiY + 114, 16, '#656c85', 550, 'center');
    });

    // Subtle footer ledge line flush under peeking mascot paws (ledgeY = cy + 0.23 * 160 = 1178)
    ctx.save();
    ctx.strokeStyle = '#ded5c5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, 1178);
    ctx.lineTo(W - 48, 1178);
    ctx.stroke();
    ctx.restore();

    // Mascot playfully peeking from bottom-right corner with paws resting on ledge line
    drawMascotSafe(ctx, 'peek', 604, 1141, 160, { t, reduced, eyeMode: 'happy' });

    drawText(ctx, `${data.year} 年 12 个月活跃热力 · 按本机自然日统计`, 52, 1222, 16, '#656c85', 520, 'left');
    drawText(ctx, '05 / 年度热力', W - 52, 1222, 16, '#656c85', 620, 'right');
  }

  // ---- SCENE 6: 封底 · 专属年份卡 (close) ----

  function drawPixelYearNumerals(ctx, yearStr, centerX, topY) {
    const chars = String(yearStr || '2026').slice(0, 4).split('');
    const block = 21, gap = 3, charGap = 24;
    const digitW = 5 * block + 4 * gap;
    const totalW = chars.length * digitW + Math.max(0, chars.length - 1) * charGap;
    const startX = Math.round(centerX - totalW / 2);

    ctx.save();
    chars.forEach((ch, idx) => {
      const grid = PIXEL_DIGITS[ch] || PIXEL_DIGITS['0'];
      const ox = startX + idx * (digitW + charGap);
      for (let r = 0; r < grid.length; r++) {
        const rowStr = grid[r];
        for (let c = 0; c < rowStr.length; c++) {
          if (rowStr[c] !== '1') continue;
          const bx = ox + c * (block + gap);
          const by = topY + r * (block + gap);
          // Crisp pop-art cyan-indigo 3D extrusion offset
          roundRectPath(ctx, bx + 4, by + 5, block, block, 4.5);
          ctx.fillStyle = 'rgba(75, 227, 255, 0.38)';
          ctx.fill();
          // Pure crisp white pixel block
          roundRectPath(ctx, bx, by, block, block, 4.5);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          // Subtle top-left bevel sheen
          ctx.fillStyle = 'rgba(255, 240, 180, 0.25)';
          ctx.fillRect(bx + 2, by + 2, block - 4, 3);
        }
      }
    });
    ctx.restore();
  }

  function renderClose(ctx, data, opt) {
    const { t, reduced, index } = opt;
    paintCobaltBackdrop(ctx, W, H, t, index, reduced);
    drawTopBar(ctx, data.year, '专属年份卡', true);

    const b = data.badgeInfo;
    const sealText = b.seal?.text || '精彩';
    const headline = sealText === '起步中' ? '正在启程的一年' : `${sealText}的一年`;

    // Subtle luminous sparkle arcs sweeping behind numerals & mascot
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 216, 89, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W / 2, 470, 310, 128, -0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 122, 162, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(W / 2, 470, 270, 102, 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Eyebrow & headline
    drawText(ctx, `${data.year} 年度手账 · 封底纪念`, W / 2, 158, 19, '#a9c4ff', 620, 'center');
    fitText(ctx, headline, W / 2, 232, 600, 56, 32, '#ffffff', 800, 'center');
    fitText(ctx, b.seal?.reason || `累计 ${fmt(data.total)} 次输入，活跃 ${fmt(data.days)} 天`, W / 2, 274, 590, 20, 15, '#dbe6ff', 500, 'center');

    // Giant blocky pixel-inspired white display numerals (2026)
    drawPixelYearNumerals(ctx, String(data.year), W / 2, 322);

    // Warm golden spotlight halo behind cheering mascot
    ctx.save();
    const aura = ctx.createRadialGradient(W / 2, 720, 18, W / 2, 720, 210);
    aura.addColorStop(0, 'rgba(255, 216, 89, 0.28)');
    aura.addColorStop(0.55, 'rgba(255, 122, 162, 0.14)');
    aura.addColorStop(1, 'rgba(24, 38, 127, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(100, 510, 520, 420);
    ctx.restore();

    // Celebratory star confetti around cheering mascot
    const confettiColors = ['#ffd859', '#ff7aa2', '#67e8ff', '#ffffff', '#b59cff'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (reduced ? 0 : Math.sin(t * 0.9 + i) * 0.08);
      const rad = 148 + (i % 3) * 42;
      const sx = W / 2 + Math.cos(a) * rad * 1.24;
      const sy = 716 + Math.sin(a) * rad * 0.72 + (reduced ? 0 : Math.sin(t * 2 + i) * 5);
      const sr = i % 2 === 0 ? 9 : 6;
      drawSparkle4(ctx, sx, sy, sr, confettiColors[i % confettiColors.length], 0.88);
    }

    // Mascot arms raised cheering triumphantly
    drawMascotSafe(ctx, 'cheer', W / 2, 722, 232, { t, reduced, eyeMode: 'star' });

    // Frosted 3-column summary metrics strip
    const sumY = 898;
    drawCard(ctx, 52, sumY, 616, 94, 20, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.22)', 1.2);
    const finalStats = [
      { label: '全年输入', value: fmt(data.total), color: '#ffffff' },
      { label: '活跃天数', value: `${fmt(data.days)} 天`, color: '#ffd859' },
      data.streak > 0
        ? { label: '最长连击', value: `${fmt(data.streak)} 天`, color: '#7ce0b8' }
        : { label: '累计会话', value: `${fmt(data.sessions)} 场`, color: '#7ce0b8' }
    ];
    const fCol = 616 / 3;
    finalStats.forEach((st, i) => {
      const fx = 52 + i * fCol;
      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fx, sumY + 20);
        ctx.lineTo(fx, sumY + 74);
        ctx.stroke();
        ctx.restore();
      }
      fitText(ctx, st.value, fx + fCol / 2, sumY + 46, fCol - 20, 30, 18, st.color, 800, 'center');
      drawText(ctx, st.label, fx + fCol / 2, sumY + 76, 15, '#c9d8ff', 540, 'center');
    });

    // Bottom row: @byline capsule + honest badge tag pill
    drawPillTag(ctx, `@${data.byline}`, 52, 1022, {
      size: 20,
      weight: 750,
      height: 46,
      padX: 20,
      maxWidth: 300,
      fill: '#ffffff',
      color: '#171926',
      dotColor: '#f05e9a'
    });
    drawPillTag(ctx, b.heroBadge?.label || `活跃 ${fmt(data.days)} 天`, W - 52, 1022, {
      align: 'right',
      size: 19,
      weight: 750,
      height: 46,
      padX: 20,
      maxWidth: 300,
      fill: '#ffd859',
      color: '#171926',
      dotColor: '#2338a8'
    });

    // Secondary honest badges strip (centered row of up to 3 frosted pills)
    const badgeLabels = b.badges.slice(0, 3).map(item => item.label).filter(Boolean);
    if (badgeLabels.length > 0) {
      const widths = badgeLabels.map(lbl => Math.ceil(Math.min(180, measureW(ctx, lbl, 15, 620)) + 28));
      const totalPillW = widths.reduce((s, w) => s + w, 0) + (badgeLabels.length - 1) * 12;
      let px = Math.round((W - totalPillW) / 2);
      badgeLabels.forEach((lbl, idx) => {
        drawPillTag(ctx, lbl, px, 1094, {
          size: 15,
          weight: 620,
          height: 34,
          padX: 14,
          maxWidth: 190,
          fill: 'rgba(255,255,255,0.14)',
          color: '#ffffff'
        });
        px += widths[idx] + 12;
      });
    }

    // Subtle honest disclaimer footer
    const closePage = index > 0 ? String(index + 1).padStart(2, '0') : '06';
    drawText(ctx, '称号基于本机记录实算 · 不含虚构排行', W / 2, 1206, 16, 'rgba(255,255,255,0.72)', 500, 'center');
    drawText(ctx, `Context Wrapped ${data.year} · ${closePage} / 封底`, W / 2, 1236, 15, 'rgba(255,255,255,0.58)', 550, 'center');
  }

  const HANDLERS = Object.freeze({
    cover: renderCover,
    projects: renderProjects,
    rhythm: renderRhythm,
    peak: renderPeak,
    year: renderYear,
    close: renderClose
  });

  function render(ctx, sceneName, view, optionsOrSeconds, progressArg, extraArg) {
    if (!ctx) return false;
    let scene = sceneName;
    let rawView = view;
    let opts = {};

    if (sceneName && typeof sceneName === 'object' && !Array.isArray(sceneName)) {
      opts = sceneName;
      scene = opts.scene || opts.name;
      rawView = opts.view || opts.report || view;
    } else if (typeof optionsOrSeconds === 'number') {
      opts = {
        ...(extraArg && typeof extraArg === 'object' ? extraArg : {}),
        seconds: optionsOrSeconds,
        progress: typeof progressArg === 'number' ? progressArg : 0.55
      };
    } else if (optionsOrSeconds && typeof optionsOrSeconds === 'object') {
      opts = optionsOrSeconds;
    }

    const key = canonicalScene(scene);
    const reduced = Boolean(opts.reduced);
    const seconds = reduced ? 0 : Math.max(0, num(opts.seconds ?? opts.elapsed ?? opts.t));
    const progress = clamp(num(opts.progress ?? 0.55), 0, 1);
    const index = Math.max(0, int(opts.index));
    const report = opts.report || rawView || {};
    const theme = opts.theme || globalThis.WrappedThemes?.find?.('toybox') || null;
    const targetW = Math.max(1, num(opts.width ?? opts.w) || W);
    const targetH = Math.max(1, num(opts.height ?? opts.h) || H);

    if (!key) {
      const ext = extraModule();
      if (ext && typeof ext.isHandled === 'function' && ext.isHandled(scene)) {
        return Boolean(ext.render(ctx, scene, rawView, {
          ...opts,
          report,
          theme,
          seconds,
          progress,
          reduced,
          index,
          width: targetW,
          height: targetH
        }));
      }
      return false;
    }

    const handler = HANDLERS[key];
    const data = normalizeData(rawView, report);

    ctx.save();
    if (targetW !== W || targetH !== H) {
      ctx.scale(targetW / W, targetH / H);
    }
    handler(ctx, data, { t: seconds, progress, reduced, theme, index });
    ctx.restore();
    return true;
  }

  globalThis.WrappedToyboxScenes = Object.freeze({
    SCENES,
    ALL_SCENES,
    isHandled,
    render
  });
})();
