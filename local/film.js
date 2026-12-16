// Context Wrapped vertical film artwork. Draws only into the caller's canvas.
(() => {
  'use strict';

  const W = 720, H = 1280, SECONDS = 25.6, BPM = 112.5;
  const BEAT = 60 / BPM, SCENE = 8 * BEAT;
  const C = Object.freeze({
    bg: '#21152f', bg2: '#2b1d3d', ink: '#f8f4fb', muted: '#cbbfd7', quiet: '#92839f',
    violet: '#7849d4', orchid: '#ed86df', aqua: '#8fe5ee', pale: '#eee7f5', line: '#534064',
    dim: '#40314f', dim2: '#332441'
  });
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
  const INTENT_LABELS = new Set(['查资料','做功能','改细节','排故障','做验证','做内容','发上线','发布部署']);
  const TOPIC_LABELS = new Set(['界面设计','代码工程','模型与智能体','视频与图像','自动化','写作与研究','产品与运营','环境与设备']);
  const PHRASE_LABELS = new Set(['继续','看看','帮我','能不能','可不可以','我觉得','我希望','我想','再来','试试','确认一下','检查一下','看一下','优化一下','再改','为什么','怎么做','有没有','不要','注意','先把','直接','再就是','please','can you','let’s','continue','could you','make sure','how do']);
  const TOOL_LABELS = new Set(['Codex','Claude Code','Kimi Code','ChatGPT','WorkBuddy','Bot Studio','ZCode','Pi','CodeBuddy','OpenCode','Antigravity CLI','Antigravity IDE','Hermes','Grok','Cursor','Gemini CLI','Windsurf','Copilot']);
  const RING_COLORS = [C.aqua, C.aqua, '#a8eff3', '#a4dceF', C.violet, '#a994f0', C.orchid, '#c2a0f5'];
  const DAY_COLORS = [C.orchid, C.aqua, '#b99aff'];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
  const integer = n => Math.trunc(num(n));
  const digits = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 1});
  const fmt = n => digits.format(num(n));
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mod1 = n => ((n % 1) + 1) % 1;
  const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

  function safeList(raw, allowed, min = 2, limit = 6) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 30).map(row => ({
      name: typeof row?.name === 'string' ? row.name.trim() : '',
      count: Math.max(0, integer(row?.count))
    })).filter(row => allowed.has(row.name) && row.count >= min).slice(0, limit);
  }

  function safeSignature(value) {
    if (!value || typeof value.phrase !== 'string') return null;
    const phrase = value.phrase.trim().replace(/[\r\n\t]+/g, ' ');
    if (!phrase || [...phrase].length > 36 || /[~/\\]|(?:^|\s)(?:Users|Volumes)(?:\s|$)/i.test(phrase)) return null;
    const count = Math.max(0, integer(value.count));
    if (!count) return null;
    return { phrase, count, sessions: Math.max(0, integer(value.sessions)) };
  }

  function makeView(report, isDemo) {
    const year = integer(report.year) || 2026;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInYear = leap ? 366 : 365;
    const daily = Array.from({length: daysInYear}, (_, i) => Math.max(0, num(report.daily?.[i])));
    const hours = Array.from({length: 24}, (_, i) => Math.max(0, num(report.hours?.[i])));
    const months = Array.from({length: 12}, (_, i) => Math.max(0, num(report.months?.[i])));
    const dailyLast = typeof daily.findLastIndex === 'function'
      ? daily.findLastIndex(Boolean)
      : (() => { for (let i = daily.length - 1; i >= 0; i--) if (daily[i]) return i; return -1; })();
    let insight = report.insights && typeof report.insights === 'object' ? report.insights : {};
    const phrases = safeList(insight.phrases, PHRASE_LABELS, 2, 6);
    const intents = safeList(insight.intents, INTENT_LABELS, 2, 6);
    const topics = safeList(insight.topics, TOPIC_LABELS, 2, 6);
    const tools = (Array.isArray(report.tools) ? report.tools : []).slice(0, 24).map(row => ({
      name: typeof row?.name === 'string' && TOOL_LABELS.has(row.name) ? row.name : '其他工具',
      count: Math.max(0, integer(row?.count))
    })).filter(row => row.count > 0).slice(0, 5);
    const computedPeak = daily.reduce((best, v, i, all) => v > all[best] ? i : best, 0);
    const suggestedPeak = integer(insight.peakDay);
    const peakDay = suggestedPeak >= 0 && suggestedPeak < daily.length ? suggestedPeak : (daily[computedPeak] ? computedPeak : -1);
    const signature = safeSignature(report.signature);
    const nudgeCount = Math.max(0, integer(insight.nudges));
    const deepInputs = Math.max(0, integer(insight.deepInputs));
    const deepSessions = Math.max(0, integer(report.depth?.[3]));
    const night = Math.max(0, integer(insight.night || hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4]));
    const median = Math.max(0, num(insight.median));
    const topPhrase = phrases[0] || null;
    const topIntent = intents[0] || null;
    const topTopic = topics[0] || null;
    const topTool = tools[0] || null;
    const maxMonth = Math.max(0, ...months);
    const cutoffDate = dailyLast >= 0 ? new Date(Date.UTC(year, 0, dailyLast + 1)) : null;
    return {
      year, total: Math.max(0, integer(report.total)), days: Math.max(0, integer(report.days)),
      sessions: Math.max(0, integer(report.sessions)), longest: Math.max(0, integer(report.longest)),
      streak: Math.max(0, integer(report.streak)), daily, hours, months, daysInYear, dailyLast, cutoffDate,
      peakDay, peakCount: peakDay >= 0 ? daily[peakDay] : 0, deepInputs, deepSessions,
      deepShare: report.total > 0 ? clamp(Math.round(deepInputs / num(report.total) * 100), 0, 100) : 0,
      night, median, nudgeCount, signature, topPhrase, topIntent, topTopic, topTool, tools,
      phrases, intents, topics, byline: isDemo || report.archive ? 'Harzva' :
        /^[\p{L}\p{N}_-]{1,18}$/u.test(report.byline || '') ? report.byline : '我的年报', maxMonth
    };
  }

  function text(ctx, value, x, y, size, color = C.ink, weight = 400, align = 'left', alpha = 1) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(value ?? ''), x, y);
    ctx.restore();
  }

  function beatText(ctx, value, x, y, size, color, weight, align, seconds, offset = 0, alpha = 1) {
    const pulse = (.5 + .5 * Math.cos(2 * Math.PI * mod1(seconds * BPM / 60 - offset))) ** 3;
    ctx.save();
    ctx.translate(x, y - pulse * 4);
    ctx.scale(1 + pulse * .024, 1 + pulse * .024);
    text(ctx, value, 0, 0, size, color, weight, align, alpha);
    ctx.restore();
  }

  function fitText(ctx, value, x, y, maxWidth, size, minSize = 26, color = C.ink, weight = 500, align = 'left') {
    let chosen = size;
    ctx.save();
    while (chosen > minSize) {
      ctx.font = font(chosen, weight);
      if (ctx.measureText(value).width <= maxWidth) break;
      chosen -= 1;
    }
    ctx.restore();
    text(ctx, value, x, y, chosen, color, weight, align);
    return chosen;
  }

  function fitBeatText(ctx, value, x, y, maxWidth, size, minSize, color, weight, align, seconds, offset = 0) {
    let chosen = size;
    ctx.save();
    while (chosen > minSize) {
      ctx.font = font(chosen, weight);
      if (ctx.measureText(value).width <= maxWidth) break;
      chosen -= 1;
    }
    ctx.restore();
    beatText(ctx, value, x, y, chosen, color, weight, align, seconds, offset);
    return chosen;
  }

  function wrapLines(ctx, value, maxWidth, size, weight = 500, maxLines = 3) {
    const input = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (!input) return [];
    ctx.save(); ctx.font = font(size, weight);
    const lines = [];
    let line = '';
    for (const char of [...input]) {
      const test = line + char;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line); line = char;
      } else line = test;
    }
    if (line) lines.push(line);
    ctx.restore();
    if (lines.length <= maxLines) return lines;
    const shortened = lines.slice(0, maxLines);
    let last = shortened[maxLines - 1];
    ctx.save(); ctx.font = font(size, weight);
    while (last && ctx.measureText(last + '…').width > maxWidth) last = [...last].slice(0, -1).join('');
    ctx.restore();
    shortened[maxLines - 1] = last + '…';
    return shortened;
  }

  function wrapped(ctx, value, x, y, maxWidth, size, lineHeight, color = C.ink, weight = 500, maxLines = 3) {
    const lines = wrapLines(ctx, value, maxWidth, size, weight, maxLines);
    lines.forEach((line, index) => text(ctx, line, x, y + index * lineHeight, size, color, weight));
    return lines.length;
  }

  function rule(ctx, x1, y, x2, color = C.line, alpha = .72, width = 1) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore();
  }

  function circle(ctx, x, y, r, color, alpha = 1, width = 1, fill = false) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = color; ctx.fill(); }
    else { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
    ctx.restore();
  }

  function drawBackdrop(ctx, scene, seconds) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.globalAlpha = .22;
    for (let i = 0; i < 5; i++) {
      const y = 210 + i * 211;
      ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(664, y); ctx.stroke();
    }
    ctx.globalAlpha = .13;
    ctx.beginPath(); ctx.moveTo(72, 119); ctx.lineTo(648, 119); ctx.stroke();
    ctx.restore();

    // A restrained, beat-led orbit in the safe margin; it never competes with text.
    const phase = mod1(seconds * BPM / 60);
    circle(ctx, 360, 630, 326 + Math.sin(phase * Math.PI * 2) * 2, C.violet, .06, 1);
    circle(ctx, 360, 630, 306, C.aqua, .035, 1);
    ctx.save(); ctx.globalAlpha = .14; ctx.fillStyle = C.orchid;
    const y = 170 + scene * 3;
    ctx.fillRect(72, y, 4, 42); ctx.restore();
  }

  function drawHeader(ctx, view, sceneIndex, section, seconds) {
    const pulse = .6 + .4 * Math.exp(-7 * mod1(seconds * BPM / 60));
    circle(ctx, 78, 72, 13, C.aqua, .95, 1.2);
    circle(ctx, 78, 72, 7, C.orchid, pulse, 0, true);
    text(ctx, 'Context Wrapped', 103, 79, 20, C.pale, 650);
    const tag = view.byline;
    text(ctx, tag, 648, 79, 20, C.aqua, 600, 'right');
    rule(ctx, 72, 119, 648, C.line, .8);
    const cutoff = view.cutoffDate;
    const cutoffText = cutoff
      ? `统计截至 ${cutoff.getUTCFullYear()} 年 ${cutoff.getUTCMonth() + 1} 月 ${cutoff.getUTCDate()} 日`
      : `统计截至 ${view.year} 年（暂无活动日）`;
    text(ctx, cutoffText, 72, 1206, 15, C.muted, 450);
    text(ctx, section, 648, 1206, 15, C.muted, 500, 'right');
  }

  function monthStarts(year) {
    const starts = [];
    for (let m = 0; m <= 12; m++) starts.push((Date.UTC(year, m) - Date.UTC(year, 0)) / 86400000);
    return starts;
  }

  function buildSignal(daily) {
    const max = Math.max(1, ...daily);
    return daily.map(value => Math.sqrt(Math.max(0, value) / max));
  }

  function smoothed(signal, i) {
    const n = signal.length;
    let total = 0;
    for (let k = -10; k <= 10; k++) total += signal[(i + k + n) % n] * (11 - Math.abs(k));
    return total / 121;
  }

  function drawFallbackTraces(ctx, signal, time, beat, scale, cx, cy) {
    const n = signal.length;
    for (let j = 0; j < 68; j++) {
      const t = j / 67, phi = Math.PI * t, swell = Math.sin(phi);
      const offset = 87 + 134 * t + beat * (2.3 + 4 * swell);
      const bend = .6 * time - phi * 2.1;
      const curl = phi * 1.3 - .39 * time;
      const twist = time * .27 - phi * .6;
      const ripple = time * .5 - phi * 3;
      ctx.beginPath();
      for (let i = 0; i < n; i += 2) {
        const a = Math.PI * 2 * i / n;
        const value = smoothed(signal, i);
        const shape = 27 * Math.sin(a * 3 + bend) + 14 * Math.cos(a * 5 + curl) + 9 * Math.sin(a * 7 + twist);
        const r = Math.min(255, Math.max(74, offset + (14 + 19 * t) * value + swell * shape + 9 * Math.cos(a * 2 + ripple)));
        const x = cx + Math.sin(a) * r * scale;
        const y = cy - Math.cos(a) * r * scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.strokeStyle = RING_COLORS[Math.floor(j * RING_COLORS.length / 68)];
      ctx.globalAlpha = .79; ctx.lineWidth = 1.05; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawExternalTraces(ctx, factory, time, beat, scale, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-450, -340);
    let open = false;
    factory(time, beat,
      (x, y, start) => {
        if (start || !open) { ctx.beginPath(); ctx.moveTo(x, y); open = true; }
        else ctx.lineTo(x, y);
      },
      color => {
        if (!open) return;
        ctx.closePath(); ctx.strokeStyle = color; ctx.globalAlpha = .84; ctx.lineWidth = 1.45; ctx.stroke(); open = false;
      });
    ctx.restore();
  }

  function drawWheel(ctx, view, seconds, cx = 360, cy = 750, scale = .73, center = true, opacity = 1) {
    ctx.save(); ctx.globalAlpha *= opacity;
    const beatPhase = mod1(seconds * BPM / 60);
    const beat = Math.exp(-7 * beatPhase);
    const inhale = 1 + Math.sin(seconds * .7) * .004 + beat * .004;
    scale *= inhale;

    // Month marks and day ticks remain fixed while the inner contours drift.
    circle(ctx, cx, cy, 262 * scale, C.line, .78, 1.1);
    circle(ctx, cx, cy, 252 * scale, C.line, .35, .8);
    const starts = monthStarts(view.year), signal = view.signal;
    for (let i = 0; i < view.daysInYear; i++) {
      const angle = Math.PI * 2 * i / view.daysInYear - Math.PI / 2;
      const strength = signal[i];
      const r1 = 258, r2 = 262 + strength * 31;
      const color = strength ? DAY_COLORS[Math.min(2, Math.floor((i / view.daysInYear) * 12) % 3)] : '#665778';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r1 * scale, cy + Math.sin(angle) * r1 * scale);
      ctx.lineTo(cx + Math.cos(angle) * r2 * scale, cy + Math.sin(angle) * r2 * scale);
      ctx.strokeStyle = color; ctx.globalAlpha = opacity * (strength ? .82 : .28); ctx.lineWidth = 1.45 * scale; ctx.stroke();
    }
    ctx.globalAlpha = opacity;
    const traceFactory = view.traceFactory;
    if (typeof traceFactory === 'function') drawExternalTraces(ctx, traceFactory, seconds, beat, scale, cx, cy);
    else drawFallbackTraces(ctx, signal, seconds, beat, scale, cx, cy);

    for (let m = 0; m < 12; m++) {
      const mid = (starts[m] + starts[m + 1]) / 2;
      const a = Math.PI * 2 * mid / view.daysInYear - Math.PI / 2;
      const x = cx + Math.cos(a) * 294 * scale, y = cy + Math.sin(a) * 294 * scale;
      text(ctx, String(m + 1).padStart(2, '0'), x, y + 4, 15, C.muted, 500, 'center', opacity);
    }
    if (center) {
      const r = 72 * scale;
      circle(ctx, cx, cy, r, C.bg, 1, 0, true);
      circle(ctx, cx, cy, r, C.orchid, .85, 1.1);
      text(ctx, String(view.year), cx, cy - 24 * scale, 15, C.aqua, 600, 'center', opacity);
      beatText(ctx, fmt(view.days), cx, cy + 15 * scale, 43 * scale, C.ink, 620, 'center', seconds, .25, opacity);
      text(ctx, '活跃日', cx, cy + 34 * scale, 15, C.orchid, 500, 'center', opacity);
    }
    ctx.restore();
  }

  function chapter(ctx, index, name, progress = 0) {
    text(ctx, name, 72, 164, 21, C.aqua, 560);
    const trackX = 72, trackY = 184, trackW = 576;
    rule(ctx, trackX, trackY, trackX + trackW, C.dim, .48, 1);
    ctx.save(); ctx.fillStyle = C.orchid; ctx.fillRect(trackX, trackY - 1, Math.max(2, trackW * clamp(progress, .05, 1)), 2); ctx.restore();
  }

  function drawStatsRow(ctx, items, y, options = {}) {
    const left = options.left ?? 72, totalW = options.width ?? 576;
    const colW = totalW / items.length;
    items.forEach((item, i) => {
      const x = left + i * colW;
      if (i) {
        ctx.save(); ctx.strokeStyle = C.line; ctx.globalAlpha = .8; ctx.beginPath(); ctx.moveTo(x, y - 50); ctx.lineTo(x, y + 15); ctx.stroke(); ctx.restore();
      }
      fitBeatText(ctx, item.value, x + (i ? 20 : 0), y, 156, options.valueSize ?? 34, 21, item.color ?? C.ink, 600, 'left', options.seconds ?? 0, i * .25);
      text(ctx, item.label, x + (i ? 20 : 0), y + 31, 21, C.muted, 450);
    });
  }

  function drawCover(ctx, view, seconds) {
    chapter(ctx, 0, `${view.year} · 年度协作年轮`, ease(seconds/SCENE));
    beatText(ctx, '我和 AI 的', 72, 272, 67, C.ink, 600, 'left', seconds, 0);
    beatText(ctx, '一年。', 72, 350, 67, C.ink, 600, 'left', seconds, .5);
    text(ctx, `${fmt(view.sessions)} 场对话 · ${fmt(view.total)} 条输入`, 74, 401, 26, C.muted, 500);
    drawWheel(ctx, view, seconds, 360, 731, .93, true, 1);
    drawStatsRow(ctx, [
      {value: fmt(view.days), label: '活跃日', color: C.aqua},
      {value: fmt(view.streak), label: '最长连续天数', color: C.orchid},
      {value: fmt(view.longest), label: '最长单场输入', color: C.ink}
    ], 1065, {valueSize: 38, seconds});

  }

  function quoteLines(phrase, ctx, maxWidth, size) {
    const comma = phrase.indexOf('，') >= 0 ? phrase.indexOf('，') : phrase.indexOf(',');
    if (comma > 0 && comma <= 8 && phrase.length-comma<=10 && comma < phrase.length - 1) {
      return [`「${phrase.slice(0, comma + 1)}`, `${phrase.slice(comma + 1)}」`];
    }
    return wrapLines(ctx, `「${phrase}」`, maxWidth, size, 600, 2);
  }

  function drawRibbon(ctx, seconds, cy, count) {
    // Counter-moving standing waves connect the type to the beat.
    const t = seconds * Math.PI / BEAT, a = Math.sin(t)*.5+.5;
    const colors = [C.aqua,'#a39aff','#c490fa',C.orchid];
    const shift = (count % 19) * .15;
    for (let k=0;k<46;k++) {
      const f = k/45;
      ctx.beginPath();
      for (let x=-8;x<=W+8;x+=4) {
        const dx = x/W;
        const envelope = 1-.24*Math.cos(dx*Math.PI);
        const h = (70 + 14*a)*Math.sin(5.7*dx + 3.3*f - t*.42 + shift)
          + 38*Math.sin(10*dx - 2.8*f + t*.29) + 12*Math.sin(16*dx + t*.22 + f);
        const y = cy + (f-.5)*139 + h*envelope;
        if (x === -8) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = colors[Math.floor(f*3.999)];
      ctx.globalAlpha = .36 + .4*Math.sin(Math.PI*f);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawSignatureScene(ctx, view, seconds, progress) {
    chapter(ctx,1,view.signature || view.nudgeCount >= 3 || view.topPhrase ? '常说的话' : '对话的开头',progress);
    if (view.signature) {
      const lines = quoteLines(view.signature.phrase,ctx,555,54);
      text(ctx,'我对 AI 说过',72,281,34,C.muted,550);
      let y=397;
      lines.forEach((line,i)=>{
        fitBeatText(ctx,line,68,y,558,65,32,i ? C.orchid : C.ink,650,'left',seconds,i*.5);
        y+=85;
      });
      fitBeatText(ctx,fmt(view.signature.count)+' 次',72,652,540,103,55,C.aqua,650,'left',seconds,.25);
      text(ctx,'同一句话，出现在 '+fmt(view.signature.sessions)+' 场对话里。',74,707,25,C.ink,500);
      if (view.nudgeCount>=3) text(ctx,'另外 '+fmt(view.nudgeCount)+' 次，我只说了「继续」或类似的话。',74,761,23,C.muted,500);
    } else if (view.nudgeCount >= 3 || view.topPhrase) {
      const nudge = view.nudgeCount>=3;
      const phrase = nudge ? '继续' : view.topPhrase.name;
      text(ctx,nudge?'我只说了一句':'我常用的词',72,300,40,C.ink,550);
      fitBeatText(ctx,'「'+phrase+'」',60,460,555,102,36,C.orchid,650,'left',seconds);
      fitBeatText(ctx,fmt(nudge?view.nudgeCount:view.topPhrase.count)+' 次',72,644,560,88,39,C.aqua,640,'left',seconds,.25);
      text(ctx,nudge?'包括 continue 等意思相近的短句。':'按提到这个词的短消息计数。',74,701,26,C.muted,500);
    } else {
      text(ctx,'打开一场新对话',72,298,43,C.ink,560);
      fitBeatText(ctx,fmt(view.sessions)+' 次',72,468,558,96,40,C.aqua,650,'left',seconds);
      const follows=view.total-view.sessions;
      text(ctx,follows ? '第一句之后，我又问了' : '每一次，都从一句话开始。',72,608,30,C.ink,500);
      if (follows) fitBeatText(ctx,fmt(follows)+' 次',72,728,555,76,38,C.orchid,600,'left',seconds,.5);
    }
    drawRibbon(ctx,seconds,960,view.signature?.count || view.nudgeCount || view.total);
  }

  function drawIntentScene(ctx, view, seconds, progress) {
    const primary = view.topIntent || view.topTopic;
    const rows = view.topIntent ? view.intents : view.topTopic ? view.topics : view.tools;
    chapter(ctx,2,primary?'聊得最多的事':'一起工作的工具',progress);
    if (primary) {
      text(ctx,view.topIntent?'我最常请 AI':'我最常聊到',72,295,43,C.ink,550);
      fitBeatText(ctx,primary.name,67,435,555,106,45,C.orchid,640,'left',seconds,.25);
      text(ctx,fmt(primary.count)+' 条消息提到这件事。',74,500,28,C.ink,500);
      if (view.topTopic && view.topIntent) {
        text(ctx,'常聊的主题',74,621,24,C.muted,500);
        fitBeatText(ctx,view.topTopic.name,72,691,556,46,30,C.aqua,550,'left',seconds,.5);
      }
    } else {
      text(ctx,'我最常用的工具',72,300,42,C.ink,550);
      fitBeatText(ctx,view.topTool?.name || 'AI 助手',72,436,550,90,40,C.orchid,640,'left',seconds);
      text(ctx,fmt(view.topTool?.count || view.total)+' 次输入',74,502,30,C.aqua,500);
      if (view.topTool?.name==='其他工具') text(ctx,'记录中没有标注工具名称。',73,604,26,C.muted,500);
    }
    const peak = Math.max(1,...rows.map(row=>row.count));
    rows.slice(0,4).forEach((row,i)=>{
      const y = 800 + i*88;
      text(ctx,row.name,72,y,24,C.ink,500);
      text(ctx,fmt(row.count)+' 条',628,y,23,C.pale,500,'right');
      const rise = ease((mod1(seconds/SCENE)*8-i*.23)/1.35);
      const width = 556*row.count/peak*rise;
      ctx.fillStyle = C.dim2; ctx.fillRect(72,y+20,556,8);
      ctx.fillStyle = [C.aqua,C.orchid,'#b69aff',C.aqua][i];
      ctx.fillRect(72,y+20,width,8);
      if (width>8) circle(ctx,72+width, y+24,5+2*Math.sin(seconds*6-i),C.ink,.87,0,true);
    });
  }


  function drawCalendarScene(ctx, view, seconds, progress) {
    chapter(ctx, 3, '最忙的时刻', progress);
    beatText(ctx, '最忙的那一天', 72, 258, 43, C.ink, 560, 'left', seconds);
    if (view.peakDay >= 0) {
      const date = new Date(Date.UTC(view.year, 0, view.peakDay + 1));
      const dateText = `${String(date.getUTCMonth() + 1).padStart(2,'0')} · ${String(date.getUTCDate()).padStart(2,'0')}`;
      beatText(ctx, dateText, 72, 414, 104, C.ink, 600, 'left', seconds, .25);
      beatText(ctx, `${fmt(view.peakCount)} 条输入`, 77, 470, 27, C.aqua, 560, 'left', seconds, .5);
      text(ctx, `${date.getUTCMonth() + 1} 月的每日轨迹`, 76, 560, 23, C.muted, 450);
      drawPeakMonth(ctx, view, date.getUTCMonth(), view.peakDay, seconds, 660);
    } else {
      text(ctx, '这一年还没有可识别的活跃日。', 72, 410, 27, C.ink, 520);
    }
    drawHourDial(ctx, view, seconds, 564, 390);
    text(ctx, '这一年，深夜发出的消息', 72, 883, 28, C.muted, 450);
    beatText(ctx, fmt(view.night)+' 条', 72, 1004, 85, C.orchid, 580, 'left', seconds, .5);
    text(ctx, '23:00 至次日 04:59', 75, 1057, 25, C.muted, 450);

  }

  function drawHourDial(ctx, view, seconds, cx, cy) {
    const max = Math.max(1, ...view.hours), peak = view.hours.reduce((best, value, index, all) => value > all[best] ? index : best, 0);
    const beat = seconds * BPM * Math.PI * 2 / 60;
    circle(ctx, cx, cy, 70, C.violet, .65, 1);
    for (let hour = 0; hour < 24; hour++) {
      const angle = hour / 24 * Math.PI * 2 - Math.PI / 2;
      const strength = view.hours[hour] / max;
      const motion = .86 + .14 * ((Math.sin(beat - hour * .55) + 1) / 2);
      const inner = 48, outer = inner + Math.max(2, 18 * strength * motion);
      ctx.save(); ctx.globalAlpha = hour === peak ? 1 : .46 + .4 * strength;
      ctx.strokeStyle = hour === peak ? C.aqua : (hour < 6 || hour >= 22 ? C.orchid : C.violet);
      ctx.lineWidth = hour === peak ? 2.4 : 1.7;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer); ctx.stroke(); ctx.restore();
    }
    const hour = String(peak).padStart(2,'0');
    beatText(ctx, hour, cx, cy + 5, 24, C.ink, 600, 'center', seconds, .25);
    text(ctx, '时', cx, cy + 24, 14, C.muted, 450, 'center');
  }

  function drawPeakMonth(ctx, view, month, peakDay, seconds, y) {
    const starts = monthStarts(view.year), first = starts[month], days = starts[month + 1] - first;
    const left = 72, width = 576, gap = 4, barW = (width - gap * (days - 1)) / days;
    const max = Math.max(1, ...view.daily.slice(first, first + days));
    for (let d = 0; d < days; d++) {
      const value = view.daily[first + d], x = left + d * (barW + gap);
      const pulse = ease((mod1(seconds/SCENE)*8 - d*.045)/1.1);
      const h = 142 * value / max * pulse;
      ctx.save();
      ctx.fillStyle = (first + d) === peakDay ? C.aqua : (value ? C.violet : C.dim2);
      ctx.globalAlpha = (first + d) === peakDay ? 1 : value ? .58 : .72;
      ctx.fillRect(x, y + 78 - Math.max(2, h), Math.max(2, barW), Math.max(2, h));
      ctx.restore();
    }
    const peakDate = new Date(Date.UTC(view.year, 0, peakDay + 1));
    text(ctx, '01', left, y + 110, 20, C.quiet, 450);
    text(ctx, String(days), left + width, y + 110, 20, C.quiet, 450, 'right');
    text(ctx, `${peakDate.getUTCMonth() + 1} 月 ${peakDate.getUTCDate()} 日`, left + width / 2, y + 110, 22, C.aqua, 500, 'center');
  }

  function drawDepthScene(ctx,view,seconds,progress) {
    chapter(ctx,4,'长短之间',progress);
    const deep = view.deepSessions>0;
    const n = deep ? view.deepSessions : view.longest;
    text(ctx,deep?'超过 20 轮的长对话':'聊得最久的那一次',72,296,42,C.ink,550);
    fitBeatText(ctx,fmt(n)+(deep?' 场':' 轮'),70,454,556,124,44,C.aqua,640,'left',seconds,.25);
    const fact = deep ? '占了全部输入的 '+view.deepShare+'%' : '总共聊过 '+fmt(view.sessions)+' 场';
    fitBeatText(ctx,fact,72,558,554,44,29,C.orchid,570,'left',seconds,.5);
    if (deep) {
      const share = view.deepSessions/Math.max(view.sessions,1);
      const bars = [['会话占比',share],['输入占比',view.deepInputs/Math.max(view.total,1)]];
      bars.forEach(([label,ratio],i)=>{
        const y=736+i*153;
        text(ctx,label,72,y,26,C.ink,500);
        text(ctx,(ratio>0&&ratio<.0005?'<0.1':fmt(ratio*100))+'%',628,y,29,i?C.orchid:C.aqua,600,'right');
        const part=ease((mod1(seconds/SCENE)*8-i*.9)/1.5);
        for(let j=0;j<76;j++){
          const lit = j < Math.round(76*ratio*part);
          const h = lit ? 49+14*Math.sin(j*.3-seconds*5) : 37;
          ctx.fillStyle=lit?(i?C.orchid:C.aqua):C.line;
          ctx.fillRect(72+j*7.3,y+54-h/2,4.4,h);
        }
      });
      text(ctx,'最长一场，我发了 '+fmt(view.longest)+' 条消息。',73,1075,27,C.ink,500);
    } else {
      text(ctx,'每场输入的中位数是 '+fmt(view.median)+' 条。',73,659,27,C.ink,500);
      drawRibbon(ctx,seconds,912,view.longest);
    }
  }


  function drawFinale(ctx, view, seconds) {
    chapter(ctx, 5, '我的年度记录', ease((seconds-SCENE*5)/SCENE));
    beatText(ctx, '这就是我的', 72, 254, 43, C.ink, 560, 'left', seconds);
    fitBeatText(ctx, `${view.year} 年。`, 72, 336, 570, 76, 48, C.ink, 620, 'left', seconds, .25);
    text(ctx, '明年，我们接着聊。', 75, 390, 26, C.muted, 450);
    drawWheel(ctx, view, seconds, 360, 715, .87, true, 1);
    drawStatsRow(ctx, [
      {value: fmt(view.total), label: '条输入', color: C.aqua},
      {value: fmt(view.sessions), label: '场会话', color: C.orchid},
      {value: fmt(view.streak), label: '最长连续天数', color: C.ink}
    ], 1058, {valueSize: 38, seconds});
    if (view.topTool) text(ctx, `最常使用 ${view.topTool.name}`, 72, 1140, 22, C.aqua, 500);
    else text(ctx, '只记录你选择导入的会话。', 72, 1140, 22, C.muted, 450);

  }

  function renderScene(ctx, index, view, seconds, progress) {
    switch (index) {
      case 0: drawCover(ctx, view, seconds); break;
      case 1: drawSignatureScene(ctx, view, seconds, progress); break;
      case 2: drawIntentScene(ctx, view, seconds, progress); break;
      case 3: drawCalendarScene(ctx, view, seconds, progress); break;
      case 4: drawDepthScene(ctx, view, seconds, progress); break;
      default: drawFinale(ctx, view, seconds); break;
    }
  }

  const SECTION_NAMES = ['年轮', '常说的话', '协作方向', '忙碌日', '多轮跟进', '年终回看'];

  function create(canvas, report, isDemo) {
    if (!canvas || typeof canvas.getContext !== 'function' || !report || typeof report !== 'object') return () => {};
    if (canvas.width / canvas.height !== 9 / 16) { canvas.width = 720; canvas.height = 1280; }
    const ctx = canvas.getContext('2d', {alpha:false, desynchronized:true});
    if (!ctx) return () => {};
    const view = makeView(report, isDemo);
    view.signal = buildSignal(view.daily);
    view.traceFactory = typeof globalThis.ringTraces === 'function' ? globalThis.ringTraces(view.signal) : null;
    const scale = canvas.width / W;
    const depth = Array.isArray(report.depth) ? report.depth.map(v => Math.max(0, integer(v))) : [0,0,0,0];
    view.reportDepth = depth;

    return function draw(seconds) {
      const time = clamp(num(seconds), 0, SECONDS);
      const index = Math.min(5, Math.floor(Math.min(time, SECONDS - .000001) / SCENE));
      const local = clamp((time - index * SCENE) / SCENE, 0, 1);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      drawBackdrop(ctx, index, time);
      drawHeader(ctx, view, index, SECTION_NAMES[index], time);
      ctx.save();
      // Drift each chapter in over the first half-beat, then settle.
      const entry = index ? ease(local * 14) : 1;
      const exit = index===5 ? 0 : ease((local-.955)/.045);
      ctx.translate(0, (1-entry)*48 - exit*35);
      renderScene(ctx, index, view, time, ease(local));
      ctx.restore();

      // A short, restrained accent sweep at each chapter boundary.
      if (index > 0 && local < .1) {
        const p = ease(local / .1);
        ctx.save(); ctx.globalAlpha = .18 * (1 - p); ctx.fillStyle = C.aqua;
        ctx.fillRect(72 + 576 * p, 117, 1, 980); ctx.restore();
      }
      return {frame: Math.round(time * 30), scene:index, progress:local, duration:SECONDS};
    };
  }

  globalThis.WrappedFilm = Object.freeze({create});
})();
