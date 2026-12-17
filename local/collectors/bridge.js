import {
  CANONICAL_RUNTIMES,
  CANONICAL_SOURCE_IDS,
  collectAllInputs,
  listAvailableSources,
  parseSourceFilter
} from './sources/index.js';

export { CANONICAL_RUNTIMES, CANONICAL_SOURCE_IDS, parseSourceFilter };

/**
 * Lists detected local AI agent sources without reading full histories.
 */
export function listLocalSources(options = {}) {
  const sources = listAvailableSources(options).map(src => ({
    id: src.id,
    name: src.name || src.agent || src.software || src.id,
    software: src.software,
    runtime: src.runtime,
    status: src.exists ? 'available' : 'missing',
    exists: Boolean(src.exists),
    symlink: Boolean(src.symlink),
    path: src.path
  }));
  const available = sources.filter(s => s.exists).length;
  return {
    sources,
    summary: {
      total: sources.length,
      available,
      missing: sources.length - available
    }
  };
}

/**
 * Converts a `collectAllInputs()` result into `WrappedParser` shard records:
 * - human records (`classification: 'human'`)
 * - delegated records (`classification: 'delegated'`)
 * - per-session metric records (`classification: 'metric'`, passing ONLY `usage.total_tokens`
 *   so LiteLLM blended cache pricing stays accurate instead of counting cached input as uncached).
 */
export function buildShardRecords(collection) {
  const shards = [];
  let humanInputs = 0;
  let delegatedInputs = 0;
  let metricRecords = 0;

  for (const rec of collection?.records || []) {
    if (!rec || !rec.text) continue;
    const item = {
      id: rec.id,
      classification: 'human',
      software: rec.software,
      runtime: rec.runtime,
      agent: rec.agent,
      sessionId: rec.sessionId,
      timestamp: rec.timestamp,
      text: rec.text
    };
    if (rec.project && rec.project !== '未归属工程') {
      item.project = rec.project;
    }
    shards.push(item);
    humanInputs += 1;
  }

  for (const rec of collection?.delegated || []) {
    if (!rec) continue;
    shards.push({
      id: rec.id,
      classification: 'delegated',
      software: rec.software,
      runtime: rec.runtime,
      sessionId: rec.sessionId,
      timestamp: rec.timestamp
    });
    delegatedInputs += 1;
  }

  for (const sm of collection?.sessionMetrics || []) {
    if (!sm || !sm.lastTimestamp) continue;
    // Delegated-only subagent sessions are already tracked via `delegated` records.
    if (sm.humanInputs === 0 && sm.delegatedInputs > 0) continue;

    const totalTokens = Number.isFinite(sm.totalTokens) && sm.totalTokens > 0
      ? Math.min(1e12, Math.round(sm.totalTokens))
      : null;
    const model = typeof sm.model === 'string' && sm.model.trim() ? sm.model.trim() : '';

    const metric = {
      id: `metric:${sm.runtime || 'other'}:${sm.sessionId}`,
      classification: 'metric',
      software: sm.software,
      runtime: sm.runtime,
      sessionId: sm.sessionId,
      timestamp: sm.lastTimestamp
    };
    if (model) metric.model = model;
    if (totalTokens !== null) {
      metric.usage = { total_tokens: totalTokens };
    }
    shards.push(metric);
    metricRecords += 1;
  }

  return { shards, humanInputs, delegatedInputs, metricRecords };
}

/**
 * Streams converted collector shard records into an existing `WrappedParser` instance
 * using bounded chunks so large multi-agent histories keep memory low.
 */
export function feedCollectionToParser(parser, collection, { chunkSize = 500 } = {}) {
  const { shards, humanInputs, delegatedInputs, metricRecords } = buildShardRecords(collection);
  if (shards.length > 0) {
    parser.startFile('local-collector/auto');
    const step = Math.max(1, Number(chunkSize) || 500);
    for (let i = 0; i < shards.length; i += step) {
      const chunk = shards.slice(i, i + step);
      parser.line('window.__UIA_SHARDS__["unknown"] = ' + JSON.stringify(chunk) + ';');
    }
  }

  const sources = collection?.sources || [];
  const availableSources = sources.filter(s => s.status === 'available').length;
  return {
    sourcesCount: sources.length,
    availableSources,
    humanInputs,
    delegatedInputs,
    metricRecords,
    totalSessions: collection?.stats?.totalSessions || 0,
    secretsRedacted: collection?.stats?.secretsRedacted || 0
  };
}

/**
 * Runs auto-collection across local AI agents and feeds results directly into `parser`.
 */
export async function collectAndFeedLocal(parser, options = {}) {
  const collection = await collectAllInputs(options);
  const summary = feedCollectionToParser(parser, collection);
  return { collection, summary };
}
