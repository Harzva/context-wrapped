// Read-only yearbook scenes. No encoder, file access or network connection.
(() => {
  'use strict';

  const W = 720, H = 1280, BPM = 112.5;
  const BEAT = 60 / BPM;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
  const INTENT_LABELS = new Set(['查资料','做功能','改细节','排故障','做验证','做内容','发上线','发布部署']);
  const TOPIC_LABELS = new Set(['界面设计','代码工程','模型与智能体','视频与图像','自动化','写作与研究','产品与运营','环境与设备']);
  const PHRASE_LABELS = new Set(['继续','看看','帮我','能不能','可不可以','我觉得','我希望','我想','再来','试试','确认一下','检查一下','看一下','优化一下','再改','为什么','怎么做','有没有','不要','注意','先把','直接','再就是','please','can you','let’s','continue','could you','make sure','how do']);
  const TOOL_LABELS = new Set(['Codex','Claude Code','Kimi Code','ChatGPT','WorkBuddy','Bot Studio','ZCode','Pi','CodeBuddy','OpenCode','Antigravity CLI','Antigravity IDE','Hermes','Grok','Cursor','Gemini CLI','Windsurf','Copilot']);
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
    const insight = report.insights && typeof report.insights === 'object' ? report.insights : {};
    const phrases = safeList(insight.phrases, PHRASE_LABELS, 2, 6);
    const intents = safeList(insight.intents, INTENT_LABELS, 2, 6);
    const topics = safeList(insight.topics, TOPIC_LABELS, 2, 6);
    const tools = (Array.isArray(report.tools) ? report.tools : []).slice(0, 24).map(row => ({
      name: typeof row?.name === 'string' && TOOL_LABELS.has(row.name) ? row.name : '其他工具',
      count: Math.max(0, integer(row?.count))
    })).filter(row => row.count > 0).slice(0, 5);
    const computedPeak = daily.reduce((best, v, i, all) => v > all[best] ? i : best, 0);
    const suggestedPeak = insight.peakDay == null ? -1 : integer(insight.peakDay);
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
      deepShare: report.total > 0 ? clamp(Math.round(deepInputs / num(report.total) * 1000)/10, 0, 100) : 0,
      night, median, nudgeCount, signature, topPhrase, topIntent, topTopic, topTool, tools,
      phrases, intents, topics, byline: isDemo || report.archive ? 'Harzva' :
        /^[\p{L}\p{N}_-]{1,18}$/u.test(report.byline || '') ? report.byline : '我的年报', maxMonth
    };
  }

  function tips(r) {
    const x = r.insights || {};
    const pct = (a,b)=>a>0 && a/b<.005 ? '不到 1%' : Math.round(a*100/b)+'%';
    const list = [];
    if (x.nudges >= 3) list.push(['给「继续」加一个终点',fmt(x.nudges)+' 次简短续聊',
      '下次补上停止条件。例如「继续改到手机上不换行，发我前后对比图」。']);
    if (r.longest > 20) list.push(['在长对话里留个书签','最长 '+fmt(r.longest)+' 轮',
      '做完一个阶段，让 AI 写下已定的决定、没解决的问题和下一步。隔天从这里接着做。']);
    if (x.night>=10 && x.night/r.total>=.18) list.push(['把夜里的收尾交给清单',pct(x.night,r.total)+' 的输入在深夜',
      '23 点到次日 5 点前有 '+fmt(x.night)+' 条输入。收工前让 AI 列出明早最需要确认的三件事。']);
    if (x.multiDay>=2) list.push(['把跨日进度写在一起',fmt(x.multiDay)+' 场跨日会话',
      '每次结束时更新一份进度摘要，写清上次做到了哪、这次还有哪些变化。']);
    if (x.repeat>=3) list.push(['把常用指令存成模板','同一句话出现 '+fmt(x.repeat)+' 次',
      '把相同的要求留下来，给目标、输入和交付形式各留一个空位。']);
    if (r.sessions>=5 && r.depth?.[0]/r.sessions>.55) list.push(['把验收要求放进第一句',fmt(r.depth?.[0])+' 场只发了一条消息',
      '对于希望一次完成的请求，先说用途和读者，再给一个合格结果的例子。']);
    if (r.longest>=6 && !list.length) list.push(['试试先定一份提纲','单场最多 '+fmt(r.longest)+' 轮',
      '先把结果拆成几步，逐步核对。下次可以比较，哪些步骤还需要反复说明。']);
    return list;
  }

  // One timing source for the interactive reader and the local MP4. Eight
  // beats make exactly 128 frames and 200 AAC blocks at 48 kHz per chapter.
  const FPS = 30, FRAMES = 128;
  const titles = {
    cover:'年度年轮', phrase:'常说的话', cloud:'心智词云', intent:'协作方向', tools:'常用工具',
    model:'常用模型', tokens:'Token 用量', months:'月度轨迹', calendar:'忙碌时刻', depth:'多轮跟进',
    radar:'协作画像', advice:'下次试试', finale:'年度分享卡'
  };
  const modelNames = new Set(['GPT','Claude','Kimi','Gemini','DeepSeek','Qwen','GLM','Grok','Llama']);
  function details(report) {
    const x = report.insights || {}, original = report.archive;
    const model = original && /^[a-z0-9.-]{1,24}$/i.test(original.model || '')
      ? {name:original.model,count:original.modelCount} : safeList(x.models,modelNames,1,1)[0];
    const modelSessions = original?.withModel ?? x.modelSessions;
    const tokenSessions = original?.withTokens ?? x.tokenSessions;
    const tokens = original?.tokens ?? x.tokens, peakTokens = original?.peak ?? x.peakTokens;
    const words = (x.wordCloud || []).filter(w=>w.count>=2 && /^[\p{Script=Han}a-z0-9]{1,18}$/iu.test(w.name));
    const radar = x.radar?.length===8 ? x.radar : [];
    return {words,radar,model,modelSessions,tokenSessions,tokens,peakTokens,
      archive:original?.sessions, tips:tips(report)};
  }
  function plan(report) {
    const view = makeView(report), d = details(report);
    const cloud = d.words.length>=3;
    const enabled = {
      cover:true, phrase:true, cloud, intent:!!(view.topIntent || view.topTopic),
      tools:!!view.topTool && view.topTool.name!=='其他工具',
      model:d.model && d.modelSessions>0, tokens:d.tokens>0 && d.tokenSessions>0,
      months:view.months.filter(Boolean).length>1, calendar:true, depth:true,
      radar:d.radar.filter(a=>a.count>0).length>=2, advice:d.tips.length>0, finale:true
    };
    const scenes = report.short
      ? ['cover','phrase',cloud?'cloud':enabled.intent?'intent':enabled.tools?'tools':'months','calendar','depth','finale'].filter(k=>enabled[k])
      : Object.keys(titles).filter(k=>enabled[k]);
    const frames = scenes.length*FRAMES;
    const labels = scenes.map(k=>k==='phrase' && !view.signature && view.nudgeCount<3 && !view.topPhrase ? '对话的开头' : titles[k]);
    return {scenes,labels,frames,duration:frames/FPS,step:FRAMES/FPS,fps:FPS};
  }

  // Pack once using actual glyph widths. Never reposition type during playback.
  function layoutCloud(ctx,words,width=592,height=584,limit=36) {
    if (!words?.length) return [];
    const placed = [], max = words[0].count, min = words[Math.min(limit,words.length)-1].count;
    ctx.save();
    for (const item of words.slice(0,limit)) {
      const weight = item.count>=.6*max ? 650 : 550;
      const t = max===min ? .34 : (item.count-min)/(max-min);
      let size = Math.round(29+61*Math.pow(t,.85));
      let box;
      for (;size>=26 && !box;size-=4) {
        ctx.font=font(size,weight);
        const w=Math.ceil(ctx.measureText(item.name).width)+18, h=Math.ceil(size*1.14)+9;
        if (w>width) continue;
        for (let i=0;i<1700;i++) {
          const a=i*.88, r=8.4*Math.sqrt(i);
          const x=Math.round(width/2+r*Math.cos(a)), y=Math.round(height/2+r*Math.sin(a)*height/width);
          if (x-w/2<0 || x+w/2>width || y-h/2<0 || y+h/2>height) continue;
          if (placed.some(b=>Math.abs(x-b.x)*2<w+b.w && Math.abs(y-b.y)*2<h+b.h)) continue;
          box={...item,x,y,w,h,size,weight};
          break;
        }
      }
      if (box) placed.push(box);
    }
    ctx.restore();
    return placed;
  }
  function radarPoints(rows,radius) {
    const peak=Math.max(1,...rows.map(a=>a.count));
    return rows.map(({name,count},i)=>{
      const a=i*Math.PI/4-Math.PI/2;
      return {name,count,r:count/peak,x:Math.cos(a)*radius,y:Math.sin(a)*radius};
    });
  }
  const tokenLabel = n => n>=1e8 ? (n/1e8).toFixed(2)+' 亿' : n>=1e4 ? (n/1e4).toFixed(1)+' 万' : fmt(n);
  const ratio = (n,d) => n>0 && n/d<.0005 ? '不到 0.1%' : fmt(n/d*100)+'%';


  function create(canvas, report, isDemo) {
    const C = WrappedThemes.get(report.theme);
    const DAY_COLORS = [C.violet,C.orchid,C.aqua];
    const timeline = plan(report);
    const ctx = canvas.getContext('2d',{alpha:false});
    const view = {...makeView(report, isDemo),...details(report)};
    view.signal = buildSignal(view.daily);
    view.traceFactory = globalThis.ringTraces(view.signal,C.ring);
    view.layout = layoutCloud(ctx,view.words);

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
      WrappedThemes.paint(ctx,C,W,H,seconds,scene,Math.exp(-7*mod1(seconds/BEAT)));
      if (C.id!=='aurora') return;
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

    function drawHeader(ctx, view, section, seconds) {
      const pulse = .6 + .4 * Math.exp(-7 * mod1(seconds * BPM / 60));
      circle(ctx, 78, 72, 13, C.aqua, .95, 1.2);
      circle(ctx, 78, 72, 7, C.orchid, pulse, 0, true);
      text(ctx, 'Context Wrapped', 103, 79, 20, C.pale, 650);
      const tag = view.byline;
      fitText(ctx, tag, 648, 79, 332, 20, 16, C.aqua, 600, 'right');
      rule(ctx, 72, 119, 648, C.line, .8);
      const cutoff = view.cutoffDate;
      const cutoffText = cutoff
        ? `统计截至 ${cutoff.getUTCFullYear()} 年 ${cutoff.getUTCMonth() + 1} 月 ${cutoff.getUTCDate()} 日`
        : `统计截至 ${view.year} 年（暂无活动日）`;
      text(ctx, cutoffText, 72, 1206, 19, C.muted, 450);
      text(ctx, section, 648, 1206, 19, C.muted, 500, 'right');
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
      // Month marks and day ticks remain fixed while the inner contours drift.
      circle(ctx, cx, cy, 262 * scale, C.line, .78, 1.1);
      circle(ctx, cx, cy, 252 * scale, C.line, .35, .8);
      const starts = monthStarts(view.year), signal = view.signal;
      for (let i = 0; i < view.daysInYear; i++) {
        const angle = Math.PI * 2 * i / view.daysInYear - Math.PI / 2;
        const strength = signal[i];
        const r1 = 258, r2 = 262 + strength * 31;
        const color = strength ? DAY_COLORS[starts.findIndex(day=>day>i)%3] : C.line;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r1 * scale, cy + Math.sin(angle) * r1 * scale);
        ctx.lineTo(cx + Math.cos(angle) * r2 * scale, cy + Math.sin(angle) * r2 * scale);
        ctx.strokeStyle = color; ctx.globalAlpha = opacity * (strength ? .82 : .28); ctx.lineWidth = 1.45 * scale; ctx.stroke();
      }
      ctx.globalAlpha = opacity;
      const traceFactory = view.traceFactory;
      drawExternalTraces(ctx, traceFactory, seconds, beat, scale, cx, cy);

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
        text(ctx, fmt(view.days), cx, cy + 15 * scale, 43 * scale, C.ink, 620, 'center');
        text(ctx, '活跃日', cx, cy + 34 * scale, 15, C.orchid, 500, 'center', opacity);
      }
      ctx.restore();
    }

    function chapter(ctx, name, progress = 0) {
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
        fitText(ctx, item.value, x + (i ? 20 : 0), y, 156, options.valueSize ?? 34, 21, item.color ?? C.ink, 600, 'left');
        text(ctx, item.label, x + (i ? 20 : 0), y + 31, 21, C.muted, 450);
      });
    }

    function drawCover(ctx, view, seconds, progress) {
      chapter(ctx, `${view.year} · 年度协作年轮`, progress);
      text(ctx, '我和 AI 的', 72, 272, 67, C.ink, 600, 'left');
      text(ctx, '一年。', 72, 350, 67, C.ink, 600, 'left');
      text(ctx, `${fmt(view.sessions)} 场对话 · ${fmt(view.total)} 条输入`, 74, 401, 26, C.muted, 500);
      drawWheel(ctx, view, seconds, 360, 731, .93, true, 1);
      drawStatsRow(ctx, [
        {value: fmt(view.days), label: '活跃日', color: C.aqua},
        {value: fmt(view.streak), label: '最长连续天数', color: C.orchid},
        {value: fmt(view.longest), label: '最长单场输入', color: C.ink}
      ], 1065, {valueSize: 38});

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
      const colors = [C.aqua,C.ring[4],C.ring[2],C.orchid];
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
      chapter(ctx, view.signature || view.nudgeCount >= 3 || view.topPhrase ? '常说的话' : '对话的开头',progress);
      if (view.signature) {
        const lines = quoteLines(view.signature.phrase,ctx,555,54);
        text(ctx,'我对 AI 说过',72,281,34,C.muted,550);
        let y=397;
        lines.forEach((line,i)=>{
          fitText(ctx,line,68,y,558,65,32,i ? C.orchid : C.ink,650,'left');
          y+=85;
        });
        fitText(ctx,fmt(view.signature.count)+' 次',72,652,540,103,55,C.aqua,650,'left');
        text(ctx,'同一句话，出现在 '+fmt(view.signature.sessions)+' 场对话里。',74,707,25,C.ink,500);
        if (view.nudgeCount>=3) fitText(ctx,'另外 '+fmt(view.nudgeCount)+' 次，我只说了「继续」或类似的话。',74,761,574,23,18,C.muted,500);
      } else if (view.nudgeCount >= 3 || view.topPhrase) {
        const nudge = view.nudgeCount>=3;
        const phrase = nudge ? '继续' : view.topPhrase.name;
        text(ctx,nudge?'我只说了一句':'我常用的词',72,300,40,C.ink,550);
        fitText(ctx,'「'+phrase+'」',60,460,555,102,36,C.orchid,650,'left');
        fitText(ctx,fmt(nudge?view.nudgeCount:view.topPhrase.count)+' 次',72,644,560,88,39,C.aqua,640,'left');
        text(ctx,nudge?'包括 continue 等意思相近的短句。':'按提到这个词的短消息计数。',74,701,26,C.muted,500);
      } else {
        text(ctx,'打开一场新对话',72,298,43,C.ink,560);
        fitText(ctx,fmt(view.sessions)+' 次',72,468,558,96,40,C.aqua,650,'left');
        const follows=view.total-view.sessions;
        text(ctx,follows ? '第一句之后，我又问了' : '每一次，都从一句话开始。',72,608,30,C.ink,500);
        if (follows) fitText(ctx,fmt(follows)+' 次',72,728,555,76,38,C.orchid,600,'left');
      }
      drawRibbon(ctx,seconds,960,view.signature?.count || view.nudgeCount || view.total);
    }

    function drawIntentScene(ctx, view, seconds, progress) {
      const primary = view.topIntent || view.topTopic;
      const rows = view.topIntent ? view.intents : view.topics;
      chapter(ctx, '聊得最多的事',progress);
      text(ctx,view.topIntent?'我最常请 AI':'我最常聊到',72,295,43,C.ink,550);
      fitText(ctx,primary.name,67,435,555,106,45,C.orchid,640,'left');
      text(ctx,fmt(primary.count)+' 条消息提到这件事。',74,500,28,C.ink,500);
      if (view.topTopic && view.topIntent) {
        text(ctx,'常聊的主题',74,621,24,C.muted,500);
        fitText(ctx,view.topTopic.name,72,691,556,46,30,C.aqua,550,'left');
      }
      const peak = Math.max(1,...rows.map(row=>row.count));
      rows.slice(0,4).forEach((row,i)=>{
        const y = 800 + i*88;
        text(ctx,row.name,72,y,24,C.ink,500);
        text(ctx,fmt(row.count)+' 条',628,y,23,C.pale,500,'right');
        const rise = .18+.82*ease((seconds/BEAT-i*.23)/1.35);
        const width = 556*row.count/peak*rise;
        ctx.fillStyle = C.dim2; ctx.fillRect(72,y+20,556,8);
        ctx.fillStyle = [C.aqua,C.orchid,C.violet,C.aqua][i];
        ctx.fillRect(72,y+20,width,8);
        if (width>8) circle(ctx,72+width, y+24,5+2*Math.sin(seconds*6-i),C.ink,.87,0,true);
      });
    }


    function drawCalendarScene(ctx, view, seconds, progress) {
      chapter(ctx, '最忙的时刻', progress);
      text(ctx, '最忙的那一天', 72, 258, 43, C.ink, 560, 'left');
      if (view.peakDay >= 0) {
        const date = new Date(Date.UTC(view.year, 0, view.peakDay + 1));
        const dateText = `${String(date.getUTCMonth() + 1).padStart(2,'0')} · ${String(date.getUTCDate()).padStart(2,'0')}`;
        fitText(ctx,dateText,72,401,317,97,64,C.ink,600);
        text(ctx, `${fmt(view.peakCount)} 条输入`, 77, 470, 27, C.aqua, 560, 'left');
        text(ctx, `${date.getUTCMonth() + 1} 月的每日轨迹`, 76, 560, 23, C.muted, 450);
        drawPeakMonth(ctx, view, date.getUTCMonth(), view.peakDay, seconds, 660);
      } else {
        text(ctx, '这一年还没有可识别的活跃日。', 72, 410, 27, C.ink, 520);
      }
      drawHourDial(ctx, view, seconds, 527, 351);
      text(ctx, '这一年，深夜发出的消息', 72, 883, 28, C.muted, 450);
      text(ctx, fmt(view.night)+' 条', 72, 1004, 85, C.orchid, 580, 'left');
      text(ctx, '23:00 至次日 04:59', 75, 1057, 25, C.muted, 450);

    }

    function drawHourDial(ctx, view, seconds, cx, cy) {
      const max = Math.max(1, ...view.hours), peak = view.hours.reduce((best, value, index, all) => value > all[best] ? index : best, 0);
      const beat = seconds * BPM * Math.PI * 2 / 60;
      circle(ctx, cx, cy, 114, C.violet, .65, 1);
      for (let hour = 0; hour < 24; hour++) {
        const angle = hour / 24 * Math.PI * 2 - Math.PI / 2;
        const strength = view.hours[hour] / max;
        const motion = .86 + .14 * ((Math.sin(beat - hour * .55) + 1) / 2);
        const inner = 69, outer = inner + Math.max(3, 39 * strength * motion);
        ctx.save(); ctx.globalAlpha = hour === peak ? 1 : .46 + .4 * strength;
        ctx.strokeStyle = hour === peak ? C.aqua : (hour < 6 || hour >= 22 ? C.orchid : C.violet);
        ctx.lineWidth = hour === peak ? 2.4 : 1.7;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer); ctx.stroke(); ctx.restore();
      }
      const hour = String(peak).padStart(2,'0');
      text(ctx, hour+' 时', cx, cy + 1, 27, C.ink, 600, 'center');
      text(ctx, '最活跃', cx, cy + 34, 21, C.muted, 450, 'center');
    }

    function drawPeakMonth(ctx, view, month, peakDay, seconds, y) {
      const starts = monthStarts(view.year), first = starts[month], days = starts[month + 1] - first;
      const left = 72, width = 576, gap = 4, barW = (width - gap * (days - 1)) / days;
      const max = Math.max(1, ...view.daily.slice(first, first + days));
      for (let d = 0; d < days; d++) {
        const value = view.daily[first + d], x = left + d * (barW + gap);
        const pulse = .19+.81*ease((seconds/BEAT - d*.045)/1.1);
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
      chapter(ctx, '长短之间',progress);
      const deep = view.deepSessions>0;
      const n = deep ? view.deepSessions : view.longest;
      text(ctx,deep?'超过 20 轮的长对话':'聊得最久的那一次',72,296,42,C.ink,550);
      fitText(ctx,fmt(n)+(deep?' 场':' 轮'),70,454,556,124,44,C.aqua,640,'left');
      const fact = deep ? '占了全部输入的 '+view.deepShare+'%' : '总共聊过 '+fmt(view.sessions)+' 场';
      fitText(ctx,fact,72,558,554,44,29,C.orchid,570,'left');
      if (deep) {
        const share = view.deepSessions/Math.max(view.sessions,1);
        const bars = [['会话占比',share],['输入占比',view.deepInputs/Math.max(view.total,1)]];
        bars.forEach(([label,ratio],i)=>{
          const y=736+i*153;
          text(ctx,label,72,y,26,C.ink,500);
          text(ctx,(ratio>0&&ratio<.0005?'<0.1':fmt(ratio*100))+'%',628,y,29,i?C.orchid:C.aqua,600,'right');
          const part=.24+.76*ease((seconds/BEAT-i*.35)/1.5);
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


    function drawFinale(ctx, view, seconds, progress) {
      chapter(ctx, '我的年度记录', progress);
      const quote=view.signature?.phrase;
      const heading=quote && [...quote].length<=20 ? '「'+quote+'」' : view.topPhrase ? '「'+view.topPhrase.name+'」' : '明年，我们接着聊。';
      text(ctx, view.year+' 年，留给自己的一句话', 72, 275, 35, C.muted, 550);
      fitText(ctx,heading,61,370,600,63,24,C.ink,640);
      drawWheel(ctx, view, seconds, 360, 689, .88, true, 1);
      drawStatsRow(ctx, [
        {value: fmt(view.total), label: '条输入', color: C.aqua},
        {value: fmt(view.sessions), label: '场会话', color: C.orchid},
        {value: fmt(view.streak), label: '最长连续天数', color: C.ink}
      ], 1032, {valueSize: 41});
      const summary=[view.topTool?.name,view.topIntent?.name,view.topTopic?.name].filter(Boolean);
      if (summary.length) fitText(ctx,summary.join('   /   '),72,1141,575,27,20,C.aqua,550);
    }

    function drawCloud(ctx,v,t,p) {
      chapter(ctx, '心智词云',p);
      text(ctx,'这一年，我常提到',72,288,47,C.ink,600);
      const colors=[C.ink,C.aqua,C.violet,C.orchid,C.muted];
      // Only the satellites move. Every word has a measured, fixed slot.
      for (let j=0;j<3;j++) {
        const a=t*(j%2?-.4:.5)+j*Math.PI*2/3;
        circle(ctx,360,657,313+j*8,C.line,.38,1);
        circle(ctx,360+Math.cos(a)*(313+j*8),657+Math.sin(a)*(313+j*8),4+j,C.orchid,.9,0,true);
      }
      for (const b of v.layout) {
        text(ctx,b.name,64+b.x,365+b.y+Math.round(b.size*.34),b.size,colors[b.group]||C.ink,b.weight,'center');
      }
      const main=v.words[0];
      fitText(ctx,'「'+main.name+'」出现在 '+fmt(main.count)+' 条输入里。',66,1052,586,33,22,C.ink,600);
      text(ctx,'同一条消息内，每个词只计一次。',72,1114,24,C.muted,450);
    }

    function drawTools(ctx,v,t,p) {
      chapter(ctx, '常用工具',p);
      text(ctx,'最常用的 AI 搭档',72,289,42,C.ink,550);
      fitText(ctx,v.topTool.name,68,435,582,105,38,C.aqua,650);
      text(ctx,fmt(v.topTool.count)+' 条输入，占全年 '+ratio(v.topTool.count,v.total),74,505,29,C.ink,500);
      const rows=v.tools;
      rows.forEach((row,i)=>{
        const y=661+92*i, len=573*row.count/rows[0].count;
        text(ctx,row.name,72,y,26,C.ink,550);
        text(ctx,fmt(row.count),646,y,26,C.muted,500,'right');
        ctx.fillStyle=C.dim2;
        ctx.fillRect(72,y+22,576,13);
        ctx.fillStyle=[C.aqua,C.orchid,C.violet,C.ink,C.muted][i];
        const width=Math.max(3,len*(.19+.81*ease((t-.07*i)/.82)));
        ctx.fillRect(72,y+22,width,13);
        circle(ctx,72+width, y+28,8+2*Math.sin(t*6-i),ctx.fillStyle,1,0,true);
      });
      if (rows.length<3) drawRibbon(ctx,t,975,v.total);
      else text(ctx,'按我发出的消息条数排序',72,1136,23,C.muted,450);
    }

    function drawModel(ctx,v,t,p) {
      chapter(ctx, '常用模型',p);
      text(ctx,v.archive?'最常出现的模型':'最常出现的模型系列',72,280,40,C.ink,550);
      fitText(ctx,v.model.name,70,392,578,83,34,C.aqua,650);
      const x=360,y=704;
      circle(ctx,x,y,245,C.bg,.9,0,true);
      for(let i=0;i<44;i++) {
        const radius=115+i*3;
        circle(ctx,x,y,radius,C.line,.7,1.2);
        const start=t*1.1+i*.013;
        for (const a of [start,start+Math.PI]) {
          ctx.save(); ctx.globalAlpha=.32+.4*Math.pow(Math.sin(i*.086),2);
          ctx.beginPath(); ctx.arc(x,y,radius,a,a+.36+.22*Math.sin(i*.07));
          ctx.strokeStyle=i<22?C.orchid:C.aqua;ctx.lineWidth=1.9;ctx.stroke();ctx.restore();
        }
      }
      circle(ctx,x,y,108,C.aqua,1,0,true);
      fitText(ctx,fmt(v.model.count),x,y+10,176,61,26,C.bg,650,'center');
      text(ctx,'场会话',x,y+52,24,C.bg,600,'center');
      fitText(ctx,fmt(v.modelSessions)+' 场有模型记录，其中 '+ratio(v.model.count,v.modelSessions)+' 用过它。',72,1042,576,30,22,C.ink,550);
      fitText(ctx,v.archive?'原档共 '+fmt(v.archive)+' 场，含没有文字的会话。':'同一场会话可能用到多个系列。',72,1103,580,24,20,C.muted,450);
    }

    function drawTokens(ctx,v,t,p) {
      chapter(ctx, 'Token 用量',p);
      text(ctx,'有用量记录的对话',72,284,42,C.ink,550);
      fitText(ctx,tokenLabel(v.tokens),68,439,580,112,38,C.orchid,650);
      text(ctx,'Token',73,507,37,C.ink,550);
      const share=v.tokenSessions/(v.archive || v.sessions);
      for (let i=0;i<80;i++) {
        const lit=i<Math.round(80*share*(.18+.82*ease(t/.95)));
        const h=lit?112+40*Math.sin(i*.12-t*2.5)+24*Math.cos(i*.22+t*2):50;
        ctx.fillStyle=lit?C.aqua:C.line;
        ctx.fillRect(72+7.21*i,686-h/2,4.4,h);
      }
      fitText(ctx,(v.archive?'原档 ':'')+fmt(v.archive || v.sessions)+' 场会话里，有 '+fmt(v.tokenSessions)+' 场记录用量。',72,853,585,28,20,C.ink,500);
      text(ctx,'单场最高',72,990,26,C.muted,500);
      fitText(ctx,tokenLabel(v.peakTokens)+' Token',71,1074,584,53,25,C.aqua,600);
      text(ctx,'只汇总已记录的用量，缺失部分不估算。',72,1132,22,C.muted,450);
    }

    function drawMonthsScene(ctx,v,t,p) {
      chapter(ctx, '月度轨迹',p);
      const peak=v.months.indexOf(v.maxMonth);
      text(ctx,'消息最多的月份',72,280,42,C.ink,560);
      text(ctx,(peak+1)+' 月',66,441,122,C.aqua,650);
      text(ctx,fmt(v.maxMonth)+' 条输入，占全年 '+ratio(v.maxMonth,v.total),72,513,30,C.ink,500);
      const start=monthStarts(v.year);
      for (let i=0;i<12;i++) {
        const x=73+i*48, h=Math.max(3,331*v.months[i]/v.maxMonth*(.22+.78*ease((t-i*.05)/.8)));
        ctx.fillStyle=i===peak?C.aqua:v.months[i]?C.violet:C.line;
        ctx.fillRect(x,936-h,38,h);
        text(ctx,String(i+1).padStart(2,'0'),x+19,982,21,i===peak?C.aqua:C.muted,500,'center');
      }
      const n=v.daily.slice(start[peak],start[peak+1]).filter(Boolean).length;
      fitText(ctx,'这个月有 '+n+' 个活跃日，平均每天 '+fmt(v.maxMonth/Math.max(1,n))+' 条。',72,1084,579,28,22,C.ink,500);
      text(ctx,'平均值只计算有记录的日子。',72,1130,22,C.muted,450);
    }

    function drawRadar(ctx,v,t,p) {
      chapter(ctx, '协作画像',p);
      const top=v.radar.reduce((a,b)=>a.count>=b.count?a:b);
      text(ctx,'我的八个协作方向',72,282,44,C.ink,560);
      fitText(ctx,'最常聊到的是'+top.name+'，共 '+fmt(top.count)+' 条。',72,354,580,32,23,C.aqua,560);
      const cx=360,cy=713,points=radarPoints(v.radar,194);
      function outline(scale,color,area=false) {
        ctx.beginPath();
        points.forEach(({x,y,r},i)=>{
          const k=scale*(area?r:1);
          if(!i) ctx.moveTo(cx+x*k,cy+y*k); else ctx.lineTo(cx+x*k,cy+y*k);
        });
        ctx.closePath(); ctx.strokeStyle=color; ctx.lineWidth=area?3.5:1.35;ctx.stroke();
        if(area) {
          ctx.save();ctx.globalAlpha=.17;ctx.fillStyle=color;ctx.fill();ctx.restore();
        }
      }
      points.forEach(({x,y,name,count})=>{
        ctx.strokeStyle=C.line;ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+x,cy+y);ctx.stroke();
        text(ctx,name,cx+x*1.28,cy+y*1.29-6,24,C.ink,550,'center');
        text(ctx,fmt(count),cx+x*1.28,cy+y*1.29+29,23,C.muted,500,'center');
      });
      for(let i=1;i<=4;i++) outline(i/4,C.line);
      const reveal=.26+.74*ease(t/.85);
      outline(reveal,C.aqua,true);
      points.forEach(({x,y,r},i)=>{
        if(r) circle(ctx,cx+x*r*reveal,cy+y*r*reveal,6+1.6*Math.sin(t*4-i),C.orchid,1,0,true);
      });
      text(ctx,'按提到各方向的输入条数统计。',72,1084,26,C.ink,500);
      text(ctx,'一条可以涉及多个方向，最长轴代表最高频次。',72,1133,22,C.muted,450);
    }

    function drawAdvice(ctx,v,t,p) {
      chapter(ctx, '下次试试',p);
      const [title,evidence,copy]=v.tips[0];
      fitText(ctx,evidence,72,302,576,34,25,C.muted,550);
      fitText(ctx,title,70,465,580,62,34,C.aqua,640);
      wrapped(ctx,copy,73,603,562,33,55,C.ink,500,4);
      drawRibbon(ctx,t,1001,v.total);
    }


    const draws = {
      cover:drawCover, phrase:drawSignatureScene, cloud:drawCloud, intent:drawIntentScene,
      tools:drawTools, model:drawModel, tokens:drawTokens, months:drawMonthsScene,
      calendar:drawCalendarScene, depth:drawDepthScene, radar:drawRadar,
      advice:drawAdvice, finale:drawFinale
    };
    return function draw(seconds) {
      const time = clamp(num(seconds),0,timeline.duration);
      const frame = Math.min(timeline.frames-1,Math.floor(time*FPS+1e-7));
      const index = Math.floor(frame/FRAMES);
      const elapsed = (frame%FRAMES)/FPS;
      const progress = (frame%FRAMES)/(FRAMES-1);
      ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      ctx.globalAlpha=1;
      drawBackdrop(ctx,index,time);
      drawHeader(ctx,view,timeline.labels[index],time);
      // Hard cuts. Only chart geometry can follow the beat. All text remains
      // on its final baseline, including frame zero and the last frame.
      draws[timeline.scenes[index]](ctx,view,elapsed,progress);
      return {frame,scene:index,progress,duration:timeline.duration};
    };
  }
  globalThis.WrappedChapters = Object.freeze({create,plan,layoutCloud,radarPoints,tips,font});
})();
