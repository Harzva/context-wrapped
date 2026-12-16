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
  const get = id => document.getElementById(id);
  const put = (id, text) => { const node = get(id); if (node) node.textContent = String(text); };

  function normalizeDaily(report) {
    const length = Number(report.year) % 4 === 0 && (Number(report.year) % 100 !== 0 || Number(report.year) % 400 === 0) ? 366 : 365;
    const source = Array.isArray(report.daily) ? report.daily : [];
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
    const n = daily.length, year = Number(report.year);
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
    out.push('</g><g fill="none" stroke-linecap="round">');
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
      const peak = Math.max(1,...report.daily);
      window.RingPlayer?.mount(art,traces(report.daily.map(n=>Math.sqrt(n/peak)),theme.ring),theme);
    });
    put('art-note', '外圈 ' + dailyLength(report) + ' 天，刻度越长表示输入越多');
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

  get('all-tools').addEventListener('click', event => drawTools(selectedReport,event.currentTarget.getAttribute('aria-expanded') !== 'true'));
  globalThis.ringTraces = traces;
  globalThis.artSVG = artSVG;
  globalThis.renderReport = renderReport;
  globalThis.toast = showToast;
  document.addEventListener('click', event=>{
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
