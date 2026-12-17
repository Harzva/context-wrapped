import { collectCodexInputs, listCodexSources } from './codex.js';
import { collectJsonlAgents, listJsonlSources } from './jsonl-agents.js';
import { collectSqliteAgents, listSqliteSources } from './sqlite-agents.js';
import { collectBotStudioInputs, listBotStudioSources } from './bot-studio.js';
import { buildSessionMetric } from '../classifier.js';
import {
  CANONICAL_RUNTIMES,
  CANONICAL_SOURCE_IDS,
  matchesSourceSpec,
  parseSourceFilter,
  resolveFilterSet,
  sanitizeSourcePath
} from './filter.js';

export { CANONICAL_RUNTIMES, CANONICAL_SOURCE_IDS, parseSourceFilter };

const customAdapters = [];

/**
 * Registers a custom source adapter `{ id, listSources(options), collect(options) }`.
 */
export function registerSourceAdapter(adapter) {
  if (!adapter || typeof adapter.id !== 'string' || typeof adapter.collect !== 'function') {
    throw new TypeError('Source adapter must provide string `id` and function `collect(options)`');
  }
  const idx = customAdapters.findIndex(a => a.id === adapter.id);
  if (idx >= 0) customAdapters[idx] = adapter;
  else customAdapters.push(adapter);
  return adapter;
}

export function unregisterSourceAdapter(id) {
  const idx = customAdapters.findIndex(a => a.id === id);
  if (idx >= 0) {
    customAdapters.splice(idx, 1);
    return true;
  }
  return false;
}

export function listAvailableSources(options = {}) {
  const filterSet = resolveFilterSet(options);
  const builtIn = [
    ...listCodexSources(options),
    ...listJsonlSources(options),
    ...listSqliteSources(options),
    ...listBotStudioSources(options)
  ];

  const custom = [];
  for (const adapter of customAdapters) {
    if (typeof adapter.listSources === 'function') {
      const items = adapter.listSources(options);
      if (Array.isArray(items)) {
        for (const item of items) {
          if (matchesSourceSpec(item, filterSet)) {
            custom.push({
              id: item.id,
              name: item.name || item.agent || item.software || item.id,
              software: item.software || item.id,
              runtime: item.runtime || item.id,
              agent: item.agent || item.name || item.id,
              status: item.exists ? 'available' : 'missing',
              exists: Boolean(item.exists),
              symlink: Boolean(item.symlink),
              path: sanitizeSourcePath(item.path || '', options.homeDir)
            });
          }
        }
      }
    } else {
      const entry = {
        id: adapter.id,
        name: adapter.agent || adapter.software || adapter.id,
        software: adapter.software || adapter.id,
        runtime: adapter.runtime || adapter.id,
        agent: adapter.agent || adapter.id,
        status: 'available',
        exists: true,
        symlink: false,
        path: adapter.path ? sanitizeSourcePath(adapter.path, options.homeDir) : 'custom'
      };
      if (matchesSourceSpec(entry, filterSet)) custom.push(entry);
    }
  }

  return [...builtIn, ...custom];
}

function compareRecordsDesc(a, b) {
  const ta = a.timestamp || '';
  const tb = b.timestamp || '';
  if (ta !== tb) return tb.localeCompare(ta);
  return a.id.localeCompare(b.id);
}

/**
 * Collects, classifies, redacts, and normalizes user inputs across all local AI coding tools.
 */
export async function collectAllInputs(options = {}) {
  const filterSet = resolveFilterSet(options);
  const [codexRes, jsonlRes, sqliteRes, botStudioRes] = await Promise.all([
    collectCodexInputs(options),
    collectJsonlAgents(options),
    collectSqliteAgents(options),
    collectBotStudioInputs(options)
  ]);

  const sources = [
    ...codexRes.sources,
    ...jsonlRes.sources,
    ...sqliteRes.sources,
    ...(botStudioRes.source ? [botStudioRes.source] : [])
  ];

  const rawRecords = [
    ...codexRes.records,
    ...jsonlRes.records,
    ...sqliteRes.records,
    ...botStudioRes.records
  ];

  const rawDelegated = [
    ...codexRes.delegated,
    ...jsonlRes.delegated,
    ...sqliteRes.delegated,
    ...botStudioRes.delegated
  ];

  const rawSessionMetrics = [
    ...(codexRes.sessionMetrics || []),
    ...(jsonlRes.sessionMetrics || []),
    ...(sqliteRes.sessionMetrics || []),
    ...(botStudioRes.sessionMetrics || [])
  ];

  let secretsRedacted =
    codexRes.secretsRedacted +
    jsonlRes.secretsRedacted +
    sqliteRes.secretsRedacted +
    botStudioRes.secretsRedacted;

  for (const adapter of customAdapters) {
    if (!matchesSourceSpec({ id: adapter.id, runtime: adapter.runtime || adapter.id }, filterSet)) {
      continue;
    }
    const res = await adapter.collect(options);
    if (!res) continue;
    if (Array.isArray(res.sources)) sources.push(...res.sources);
    else if (res.source) sources.push(res.source);
    if (Array.isArray(res.records)) rawRecords.push(...res.records);
    if (Array.isArray(res.delegated)) rawDelegated.push(...res.delegated);
    if (Array.isArray(res.sessionMetrics)) rawSessionMetrics.push(...res.sessionMetrics);
    if (Number.isFinite(res.secretsRedacted)) secretsRedacted += res.secretsRedacted;
  }

  const dedupList = (list) => {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    out.sort(compareRecordsDesc);
    return out;
  };

  const records = dedupList(rawRecords);
  const delegated = dedupList(rawDelegated);

  const metricsMap = new Map();
  const keyFor = (runtime, agent, sessionId) => `${runtime}\0${agent}\0${sessionId}`;

  for (const m of rawSessionMetrics) {
    if (!m) continue;
    const k = keyFor(m.runtime, m.agent, m.sessionId);
    const prev = metricsMap.get(k);
    if (!prev) {
      metricsMap.set(k, { ...m, humanInputs: 0, delegatedInputs: 0 });
    } else {
      const usePrev = Boolean(prev.hasSplit && prev.totalTokens != null);
      const useCurr = Boolean(!usePrev && m.hasSplit && m.totalTokens != null);
      metricsMap.set(k, {
        ...prev,
        title: prev.title !== 'Untitled session' ? prev.title : m.title,
        project: prev.project !== '未归属工程' ? prev.project : m.project,
        model: prev.model || m.model,
        modelProvider: prev.modelProvider || m.modelProvider,
        totalTokens: usePrev ? prev.totalTokens : (useCurr ? m.totalTokens : (prev.totalTokens ?? m.totalTokens)),
        inputTokens: usePrev ? prev.inputTokens : (useCurr ? m.inputTokens : (prev.inputTokens ?? m.inputTokens)),
        cacheReadTokens: usePrev ? prev.cacheReadTokens : (useCurr ? m.cacheReadTokens : (prev.cacheReadTokens ?? m.cacheReadTokens)),
        cacheWriteTokens: usePrev ? prev.cacheWriteTokens : (useCurr ? m.cacheWriteTokens : (prev.cacheWriteTokens ?? m.cacheWriteTokens)),
        outputTokens: usePrev ? prev.outputTokens : (useCurr ? m.outputTokens : (prev.outputTokens ?? m.outputTokens)),
        hasSplit: Boolean(usePrev || useCurr),
        lastTimestamp:
          [prev.lastTimestamp, m.lastTimestamp].filter(Boolean).sort().pop() || null
      });
    }
  }

  for (const rec of records) {
    const k = keyFor(rec.runtime, rec.agent, rec.sessionId);
    let m = metricsMap.get(k);
    if (!m) {
      m = buildSessionMetric({
        sessionId: rec.sessionId,
        software: rec.software,
        agent: rec.agent,
        runtime: rec.runtime,
        title: rec.sessionTitle,
        project: rec.project,
        lastTimestamp: rec.timestamp
      });
      metricsMap.set(k, m);
    }
    m.humanInputs += 1;
    if (rec.project && rec.project !== '未归属工程' && m.project === '未归属工程') {
      m.project = rec.project;
    }
    if (rec.timestamp && (!m.lastTimestamp || rec.timestamp > m.lastTimestamp)) {
      m.lastTimestamp = rec.timestamp;
    }
  }

  for (const rec of delegated) {
    const k = keyFor(rec.runtime, rec.agent, rec.sessionId);
    let m = metricsMap.get(k);
    if (!m) {
      m = buildSessionMetric({
        sessionId: rec.sessionId,
        software: rec.software,
        agent: rec.agent,
        runtime: rec.runtime,
        title: rec.sessionTitle,
        project: rec.project,
        lastTimestamp: rec.timestamp
      });
      metricsMap.set(k, m);
    }
    m.delegatedInputs += 1;
    if (rec.timestamp && (!m.lastTimestamp || rec.timestamp > m.lastTimestamp)) {
      m.lastTimestamp = rec.timestamp;
    }
  }

  const sessionMetrics = [...metricsMap.values()].sort((a, b) => {
    const ta = a.lastTimestamp || '';
    const tb = b.lastTimestamp || '';
    if (ta !== tb) return tb.localeCompare(ta);
    return a.sessionId.localeCompare(b.sessionId);
  });

  const totalSessions = sources.reduce((sum, s) => sum + (s.sessionsScanned || 0), 0);
  const noiseDropped = sources.reduce((sum, s) => sum + (s.noiseDropped || 0), 0);

  return {
    schema: 'uia.collection/1',
    generatedAt: new Date().toISOString(),
    sources,
    records,
    delegated,
    sessionMetrics,
    stats: {
      totalSessions,
      humanInputs: records.length,
      delegatedInputs: delegated.length,
      noiseDropped,
      secretsRedacted
    }
  };
}
