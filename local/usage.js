// Optional telemetry from assistant records. Never infer cost or fill in missing sessions.
(() => {
  'use strict';
  const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12 ? n : null;
  function create() {
    const sources = new Map();
    function observe(session, ts, model, record, key, turn) {
      if (ts === null || !globalThis.WrappedInsights) return;
      const family = WrappedInsights.family(model);
      if (!family && !record) return;
      if (!sources.has(session)) sources.set(session, []);
      sources.get(session).push({ ts, family, record, key, turn });
    }
    function codex(info) {
      const total = count(info?.total_token_usage?.total_tokens);
      const last = count(info?.last_token_usage?.total_tokens);
      return total !== null ? {total, last} : null;
    }
    function claude(usage) {
      const input = count(usage?.input_tokens), output = count(usage?.output_tokens);
      return input !== null && output !== null ? {message:input+output} : null;
    }
    function attach(sessions, events) {
      const index = new Map();
      for (const [key, rows] of sources) {
        const session = sessions.get(key);
        if (!session) continue;
        let previous = null;
        const messages = new Map(), years = new Map();
        for (const row of rows.sort((a,b)=>a.ts-b.ts)) {
          if (row.turn?.excluded.has(row.turn.id)) continue;
          const year = new Date(row.ts).getFullYear();
          if (!years.has(year)) years.set(year,{models:0,tokens:0});
          const metric = years.get(year), m = row.record;
          metric.models |= row.family;
          if (!m) continue;
          if (m.total !== undefined) {
            // One cumulative snapshot can recur many times. At a new year or
            // a counter reset use only the latest documented increment.
            if (previous && previous.year === year && m.total >= previous.n) {
              metric.tokens += m.total - previous.n;
            } else if (m.last !== null) metric.tokens += Math.min(m.total,m.last);
            previous = {n:m.total, year};
          } else if (row.key) {
            // Streaming Claude content blocks can repeat a message's usage.
            const old = messages.get(row.key);
            if (!old || m.message > old.value) {
              if (old) old.metric.tokens -= old.value;
              messages.set(row.key,{value:m.message, metric});
              metric.tokens += m.message;
            }
          }
        }
        index.set(session, years);
      }
      const linked = new Set();
      for (const e of events) {
        const metric = index.get(e.session)?.get(new Date(e.ts).getFullYear());
        if (!metric || linked.has(metric) || !(metric.models || metric.tokens)) continue;
        e.usage = { ...metric };
        linked.add(metric);
      }
    }
    return { codex, claude, observe, attach };
  }
  globalThis.WrappedUsage = Object.freeze({create});
})();
