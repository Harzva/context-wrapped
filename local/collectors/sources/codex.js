import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSessionMetric,
  classifyMessage,
  extractContentText,
  extractUsageTokens,
  makeInputRecord,
  normalizeTimestamp
} from '../classifier.js';
import { streamJsonlLines, walkMatchingFiles } from './jsonl-agents.js';
import { withReadOnlySqlite } from './sqlite-agents.js';
import {
  isSymlinkPath,
  matchesSourceSpec,
  resolveFilterSet,
  safeIsDirectory,
  safePathExists,
  safeRealpath,
  sanitizeSourcePath
} from './filter.js';

export function discoverCodexHomes(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  if (Array.isArray(options.codexHomes)) {
    return options.codexHomes.map((entry, idx) => {
      const p = typeof entry === 'string' ? entry : entry.path;
      const label = (typeof entry === 'object' && entry.label) || `Codex (custom-${idx + 1})`;
      return {
        id: `codex-custom-${idx + 1}`,
        software: 'Codex',
        runtime: 'codex',
        agent: label,
        rootPath: p,
        homeDir
      };
    });
  }

  const homes = [];
  const seenRealRoots = new Set();

  const defaultPath = path.join(homeDir, '.codex');
  if (safePathExists(defaultPath)) {
    seenRealRoots.add(safeRealpath(defaultPath));
  }
  homes.push({
    id: 'codex-default',
    software: 'Codex',
    runtime: 'codex',
    agent: 'Codex (default)',
    rootPath: defaultPath,
    homeDir
  });

  const accountsDir = path.join(homeDir, '.codex-managed-agent', 'accounts');
  if (safeIsDirectory(accountsDir)) {
    let entries = [];
    try {
      entries = fs.readdirSync(accountsDir, { withFileTypes: true })
        .filter(e => {
          const full = path.join(accountsDir, e.name);
          return e.isDirectory() || (e.isSymbolicLink() && safeIsDirectory(full));
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {}

    const prefixCounts = new Map();
    const parsed = entries.map(e => {
      const m = e.name.match(/^(.+?)-[0-9a-f]{6,12}$/i);
      const prefix = m ? m[1] : e.name;
      prefixCounts.set(prefix, (prefixCounts.get(prefix) || 0) + 1);
      return { dirName: e.name, prefix };
    });

    for (const item of parsed) {
      const rootPath = path.join(accountsDir, item.dirName);
      const real = safeRealpath(rootPath);
      if (seenRealRoots.has(real)) continue;
      seenRealRoots.add(real);

      const shortLabel =
        item.prefix !== 'account' && prefixCounts.get(item.prefix) === 1
          ? item.prefix
          : item.dirName;
      homes.push({
        id: `codex-${item.dirName}`,
        software: 'Codex',
        runtime: 'codex',
        agent: `Codex (${shortLabel})`,
        rootPath,
        homeDir
      });
    }
  }

  return homes;
}

export function listCodexSources(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const filterSet = resolveFilterSet(options);
  return discoverCodexHomes(options)
    .filter(h => matchesSourceSpec(h, filterSet))
    .map(h => {
      const exists = safePathExists(h.rootPath);
      const symlink =
        isSymlinkPath(h.rootPath) ||
        isSymlinkPath(path.join(h.rootPath, 'sessions')) ||
        isSymlinkPath(path.join(h.rootPath, 'archived_sessions'));
      return {
        id: h.id,
        name: h.agent,
        software: h.software,
        runtime: h.runtime,
        agent: h.agent,
        status: exists ? 'available' : 'missing',
        exists,
        symlink,
        path: sanitizeSourcePath(h.rootPath, homeDir)
      };
    });
}

function loadStateIndex(realRoot, warnings) {
  const index = new Map();
  const rolloutPathToId = new Map();
  const dbPath = path.join(realRoot, 'state_5.sqlite');
  if (!safePathExists(dbPath)) return { index, rolloutPathToId };
  try {
    withReadOnlySqlite(dbPath, (db) => {
      const cols = new Set(
        db.prepare('PRAGMA table_info(threads)').all().map(c => c.name)
      );
      if (!cols.has('id')) return;
      const titleExpr = cols.has('name') && cols.has('title')
        ? "COALESCE(NULLIF(name, ''), title)"
        : cols.has('title') ? 'title' : "''";
      const extraCols = [
        cols.has('rollout_path') ? 'rollout_path' : 'NULL AS rollout_path',
        cols.has('model') ? 'model' : 'NULL AS model',
        cols.has('model_provider') ? 'model_provider' : 'NULL AS model_provider',
        cols.has('tokens_used') ? 'tokens_used' : 'NULL AS tokens_used',
        cols.has('updated_at_ms')
          ? 'updated_at_ms'
          : cols.has('updated_at') ? 'updated_at' : 'NULL AS updated_at'
      ];
      const rows = db.prepare(
        `SELECT id, ${titleExpr} AS title, cwd, source, ${extraCols.join(', ')} FROM threads`
      ).all();
      for (const r of rows) {
        index.set(r.id, r);
        if (typeof r.rollout_path === 'string' && r.rollout_path) {
          rolloutPathToId.set(r.rollout_path, r.id);
          rolloutPathToId.set(path.basename(r.rollout_path), r.id);
        }
      }
    });
  } catch (err) {
    warnings.push(`state_5.sqlite: ${err?.message || err}`);
  }
  return { index, rolloutPathToId };
}

function loadThreadHistoryIndex(realRoot, warnings) {
  const projState = new Map();
  const delegatedTurnKeys = new Set();
  const itemsByThread = new Map();
  const dbPath = path.join(realRoot, 'thread_history_1.sqlite');
  if (!safePathExists(dbPath)) {
    return { available: false, projState, delegatedTurnKeys, itemsByThread };
  }

  let available = false;
  try {
    withReadOnlySqlite(dbPath, (db) => {
      const hasCols = (table, required) => {
        const cols = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
        return required.every(col => cols.has(col));
      };

      if (
        !hasCols('thread_history_projection_state', ['thread_id', 'next_rollout_byte_offset']) ||
        !hasCols('thread_items', ['thread_id', 'turn_id', 'item_id', 'rollout_ordinal', 'created_at_ms', 'item_json', 'item_type'])
      ) {
        return;
      }

      available = true;
      for (const row of db.prepare(
        'SELECT thread_id, next_rollout_byte_offset FROM thread_history_projection_state'
      ).all()) {
        if (row.thread_id != null && Number.isFinite(Number(row.next_rollout_byte_offset))) {
          projState.set(String(row.thread_id), Number(row.next_rollout_byte_offset));
        }
      }

      if (hasCols('thread_turns', ['thread_id', 'turn_id', 'root_turn_id'])) {
        for (const row of db.prepare(
          'SELECT thread_id, turn_id, root_turn_id FROM thread_turns WHERE root_turn_id IS NOT NULL AND root_turn_id != turn_id'
        ).all()) {
          delegatedTurnKeys.add(`${row.thread_id}\0${row.turn_id}`);
        }
      }

      const itemRows = db.prepare(
        "SELECT thread_id, turn_id, item_id, rollout_ordinal, created_at_ms, item_json FROM thread_items WHERE item_type = 'userMessage' ORDER BY thread_id, rollout_ordinal, item_id"
      ).all();
      for (const row of itemRows) {
        const tid = String(row.thread_id || '');
        if (!tid) continue;
        let arr = itemsByThread.get(tid);
        if (!arr) {
          arr = [];
          itemsByThread.set(tid, arr);
        }
        arr.push(row);
      }
    });
  } catch (err) {
    warnings.push(`thread_history_1.sqlite: ${err?.message || err}`);
    return { available: false, projState: new Map(), delegatedTurnKeys: new Set(), itemsByThread: new Map() };
  }

  return { available, projState, delegatedTurnKeys, itemsByThread };
}

function inferRolloutSessionId(file, rolloutPathToId) {
  if (rolloutPathToId.has(file)) return rolloutPathToId.get(file);
  const byBase = rolloutPathToId.get(path.basename(file));
  if (byBase) return byBase;
  const baseName = path.basename(file, '.jsonl');
  const uuidMatch = baseName.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return uuidMatch ? uuidMatch[1] : baseName;
}

/**
 * Fast bounded tail scan of a Codex rollout JSONL file to extract the latest
 * cumulative `token_count.info.total_token_usage` without re-streaming huge files.
 */
function readTailTokenCount(filePath, fileSize) {
  if (!Number.isFinite(fileSize) || fileSize <= 0) return null;
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const chunkSizes = [65536, 262144, 1048576];
    let scannedFrom = fileSize;
    let carry = '';
    for (const size of chunkSizes) {
      if (scannedFrom <= 0) break;
      const start = Math.max(0, scannedFrom - size);
      const len = scannedFrom - start;
      const buf = Buffer.allocUnsafe(len);
      const bytesRead = fs.readSync(fd, buf, 0, len, start);
      if (bytesRead <= 0) break;
      const text = buf.toString('utf8', 0, bytesRead) + carry;
      const lines = text.split('\n');
      carry = start > 0 ? lines.shift() : '';
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i];
        if (!line.includes('"token_count"') || !line.includes('"total_token_usage"')) continue;
        try {
          const r = JSON.parse(line);
          if (r?.type === 'event_msg' && r.payload?.type === 'token_count' && r.payload?.info?.total_token_usage) {
            return r.payload.info.total_token_usage;
          }
        } catch {}
      }
      scannedFrom = start;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

async function collectSingleCodexHome(spec) {
  const homeDir = spec.homeDir || os.homedir();
  const sourceMeta = {
    id: spec.id,
    software: spec.software,
    runtime: spec.runtime,
    agent: spec.agent,
    path: sanitizeSourcePath(spec.rootPath, homeDir),
    status: 'missing',
    sessionsScanned: 0,
    humanInputs: 0,
    delegatedInputs: 0,
    noiseDropped: 0,
    warnings: []
  };

  const records = [];
  const delegated = [];
  const sessionMetricsMap = new Map();
  let secretsRedacted = 0;

  if (!safePathExists(spec.rootPath)) {
    return { source: sourceMeta, records, delegated, sessionMetrics: [], secretsRedacted };
  }

  const realRoot = safeRealpath(spec.rootPath);
  sourceMeta.status = 'available';
  const { index: stateIndex, rolloutPathToId } = loadStateIndex(realRoot, sourceMeta.warnings);
  const historyIndex = loadThreadHistoryIndex(realRoot, sourceMeta.warnings);

  const upsertSessionMetric = (sessionId, patch) => {
    const prev = sessionMetricsMap.get(sessionId);
    const dbMeta = stateIndex.get(sessionId);
    const dbTokens = Number.isFinite(Number(dbMeta?.tokens_used)) && Number(dbMeta.tokens_used) > 0
      ? Number(dbMeta.tokens_used)
      : null;
    const dbTs = normalizeTimestamp(dbMeta?.updated_at_ms ?? dbMeta?.updated_at);

    const patchHasSplit = Boolean(patch.hasSplit && patch.totalTokens !== null && patch.totalTokens !== undefined);
    const prevHasSplit = Boolean(prev?.hasSplit && prev?.totalTokens !== null && prev?.totalTokens !== undefined);
    let usePatchSplit = false;
    let usePrevSplit = false;
    if (patchHasSplit && prevHasSplit) {
      if (patch.totalTokens >= prev.totalTokens) usePatchSplit = true;
      else usePrevSplit = true;
    } else if (patchHasSplit) {
      usePatchSplit = true;
    } else if (prevHasSplit) {
      usePrevSplit = true;
    }
    const hasSplit = usePatchSplit || usePrevSplit;
    const totalTokens = usePatchSplit
      ? patch.totalTokens
      : usePrevSplit
        ? prev.totalTokens
        : (patch.totalTokens ?? prev?.totalTokens ?? dbTokens ?? null);
    const inputTokens = usePatchSplit ? patch.inputTokens : (usePrevSplit ? prev.inputTokens : null);
    const cacheReadTokens = usePatchSplit ? patch.cacheReadTokens : (usePrevSplit ? prev.cacheReadTokens : null);
    const cacheWriteTokens = usePatchSplit ? patch.cacheWriteTokens : (usePrevSplit ? prev.cacheWriteTokens : null);
    const outputTokens = usePatchSplit ? patch.outputTokens : (usePrevSplit ? prev.outputTokens : null);

    const merged = buildSessionMetric({
      sessionId,
      software: 'Codex',
      agent: spec.agent,
      runtime: 'codex',
      title: patch.title ?? prev?.title ?? dbMeta?.title,
      cwd: patch.cwd ?? dbMeta?.cwd,
      homeDir,
      project: patch.project ?? prev?.project,
      model: patch.model ?? prev?.model ?? dbMeta?.model,
      modelProvider: patch.modelProvider ?? prev?.modelProvider ?? dbMeta?.model_provider,
      totalTokens,
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      outputTokens,
      hasSplit,
      humanInputs: (prev?.humanInputs || 0) + (patch.humanDelta || 0),
      delegatedInputs: (prev?.delegatedInputs || 0) + (patch.delegatedDelta || 0),
      lastTimestamp:
        [prev?.lastTimestamp, patch.lastTimestamp, dbTs]
          .filter(Boolean)
          .sort()
          .pop() || null
    });
    sessionMetricsMap.set(sessionId, merged);
  };

  const rolloutFiles = [];
  for (const sub of ['sessions', 'archived_sessions']) {
    const dir = path.join(realRoot, sub);
    if (safePathExists(dir)) {
      rolloutFiles.push(...walkMatchingFiles(dir, (f) => f.endsWith('.jsonl'), 5));
    }
  }

  const diskSessionIds = new Set();
  const streamedSessionIds = new Set();
  const skippedFullyProjectedIds = new Set();

  for (const file of rolloutFiles) {
    let st;
    try { st = fs.statSync(file); } catch { continue; }
    sourceMeta.sessionsScanned += 1;

    const guessedSessionId = inferRolloutSessionId(file, rolloutPathToId);
    diskSessionIds.add(guessedSessionId);

    if (historyIndex.available) {
      const projectedOffset = historyIndex.projState.get(guessedSessionId);
      if (
        projectedOffset !== undefined &&
        projectedOffset >= st.size &&
        (historyIndex.itemsByThread.has(guessedSessionId) || projectedOffset > 0)
      ) {
        skippedFullyProjectedIds.add(guessedSessionId);
        const tailUsage = readTailTokenCount(file, st.size);
        const tailTok = tailUsage ? extractUsageTokens(tailUsage, { inclusiveInput: true }) : null;
        upsertSessionMetric(guessedSessionId, {
          totalTokens: tailTok?.totalTokens ?? null,
          inputTokens: tailTok?.inputTokens ?? null,
          cacheReadTokens: tailTok?.cacheReadTokens ?? null,
          cacheWriteTokens: tailTok?.cacheWriteTokens ?? null,
          outputTokens: tailTok?.outputTokens ?? null,
          hasSplit: Boolean(tailTok?.hasSplit),
          lastTimestamp: normalizeTimestamp(null, st.mtimeMs)
        });
        continue;
      }
    }

    let sessionId = guessedSessionId;
    let sessionCwd = null;
    let sessionSource = null;
    let sessionModel = null;
    let sessionProvider = null;
    let sessionTokens = null;
    let sessionInputTokens = null;
    let sessionCacheReadTokens = null;
    let sessionCacheWriteTokens = null;
    let sessionOutputTokens = null;
    let sessionHasSplit = false;
    let parentThreadId = null;
    let agentRole = null;
    let currentTurnId = null;
    let turnSeq = 0;

    const delegatedTurns = new Set();
    const candidates = [];

    try {
      await streamJsonlLines(
        file,
        (line) =>
          line.includes('"session_meta"') ||
          line.includes('"turn_context"') ||
          line.includes('"turn_attribution"') ||
          line.includes('"user_message"') ||
          line.includes('"task_started"') ||
          line.includes('"token_count"') ||
          (line.includes('"response_item"') && line.includes('"user"')),
        (r, idx) => {
          const p = r.payload;
          if (!p || typeof p !== 'object') return;

          if (r.type === 'session_meta') {
            if (p.id) sessionId = p.id;
            else if (p.session_id) sessionId = p.session_id;
            if (typeof p.cwd === 'string' && path.isAbsolute(p.cwd)) sessionCwd = p.cwd;
            if (p.source !== undefined) sessionSource = p.source;
            if (p.model_provider) sessionProvider = p.model_provider;
            if (p.parent_thread_id) parentThreadId = p.parent_thread_id;
            if (p.agent_role) agentRole = p.agent_role;
            return;
          }

          if (r.type === 'turn_context') {
            turnSeq += 1;
            currentTurnId = p.turn_id || p.turnId || `seq_${turnSeq}`;
            if (!sessionCwd && typeof p.cwd === 'string' && path.isAbsolute(p.cwd)) {
              sessionCwd = p.cwd;
            }
            if (typeof p.model === 'string' && p.model) sessionModel = p.model;
            return;
          }

          if (r.type === 'turn_attribution' || p.type === 'turn_attribution') {
            const tid = p.turn_id || p.turnId || currentTurnId;
            if (p.parent_turn_id || p.parentTurnId) {
              if (tid) delegatedTurns.add(tid);
            }
            return;
          }

          if (r.type === 'event_msg') {
            if (p.type === 'token_count' && p.info?.total_token_usage) {
              const tok = extractUsageTokens(p.info.total_token_usage, { inclusiveInput: true });
              if (
                tok.totalTokens !== null &&
                (sessionTokens === null ||
                  tok.totalTokens > sessionTokens ||
                  (tok.totalTokens === sessionTokens && tok.hasSplit && !sessionHasSplit))
              ) {
                sessionTokens = tok.totalTokens;
                sessionInputTokens = tok.inputTokens;
                sessionCacheReadTokens = tok.cacheReadTokens;
                sessionCacheWriteTokens = tok.cacheWriteTokens;
                sessionOutputTokens = tok.outputTokens;
                sessionHasSplit = tok.hasSplit;
              }
              return;
            }
            if (p.type === 'task_started') {
              turnSeq += 1;
              if (p.turn_id || p.turnId) currentTurnId = p.turn_id || p.turnId;
              else currentTurnId = `seq_${turnSeq}`;
              if (p.parent_turn_id || p.parentTurnId) delegatedTurns.add(currentTurnId);
              return;
            }
            if (p.type === 'user_message') {
              const turnId = p.turn_id || p.turnId || currentTurnId || `seq_${turnSeq}`;
              const parentTurnId = p.parent_turn_id || p.turnAttribution?.parent_turn_id || null;
              if (parentTurnId && turnId) delegatedTurns.add(turnId);
              const rawText = typeof p.message === 'string'
                ? p.message
                : extractContentText(p.content ?? p.message);
              candidates.push({
                kind: 'event_msg',
                turnId,
                parentTurnId,
                rawText,
                timestamp: normalizeTimestamp(r.timestamp, st.mtimeMs),
                messageKey: p.id || `evt_${idx}`,
                index: idx
              });
            }
            return;
          }

          if (r.type === 'response_item' && p.type === 'message' && p.role === 'user') {
            const turnId = p.turn_id || p.turnId || currentTurnId || `seq_${turnSeq}`;
            const parentTurnId = p.parent_turn_id || p.turnAttribution?.parent_turn_id || null;
            if (parentTurnId && turnId) delegatedTurns.add(turnId);
            const rawText = extractContentText(p.content);
            candidates.push({
              kind: 'response_item',
              turnId,
              parentTurnId,
              rawText,
              timestamp: normalizeTimestamp(r.timestamp, st.mtimeMs),
              messageKey: p.id || `resp_${idx}`,
              index: idx
            });
          }
        }
      );
    } catch (err) {
      sourceMeta.warnings.push(`${path.basename(file)}: ${err?.message || err}`);
      continue;
    }

    streamedSessionIds.add(guessedSessionId);
    streamedSessionIds.add(sessionId);

    const dbMeta = stateIndex.get(sessionId);
    const resolvedCwd = sessionCwd || dbMeta?.cwd || null;
    const resolvedSource = sessionSource ?? dbMeta?.source ?? null;
    const resolvedTitle = dbMeta?.title || null;

    const turnsWithEventMsg = new Set(
      candidates.filter(c => c.kind === 'event_msg').map(c => c.turnId)
    );
    const eventEntries = candidates.filter(c => c.kind === 'event_msg');

    const deduped = [];
    for (const c of candidates) {
      if (c.kind === 'response_item') {
        if (turnsWithEventMsg.has(c.turnId)) continue;
        const cMs = c.timestamp ? Date.parse(c.timestamp) : NaN;
        const cClean = classifyMessage(c.rawText, {}).cleanText;
        const hasNearbyEvent = eventEntries.some(e => {
          if (!cClean) return false;
          const eMs = e.timestamp ? Date.parse(e.timestamp) : NaN;
          const closeInTime = Number.isFinite(cMs) && Number.isFinite(eMs)
            ? Math.abs(cMs - eMs) <= 15000
            : true;
          if (!closeInTime) return false;
          return classifyMessage(e.rawText, {}).cleanText === cClean;
        });
        if (hasNearbyEvent) continue;
      }
      deduped.push(c);
    }

    let fileHuman = 0;
    let fileDelegated = 0;
    let fileLastTs = normalizeTimestamp(null, st.mtimeMs);
    let fallbackTitle = resolvedTitle;

    for (const item of deduped) {
      const classified = classifyMessage(item.rawText, {
        runtime: 'codex',
        source: resolvedSource,
        parentThreadId,
        agentRole,
        parentTurnId: item.parentTurnId || (delegatedTurns.has(item.turnId) ? item.turnId : null)
      });

      if (classified.classification === 'system_noise') {
        sourceMeta.noiseDropped += 1;
        continue;
      }

      const rec = makeInputRecord({
        classified,
        timestamp: item.timestamp,
        software: 'Codex',
        agent: spec.agent,
        runtime: 'codex',
        sessionId,
        sessionTitle: resolvedTitle,
        cwd: resolvedCwd,
        homeDir,
        messageKey: item.messageKey,
        index: item.index
      });

      if (!fallbackTitle) fallbackTitle = rec.sessionTitle;
      if (rec.timestamp && (!fileLastTs || rec.timestamp > fileLastTs)) fileLastTs = rec.timestamp;

      secretsRedacted += rec.redactions;
      if (classified.classification === 'delegated') {
        sourceMeta.delegatedInputs += 1;
        fileDelegated += 1;
        delegated.push(rec);
      } else {
        sourceMeta.humanInputs += 1;
        fileHuman += 1;
        records.push(rec);
      }
    }

    upsertSessionMetric(sessionId, {
      title: fallbackTitle,
      cwd: resolvedCwd,
      model: sessionModel,
      modelProvider: sessionProvider,
      totalTokens: sessionTokens,
      inputTokens: sessionInputTokens,
      cacheReadTokens: sessionCacheReadTokens,
      cacheWriteTokens: sessionCacheWriteTokens,
      outputTokens: sessionOutputTokens,
      hasSplit: sessionHasSplit,
      humanDelta: fileHuman,
      delegatedDelta: fileDelegated,
      lastTimestamp: fileLastTs
    });
  }

  if (historyIndex.available) {
    for (const [threadId, itemRows] of historyIndex.itemsByThread.entries()) {
      if (streamedSessionIds.has(threadId)) continue;
      if (!diskSessionIds.has(threadId) && !skippedFullyProjectedIds.has(threadId)) {
        sourceMeta.sessionsScanned += 1;
      }

      const dbMeta = stateIndex.get(threadId);
      const resolvedCwd = dbMeta?.cwd || null;
      const resolvedSource = dbMeta?.source ?? null;
      const resolvedTitle = dbMeta?.title || null;
      let dbHuman = 0;
      let dbDelegated = 0;
      let dbLastTs = null;
      let fallbackTitle = resolvedTitle;

      for (let i = 0; i < itemRows.length; i++) {
        const row = itemRows[i];
        let parsedItem;
        try {
          parsedItem = JSON.parse(row.item_json);
        } catch {
          continue;
        }
        const rawText = extractContentText(parsedItem?.content ?? parsedItem?.text ?? parsedItem?.message);
        const isDelegatedTurn = row.turn_id && historyIndex.delegatedTurnKeys.has(`${threadId}\0${row.turn_id}`);
        const classified = classifyMessage(rawText, {
          runtime: 'codex',
          source: resolvedSource,
          parentTurnId: isDelegatedTurn ? row.turn_id : null
        });

        if (classified.classification === 'system_noise') {
          sourceMeta.noiseDropped += 1;
          continue;
        }

        const rec = makeInputRecord({
          classified,
          timestamp: normalizeTimestamp(row.created_at_ms),
          software: 'Codex',
          agent: spec.agent,
          runtime: 'codex',
          sessionId: threadId,
          sessionTitle: resolvedTitle,
          cwd: resolvedCwd,
          homeDir,
          messageKey: row.item_id || `th_${row.rollout_ordinal}_${i}`,
          index: Number.isFinite(row.rollout_ordinal) ? row.rollout_ordinal : i
        });

        if (!fallbackTitle) fallbackTitle = rec.sessionTitle;
        if (rec.timestamp && (!dbLastTs || rec.timestamp > dbLastTs)) dbLastTs = rec.timestamp;

        secretsRedacted += rec.redactions;
        if (classified.classification === 'delegated') {
          sourceMeta.delegatedInputs += 1;
          dbDelegated += 1;
          delegated.push(rec);
        } else {
          sourceMeta.humanInputs += 1;
          dbHuman += 1;
          records.push(rec);
        }
      }

      upsertSessionMetric(threadId, {
        title: fallbackTitle,
        cwd: resolvedCwd,
        humanDelta: dbHuman,
        delegatedDelta: dbDelegated,
        lastTimestamp: dbLastTs
      });
    }
  }

  return {
    source: sourceMeta,
    records,
    delegated,
    sessionMetrics: [...sessionMetricsMap.values()],
    secretsRedacted
  };
}

export async function collectCodexInputs(options = {}) {
  const filterSet = resolveFilterSet(options);
  const homes = discoverCodexHomes(options).filter(h => matchesSourceSpec(h, filterSet));
  const sources = [];
  const records = [];
  const delegated = [];
  const sessionMetrics = [];
  let secretsRedacted = 0;

  for (const spec of homes) {
    const res = await collectSingleCodexHome(spec);
    sources.push(res.source);
    records.push(...res.records);
    delegated.push(...res.delegated);
    sessionMetrics.push(...res.sessionMetrics);
    secretsRedacted += res.secretsRedacted;
  }

  return { sources, records, delegated, sessionMetrics, secretsRedacted };
}
