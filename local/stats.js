// All dates are expressed in the device's local calendar, including across DST changes.
(() => {
  'use strict';
  const META_KEY = Symbol.for('WrappedParser.meta');
  const allowed = new Set(globalThis.WrappedInsights?.tools || ['Codex', 'Claude Code', 'Kimi Code', 'ChatGPT']);
  const zeros = n => Array(n).fill(0);
  const lengthOfYear = y => (Date.UTC(y + 1, 0) - Date.UTC(y, 0)) / 86400000;
  function empty(year) {
    return { year, total: 0, days: 0, sessions: 0, createdSessions: 0, longest: 0, streak: 0,
      months: zeros(12), hours: zeros(24), weekdays: zeros(7), depth: zeros(4),
      tools: [], daily: zeros(lengthOfYear(year)) };
  }
  function resolveYearMeta(sourceMeta, year) {
    if (!sourceMeta || typeof sourceMeta !== 'object') return null;
    if (sourceMeta.years && typeof sourceMeta.years === 'object') {
      return sourceMeta.years[year] ?? sourceMeta.years[String(year)] ?? null;
    }
    if (Object.hasOwn(sourceMeta, year) || Object.hasOwn(sourceMeta, String(year))) {
      return sourceMeta[year] ?? sourceMeta[String(year)] ?? null;
    }
    if (Number.isSafeInteger(sourceMeta.createdSessions) || Number.isSafeInteger(sourceMeta.delegatedSessions)) {
      return sourceMeta;
    }
    return null;
  }
  function build(events, meta) {
    const sourceMeta = meta ?? (events && typeof events === 'object' ? events[META_KEY] : null);
    const byYear = new Map();
    for (const event of events) {
      if (!Number.isFinite(event?.ts) || !Number.isSafeInteger(event.session)) continue;
      const d = new Date(event.ts);
      const year = d.getFullYear();
      if (!(year >= 2000 && year < 2100)) continue;
      const month = d.getMonth();
      const day = (Date.UTC(year, month, d.getDate()) - Date.UTC(year, 0)) / 86400000;
      if (!byYear.has(year)) byYear.set(year, { report: empty(year), sizes: new Map(), counts: new Map(), records: [] });
      const { report, sizes, counts, records } = byYear.get(year);
      records.push(event);
      const tool = allowed.has(event.tool) ? event.tool : 'Other';
      counts.set(tool, 1 + (counts.get(tool) || 0));
      sizes.set(event.session, 1 + (sizes.get(event.session) || 0));
      report.total++;
      report.months[month]++;
      report.hours[d.getHours()]++;
      report.weekdays[(d.getDay() + 6) % 7]++;
      report.daily[day]++;
    }
    return Array.from(byYear.values(), ({ report, sizes, counts, records }) => {
      report.sessions = sizes.size;
      const yearMeta = resolveYearMeta(sourceMeta, report.year);
      const rawCreated = yearMeta && Number.isSafeInteger(yearMeta.createdSessions) && yearMeta.createdSessions >= 0
        ? yearMeta.createdSessions : 0;
      report.createdSessions = Math.max(report.sessions, rawCreated);
      const delegatedSessions = yearMeta && Number.isSafeInteger(yearMeta.delegatedSessions) && yearMeta.delegatedSessions >= 0
        ? yearMeta.delegatedSessions : 0;
      for (const n of sizes.values()) {
        report.depth[n === 1 ? 0 : n <= 5 ? 1 : n <= 20 ? 2 : 3]++;
        report.longest = Math.max(report.longest, n);
      }
      report.tools = Array.from(counts, ([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      let run = 0;
      for (const n of report.daily) {
        if (n) report.days++;
        run = n ? run + 1 : 0;
        report.streak = Math.max(report.streak, run);
      }
      if (globalThis.WrappedInsights) {
        report.insights = WrappedInsights.summarize(report, records, {
          createdSessions: report.createdSessions,
          delegatedSessions
        });
      }
      return report;
    }).sort((a, b) => b.year - a.year);
  }
  function demo() {
    return structuredClone(globalThis.WrappedExample);
  }
  globalThis.WrappedStats = Object.freeze({ build, demo });
})();
