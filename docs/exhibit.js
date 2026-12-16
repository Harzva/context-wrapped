(() => {
  'use strict';

  const MONTHS = ['1 月','2 月','3 月','4 月','5 月','6 月','7 月','8 月','9 月','10 月','11 月','12 月'];
  const MONTH_COLORS = MONTHS.map((_,i) => ['#a54ab2', '#4999ab', '#8054c7'][i % 3]);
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

  const palette = ['#fa9fe4','#e779dd','#ba85ff','#a796ff','#90caff','#92eff2','#b7f6fb'];
  function traces(signal) {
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
  function artSVG(report) {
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
    const ink = '#21152f';
    const out = ['<svg class="annual-art" xmlns="http://www.w3.org/2000/svg" width="900" height="680" viewBox="0 0 900 680" role="img" aria-labelledby="annual-art-title annual-art-desc">',
      '<title id="annual-art-title">' + year + ' 年的协作年轮</title>',
      '<desc id="annual-art-desc">中心是活跃天数。外圈从顶部开始，顺时针每天一条刻度，长度随输入量的平方根增加。内圈表现三周内的活动变化。</desc>',
      '<rect width="900" height="680" fill="' + ink + '"/>',
      '<g class="still-rings" fill="none" stroke-linejoin="round">'];
    let path = [];
    traces(signal)(0, 0, (x,y,start) => {
      path.push((start?'M':'L') + x.toFixed(1) + ' ' + y.toFixed(1));
    }, color => {
      out.push('<path d="' + path.join('') + 'Z" stroke="' + color + '" stroke-width="1.45"/>');
      path = [];
    });
    out.push('</g><g fill="none" stroke-linecap="round">');
    for (let m = 0; m < 12; m++) {
      for (let i=start[m]; i<start[m+1]; i++) {
        const len = signal[i] * 42;
        const color = daily[i] ? ['#e897e4','#99e9f2','#ba9eff'][m%3] : '#645576';
        out.push('<path d="M' + at(i,259) + 'L' + at(i,262+len) + '" stroke="' + color + '" stroke-width="2.45"/>');
      }
    }
    out.push('</g><g font-family="Helvetica Neue,Arial,sans-serif" text-anchor="middle" fill="#e0d6ea">');
    for(let m=0;m<12;m++){
      const [x,y]=at((start[m]+start[m+1])/2,314).split(' ');
      out.push('<text x="'+x+'" y="'+y+'" dy="5" font-size="15" letter-spacing="1.8">'+String(m+1).padStart(2,'0')+'</text>');
    }
    out.push('<text x="450" y="357" fill="#fffbff" font-size="62" font-weight="600" letter-spacing="-3">' + numeric(report.days) + '</text>',
      '<text x="450" y="384" font-size="11.5" letter-spacing="1.9" fill="#f5c4ec">ACTIVE DAYS</text>',
      '<text x="450" y="296" font-size="14" letter-spacing="3" fill="#abedf4">' + year + '</text>',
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
    return (monthIndex + 1) + ' 月活跃 ' + segment.filter(Boolean).length + ' 天，共输入 ' + fmt(value) + ' 次。' + (segment.indexOf(peak) + 1) + ' 日最多，共 ' + fmt(peak) + ' 次。';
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

  function drawTools(report) {
    const host = get('tools-chart');
    if (!host) return;
    const values = (Array.isArray(report.tools) ? report.tools : []).map(item => ({name: String(item?.name ?? '其他'), count: Math.max(0, numeric(item?.count))})).slice(0, 6);
    if (!values.some(item => item.count)) { host.innerHTML = '<p class="empty-chart">暂无可识别的工具记录。</p>'; return; }
    const max = Math.max(1, ...values.map(item => item.count));
    const labels = {'Codex':'Codex','Claude Code':'Claude Code','Kimi Code':'Kimi Code','ChatGPT':'ChatGPT','Other':'其他'};
    host.innerHTML = values.map(item => `<div class="rank-row"><span class="rank-name">${xml(labels[item.name] ?? item.name)}</span><span class="rank-track"><i class="rank-fill" style="--bar-width:${item.count / max * 100}%"></i></span><span class="rank-count">${fmt(item.count)}</span></div>`).join('');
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
    document.querySelector('.browse-link').firstChild.textContent = isDemo ? '浏览示例 ' : '查看年报 ';
    document.querySelector('.hero-actions button').firstChild.textContent = isDemo ? '生成我的年报 ' : '预览海报 ';
    document.querySelector('.hero-actions button').dataset.action = isDemo ? 'import' : 'poster';
    document.querySelector('.hero-deck').textContent = isDemo
      ? '选取本机对话，生成你的协作年轮。看看你最常和谁聊，几点最爱提问。'
      : year + ' 年，你在 ' + fmt(report.days) + ' 天里，和 AI 展开了 ' + fmt(report.sessions) + ' 场对话，发出了 ' + fmt(report.total) + ' 条消息。';
    document.querySelector('[data-action="reset"]').hidden = !!isDemo;
    put('year-title', year);
    put('hero-mode', isDemo ? `${year} 年示例` : `${year} 年 · 本机数据`);
    put('overview-lede', isDemo
      ? `${year} 年的这份示例里，平均每个活跃日有 ${(report.total / report.days).toFixed(1)} 次输入。`
      : `${year} 年，平均每个活跃日有 ${(report.total/report.days).toFixed(1)} 次输入。`);
    put('stat-total', fmt(report.total));
    put('stat-days', fmt(report.days));
    put('stat-sessions', fmt(report.sessions));
    put('stat-streak', fmt(report.streak));
    put('stat-longest', fmt(report.longest));
    put('report-mode-note', isDemo
      ? '✳ 这些数字来自合成示例，未使用任何人的对话。'
      : `✳ ${year} 年本机汇总 · 仅统计选中的记录。未导入的月份可能显示为零。`);
    const select = get('year-select');
    if (select) {
      const available = Array.isArray(years) ? years.map(Number).filter(n => Number.isInteger(n) && n >= 2000 && n < 2100) : [];
      if (!available.includes(year)) available.push(year);
      available.sort((a, b) => b - a);
      select.innerHTML = available.map(y => `<option value="${y}">${y} 年</option>`).join('');
      select.value = String(year);
      select.disabled = available.length < 2;
    }
    const art = get('artwork');
    if (art) {
      art.innerHTML = artSVG(report);
      const peak = Math.max(1,...report.daily);
      window.RingPlayer?.mount(art, traces(report.daily.map(n=>Math.sqrt(n/peak))));
    }
    put('art-note', '外圈 ' + dailyLength(report) + ' 天，刻度越长表示输入越多');
    drawMonths(report);
    drawHours(report);
    drawWeekdays(report);
    drawTools(report);
    drawDepth(report);
    const collab = get('collab-intro');
    if (collab) collab.textContent = isDemo ? '工具按消息计数，会话深度按场次计数。' : `共 ${fmt(report.sessions)} 场会话。每一场按可见输入轮数归入一个区间。`;
    const note = get('report-mode-note');
    if (note) note.classList.toggle('is-demo', Boolean(isDemo));
    const label = document.querySelector('.sample-mark');
    if (label) label.classList.toggle('is-personal', !isDemo);
  }

  function dailyLength(report) { return normalizeDaily(report).length; }

  function callCW(name, ...args) {
    const fn = globalThis.CW?.[name];
    if (typeof fn === 'function') fn(...args);
  }

  function showToast(message) {
    const node = get('toast');
    if (!node) return;
    const dialog = get('import-dialog');
    if (dialog.open) {
      put('import-status', message);
      get('import-status').classList.remove('is-error');
      return;
    }
    node.textContent = String(message ?? '');
    node.classList.add('is-visible');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => node.classList.remove('is-visible'), 2600);
  }

  function showImport() {
    const dialog = get('import-dialog');
    if (!dialog) return;
    const status = get('import-status');
    if (status && !dialog.open) {
      status.textContent = '等待选择文件，或把文件拖到上方。';
      status.classList.remove('is-error');
    }
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
  }

  function closeImport() {
    const dialog = get('import-dialog');
    if (dialog?.open) dialog.close();

  }

  function loadState(state = {}) {
    const dialog = get('import-dialog');
    const feedback = document.querySelector('.import-feedback');
    const status = get('import-status');
    const progress = get('import-progress');
    const cancel = document.querySelector('.cancel-button');
    const busy = Boolean(state.busy);
    if (dialog) dialog.setAttribute('aria-busy', String(busy));
    if (feedback) feedback.setAttribute('aria-busy', String(busy));
    if (status && state.message !== undefined) {
      status.textContent = String(state.message ?? '');
      status.classList.toggle('is-error', Boolean(state.error));
      status.setAttribute('aria-live', state.error ? 'assertive' : 'polite');
    } else if (status && !state.error) status.classList.remove('is-error');
    if (progress) { progress.hidden = !busy; progress.toggleAttribute('aria-hidden', !busy); }
    if (cancel) cancel.hidden = !busy;
    for (const button of document.querySelectorAll('.import-actions button:not(.cancel-button), .ai-prompt button')) button.disabled = busy;
  }

  globalThis.artSVG = artSVG;
  globalThis.renderReport = renderReport;
  globalThis.showImport = showImport;
  globalThis.closeImport = closeImport;
  globalThis.loadState = loadState;
  globalThis.toast = showToast;

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (button) {
      switch (button.dataset.action) {
        case 'import': showImport(); break;
        case 'close-import': callCW('cancel'); closeImport(); break;
        case 'files': callCW('files'); break;
        case 'folder': callCW('folder'); break;
        case 'cancel': callCW('cancel'); break;
        case 'reset': callCW('reset'); break;
        case 'poster': callCW('poster'); break;
        case 'copy': callCW('copy'); break;
      }
    }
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
  get('year-select')?.addEventListener('change', event => callCW('year', Number(event.target.value)));
  get('import-dialog')?.addEventListener('cancel', () => callCW('cancel'));
})();
