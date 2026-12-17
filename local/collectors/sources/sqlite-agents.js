import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  buildSessionMetric,
  classifyMessage,
  extractContentText,
  extractUsageTokens,
  makeInputRecord,
  normalizeTimestamp
} from '../classifier.js';
import {
  isSymlinkPath,
  matchesSourceSpec,
  resolveFilterSet,
  safePathExists,
  safeRealpath,
  sanitizeSourcePath
} from './filter.js';

const require = createRequire(import.meta.url);
let cachedDatabaseSync = null;

function getDatabaseSync() {
  if (!cachedDatabaseSync) {
    ({ DatabaseSync: cachedDatabaseSync } = require('node:sqlite'));
  }
  return cachedDatabaseSync;
}

function isBusyOrLockError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  const errcode = Number.isInteger(err.errcode) ? err.errcode & 0xff : null;
  return (
    code === 'ERR_SQLITE_ERROR' && (errcode === 5 || errcode === 6 || /busy|locked/i.test(msg))
  ) || /SQLITE_BUSY|SQLITE_LOCKED|database is locked/i.test(msg);
}

/**
 * Opens a SQLite database in strict read-only mode.
 * Resolves top-level symlinks so WAL/SHM sidecars are located beside the real DB file.
 * If SQLITE_BUSY / locked occurs (or forceSnapshot is requested), copies DB + WAL + SHM
 * into a temporary OS directory snapshot, executes `fn(db)`, and removes the temp directory in `finally`.
 */
export function withReadOnlySqlite(dbPath, fn, { forceSnapshot = false } = {}) {
  if (!dbPath || !safePathExists(dbPath)) return null;
  const realDbPath = safeRealpath(dbPath);
  if (!fs.existsSync(realDbPath)) return null;

  const runOnSnapshot = () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-sqlite-'));
    try {
      const base = path.basename(realDbPath);
      const copyPath = path.join(tmpDir, base);
      fs.copyFileSync(realDbPath, copyPath);
      for (const suffix of ['-wal', '-shm']) {
        const sidecar = realDbPath + suffix;
        if (fs.existsSync(sidecar)) {
          try {
            fs.copyFileSync(sidecar, copyPath + suffix);
          } catch {}
        }
      }
      const DatabaseSync = getDatabaseSync();
      const db = new DatabaseSync(copyPath, { readOnly: true, enableExtensions: false });
      try {
        try {
          db.exec('PRAGMA query_only=ON;');
        } catch {}
        return fn(db, { usedSnapshot: true });
      } finally {
        try { db.close(); } catch {}
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  };

  if (forceSnapshot) {
    return runOnSnapshot();
  }

  let db;
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(realDbPath, { readOnly: true, enableExtensions: false });
    db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=50;');
    return fn(db, { usedSnapshot: false });
  } catch (err) {
    try { db?.close(); } catch {}
    db = null;
    if (isBusyOrLockError(err)) {
      return runOnSnapshot();
    }
    if (/unable to open|readonly|I\/O error|disk I\/O/i.test(String(err?.message || ''))) {
      return runOnSnapshot();
    }
    throw err;
  } finally {
    try { db?.close(); } catch {}
  }
}

function decodeWorkspaceUris(rawJson) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return null;
  let arr;
  try { arr = JSON.parse(rawJson); } catch { return null; }
  if (!Array.isArray(arr)) return null;
  for (const uri of arr) {
    if (typeof uri !== 'string') continue;
    if (uri.startsWith('file://')) {
      try {
        const p = decodeURIComponent(new URL(uri).pathname);
        if (path.isAbsolute(p)) return p;
      } catch {}
    } else if (path.isAbsolute(uri)) {
      return uri;
    }
  }
  return null;
}

function collectAntigravityDb(spec, homeDir) {
  const sourceMeta = {
    id: spec.id,
    software: spec.software,
    runtime: spec.runtime,
    agent: spec.agent,
    path: sanitizeSourcePath(spec.dbPath, homeDir),
    status: 'missing',
    sessionsScanned: 0,
    humanInputs: 0,
    delegatedInputs: 0,
    noiseDropped: 0,
    warnings: []
  };

  const records = [];
  const delegated = [];
  const sessionMetrics = [];
  let secretsRedacted = 0;

  if (!safePathExists(spec.dbPath)) {
    return { source: sourceMeta, records, delegated, sessionMetrics, secretsRedacted };
  }

  try {
    withReadOnlySqlite(spec.dbPath, (db) => {
      const summaries = db.prepare(
        'SELECT conversation_id, title, preview, last_modified_time, workspace_uris, agent_name, last_user_input_time FROM conversation_summaries'
      ).all();

      const tables = new Set(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name)
      );
      const hasFts = tables.has('conversations_fts');
      const ftsStmt = hasFts
        ? db.prepare(
            'SELECT chunk_index, chunk_first_step, user_body, last_step_created_at FROM conversations_fts WHERE conversation_id = ? AND chunk_index >= 0 ORDER BY chunk_index, chunk_first_step'
          )
        : null;

      sourceMeta.sessionsScanned = summaries.length;
      sourceMeta.status = 'available';

      for (const row of summaries) {
        const sid = String(row.conversation_id || '');
        if (!sid) continue;
        const cwd = decodeWorkspaceUris(row.workspace_uris);
        const fallbackTs = normalizeTimestamp(row.last_user_input_time || row.last_modified_time);
        const sessionTitle = row.title || row.preview || `${spec.software} conversation`;
        const agentLabel = row.agent_name ? `${spec.software} · ${row.agent_name}` : spec.agent;
        const model = typeof row.agent_name === 'string' && row.agent_name.trim()
          ? row.agent_name.trim()
          : null;

        let chunks = [];
        if (ftsStmt) {
          try {
            chunks = ftsStmt.all(sid);
          } catch {}
        }

        let emittedForSession = 0;
        let sessHuman = 0;
        let sessDelegated = 0;
        let sessLastTs = fallbackTs;

        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          if (typeof ch.user_body !== 'string' || !ch.user_body.trim()) continue;
          const classified = classifyMessage(ch.user_body, { runtime: spec.runtime });
          if (classified.classification === 'system_noise') {
            sourceMeta.noiseDropped += 1;
            continue;
          }
          const ts = normalizeTimestamp(ch.last_step_created_at) || fallbackTs;
          const rec = makeInputRecord({
            classified,
            timestamp: ts,
            software: spec.software,
            agent: agentLabel,
            runtime: spec.runtime,
            sessionId: sid,
            sessionTitle,
            cwd,
            homeDir,
            messageKey: `chunk_${ch.chunk_index}_${ch.chunk_first_step}`,
            index: i
          });
          if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
          secretsRedacted += rec.redactions;
          if (classified.classification === 'delegated') {
            sourceMeta.delegatedInputs += 1;
            sessDelegated += 1;
            delegated.push(rec);
          } else {
            sourceMeta.humanInputs += 1;
            sessHuman += 1;
            records.push(rec);
          }
          emittedForSession += 1;
        }

        if (emittedForSession === 0 && typeof row.preview === 'string' && row.preview.trim()) {
          const classified = classifyMessage(row.preview, { runtime: spec.runtime });
          if (classified.classification === 'system_noise') {
            sourceMeta.noiseDropped += 1;
          } else {
            const rec = makeInputRecord({
              classified,
              timestamp: fallbackTs,
              software: spec.software,
              agent: agentLabel,
              runtime: spec.runtime,
              sessionId: sid,
              sessionTitle,
              cwd,
              homeDir,
              messageKey: 'preview_0',
              index: 0
            });
            if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
            secretsRedacted += rec.redactions;
            if (classified.classification === 'delegated') {
              sourceMeta.delegatedInputs += 1;
              sessDelegated += 1;
              delegated.push(rec);
            } else {
              sourceMeta.humanInputs += 1;
              sessHuman += 1;
              records.push(rec);
            }
          }
        }

        sessionMetrics.push(
          buildSessionMetric({
            sessionId: sid,
            software: spec.software,
            agent: agentLabel,
            runtime: spec.runtime,
            title: sessionTitle,
            cwd,
            homeDir,
            model,
            modelProvider: null,
            totalTokens: null,
            inputTokens: null,
            outputTokens: null,
            humanInputs: sessHuman,
            delegatedInputs: sessDelegated,
            lastTimestamp: sessLastTs
          })
        );
      }
    });
  } catch (err) {
    sourceMeta.status = 'error';
    sourceMeta.warnings.push(err?.message || String(err));
  }

  return { source: sourceMeta, records, delegated, sessionMetrics, secretsRedacted };
}

function collectOpenCodeOrZCodeDb(spec, homeDir) {
  const sourceMeta = {
    id: spec.id,
    software: spec.software,
    runtime: spec.runtime,
    agent: spec.agent,
    path: sanitizeSourcePath(spec.dbPath, homeDir),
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

  if (!safePathExists(spec.dbPath)) {
    return { source: sourceMeta, records, delegated, sessionMetrics: [], secretsRedacted };
  }

  try {
    withReadOnlySqlite(spec.dbPath, (db) => {
      const tables = new Set(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name)
      );

      const sessionMap = new Map();
      if (tables.has('session')) {
        for (const s of db.prepare('SELECT id, parent_id, directory, title, time_created, time_updated FROM session').all()) {
          sessionMap.set(s.id, s);
        }
      }
      if (tables.has('session_v2')) {
        for (const s of db.prepare('SELECT id, parent_id, directory, title, time_created, time_updated FROM session_v2').all()) {
          sessionMap.set(s.id, s);
        }
      }

      sourceMeta.sessionsScanned = sessionMap.size;
      sourceMeta.status = 'available';

      const usageAccum = new Map();
      const addSessionUsage = (sessionId, { model, provider, tokens, agentName, ts, messageId = null }) => {
        if (!sessionId) return;
        let acc = usageAccum.get(sessionId);
        if (!acc) {
          acc = {
            model: null,
            provider: null,
            agentName: null,
            inputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            splitTokens: 0,
            hasTokens: false,
            hasSplit: false,
            byMessageId: new Map(),
            humanInputs: 0,
            delegatedInputs: 0,
            lastTimestamp: null
          };
          usageAccum.set(sessionId, acc);
        }
        if (model) acc.model = model;
        if (provider) acc.provider = provider;
        if (agentName) acc.agentName = agentName;
        if (ts && (!acc.lastTimestamp || ts > acc.lastTimestamp)) acc.lastTimestamp = ts;
        if (tokens && tokens.totalTokens !== null && tokens.totalTokens > 0) {
          if (messageId) {
            const prev = acc.byMessageId.get(messageId);
            if (prev) {
              const shouldReplace =
                tokens.totalTokens > prev.totalTokens ||
                (tokens.totalTokens === prev.totalTokens && tokens.hasSplit && !prev.hasSplit);
              if (!shouldReplace) return;
              acc.totalTokens = Math.max(0, acc.totalTokens - prev.totalTokens);
              if (prev.hasSplit) {
                acc.splitTokens = Math.max(0, acc.splitTokens - prev.totalTokens);
                acc.inputTokens = Math.max(0, acc.inputTokens - (prev.inputTokens || 0));
                acc.cacheReadTokens = Math.max(0, acc.cacheReadTokens - (prev.cacheReadTokens || 0));
                acc.cacheWriteTokens = Math.max(0, acc.cacheWriteTokens - (prev.cacheWriteTokens || 0));
                acc.outputTokens = Math.max(0, acc.outputTokens - (prev.outputTokens || 0));
              }
            }
            acc.byMessageId.set(messageId, tokens);
          }
          acc.hasTokens = true;
          acc.totalTokens += tokens.totalTokens;
          if (tokens.hasSplit) {
            acc.hasSplit = true;
            acc.splitTokens += tokens.totalTokens;
            acc.inputTokens += tokens.inputTokens || 0;
            acc.cacheReadTokens += tokens.cacheReadTokens || 0;
            acc.cacheWriteTokens += tokens.cacheWriteTokens || 0;
            acc.outputTokens += tokens.outputTokens || 0;
          }
        }
      };

      const seenMsgIds = new Set();

      if (tables.has('message') && tables.has('part')) {
        const msgs = db.prepare('SELECT id, session_id, data, time_created FROM message ORDER BY time_created, id').all();
        const partStmt = db.prepare('SELECT data FROM part WHERE session_id = ? AND message_id = ? ORDER BY time_created, id');
        for (let i = 0; i < msgs.length; i++) {
          const r = msgs[i];
          let m;
          try { m = JSON.parse(r.data); } catch { continue; }

          const msgModel = m?.modelID || m?.model?.modelID || m?.model?.id || m?.modelSelection?.modelId || null;
          const msgProvider = m?.providerID || m?.model?.providerID || m?.modelSelection?.providerId || null;
          const tok = extractUsageTokens(m?.tokens || m?.usage);
          const msgTs = normalizeTimestamp(r.time_created || m?.time?.created);
          addSessionUsage(r.session_id, {
            model: typeof msgModel === 'string' ? msgModel : null,
            provider: typeof msgProvider === 'string' ? msgProvider : null,
            tokens: tok,
            agentName: typeof m?.agent === 'string' ? m.agent : null,
            ts: msgTs,
            messageId: r.id
          });

          if (m?.role !== 'user') continue;
          seenMsgIds.add(r.id);

          const parts = partStmt.all(r.session_id, r.id);
          const contentItems = [];
          for (const p of parts) {
            try { contentItems.push(JSON.parse(p.data)); } catch {}
          }
          const rawText = extractContentText(contentItems) || (typeof m.text === 'string' ? m.text : '');
          const sess = sessionMap.get(r.session_id) || {};
          const classified = classifyMessage(rawText, {
            runtime: spec.runtime,
            parentThreadId: sess.parent_id || null,
            synthetic: m.synthetic === true
          });
          if (classified.classification === 'system_noise') {
            sourceMeta.noiseDropped += 1;
            continue;
          }
          const rec = makeInputRecord({
            classified,
            timestamp: r.time_created || m?.time?.created || sess.time_updated || sess.time_created,
            software: spec.software,
            agent: m.agent ? `${spec.software} · ${m.agent}` : spec.agent,
            runtime: spec.runtime,
            sessionId: r.session_id,
            sessionTitle: sess.title,
            cwd: sess.directory,
            homeDir,
            messageKey: r.id,
            index: i
          });
          secretsRedacted += rec.redactions;
          const acc = usageAccum.get(r.session_id);
          if (classified.classification === 'delegated') {
            sourceMeta.delegatedInputs += 1;
            if (acc) acc.delegatedInputs += 1;
            delegated.push(rec);
          } else {
            sourceMeta.humanInputs += 1;
            if (acc) acc.humanInputs += 1;
            records.push(rec);
          }
        }
      }

      if (tables.has('session_message')) {
        const v2Msgs = db.prepare(
          "SELECT id, session_id, type, data, time_created FROM session_message WHERE type IN ('user', 'synthetic', 'assistant', 'model-switched') ORDER BY time_created, id"
        ).all();
        for (let i = 0; i < v2Msgs.length; i++) {
          const r = v2Msgs[i];
          let m;
          try { m = JSON.parse(r.data); } catch { continue; }

          const msgModel = m?.modelID || m?.model?.modelID || m?.model?.id || (typeof m?.model === 'string' ? m.model : null);
          const msgProvider = m?.providerID || m?.model?.providerID || null;
          const tok = extractUsageTokens(m?.tokens || m?.usage);
          const msgTs = normalizeTimestamp(r.time_created || m?.time?.created);
          addSessionUsage(r.session_id, {
            model: typeof msgModel === 'string' ? msgModel : null,
            provider: typeof msgProvider === 'string' ? msgProvider : null,
            tokens: tok,
            agentName: typeof m?.agent === 'string' ? m.agent : null,
            ts: msgTs,
            messageId: r.id
          });

          if (r.type !== 'user' && r.type !== 'synthetic') continue;
          if (seenMsgIds.has(r.id)) continue;

          const rawText = typeof m?.text === 'string' ? m.text : extractContentText(m?.content || m?.parts);
          const sess = sessionMap.get(r.session_id) || {};
          const classified = classifyMessage(rawText, {
            runtime: spec.runtime,
            parentThreadId: sess.parent_id || null,
            synthetic: r.type === 'synthetic' || m?.synthetic === true
          });
          if (classified.classification === 'system_noise') {
            sourceMeta.noiseDropped += 1;
            continue;
          }
          const rec = makeInputRecord({
            classified,
            timestamp: r.time_created || m?.time?.created || sess.time_updated || sess.time_created,
            software: spec.software,
            agent: spec.agent,
            runtime: spec.runtime,
            sessionId: r.session_id,
            sessionTitle: sess.title,
            cwd: sess.directory,
            homeDir,
            messageKey: r.id,
            index: i
          });
          secretsRedacted += rec.redactions;
          const acc = usageAccum.get(r.session_id);
          if (classified.classification === 'delegated') {
            sourceMeta.delegatedInputs += 1;
            if (acc) acc.delegatedInputs += 1;
            delegated.push(rec);
          } else {
            sourceMeta.humanInputs += 1;
            if (acc) acc.humanInputs += 1;
            records.push(rec);
          }
        }
      }

      for (const [sid, sess] of sessionMap.entries()) {
        const acc = usageAccum.get(sid);
        const ts = acc?.lastTimestamp || normalizeTimestamp(sess.time_updated || sess.time_created);
        const fullSplit = Boolean(acc?.hasTokens && acc.hasSplit && acc.splitTokens > 0 && acc.splitTokens === acc.totalTokens);
        sessionMetricsMap.set(
          sid,
          buildSessionMetric({
            sessionId: sid,
            software: spec.software,
            agent: acc?.agentName ? `${spec.software} · ${acc.agentName}` : spec.agent,
            runtime: spec.runtime,
            title: sess.title,
            cwd: sess.directory,
            homeDir,
            model: acc?.model || null,
            modelProvider: acc?.provider || null,
            totalTokens: acc?.hasTokens ? acc.totalTokens : null,
            inputTokens: fullSplit ? acc.inputTokens : null,
            cacheReadTokens: fullSplit ? acc.cacheReadTokens : null,
            cacheWriteTokens: fullSplit ? acc.cacheWriteTokens : null,
            outputTokens: fullSplit ? acc.outputTokens : null,
            hasSplit: fullSplit,
            humanInputs: acc?.humanInputs || 0,
            delegatedInputs: acc?.delegatedInputs || 0,
            lastTimestamp: ts
          })
        );
      }
    });
  } catch (err) {
    sourceMeta.status = 'error';
    sourceMeta.warnings.push(err?.message || String(err));
  }

  return {
    source: sourceMeta,
    records,
    delegated,
    sessionMetrics: [...sessionMetricsMap.values()],
    secretsRedacted
  };
}

function collectHermesDb(spec, homeDir) {
  const sourceMeta = {
    id: spec.id,
    software: spec.software,
    runtime: spec.runtime,
    agent: spec.agent,
    path: sanitizeSourcePath(spec.dbPath, homeDir),
    status: 'missing',
    sessionsScanned: 0,
    humanInputs: 0,
    delegatedInputs: 0,
    noiseDropped: 0,
    warnings: []
  };

  const records = [];
  const delegated = [];
  const sessionMetrics = [];
  let secretsRedacted = 0;

  if (!safePathExists(spec.dbPath)) {
    return { source: sourceMeta, records, delegated, sessionMetrics, secretsRedacted };
  }

  try {
    withReadOnlySqlite(spec.dbPath, (db) => {
      const cols = new Set(db.prepare('PRAGMA table_info(sessions)').all().map(c => c.name));
      const selectCols = [
        'id',
        'source',
        'model',
        'parent_session_id',
        'started_at',
        cols.has('ended_at') ? 'ended_at' : 'NULL AS ended_at',
        'cwd',
        'title',
        cols.has('input_tokens') ? 'input_tokens' : 'NULL AS input_tokens',
        cols.has('output_tokens') ? 'output_tokens' : 'NULL AS output_tokens',
        cols.has('cache_read_tokens') ? 'cache_read_tokens' : 'NULL AS cache_read_tokens',
        cols.has('cache_write_tokens') ? 'cache_write_tokens' : 'NULL AS cache_write_tokens',
        cols.has('reasoning_tokens') ? 'reasoning_tokens' : 'NULL AS reasoning_tokens'
      ];
      const sessions = db.prepare(`SELECT ${selectCols.join(', ')} FROM sessions`).all();
      const sessionMap = new Map(sessions.map(s => [s.id, s]));
      const perSession = new Map();
      sourceMeta.sessionsScanned = sessions.length;
      sourceMeta.status = 'available';

      const msgs = db.prepare("SELECT id, session_id, role, content, timestamp FROM messages WHERE role = 'user' ORDER BY timestamp, id").all();
      for (let i = 0; i < msgs.length; i++) {
        const r = msgs[i];
        const sess = sessionMap.get(r.session_id) || {};
        const classified = classifyMessage(r.content || '', {
          runtime: 'hermes',
          parentThreadId: sess.parent_session_id || null,
          source: sess.source || null
        });
        if (classified.classification === 'system_noise') {
          sourceMeta.noiseDropped += 1;
          continue;
        }
        const rec = makeInputRecord({
          classified,
          timestamp: r.timestamp || sess.started_at,
          software: 'Hermes',
          agent: sess.model ? `Hermes (${sess.model})` : 'Hermes',
          runtime: 'hermes',
          sessionId: r.session_id,
          sessionTitle: sess.title,
          cwd: sess.cwd,
          homeDir,
          messageKey: String(r.id),
          index: i
        });
        secretsRedacted += rec.redactions;
        let acc = perSession.get(r.session_id);
        if (!acc) {
          acc = { humanInputs: 0, delegatedInputs: 0, lastTimestamp: null };
          perSession.set(r.session_id, acc);
        }
        if (rec.timestamp && (!acc.lastTimestamp || rec.timestamp > acc.lastTimestamp)) {
          acc.lastTimestamp = rec.timestamp;
        }
        if (classified.classification === 'delegated') {
          sourceMeta.delegatedInputs += 1;
          acc.delegatedInputs += 1;
          delegated.push(rec);
        } else {
          sourceMeta.humanInputs += 1;
          acc.humanInputs += 1;
          records.push(rec);
        }
      }

      for (const s of sessions) {
        const tok = extractUsageTokens(s);
        const acc = perSession.get(s.id);
        const ts = acc?.lastTimestamp || normalizeTimestamp(s.ended_at || s.started_at);
        const hasPosTotal = Boolean(tok.totalTokens && tok.totalTokens > 0);
        const hasSplit = Boolean(hasPosTotal && tok.hasSplit);
        sessionMetrics.push(
          buildSessionMetric({
            sessionId: s.id,
            software: 'Hermes',
            agent: s.model ? `Hermes (${s.model})` : 'Hermes',
            runtime: 'hermes',
            title: s.title,
            cwd: s.cwd,
            homeDir,
            model: s.model || null,
            modelProvider: null,
            totalTokens: hasPosTotal ? tok.totalTokens : null,
            inputTokens: hasSplit ? tok.inputTokens : null,
            cacheReadTokens: hasSplit ? tok.cacheReadTokens : null,
            cacheWriteTokens: hasSplit ? tok.cacheWriteTokens : null,
            outputTokens: hasSplit ? tok.outputTokens : null,
            hasSplit,
            humanInputs: acc?.humanInputs || 0,
            delegatedInputs: acc?.delegatedInputs || 0,
            lastTimestamp: ts
          })
        );
      }
    });
  } catch (err) {
    sourceMeta.status = 'error';
    sourceMeta.warnings.push(err?.message || String(err));
  }

  return { source: sourceMeta, records, delegated, sessionMetrics, secretsRedacted };
}

function resolveOpenCodeDbPath(homeDir) {
  const posixPath = path.join(homeDir, '.local', 'share', 'opencode', 'opencode.db');
  if (safePathExists(posixPath) || process.platform !== 'win32') return posixPath;
  const winPath = path.join(homeDir, 'AppData', 'Local', 'opencode', 'opencode.db');
  return safePathExists(winPath) ? winPath : posixPath;
}

export function getSqliteSourceSpecs(homeDir = os.homedir()) {
  return [
    {
      id: 'agy-ide',
      software: 'Antigravity IDE',
      runtime: 'agy',
      agent: 'Antigravity IDE',
      dbPath: path.join(homeDir, '.gemini', 'antigravity', 'conversation_summaries.db'),
      kind: 'agy'
    },
    {
      id: 'agy-cli',
      software: 'Antigravity CLI',
      runtime: 'agy',
      agent: 'Antigravity CLI',
      dbPath: path.join(homeDir, '.gemini', 'antigravity-cli', 'conversation_summaries.db'),
      kind: 'agy'
    },
    {
      id: 'opencode',
      software: 'OpenCode',
      runtime: 'opencode',
      agent: 'OpenCode',
      dbPath: resolveOpenCodeDbPath(homeDir),
      kind: 'opencode'
    },
    {
      id: 'zcode',
      software: 'ZCode',
      runtime: 'zcode',
      agent: 'ZCode',
      dbPath: path.join(homeDir, '.zcode', 'cli', 'db', 'db.sqlite'),
      kind: 'opencode'
    },
    {
      id: 'hermes',
      software: 'Hermes',
      runtime: 'hermes',
      agent: 'Hermes',
      dbPath: path.join(homeDir, '.hermes', 'state.db'),
      kind: 'hermes'
    }
  ];
}

export function listSqliteSources(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const filterSet = resolveFilterSet(options);
  return getSqliteSourceSpecs(homeDir)
    .filter(spec => matchesSourceSpec(spec, filterSet))
    .map(spec => {
      const exists = safePathExists(spec.dbPath);
      return {
        id: spec.id,
        name: spec.agent,
        software: spec.software,
        runtime: spec.runtime,
        agent: spec.agent,
        status: exists ? 'available' : 'missing',
        exists,
        symlink: isSymlinkPath(spec.dbPath) || isSymlinkPath(path.dirname(spec.dbPath)),
        path: sanitizeSourcePath(spec.dbPath, homeDir)
      };
    });
}

export async function collectSqliteAgents(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const filterSet = resolveFilterSet(options);
  const specs = getSqliteSourceSpecs(homeDir).filter(spec => matchesSourceSpec(spec, filterSet));
  const sources = [];
  const records = [];
  const delegated = [];
  const sessionMetrics = [];
  let secretsRedacted = 0;

  for (const spec of specs) {
    let res;
    if (spec.kind === 'agy') res = collectAntigravityDb(spec, homeDir);
    else if (spec.kind === 'opencode') res = collectOpenCodeOrZCodeDb(spec, homeDir);
    else if (spec.kind === 'hermes') res = collectHermesDb(spec, homeDir);
    else continue;

    sources.push(res.source);
    records.push(...res.records);
    delegated.push(...res.delegated);
    sessionMetrics.push(...res.sessionMetrics);
    secretsRedacted += res.secretsRedacted;
  }

  return { sources, records, delegated, sessionMetrics, secretsRedacted };
}
