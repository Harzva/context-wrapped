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
      const [x,y]=at((start[m]+start[m+1])/2,327).split(' ');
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
    const R0 = 259, R_BASE = 262, MAX_R1 = 305, MAX_CAP_R = 307.5, CAP_RADIUS = 1.45;
    const t = theme || (globalThis.WrappedThemes ? WrappedThemes.get(report?.theme) : {
      orchid: '#ed89e1', aqua: '#8fe5ee', violet: '#9e7cee', line: '#604d74', ink: '#fcf6ff'
    });
    const accents = [t.orchid, t.aqua, t.violet];
    const quietColor = t.line;
    const peakInk = t.ink || accents[0];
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
    const inward = new Float32Array(n);
    const peakCap = new Float32Array(n);
    const peakVel = new Float32Array(n);
    const alphaLevels = [0.45, 0.55, 0.65, 0.75, 0.85, 0.95];
    let mix = 0, phase = 0, shockPhase = 0, settled = true;

    function sampleBin(bins, u) {
      const len = bins.length;
      if (!len) return 0;
      const top = Math.min(len - 1, 52);
      const idx = Math.pow(u, 1.8) * top;
      const lo = Math.floor(idx);
      const hi = Math.min(len - 1, lo + 1);
      const frac = idx - lo;
      const a = Number(bins[lo]) || 0;
      const b = Number(bins[hi]) || 0;
      const lin = a * (1 - frac) + b * frac;
      const hiPeak = a > b ? a : b;
      const v = lin * 0.65 + hiPeak * 0.35;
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
          phase = (phase + step * 0.085) % 1;
          shockPhase = (shockPhase + step * (0.55 + beatVal * 1.05)) % 1;
          mix += (1 - mix) * (1 - Math.exp(-step * 11));
          const actAttack = 1 - Math.exp(-step * 32);
          const actRelease = 1 - Math.exp(-step * 13);
          const quietAttack = 1 - Math.exp(-step * 30);
          const quietRelease = 1 - Math.exp(-step * 12);
          const recoilAttack = 1 - Math.exp(-step * 34);
          const recoilRelease = 1 - Math.exp(-step * 16);
          const hasBins = Boolean(spectrum && spectrum.length);

          let bassAvg = 0, bassPeak = 0;
          if (hasBins) {
            const bEnd = Math.min(8, spectrum.length);
            for (let k = 0; k < bEnd; k++) {
              const bv = Number(spectrum[k]) || 0;
              bassAvg += bv;
              if (bv > bassPeak) bassPeak = bv;
            }
            bassAvg /= Math.max(1, bEnd);
          }
          const bassDrive = Math.min(1, bassAvg * 0.50 + bassPeak * 0.50);
          const beatPunch = Math.pow(beatVal, 1.6);
          const kickDrive = Math.min(1, beatPunch * 0.70 + Math.pow(bassDrive, 1.35) * 0.65);

          for (let i = 0; i < n; i++) {
            const frac = i / n;
            const angle = tau * frac;
            const p = (frac + phase) * 6;
            const f = p - Math.floor(p);
            const tri = 1 - Math.abs(2 * f - 1);
            const binVal = hasBins ? sampleBin(spectrum, tri) : 0;

            const shockCos = Math.cos(tau * (frac * 3 - shockPhase));
            const shockWave = shockCos > 0 ? Math.pow(shockCos, 4) * (beatPunch * 0.90 + bassDrive * 0.50) : 0;
            const spikeA = Math.abs(Math.sin(angle * 37 - phase * tau * 11 + tri * 4.2));
            const spikeB = Math.abs(Math.cos(angle * 53 + phase * tau * 8 - shockPhase * tau * 2));
            const spikeMask = 0.28 + 0.72 * Math.pow(spikeA * 0.62 + spikeB * 0.38, 1.2);
            const spectral = binVal * spikeMask;

            const localRecoil = Math.min(1, spectral * 0.65 + kickDrive * 0.60);
            const recoilTarget = kickDrive > 0.06
              ? Math.min(9, (kickDrive * 5.8 + localRecoil * 3.8 + shockWave * 2.2) * mix)
              : 0;
            const rk = recoilTarget > inward[i] ? recoilAttack : recoilRelease;
            inward[i] += (recoilTarget - inward[i]) * rk;

            if (active[i]) {
              const baseLen = signal[i] * (42 - 26 * mix);
              const maxLift = Math.max(0, MAX_R1 - R_BASE - baseLen);
              const rawTarget = spectral * 48 + shockWave * 18 + beatPunch * 11 + energyVal * 4 * spikeMask;
              const target = Math.min(maxLift, rawTarget);
              const k = target > boost[i] ? actAttack : actRelease;
              boost[i] += (target - boost[i]) * k;
              const visLift = Math.min(boost[i], maxLift);
              if (visLift >= peakCap[i]) {
                peakCap[i] = visLift;
                peakVel[i] = 0;
              } else {
                peakVel[i] += step * 82;
                peakCap[i] = Math.max(visLift, peakCap[i] - peakVel[i] * step);
              }
            } else {
              const qDrive = Math.min(1, spectral * 1.15 + shockWave * 0.52 + beatPunch * 0.24 + energyVal * 0.14 * spikeMask);
              const target = (qDrive > 0.004 || energyVal > 0.004 || beatVal > 0.004)
                ? Math.min(34, 2 + Math.pow(qDrive, 1.05) * 32)
                : 0;
              const k = target > boost[i] ? quietAttack : quietRelease;
              boost[i] += (target - boost[i]) * k;
              const visLift = Math.min(boost[i], Math.min(34, MAX_R1 - R_BASE));
              if (visLift >= peakCap[i]) {
                peakCap[i] = visLift;
                peakVel[i] = 0;
              } else {
                peakVel[i] += step * 82;
                peakCap[i] = Math.max(visLift, peakCap[i] - peakVel[i] * step);
              }
            }
          }
          settled = false;
        } else {
          const damp = Math.exp(-rawDt * 9);
          mix *= damp;
          let maxRes = mix;
          for (let i = 0; i < n; i++) {
            boost[i] *= damp;
            inward[i] *= damp;
            peakCap[i] *= damp;
            peakVel[i] = 0;
            if (boost[i] > maxRes) maxRes = boost[i];
            if (inward[i] > maxRes) maxRes = inward[i];
            if (peakCap[i] > maxRes) maxRes = peakCap[i];
          }
          if (mix < 0.008 && maxRes < 0.02) {
            mix = 0;
            boost.fill(0);
            inward.fill(0);
            peakCap.fill(0);
            peakVel.fill(0);
            settled = true;
          } else {
            settled = false;
          }
        }
      }

      ctx.save();
      ctx.lineWidth = 2.45;
      ctx.lineCap = 'round';
      ctx.globalAlpha = mix > 0.01 ? Math.max(0.28, 1 - mix * 0.65) : 1;

      ctx.strokeStyle = quietColor;
      ctx.beginPath();
      let hasQuietBase = false;
      for (let i = 0; i < n; i++) {
        if (active[i]) continue;
        hasQuietBase = true;
        const r0 = R0 - inward[i];
        const c = cos[i], s = sin[i];
        ctx.moveTo(CX + c * r0, CY + s * r0);
        ctx.lineTo(CX + c * R_BASE, CY + s * R_BASE);
      }
      if (hasQuietBase) ctx.stroke();

      if (mix > 0.01) {
        const mixAlpha = Math.min(1, mix);
        ctx.lineWidth = 2.45;
        for (let ci = 0; ci < 3; ci++) {
          ctx.strokeStyle = accents[ci];
          for (let tier = 0; tier < alphaLevels.length; tier++) {
            let started = false;
            for (let i = 0; i < n; i++) {
              if (active[i] || colorIdx[i] !== ci || boost[i] <= 0.05) continue;
              const hNorm = Math.min(1, boost[i] / 34);
              const tIdx = Math.min(alphaLevels.length - 1, Math.floor(hNorm * alphaLevels.length));
              if (tIdx !== tier) continue;
              if (!started) {
                ctx.globalAlpha = alphaLevels[tier] * mixAlpha;
                ctx.beginPath();
                started = true;
              }
              const r0 = R0 - inward[i];
              const r1 = Math.min(MAX_R1, R_BASE + boost[i]);
              const c = cos[i], s = sin[i];
              ctx.moveTo(CX + c * r0, CY + s * r0);
              ctx.lineTo(CX + c * r1, CY + s * r1);
            }
            if (started) ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      for (let ci = 0; ci < 3; ci++) {
        ctx.strokeStyle = accents[ci];
        for (let heavy = 0; heavy < 2; heavy++) {
          if (heavy === 1 && mix <= 0.15) continue;
          let started = false;
          for (let i = 0; i < n; i++) {
            if (!active[i] || colorIdx[i] !== ci) continue;
            const isPeak = mix > 0.15 && boost[i] >= 16;
            if ((heavy === 1) !== isPeak) continue;
            if (!started) {
              ctx.lineWidth = heavy === 1 ? 2.7 : 2.45;
              ctx.beginPath();
              started = true;
            }
            const baseLen = signal[i] * (42 - 26 * mix);
            const r0 = R0 - inward[i];
            const r1 = Math.min(MAX_R1, R_BASE + baseLen + boost[i]);
            const c = cos[i], s = sin[i];
            ctx.moveTo(CX + c * r0, CY + s * r0);
            ctx.lineTo(CX + c * r1, CY + s * r1);
          }
          if (started) ctx.stroke();
        }
      }

      if (mix > 0.05) {
        const accentDotAlpha = Math.min(0.92, 0.88 * mix);
        const inkDotAlpha = Math.min(0.96, 0.92 * mix);
        for (let ci = 0; ci < 3; ci++) {
          ctx.fillStyle = accents[ci];
          let started = false;
          for (let i = 0; i < n; i++) {
            if (colorIdx[i] !== ci || peakCap[i] <= 1.0) continue;
            const isHot = peakCap[i] >= 18 || peakCap[i] > boost[i] + 1.8;
            if (isHot) continue;
            if (!started) {
              ctx.globalAlpha = accentDotAlpha;
              ctx.beginPath();
              started = true;
            }
            const baseLen = active[i] ? signal[i] * (42 - 26 * mix) : 0;
            const capR = Math.min(MAX_CAP_R, R_BASE + baseLen + peakCap[i] + 2.6);
            const px = CX + cos[i] * capR;
            const py = CY + sin[i] * capR;
            ctx.moveTo(px + CAP_RADIUS, py);
            ctx.arc(px, py, CAP_RADIUS, 0, tau);
          }
          if (started) ctx.fill();
        }

        ctx.fillStyle = peakInk;
        let startedInk = false;
        for (let i = 0; i < n; i++) {
          if (peakCap[i] <= 1.0) continue;
          const isHot = peakCap[i] >= 18 || peakCap[i] > boost[i] + 1.8;
          if (!isHot) continue;
          if (!startedInk) {
            ctx.globalAlpha = inkDotAlpha;
            ctx.beginPath();
            startedInk = true;
          }
          const baseLen = active[i] ? signal[i] * (42 - 26 * mix) : 0;
          const capR = Math.min(MAX_CAP_R, R_BASE + baseLen + peakCap[i] + 2.6);
          const px = CX + cos[i] * capR;
          const py = CY + sin[i] * capR;
          ctx.moveTo(px + CAP_RADIUS, py);
          ctx.arc(px, py, CAP_RADIUS, 0, tau);
        }
        if (startedInk) ctx.fill();
      }

      ctx.restore();
    }

    draw.isSettled = () => settled;
    draw.reset = () => {
      mix = 0;
      phase = 0;
      shockPhase = 0;
      boost.fill(0);
      inward.fill(0);
      peakCap.fill(0);
      peakVel.fill(0);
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
