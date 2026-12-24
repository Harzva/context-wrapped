// Pure, deterministic local badge, seal & weekday aggregation engine.
// Zero external dependencies, zero network/file access, zero fabricated global percentiles.
(() => {
  'use strict';

  const WEEKDAY_LABELS = Object.freeze(['周一', '周二', '周三', '周四', '周五', '周六', '周日']);
  const DISCLAIMER = '称号均基于本机记录实算，不含虚构全站排名';
  const INT_FMT = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });

  function cleanNum(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return 0;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function cleanInt(value) {
    return Math.trunc(cleanNum(value));
  }

  function resolveYear(rawYear) {
    if (rawYear !== null && rawYear !== undefined && rawYear !== '' && typeof rawYear !== 'boolean') {
      const y = Math.trunc(Number(rawYear));
      if (Number.isFinite(y) && y >= 1970 && y <= 9999) return y;
    }
    return 2026;
  }

  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }

  function summarizeWeekCounts(rawCounts) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const val = cleanNum(rawCounts[i]);
      counts[i] = val;
      total += val;
    }
    let peakIndex = 0;
    let peakCount = 0;
    for (let i = 0; i < 7; i++) {
      if (counts[i] > peakCount) {
        peakCount = counts[i];
        peakIndex = i;
      }
    }
    const peakLabel = peakCount > 0 ? WEEKDAY_LABELS[peakIndex] : '暂无';
    const weekendCount = counts[5] + counts[6];
    const weekendShare = total > 0 ? weekendCount / total : 0;
    return Object.freeze({
      counts: Object.freeze(counts),
      peakIndex,
      peakLabel,
      peakCount,
      weekendCount,
      weekendShare,
      total
    });
  }

  function weekdaysFromDaily(daily, year) {
    const y = resolveYear(year);
    const maxDays = isLeapYear(y) ? 366 : 365;
    const counts = [0, 0, 0, 0, 0, 0, 0];
    if (Array.isArray(daily) && daily.length > 0) {
      const len = Math.min(daily.length, maxDays);
      for (let i = 0; i < len; i++) {
        const val = cleanNum(daily[i]);
        const utcDay = new Date(Date.UTC(y, 0, i + 1)).getUTCDay();
        const mondayIdx = (utcDay + 6) % 7;
        counts[mondayIdx] += val;
      }
    }
    return summarizeWeekCounts(counts);
  }

  function extractCountFromProjectsField(field) {
    if (field === null || field === undefined) return null;
    if (Array.isArray(field)) return field.length;
    if (typeof field === 'number' || typeof field === 'string') {
      if (typeof field === 'string' && field.trim() === '') return null;
      const n = Number(field);
      return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
    }
    if (typeof field === 'object') {
      const candidates = [
        field.summary?.count,
        field.totalProjects,
        field.count,
        field.total
      ];
      for (const c of candidates) {
        if (c !== null && c !== undefined && c !== '' && typeof c !== 'boolean') {
          const n = Number(c);
          if (Number.isFinite(n) && n >= 0) return Math.trunc(n);
        }
      }
      if (Array.isArray(field.items)) return field.items.length;
      if (Array.isArray(field.list)) return field.list.length;
      if (Array.isArray(field.projects)) return field.projects.length;
    }
    return null;
  }

  function deriveProjectCount(r, v, ins) {
    const direct = extractCountFromProjectsField(r.projects);
    if (direct !== null && direct > 0) return direct;

    const explicitProp = extractCountFromProjectsField(r.projectCount ?? v.projectCount);
    if (explicitProp !== null && explicitProp > 0) return explicitProp;

    const fromPortfolio = extractCountFromProjectsField(r.portfolio ?? ins.portfolio ?? v.portfolio ?? r.archive?.portfolio);
    if (fromPortfolio !== null && fromPortfolio > 0) return fromPortfolio;

    const fromInsights = extractCountFromProjectsField(ins.projects);
    if (fromInsights !== null && fromInsights > 0) return fromInsights;

    if (direct !== null) return direct;
    if (explicitProp !== null) return explicitProp;
    if (fromPortfolio !== null) return fromPortfolio;
    if (fromInsights !== null) return fromInsights;
    return 0;
  }

  function normalizeMonths(rawMonths, daily, year, maxDays) {
    const months = new Array(12).fill(0);
    if (Array.isArray(rawMonths) && rawMonths.length > 0) {
      const hasObjectRows = rawMonths.some(item => item && typeof item === 'object');
      if (hasObjectRows) {
        for (const row of rawMonths) {
          if (!row || typeof row !== 'object') continue;
          const mStr = typeof row.month === 'string' ? row.month.trim() : '';
          const match = /^(?:(\d{4})-)?(\d{1,2})$/.exec(mStr);
          if (!match) continue;
          if (match[1] && Number(match[1]) !== year) continue;
          const mIdx = Number(match[2]) - 1;
          if (mIdx >= 0 && mIdx < 12) {
            months[mIdx] += cleanInt(row.userInputs ?? row.inputs ?? row.count ?? row.sessions);
          }
        }
      } else {
        for (let i = 0; i < Math.min(12, rawMonths.length); i++) {
          months[i] = cleanInt(rawMonths[i]);
        }
      }
    }
    const sumMonths = months.reduce((acc, n) => acc + n, 0);
    if (sumMonths === 0 && Array.isArray(daily) && daily.length > 0) {
      const len = Math.min(daily.length, maxDays);
      for (let i = 0; i < len; i++) {
        const val = cleanInt(daily[i]);
        if (val > 0) {
          const mIdx = new Date(Date.UTC(year, 0, i + 1)).getUTCMonth();
          months[mIdx] += val;
        }
      }
    }
    return months;
  }

  function cleanToolName(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
    if (!trimmed || trimmed.length > 40) return '';
    if (/[~/\\]|https?:\/\//i.test(trimmed)) return '';
    if (/(?:^|\s)(?:Users|Volumes|home|private|var|tmp)(?:\s|$)/i.test(trimmed)) return '';
    return trimmed;
  }

  function deriveTopTool(r, v) {
    const rawList = Array.isArray(r.tools) && r.tools.length > 0
      ? r.tools
      : (Array.isArray(v.tools) && v.tools.length > 0
        ? v.tools
        : (Array.isArray(r.sources) ? r.sources : []));
    let bestName = '';
    let bestCount = -1;
    for (const item of rawList.slice(0, 32)) {
      if (typeof item === 'string') {
        const name = cleanToolName(item);
        if (name && bestCount < 0) {
          bestName = name;
          bestCount = 0;
        }
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const name = cleanToolName(item.name ?? item.tool ?? item.source);
      if (!name) continue;
      const count = cleanInt(item.count ?? item.userInputs ?? item.inputs ?? item.sessions);
      if (count > bestCount && (count > 0 || !bestName)) {
        if (count > 0) {
          bestName = name;
          bestCount = count;
        }
      }
    }
    return bestName ? { name: bestName, count: Math.max(0, bestCount) } : null;
  }

  function makeBadge(id, label, value, basis, tone) {
    return Object.freeze({ id, label, value, basis, tone });
  }

  function evaluate(report, view) {
    const r = report && typeof report === 'object' ? report : {};
    const v = view && typeof view === 'object' ? view : {};
    const ins = r.insights && typeof r.insights === 'object' ? r.insights : {};

    const year = resolveYear(r.year ?? v.year);
    const maxDays = isLeapYear(year) ? 366 : 365;
    const daily = Array.isArray(r.daily) ? r.daily : (Array.isArray(v.daily) ? v.daily : []);

    let weekdays = weekdaysFromDaily(daily, year);
    if (weekdays.total === 0 && Array.isArray(r.weekdays) && r.weekdays.length === 7) {
      const fallbackWeekdays = summarizeWeekCounts(r.weekdays);
      if (fallbackWeekdays.total > 0) weekdays = fallbackWeekdays;
    }

    const hoursSource = Array.isArray(r.hours) ? r.hours : (Array.isArray(v.hours) ? v.hours : []);
    const hours = Array.from({ length: 24 }, (_, i) => cleanInt(hoursSource[i]));
    const hoursTotal = hours.reduce((acc, n) => acc + n, 0);

    const months = normalizeMonths(r.months ?? v.months, daily, year, maxDays);
    const monthsTotal = months.reduce((acc, n) => acc + n, 0);

    let dailyActiveDays = 0;
    let computedStreak = 0;
    let run = 0;
    let computedPeakIdx = -1;
    let computedPeakCount = 0;
    const dailyLen = Math.min(daily.length, maxDays);
    for (let i = 0; i < dailyLen; i++) {
      const val = cleanInt(daily[i]);
      if (val > 0) {
        dailyActiveDays += 1;
        run += 1;
        if (run > computedStreak) computedStreak = run;
        if (val > computedPeakCount) {
          computedPeakCount = val;
          computedPeakIdx = i;
        }
      } else {
        run = 0;
      }
    }

    const explicitTotal = cleanInt(r.total ?? v.total);
    const total = Math.max(explicitTotal, Math.trunc(weekdays.total), hoursTotal, monthsTotal);

    const explicitDays = cleanInt(r.days ?? v.days);
    const activeDays = explicitDays > 0 ? explicitDays : dailyActiveDays;

    const sessions = cleanInt(
      typeof r.sessions === 'object' && r.sessions !== null
        ? (r.sessions.n ?? r.sessions.count)
        : (r.sessions ?? v.sessions)
    );

    const streak = Math.max(cleanInt(r.streak ?? v.streak), computedStreak);
    const longest = cleanInt(r.longest ?? v.longest);
    const projectCount = deriveProjectCount(r, v, ins);

    const hoursNight = hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4];
    const explicitNight = cleanInt(ins.night ?? r.night ?? v.night);
    const night = explicitNight > 0 ? explicitNight : hoursNight;

    const rawSuggestedPeak = ins.peakDay ?? r.peakDay ?? v.peakDay;
    const hasSuggestedPeak = rawSuggestedPeak !== null && rawSuggestedPeak !== undefined && rawSuggestedPeak !== '' && typeof rawSuggestedPeak !== 'boolean';
    const suggestedPeak = hasSuggestedPeak ? Math.trunc(Number(rawSuggestedPeak)) : -1;

    let peakDay = -1;
    let peakCount = 0;
    if (
      Number.isFinite(suggestedPeak) &&
      suggestedPeak >= 0 &&
      suggestedPeak < dailyLen &&
      cleanInt(daily[suggestedPeak]) > 0 &&
      cleanInt(daily[suggestedPeak]) >= computedPeakCount
    ) {
      peakDay = suggestedPeak;
      peakCount = cleanInt(daily[suggestedPeak]);
    } else if (computedPeakIdx >= 0 && computedPeakCount > 0) {
      peakDay = computedPeakIdx;
      peakCount = computedPeakCount;
    } else {
      const explicitPeakCount = cleanInt(r.peakCount ?? ins.peakCount ?? v.peakCount);
      if (explicitPeakCount > 0) {
        peakCount = explicitPeakCount;
        if (Number.isFinite(suggestedPeak) && suggestedPeak >= 0 && suggestedPeak < maxDays) {
          peakDay = suggestedPeak;
        }
      }
    }

    let peakDayLabel = '暂无';
    if (peakDay >= 0 && peakCount > 0) {
      const pd = new Date(Date.UTC(year, 0, peakDay + 1));
      peakDayLabel = `${pd.getUTCMonth() + 1}月${pd.getUTCDate()}日`;
    }

    let maxMonth = 0;
    let peakMonthIdx = -1;
    for (let i = 0; i < 12; i++) {
      if (months[i] > maxMonth) {
        maxMonth = months[i];
        peakMonthIdx = i;
      }
    }
    const peakMonthLabel = peakMonthIdx >= 0 && maxMonth > 0 ? `${peakMonthIdx + 1}月` : '暂无';
    const peakWeekdayLabel = weekdays.peakLabel;

    const topTool = deriveTopTool(r, v);
    const topToolName = topTool ? topTool.name : '暂无';

    const avg = activeDays > 0 ? total / activeDays : 0;

    // Primary deterministic badges (up to 6 rules).
    const badges = [];
    if (streak >= 14) {
      badges.push(makeBadge('streak', '连击之王', `${streak} 天`, `最长连续 ${streak} 天`, 'coral'));
    } else if (streak >= 5) {
      badges.push(makeBadge('streak', '稳定推进', `${streak} 天`, `最长连续 ${streak} 天`, 'gold'));
    }

    if (total > 0 && night / total >= 0.18) {
      const pct = Math.round((night / total) * 100);
      badges.push(makeBadge('night', '深夜常客', `${pct}%`, `23–05 点占 ${pct}%`, 'indigo'));
    }

    if (total > 0 && weekdays.total > 0 && weekdays.weekendShare >= 0.30) {
      const pct = Math.round(weekdays.weekendShare * 100);
      badges.push(makeBadge('weekend', '周末最勤', `${pct}%`, `周末占 ${pct}%`, 'orchid'));
    }

    if (projectCount >= 10) {
      badges.push(makeBadge('projects', '项目种植户', `${projectCount} 个`, `共 ${projectCount} 个工程`, 'mint'));
    } else if (projectCount >= 3) {
      badges.push(makeBadge('projects', '多线开花', `${projectCount} 个`, `共 ${projectCount} 个工程`, 'mint'));
    }

    if (longest >= 21) {
      badges.push(makeBadge('deep', '长谈拍档', `${longest} 轮`, `单场最长 ${longest} 轮`, 'sky'));
    }

    if (peakCount > 0 && avg > 0 && peakCount >= avg * 3) {
      const ratio = (Math.round((peakCount / avg) * 10) / 10).toFixed(1);
      badges.push(makeBadge('peak', '火力全开', `${peakCount} 次`, `单日峰值 ${peakCount} 次，为日均 ${ratio} 倍`, 'coral'));
    }

    const primaryBadgeCount = badges.length;

    // Honest local fallbacks when fewer than 3 primary badges triggered.
    if (badges.length < 3) {
      if (total > 0) {
        const steadyBasis = activeDays > 0
          ? `累计 ${INT_FMT.format(total)} 次输入，覆盖 ${activeDays} 个活跃日`
          : (sessions > 0
            ? `累计 ${INT_FMT.format(total)} 次输入，共 ${INT_FMT.format(sessions)} 场会话`
            : `本机累计记录 ${INT_FMT.format(total)} 次输入`);
        badges.push(makeBadge('steady', '稳步积累', `${INT_FMT.format(total)} 次`, steadyBasis, 'gold'));
      } else {
        badges.push(makeBadge('steady', '稳步积累', '0 次', '当前共 0 次输入记录', 'neutral'));
      }
    }

    if (badges.length < 3) {
      if (activeDays > 0) {
        const activeBasis = streak > 0
          ? `全年活跃 ${activeDays} 天，最长连续 ${streak} 天`
          : `全年共 ${activeDays} 个活跃日`;
        badges.push(makeBadge('active', '活跃天数', `${activeDays} 天`, activeBasis, 'sky'));
      } else if (sessions > 0) {
        badges.push(makeBadge('active', '会话足迹', `${INT_FMT.format(sessions)} 场`, `本机共记录 ${INT_FMT.format(sessions)} 场会话`, 'sky'));
      } else {
        badges.push(makeBadge('active', '活跃天数', '0 天', '当前共 0 个活跃日', 'neutral'));
      }
    }

    if (badges.length < 3) {
      if (topTool) {
        const toolBasis = topTool.count > 0
          ? `${topTool.name} 记录 ${INT_FMT.format(topTool.count)} 次`
          : `常用工具 ${topTool.name}`;
        badges.push(makeBadge('tool', '主力工具', topTool.name, toolBasis, 'indigo'));
      } else if (maxMonth > 0) {
        badges.push(makeBadge('month', '月度高光', peakMonthLabel, `${peakMonthLabel}共记录 ${INT_FMT.format(maxMonth)} 次`, 'orchid'));
      } else if (projectCount > 0 && !badges.some(b => b.id === 'projects')) {
        badges.push(makeBadge('projects', '工程足迹', `${projectCount} 个`, `共 ${projectCount} 个工程`, 'mint'));
      } else if (peakCount > 0 && peakDayLabel !== '暂无') {
        badges.push(makeBadge('day', '单日记录', peakDayLabel, `${peakDayLabel}记录 ${peakCount} 次输入`, 'orchid'));
      } else {
        badges.push(makeBadge('local', '本机实算', `${year} 年`, `${year} 年度本机记录待导入`, 'neutral'));
      }
    }

    const finalBadges = Object.freeze(badges.slice(0, 6));

    // Hero badge: concise top pill with verifiable local detail.
    let heroBadge;
    if (streak >= 7) {
      heroBadge = Object.freeze({
        label: `连击 ${streak} 天`,
        detail: activeDays > 0 ? `全年活跃 ${activeDays} 天` : `最长连续活跃 ${streak} 天`,
        tone: 'coral'
      });
    } else if (activeDays >= 15) {
      heroBadge = Object.freeze({
        label: `活跃 ${activeDays} 天`,
        detail: `累计 ${INT_FMT.format(total)} 次输入`,
        tone: 'gold'
      });
    } else if (projectCount >= 10) {
      heroBadge = Object.freeze({
        label: `耕耘 ${projectCount} 工程`,
        detail: total > 0 ? `累计 ${INT_FMT.format(total)} 次输入` : `本机记录 ${projectCount} 个工程`,
        tone: 'mint'
      });
    } else if (total > 0) {
      heroBadge = Object.freeze({
        label: `累计 ${INT_FMT.format(total)} 次`,
        detail: activeDays > 0
          ? `覆盖 ${activeDays} 个活跃日`
          : (sessions > 0 ? `共 ${INT_FMT.format(sessions)} 场会话` : '基于本机记录实算'),
        tone: 'indigo'
      });
    } else if (sessions > 0) {
      heroBadge = Object.freeze({
        label: `累计 ${INT_FMT.format(sessions)} 场`,
        detail: '基于本机记录实算',
        tone: 'indigo'
      });
    } else {
      heroBadge = Object.freeze({
        label: '本机实算',
        detail: '暂无输入记录',
        tone: 'neutral'
      });
    }

    // 2–3 char stamp seal from the exact approved set:
    // '独一档' | '连击王' | '夜航员' | '周末派' | '种树王' | '常驻派' | '起步中'
    let seal;
    if (total === 0 && sessions === 0 && projectCount === 0) {
      seal = Object.freeze({ text: '起步中', reason: '本机暂无输入记录，等待开启第一场对话' });
    } else if (
      primaryBadgeCount >= 4 ||
      (total >= 3000 && streak >= 21) ||
      (total >= 5000 && projectCount >= 20)
    ) {
      const reason = streak > 0
        ? `累计 ${INT_FMT.format(total)} 次输入 · 最长连续 ${streak} 天`
        : `累计 ${INT_FMT.format(total)} 次输入 · 覆盖 ${projectCount} 个工程`;
      seal = Object.freeze({ text: '独一档', reason });
    } else if (streak >= 14) {
      seal = Object.freeze({ text: '连击王', reason: `最长连续 ${streak} 天保持活跃` });
    } else if (projectCount >= 10) {
      seal = Object.freeze({ text: '种树王', reason: `本机累计耕耘 ${projectCount} 个工程` });
    } else if (total > 0 && night / total >= 0.18) {
      const pct = Math.round((night / total) * 100);
      seal = Object.freeze({ text: '夜航员', reason: `23–05 点输入占 ${pct}%` });
    } else if (total > 0 && weekdays.total > 0 && weekdays.weekendShare >= 0.30) {
      const pct = Math.round(weekdays.weekendShare * 100);
      seal = Object.freeze({ text: '周末派', reason: `周末输入占 ${pct}%` });
    } else if (activeDays >= 10 || streak >= 5 || total >= 50 || sessions >= 10 || projectCount >= 3) {
      const reason = activeDays > 0
        ? `全年活跃 ${activeDays} 天，累计 ${INT_FMT.format(total)} 次输入`
        : `本机累计记录 ${INT_FMT.format(total)} 次输入`;
      seal = Object.freeze({ text: '常驻派', reason });
    } else {
      seal = Object.freeze({
        text: '起步中',
        reason: total > 0 ? `本机已记录 ${INT_FMT.format(total)} 次输入` : `本机已记录 ${INT_FMT.format(sessions)} 场会话`
      });
    }

    const summaryMetrics = Object.freeze({
      total,
      activeDays,
      peakMonthLabel,
      peakWeekdayLabel,
      peakDayLabel,
      peakCount,
      projectCount,
      topToolName,
      streak,
      longest
    });

    return Object.freeze({
      weekdays,
      projectCount,
      heroBadge,
      seal,
      badges: finalBadges,
      summaryMetrics,
      disclaimer: DISCLAIMER
    });
  }

  globalThis.WrappedBadges = Object.freeze({
    WEEKDAY_LABELS,
    weekdaysFromDaily,
    evaluate
  });
})();
