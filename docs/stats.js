// All dates are expressed in the device's local calendar, including across DST changes.
(() => {
  'use strict';
  const allowed = new Set(['Codex', 'Claude Code', 'Kimi Code', 'ChatGPT']);
  const zeros = n => Array(n).fill(0);
  const lengthOfYear = y => (Date.UTC(y + 1, 0) - Date.UTC(y, 0)) / 86400000;
  function empty(year) {
    return { year, total: 0, days: 0, sessions: 0, longest: 0, streak: 0,
      months: zeros(12), hours: zeros(24), weekdays: zeros(7), depth: zeros(4),
      tools: [], daily: zeros(lengthOfYear(year)) };
  }
  function build(events) {
    const byYear = new Map();
    for (const event of events) {
      if (!Number.isFinite(event?.ts) || !Number.isSafeInteger(event.session)) continue;
      const d = new Date(event.ts);
      const year = d.getFullYear();
      if (!(year >= 2000 && year < 2100)) continue;
      const month = d.getMonth();
      const day = (Date.UTC(year, month, d.getDate()) - Date.UTC(year, 0)) / 86400000;
      if (!byYear.has(year)) byYear.set(year, { report: empty(year), sizes: new Map(), counts: new Map() });
      const { report, sizes, counts } = byYear.get(year);
      const tool = allowed.has(event.tool) ? event.tool : 'Other';
      counts.set(tool, 1 + (counts.get(tool) || 0));
      sizes.set(event.session, 1 + (sizes.get(event.session) || 0));
      report.total++;
      report.months[month]++;
      report.hours[d.getHours()]++;
      report.weekdays[(d.getDay() + 6) % 7]++;
      report.daily[day]++;
    }
    return Array.from(byYear.values(), ({ report, sizes, counts }) => {
      report.sessions = sizes.size;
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
      return report;
    }).sort((a, b) => b.year - a.year);
  }
  // Reproducible, entirely synthetic activity. No personal stats or prompts are bundled.
  function demo() {
    const year = 2026;
    let seed = 117, session = 0;
    const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
    const events = [];
    for (let day = 1; day <= lengthOfYear(year); day++) {
      const date = new Date(year, 0, day, 12);
      const weekend = [0,6].includes(date.getDay());
      const strength = [0.4,0.32,0.66,0.5,0.85,0.68,0.48,0.78,1,0.66,0.94,0.81][date.getMonth()];
      if (random() < (weekend ? 0.46 : 0.13)) continue;
      const n = Math.ceil((random() * 6 + 0.5) * strength * (weekend ? 0.65 : 1));
      for (let j = 0; j < n; j++) {
        session++;
        const tool = ['Codex', 'Claude Code', 'Kimi Code', 'ChatGPT'][Math.floor(random() ** 1.65 * 4)];
        const hour = Math.floor([8, 13, 19, 19][Math.floor(random() * 4)] + random() * 5);
        const turns = 1 + Math.floor(random() ** 4 * 29);
        for (let i = 0; i < turns; i++) {
          events.push({ ts: +new Date(year, 0, day, hour, i * 2), session, tool });
        }
      }
    }
    return build(events)[0];
  }
  globalThis.WrappedStats = Object.freeze({ build, demo });
})();
