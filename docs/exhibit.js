(() => {
  'use strict';

  const MONTHS = ['1 月','2 月','3 月','4 月','5 月','6 月','7 月','8 月','9 月','10 月','11 月','12 月'];
  const MONTH_COLORS = MONTHS.map((_,i) => ['var(--orchid)','var(--aqua)','var(--violet)'][i % 3]);
  const WEEKDAYS = ['周一','周二','周三','周四','周五','周六','周日'];
  const DEPTHS = ['1 轮','2–5 轮','6–20 轮','21+ 轮'];
  const fmt = value => new Intl.NumberFormat('zh-CN').format(Number.isFinite(Number(value)) ? Number(value) : 0);
  const numeric = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  let selectedReport;
  const xml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const get = id => typeof document !== 'undefined' ? document.getElementById(id) : null;
  const put = (id, text) => { const node = get(id); if (node) node.textContent = String(text); };

  function normalizeDaily(report) {
    const year = Math.trunc(numeric(report?.year)) || 2026;
    const length = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
    const source = Array.isArray(report?.daily) ? report.daily : [];
    return Array.from({length}, (_, i) => Math.max(0, numeric(source[i])));
  }

  function traces(signal, palette=WrappedThemes.get().ring) {
    const n = signal.length;
    const points = [];
    for (let i=0; i<n; i+=2) {
      const a = Math.PI * 2 * i / n;
      let sum = 0;
      for (let k=-10; k<=10; k++) sum += signal[(i+k+n)%n] * (11-Math.abs(k));
      points.push({a, x: Math.sin(a), y: -Math.cos(a), value: sum/121});
    }
    return (time, beat, move, finish) => {
      for (let j=0; j<68; j++) {
        const t = j/67, phi = Math.PI * t;
        const swell = Math.sin(phi);
        const offset = 87 + 134*t + beat*(2.3+4*swell);
        const bend = .6 * time - phi*2.1;
        const curl = phi*1.3 - .39 * time;
        const twist = time*.27 - phi*.6;
        const ripple = time*.5 - phi*3;
        for (let k=0;k<points.length;k++) {
          const {a, x, y, value} = points[k];
          const shape = 27*Math.sin(a*3+bend) + 14*Math.cos(a*5+curl) + 9*Math.sin(a*7+twist);
          const r = Math.min(255, Math.max(74, offset + (14+19*t)*value + swell*shape + 9*Math.cos(a*2+ripple)));
          move(450+x*r, 340+y*r, k===0);
        }
        finish(palette[Math.floor(j * palette.length/68)]);
      }
    };
  }

  // The outside ticks are calendar days. The inner loops follow a smoothed
  // moving window, preserving broad changes without hiding isolated spikes.
  function artSVG(report,transparent=false) {
    const daily = normalizeDaily(report);
    const n = daily.length, year = Math.trunc(numeric(report?.year)) || 2026;
    const peak = Math.max(1, ...daily);
    const signal = daily.map(v => Math.sqrt(v / peak));
    const tau = 2 * Math.PI;
    const at = (i, r) => {
      const a = tau * i / n - Math.PI / 2;
      return (450 + r * Math.cos(a)).toFixed(1) + ' ' + (340 + r * Math.sin(a)).toFixed(1);
    };
    const start = [0];
    for (let m = 1; m <= 12; m++) start.push((Date.UTC(year,m) - Date.UTC(year,0)) / 86400000);
    const theme = WrappedThemes.get(report.theme);
    const out = ['<svg class="annual-art" xmlns="http://www.w3.org/2000/svg" width="900" height="680" viewBox="0 0 900 680" role="img" aria-labelledby="annual-art-title annual-art-desc">',
      '<title id="annual-art-title">' + year + ' 年的协作年轮</title>',
      '<desc id="annual-art-desc">中心是活跃天数。外圈从顶部开始，顺时针每天一条刻度，长度随输入量的平方根增加。内圈表现三周内的活动变化。</desc>',
      transparent ? '' : '<rect width="900" height="680" fill="' + theme.bg + '"/>',
      '<g class="still-rings" fill="none" stroke-linejoin="round">'];
    let path = [];
    traces(signal,theme.ring)(0, 0, (x,y,start) => {
      path.push((start?'M':'L') + x.toFixed(1) + ' ' + y.toFixed(1));
    }, color => {
      out.push('<path d="' + path.join('') + 'Z" stroke="' + color + '" stroke-width="1.45"/>');
      path = [];
    });
    out.push('</g><g class="outer-bars" fill="none" stroke-linecap="round">');
    for (let m = 0; m < 12; m++) {
      for (let i=start[m]; i<start[m+1]; i++) {
        const len = signal[i] * 42;
        const color = daily[i] ? [theme.orchid,theme.aqua,theme.violet][m%3] : theme.line;
        out.push('<path d="M' + at(i,259) + 'L' + at(i,262+len) + '" stroke="' + color + '" stroke-width="2.45"/>');
      }
    }
    out.push('</g><g font-family="Helvetica Neue,Arial,sans-serif" text-anchor="middle" fill="'+theme.muted+'">');
    for(let m=0;m<12;m++){
      const [x,y]=at((start[m]+start[m+1])/2,314).split(' ');
      out.push('<text x="'+x+'" y="'+y+'" dy="5" font-size="15" letter-spacing="1.8">'+String(m+1).padStart(2,'0')+'</text>');
    }
    out.push('<text x="450" y="357" fill="'+theme.ink+'" font-size="62" font-weight="600" letter-spacing="-3">' + numeric(report.days) + '</text>',
      '<text x="450" y="384" font-size="11.5" letter-spacing="1.9" fill="'+theme.orchid+'">ACTIVE DAYS</text>',
      '<text x="450" y="296" font-size="14" letter-spacing="3" fill="'+theme.aqua+'">' + year + '</text>',
      '</g></svg>');
    return out.join('');
  }

  function outerBars(report, theme) {
    const daily = normalizeDaily(report || {});
    const n = daily.length;
    const year = Math.trunc(numeric(report?.year)) || 2026;
    const peak = Math.max(1, ...daily);
    const tau = 2 * Math.PI;
    const CX = 450, CY = 340;
    const R0 = 259, R_BASE = 262, MAX_R1 = 304, MAX_CAP_R = 305.5, CAP_RADIUS = 0.9;
    const t = theme || (globalThis.WrappedThemes ? WrappedThemes.get(report?.theme) : {
      orchid: '#ed89e1', aqua: '#8fe5ee', violet: '#9e7cee', line: '#604d74'
    });
    const accents = [t.orchid, t.aqua, t.violet];
    const quietColor = t.line;
    const start = [0];
    for (let m = 1; m <= 12; m++) start.push((Date.UTC(year, m) - Date.UTC(year, 0)) / 86400000);

    const cos = new Float32Array(n);
    const sin = new Float32Array(n);
    const signal = new Float32Array(n);
    const active = new Uint8Array(n);
    const colorIdx = new Uint8Array(n);
    for (let m = 0; m < 12; m++) {
      for (let i = start[m]; i < start[m + 1] && i < n; i++) colorIdx[i] = m % 3;
    }
    for (let i = 0; i < n; i++) {
      const a = tau * i / n - Math.PI / 2;
      cos[i] = Math.cos(a);
      sin[i] = Math.sin(a);
      signal[i] = Math.sqrt(daily[i] / peak);
      active[i] = daily[i] > 0 ? 1 : 0;
    }

    const boost = new Float32Array(n);
    const peakCap = new Float32Array(n);
    const peakVel = new Float32Array(n);
    const ripple = new Float32Array(n);
    const alphaLevels = [0.22, 0.29, 0.36, 0.43, 0.50, 0.55];
    let mix = 0, phase = 0, settled = true;

    function sampleBin(bins, u) {
      const len = bins.length;
      if (!len) return 0;
      const idx = Math.pow(u, 1.35) * (len - 1);
      const lo = Math.floor(idx);
      const hi = Math.min(len - 1, lo + 1);
      const frac = idx - lo;
      const c = (Number(bins[lo]) || 0) * (1 - frac) + (Number(bins[hi]) || 0) * frac;
      const prev = Number(bins[Math.max(0, lo - 1)]) || 0;
      const next = Number(bins[Math.min(len - 1, hi + 1)]) || 0;
      const v = c * 0.6 + (prev + next) * 0.2;
      return v > 1 ? 1 : v < 0 ? 0 : v;
    }

    function draw(ctx, dt = 0, audible = false, spectrum = null, energy = 0, beat = 0) {
      const rawDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
      const live = Boolean(audible);
      const energyVal = Math.max(0, Math.min(1, numeric(energy)));
      const beatVal = Math.max(0, Math.min(1, numeric(beat)));

      if (rawDt > 0) {
        if (live) {
          const step = Math.min(rawDt, 0.12);
          phase = (phase + step * 0.018) % 1;
          mix += (1 - mix) * (1 - Math.exp(-step * 10));
          const actAttack = 1 - Math.exp(-step * 20);
          const actRelease = 1 - Math.exp(-step * 7.5);
          const quietAttack = 1 - Math.exp(-step * 17);
          const quietRelease = 1 - Math.exp(-step * 6.5);
          const hasBins = Boolean(spectrum && spectrum.length);
          for (let i = 0; i < n; i++) {
            const p = (i / n + phase) * 3;
            const f = p - Math.floor(p);
            const tri = 1 - Math.abs(2 * f - 1);
            const u = 0.5 - 0.5 * Math.cos(Math.PI * tri);
            const binVal = hasBins ? sampleBin(spectrum, u) : 0;
            if (active[i]) {
              const baseLen = signal[i] * (42 - 4 * mix);
              const target = Math.min(18, binVal * 13.5 + beatVal * 3.0 + energyVal * 2.5);
              const k = target > boost[i] ? actAttack : actRelease;
              boost[i] += (target - boost[i]) * k;
              const maxLift = Math.max(0, MAX_R1 - R_BASE - baseLen);
              const visLift = Math.min(boost[i], maxLift);
              if (visLift >= peakCap[i]) {
                peakCap[i] = visLift;
                peakVel[i] = 0;
              } else {
                peakVel[i] += step * 34;
                peakCap[i] = Math.max(visLift, peakCap[i] - peakVel[i] * step);
              }
              ripple[i] = 0;
            } else {
              const wave = 0.5 + 0.5 * Math.sin(tau * (i / n * 6 - phase * 4));
              const drive = Math.min(1, binVal * 0.85 + energyVal * 0.28 + beatVal * 0.16 + wave * energyVal * 0.08);
              const target = drive > 0.005 ? Math.min(13, 2 + drive * 11) : 0;
              const k = target > boost[i] ? quietAttack : quietRelease;
              boost[i] += (target - boost[i]) * k;
              const rk = drive > ripple[i] ? quietAttack : quietRelease;
              ripple[i] += (drive - ripple[i]) * rk;
              peakCap[i] = 0;
              peakVel[i] = 0;
            }
          }
          settled = false;
        } else {
          const damp = Math.exp(-rawDt * 10);
          mix *= damp;
          let maxRes = mix;
          for (let i = 0; i < n; i++) {
            boost[i] *= damp;
            peakCap[i] *= damp;
            peakVel[i] = 0;
            ripple[i] *= damp;
            if (boost[i] > maxRes) maxRes = boost[i];
            if (peakCap[i] > maxRes) maxRes = peakCap[i];
            if (ripple[i] > maxRes) maxRes = ripple[i];
          }
          if (mix < 0.008 && maxRes < 0.02) {
            mix = 0;
            boost.fill(0);
            peakCap.fill(0);
            peakVel.fill(0);
            ripple.fill(0);
            settled = true;
          } else {
            settled = false;
          }
        }
      }

      ctx.save();
      ctx.lineWidth = 2.45;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1;

      ctx.strokeStyle = quietColor;
      ctx.beginPath();
      let hasQuietBase = false;
      for (let i = 0; i < n; i++) {
        if (active[i]) continue;
        hasQuietBase = true;
        const c = cos[i], s = sin[i];
        ctx.moveTo(CX + c * R0, CY + s * R0);
        ctx.lineTo(CX + c * R_BASE, CY + s * R_BASE);
      }
      if (hasQuietBase) ctx.stroke();

      if (mix > 0.01) {
        const mixAlpha = Math.min(1, mix);
        for (let ci = 0; ci < 3; ci++) {
          ctx.strokeStyle = accents[ci];
          for (let tier = 0; tier < alphaLevels.length; tier++) {
            let started = false;
            for (let i = 0; i < n; i++) {
              if (active[i] || colorIdx[i] !== ci || boost[i] <= 0.05) continue;
              const tIdx = Math.min(alphaLevels.length - 1, Math.floor(ripple[i] * alphaLevels.length));
              if (tIdx !== tier) continue;
              if (!started) {
                ctx.globalAlpha = alphaLevels[tier] * mixAlpha;
                ctx.beginPath();
                started = true;
              }
              const r1 = Math.min(MAX_R1, R_BASE + boost[i]);
              const c = cos[i], s = sin[i];
              ctx.moveTo(CX + c * R0, CY + s * R0);
              ctx.lineTo(CX + c * r1, CY + s * r1);
            }
            if (started) ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      for (let ci = 0; ci < 3; ci++) {
        ctx.strokeStyle = accents[ci];
        let started = false;
        for (let i = 0; i < n; i++) {
          if (!active[i] || colorIdx[i] !== ci) continue;
          if (!started) {
            ctx.beginPath();
            started = true;
          }
          const baseLen = signal[i] * (42 - 4 * mix);
          const r1 = Math.min(MAX_R1, R_BASE + baseLen + boost[i]);
          const c = cos[i], s = sin[i];
          ctx.moveTo(CX + c * R0, CY + s * R0);
          ctx.lineTo(CX + c * r1, CY + s * r1);
        }
        if (started) ctx.stroke();
      }

      if (mix > 0.05) {
        const dotAlpha = Math.min(0.9, 0.85 * mix);
        for (let ci = 0; ci < 3; ci++) {
          ctx.fillStyle = accents[ci];
          let started = false;
          for (let i = 0; i < n; i++) {
            if (!active[i] || colorIdx[i] !== ci || peakCap[i] <= 0.6) continue;
            if (!started) {
              ctx.globalAlpha = dotAlpha;
              ctx.beginPath();
              started = true;
            }
            const baseLen = signal[i] * (42 - 4 * mix);
            const capR = Math.min(MAX_CAP_R, R_BASE + baseLen + peakCap[i] + 1.8);
            const px = CX + cos[i] * capR;
            const py = CY + sin[i] * capR;
            ctx.moveTo(px + CAP_RADIUS, py);
            ctx.arc(px, py, CAP_RADIUS, 0, tau);
          }
          if (started) ctx.fill();
        }
      }

      ctx.restore();
    }

    draw.isSettled = () => settled;
    draw.reset = () => {
      mix = 0;
      boost.fill(0);
      peakCap.fill(0);
      peakVel.fill(0);
      ripple.fill(0);
      settled = true;
    };
    draw.count = n;
    return draw;
  }

  function monthNarrative(report, monthIndex) {
    const values = Array.isArray(report.months) ? report.months : [];
    const value = Math.max(0, numeric(values[monthIndex]));
    const year = Math.trunc(numeric(report.year)) || 2026;
    if (!value) return year + ' 年 ' + (monthIndex + 1) + ' 月没有可用的输入记录。';
    const offset = (Date.UTC(year, monthIndex) - Date.UTC(year, 0)) / 86400000;
    const segment = report.daily.slice(offset, offset + new Date(Date.UTC(year, monthIndex+1, 0)).getUTCDate());
    const peak = Math.max(...segment);
    const detail = report.insights?.months?.[monthIndex];
    const extra = [detail?.tool && '常用工具是 ' + detail.tool, detail?.intent && '「' + detail.intent.name + '」命中 ' + fmt(detail.intent.count) + ' 条'].filter(Boolean);
    return (monthIndex + 1) + ' 月活跃 ' + segment.filter(Boolean).length + ' 天，共输入 ' + fmt(value) + ' 次。' + (segment.indexOf(peak) + 1) + ' 日最多，共 ' + fmt(peak) + ' 次。' + (extra.length ? extra.join('，') + '。' : '');
  }

  function drawMonths(report) {
    const host = get('month-grid');
    if (!host) return;
    const values = Array.from({length: 12}, (_, i) => Math.max(0, numeric(report.months?.[i])));
    const max = Math.max(1, ...values);
    const active = values.findIndex(v => v === Math.max(...values));
    host.innerHTML = values.map((value, i) => {
      const height = value / max * 100;
      return `<button class="month-button" type="button" data-month="${i}" aria-label="${i + 1} 月，${fmt(value)} 条输入" aria-pressed="${i === active}"><span class="month-number">${fmt(value)}</span><span class="month-track"><i class="month-fill" style="min-height:${value?2:0}px;--bar-height:${height}%;--month-color:${MONTH_COLORS[i]}"></i></span><span class="month-name">${MONTHS[i]}</span></button>`;
    }).join('');
    put('month-insight', monthNarrative(report, Math.max(0, active)));
  }

  function drawHours(report) {
    const host = get('hour-chart');
    if (!host) return;
    const values = Array.from({length: 24}, (_, i) => Math.max(0, numeric(report.hours?.[i])));
    const max = Math.max(1, ...values);
    const peak = values.findIndex(v => v === Math.max(...values));
    host.innerHTML = values.map((value, i) => {
      const height = value / max * 100;
      const night = i < 8 || i >= 20;
      return `<span class="hour-column${i === peak && value ? ' is-peak' : ''}${night ? ' is-night' : ''}" style="--bar-height:${height}%" title="${String(i).padStart(2, '0')}:00 · ${fmt(value)} 条"><i class="hour-bar"></i><span class="hour-tip">${String(i).padStart(2, '0')}:00 · ${fmt(value)}</span></span>`;
    }).join('');
    const day = values.reduce((sum, value, i) => sum + (i >= 8 && i < 20 ? value : 0), 0);
    const night = values.reduce((sum, value, i) => sum + (i < 8 || i >= 20 ? value : 0), 0);
    put('peak-hour', values[peak] ? `${String(peak).padStart(2, '0')}:00 最多` : '暂无输入');
    put('day-night-insight', `08:00–19:59 ${fmt(day)} 条 · 夜间（20:00–07:59）${fmt(night)} 条。`);
  }

  function drawWeekdays(report) {
    const host = get('weekday-chart');
    if (!host) return;
    const values = Array.from({length: 7}, (_, i) => Math.max(0, numeric(report.weekdays?.[i])));
    const max = Math.max(1, ...values);
    host.innerHTML = values.map((value, i) => `<div class="weekday-row"><span class="weekday-name">${WEEKDAYS[i]}</span><span class="weekday-track"><i class="weekday-fill" style="--bar-width:${value / max * 100}%"></i></span><span class="weekday-count">${fmt(value)}</span></div>`).join('');
  }

  function drawTools(report, expanded = false) {
    const host = get('tools-chart');
    if (!host) return;
    const values = (Array.isArray(report.tools) ? report.tools : []).map(item => ({name: String(item?.name ?? '其他'), count: Math.max(0, numeric(item?.count)), action:report.insights?.toolTasks?.find(t=>t.tool===item.name)?.task})).slice(0, expanded ? undefined : 6);
    const more = get('all-tools');
    more.hidden = report.tools.length <= 6;
    more.setAttribute('aria-expanded',String(expanded));
    more.textContent = expanded ? '收起工具列表 ↑' : '查看全部 ' + report.tools.length + ' 种工具 ↓';
    if (!values.some(item => item.count)) { host.innerHTML = '<p class="empty-chart">暂无可识别的工具记录。</p>'; return; }
    const max = Math.max(1, ...values.map(item => item.count));
    const labels = {'Codex':'Codex','Claude Code':'Claude Code','Kimi Code':'Kimi Code','ChatGPT':'ChatGPT','Other':'其他'};
    host.innerHTML = values.map(item => `<div class="rank-row"><span class="rank-name">${xml(labels[item.name] ?? item.name)}</span><span class="rank-track"><i class="rank-fill" style="--bar-width:${item.count / max * 100}%"></i></span><span class="tool-action">${item.action ? xml(item.action) : '—'}</span><span class="rank-count">${fmt(item.count)}</span></div>`).join('');
  }

  function drawDepth(report) {
    const host = get('depth-chart');
    if (!host) return;
    const values = Array.from({length: 4}, (_, i) => Math.max(0, numeric(report.depth?.[i])));
    const max = Math.max(1, ...values);
    host.innerHTML = values.map((value, i) => `<div class="depth-row"><span class="depth-name">${DEPTHS[i]}</span><span class="depth-track"><i class="depth-fill" style="--bar-width:${value / max * 100}%"></i></span><span class="depth-count">${fmt(value)} 场</span></div>`).join('');
  }

  function renderReport(report, isDemo, years) {
    if (!report || typeof report !== 'object') return;
    const year = Math.trunc(numeric(report.year)) || 2026;
    selectedReport = report;
    globalThis.localControls?.(report, isDemo, years);
    put('year-title', year);
    put('stat-total', fmt(report.total));
    put('stat-days', fmt(report.days));
    put('stat-sessions', fmt(report.sessions));
    put('stat-streak', fmt(report.streak));
    put('stat-longest', fmt(report.longest));
    const art = get('artwork');
    WrappedViewer.mount(report,theme=>{
      art.style.backgroundColor=theme.bg;
      art.innerHTML = artSVG(report,true);
      const daily = normalizeDaily(report);
      const peak = Math.max(1,...daily);
      window.RingPlayer?.mount(
        art,
        traces(daily.map(n=>Math.sqrt(n/peak)),theme.ring),
        theme,
        outerBars(report,theme)
      );
    });
    const days = dailyLength(report);
    const motionBtn = get('motion-toggle');
    const movingOn = !motionBtn || motionBtn.getAttribute('aria-pressed') !== 'false';
    const musicOn = typeof document !== 'undefined' && movingOn && document.body.classList.contains('music-on');
    put('art-note', musicOn ? '外圈 ' + days + ' 天随音乐频谱律动，刻度越长表示输入越多' : '外圈 ' + days + ' 天，刻度越长表示输入越多');
    drawMonths(report);
    drawHours(report);
    drawWeekdays(report);
    drawTools(report);
    drawDepth(report);
    window.WrappedStory.draw(report);
    const collab = get('collab-intro');
    if (collab) collab.textContent = isDemo ? '工具按消息计数，会话深度按场次计数。' : `共 ${fmt(report.sessions)} 场会话。每一场按可见输入轮数归入一个区间。`;
    const note = get('report-mode-note');
    if (note) note.classList.toggle('is-demo', Boolean(isDemo));
    const label = document.querySelector('.sample-mark');
    if (label) label.classList.toggle('is-personal', !isDemo);
  }

  function dailyLength(report) { return normalizeDaily(report).length; }

  function showToast(message) {
    const node = get('toast');
    if (!node) return;
    const dialog = get('import-dialog');
    if (dialog?.open) {
      put('import-status', message);
      get('import-status').classList.remove('is-error');
      return;
    }
    node.textContent = String(message ?? '');
    node.classList.add('is-visible');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => node.classList.remove('is-visible'), 2600);
  }

  get('all-tools')?.addEventListener('click', event => drawTools(selectedReport,event.currentTarget.getAttribute('aria-expanded') !== 'true'));
  globalThis.WrappedExhibit = Object.freeze({ outerBars, artSVG, traces, normalizeDaily });
  globalThis.ringTraces = traces;
  globalThis.artSVG = artSVG;
  globalThis.renderReport = renderReport;
  globalThis.toast = showToast;
  if (typeof document !== 'undefined') document.addEventListener('click', event=>{
    const month = event.target.closest('[data-month]');
    if (month) {
      const activeMonth = Number(month.dataset.month);
      document.querySelectorAll('.month-button').forEach(item => item.setAttribute('aria-pressed', String(item === month)));
      const report = selectedReport;
      if (report) put('month-insight', monthNarrative(report, activeMonth));
      else {
        const count = month.querySelector('.month-number')?.textContent ?? '0';
        put('month-insight', `${activeMonth + 1} 月有 ${count} 条输入。`);
      }
    }
  });
})();
