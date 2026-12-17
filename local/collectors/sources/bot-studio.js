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
import { withReadOnlySqlite } from './sqlite-agents.js';
import {
  isSymlinkPath,
  matchesSourceSpec,
  resolveFilterSet,
  safePathExists,
  safeRealpath,
  sanitizeSourcePath
} from './filter.js';

export function resolveOpenbotDir(options = {}) {
  if (options.openbotDir) return options.openbotDir;
  const homeDir = options.homeDir || os.homedir();
  const macPath = path.join(homeDir, 'Library', 'Application Support', 'openbot');
  if (process.platform === 'darwin') return macPath;
  if (process.platform === 'win32') {
    const winPath = path.join(homeDir, 'AppData', 'Roaming', 'openbot');
    if (safePathExists(winPath)) return winPath;
    if (safePathExists(macPath)) return macPath;
    return winPath;
  }
  const linuxPath = path.join(homeDir, '.config', 'openbot');
  if (safePathExists(linuxPath)) return linuxPath;
  if (safePathExists(macPath)) return macPath;
  return linuxPath;
}

const BOT_STUDIO_SPEC = {
  id: 'bot-studio',
  software: 'Bot Studio',
  runtime: 'botstudio',
  agent: 'Bot Studio'
};

export function listBotStudioSources(options = {}) {
  const filterSet = resolveFilterSet(options);
  if (!matchesSourceSpec(BOT_STUDIO_SPEC, filterSet)) return [];
  const homeDir = options.homeDir || os.homedir();
  const dir = resolveOpenbotDir(options);
  const exists = safePathExists(dir);
  return [
    {
      id: BOT_STUDIO_SPEC.id,
      name: BOT_STUDIO_SPEC.agent,
      software: BOT_STUDIO_SPEC.software,
      runtime: BOT_STUDIO_SPEC.runtime,
      agent: BOT_STUDIO_SPEC.agent,
      status: exists ? 'available' : 'missing',
      exists,
      symlink: isSymlinkPath(dir),
      path: sanitizeSourcePath(dir, homeDir)
    }
  ];
}

export async function collectBotStudioInputs(options = {}) {
  const filterSet = resolveFilterSet(options);
  const homeDir = options.homeDir || os.homedir();
  const dir = resolveOpenbotDir(options);
  const sourceMeta = {
    id: BOT_STUDIO_SPEC.id,
    software: BOT_STUDIO_SPEC.software,
    runtime: BOT_STUDIO_SPEC.runtime,
    agent: BOT_STUDIO_SPEC.agent,
    path: sanitizeSourcePath(dir, homeDir),
    status: 'missing',
    sessionsScanned: 0,
    humanInputs: 0,
    delegatedInputs: 0,
    noiseDropped: 0,
    warnings: []
  };

  if (!matchesSourceSpec(BOT_STUDIO_SPEC, filterSet)) {
    return { source: null, records: [], delegated: [], sessionMetrics: [], secretsRedacted: 0 };
  }

  const records = [];
  const delegated = [];
  const sessionMetricsMap = new Map();
  let secretsRedacted = 0;

  if (!safePathExists(dir)) {
    return { source: sourceMeta, records, delegated, sessionMetrics: [], secretsRedacted };
  }

  const realDir = safeRealpath(dir);
  sourceMeta.status = 'available';
  const botNameById = new Map();
  const botMetaById = new Map();
  const seenMsgKeys = new Set();

  function upsertMetric(sessionId, patch) {
    const prev = sessionMetricsMap.get(sessionId);
    const prevHasTok = prev?.totalTokens !== null && prev?.totalTokens !== undefined && prev.totalTokens > 0;
    const patchHasTok = patch.totalTokens !== null && patch.totalTokens !== undefined && patch.totalTokens > 0;
    const totalTokens = prevHasTok || patchHasTok
      ? (prev?.totalTokens || 0) + (patch.totalTokens || 0)
      : null;
    const hasSplit = (prevHasTok || patchHasTok)
      ? (prevHasTok ? Boolean(prev.hasSplit) : true) && (patchHasTok ? Boolean(patch.hasSplit) : true)
      : false;
    const sumOpt = (a, b) => (a != null || b != null ? (a || 0) + (b || 0) : null);
    const inputTokens = hasSplit ? sumOpt(prev?.inputTokens, patch.inputTokens) : null;
    const cacheReadTokens = hasSplit ? sumOpt(prev?.cacheReadTokens, patch.cacheReadTokens) : null;
    const cacheWriteTokens = hasSplit ? sumOpt(prev?.cacheWriteTokens, patch.cacheWriteTokens) : null;
    const outputTokens = hasSplit ? sumOpt(prev?.outputTokens, patch.outputTokens) : null;

    sessionMetricsMap.set(
      sessionId,
      buildSessionMetric({
        sessionId,
        software: 'Bot Studio',
        agent: patch.agentLabel ?? prev?.agent ?? 'Bot Studio',
        runtime: 'botstudio',
        title: patch.sessionTitle ?? prev?.title,
        cwd: patch.cwd,
        homeDir,
        project: patch.project ?? prev?.project,
        model: patch.model ?? prev?.model,
        modelProvider: patch.modelProvider ?? prev?.modelProvider,
        totalTokens,
        inputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        outputTokens,
        hasSplit,
        humanInputs: (prev?.humanInputs || 0) + (patch.humanDelta || 0),
        delegatedInputs: (prev?.delegatedInputs || 0) + (patch.delegatedDelta || 0),
        lastTimestamp:
          [prev?.lastTimestamp, patch.lastTimestamp]
            .filter(Boolean)
            .sort()
            .pop() || null
      })
    );
  }

  function recordMessage({
    rawText,
    meta,
    timestamp,
    agentLabel,
    sessionId,
    sessionTitle,
    cwd,
    model = null,
    modelProvider = null,
    messageKey,
    index
  }) {
    if (messageKey && seenMsgKeys.has(messageKey)) return;
    if (messageKey) seenMsgKeys.add(messageKey);

    const classified = classifyMessage(rawText, meta);
    if (classified.classification === 'system_noise') {
      sourceMeta.noiseDropped += 1;
      return;
    }
    const rec = makeInputRecord({
      classified,
      timestamp,
      software: 'Bot Studio',
      agent: agentLabel,
      runtime: 'botstudio',
      sessionId,
      sessionTitle,
      cwd,
      homeDir,
      messageKey: messageKey || `bs_${index}`,
      index
    });
    secretsRedacted += rec.redactions;
    const isDelegated = classified.classification === 'delegated';
    if (isDelegated) {
      sourceMeta.delegatedInputs += 1;
      delegated.push(rec);
    } else {
      sourceMeta.humanInputs += 1;
      records.push(rec);
    }
    upsertMetric(rec.sessionId, {
      agentLabel,
      sessionTitle: rec.sessionTitle,
      project: rec.project,
      model,
      modelProvider,
      humanDelta: isDelegated ? 0 : 1,
      delegatedDelta: isDelegated ? 1 : 0,
      lastTimestamp: rec.timestamp
    });
  }

  // 1. bots.json
  const botsFile = path.join(realDir, 'bots.json');
  if (fs.existsSync(botsFile)) {
    try {
      const doc = JSON.parse(fs.readFileSync(botsFile, 'utf8'));
      const bots = Array.isArray(doc?.bots) ? doc.bots : [];
      for (const bot of bots) {
        if (!bot || typeof bot !== 'object') continue;
        const botName = bot.name || bot.id || 'Bot';
        if (bot.id) {
          botNameById.set(bot.id, botName);
          botMetaById.set(bot.id, {
            model: typeof bot.model === 'string' ? bot.model : null,
            provider: typeof bot.providerId === 'string' ? bot.providerId : null
          });
        }
        const msgs = Array.isArray(bot.messages) ? bot.messages : [];
        if (msgs.length > 0) sourceMeta.sessionsScanned += 1;
        const agentLabel = `Bot Studio · ${botName}`;
        const sessionId = `bot_${bot.id || botName}`;
        const sessionTitle = `${botName} · 对话`;
        const botModel = typeof bot.model === 'string' ? bot.model : null;
        const botProvider = typeof bot.providerId === 'string' ? bot.providerId : null;

        if (msgs.length > 0) {
          upsertMetric(sessionId, {
            agentLabel,
            sessionTitle,
            cwd: bot.cwd || null,
            model: botModel,
            modelProvider: botProvider,
            lastTimestamp: normalizeTimestamp(bot.createdAt)
          });
        }

        for (let i = 0; i < msgs.length; i++) {
          const m = msgs[i];
          if (!m || !['user', 'owner'].includes(m.role)) continue;
          const rawText = typeof m.text === 'string' ? m.text : extractContentText(m.content);
          const ts = normalizeTimestamp(m.ts || m.timestamp || m.createdAt || bot.createdAt);
          recordMessage({
            rawText,
            meta: {
              runtime: 'botstudio',
              origin: m.role === 'agent' ? 'agent' : 'user',
              delegationReason: m.delegated ? 'delegated_prompt_marker' : null
            },
            timestamp: ts,
            agentLabel,
            sessionId,
            sessionTitle,
            cwd: m.cwd || bot.cwd || null,
            model: botModel,
            modelProvider: botProvider,
            messageKey: m.id ? `botmsg:${bot.id}:${m.id}` : `botmsg:${bot.id}:${i}`,
            index: i
          });
        }
      }
    } catch (err) {
      sourceMeta.warnings.push(`bots.json: ${err?.message || err}`);
    }
  }

  // 2. unified-workspace/workspace.db
  const wsDbPath = path.join(realDir, 'unified-workspace', 'workspace.db');
  const threadMetaMap = new Map();
  if (safePathExists(wsDbPath)) {
    try {
      withReadOnlySqlite(wsDbPath, (db) => {
        const entities = db.prepare("SELECT space_id, type, id, body FROM entities WHERE type IN ('BotInstanceRef', 'Thread', 'WorkTask', 'RootBinding')").all();
        const spaceCwd = new Map();
        const botRefToBotId = new Map();

        for (const row of entities) {
          let body;
          try { body = JSON.parse(row.body); } catch { continue; }
          if (body?.deletedAt) continue;

          if (row.type === 'RootBinding' && typeof body?.canonicalPath === 'string') {
            if (!spaceCwd.has(row.space_id)) spaceCwd.set(row.space_id, body.canonicalPath);
          } else if (row.type === 'BotInstanceRef') {
            if (body?.botId && body?.name) {
              botNameById.set(body.botId, body.name);
              botRefToBotId.set(row.id, body.botId);
            }
          }
        }

        for (const row of entities) {
          let body;
          try { body = JSON.parse(row.body); } catch { continue; }
          if (body?.deletedAt) continue;

          if (row.type === 'Thread') {
            const botId = body?.botRef?.id ? botRefToBotId.get(body.botRef.id) : null;
            const botName = (botId && botNameById.get(botId)) || null;
            const botMeta = botId ? botMetaById.get(botId) : null;
            threadMetaMap.set(row.id, {
              title: body.title || null,
              botName,
              model: botMeta?.model || null,
              modelProvider: botMeta?.provider || null,
              cwd: spaceCwd.get(row.space_id) || null,
              updatedAt: body.updatedAt || body.createdAt || null
            });
          } else if (row.type === 'WorkTask' && typeof body?.goal === 'string' && body.goal.trim()) {
            sourceMeta.sessionsScanned += 1;
            const isDelegated = Boolean(body.delegatorBotId || body.missionId || /派发|监督|验收/.test(body.goal));
            recordMessage({
              rawText: body.goal,
              meta: {
                runtime: 'botstudio',
                delegated: isDelegated,
                delegationReason: isDelegated ? 'delegated_prompt_marker' : null
              },
              timestamp: normalizeTimestamp(body.createdAt || body.updatedAt),
              agentLabel: 'Bot Studio · WorkTask',
              sessionId: row.id,
              sessionTitle: body.goal.slice(0, 80),
              cwd: spaceCwd.get(row.space_id) || null,
              messageKey: `worktask:${row.id}`,
              index: 0
            });
          }
        }
      });
    } catch (err) {
      sourceMeta.warnings.push(`workspace.db: ${err?.message || err}`);
    }
  }

  // 3. unified-workspace/transcripts/transcripts.json
  const trFile = path.join(realDir, 'unified-workspace', 'transcripts', 'transcripts.json');
  if (fs.existsSync(trFile)) {
    try {
      const trDoc = JSON.parse(fs.readFileSync(trFile, 'utf8'));
      const threads = trDoc?.threads && typeof trDoc.threads === 'object' ? trDoc.threads : {};
      for (const [k, thread] of Object.entries(threads)) {
        const msgs = Array.isArray(thread?.messages) ? thread.messages : [];
        if (msgs.length === 0) continue;
        sourceMeta.sessionsScanned += 1;
        const tid = thread.threadId || k;
        const meta = threadMetaMap.get(tid) || {};
        const botLabel = meta.botName ? `Bot Studio · ${meta.botName}` : 'Bot Studio';
        for (let i = 0; i < msgs.length; i++) {
          const m = msgs[i];
          if (!m || !['user', 'owner'].includes(m.role)) continue;
          const rawText = typeof m.text === 'string' ? m.text : extractContentText(m.content);
          recordMessage({
            rawText,
            meta: { runtime: 'botstudio' },
            timestamp: normalizeTimestamp(m.ts || m.timestamp || m.createdAt || meta.updatedAt),
            agentLabel: botLabel,
            sessionId: tid,
            sessionTitle: meta.title || 'Bot Studio Transcript',
            cwd: meta.cwd || null,
            model: meta.model || null,
            modelProvider: meta.modelProvider || null,
            messageKey: m.id ? `tr:${tid}:${m.id}` : `tr:${tid}:${i}`,
            index: i
          });
        }
      }
    } catch (err) {
      sourceMeta.warnings.push(`transcripts.json: ${err?.message || err}`);
    }
  }

  // 4. tasks.json
  const tasksFile = path.join(realDir, 'tasks.json');
  if (fs.existsSync(tasksFile)) {
    try {
      const tDoc = JSON.parse(fs.readFileSync(tasksFile, 'utf8'));
      const tasks = Array.isArray(tDoc?.payload?.tasks)
        ? tDoc.payload.tasks
        : Array.isArray(tDoc?.tasks) ? tDoc.tasks : [];
      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        if (!t || typeof t !== 'object') continue;
        const rawText = t.prompt || t.instruction || '';
        if (!String(rawText).trim()) continue;
        sourceMeta.sessionsScanned += 1;
        const targetBot = t.botName || (t.botId && botNameById.get(t.botId)) || 'Dispatch';
        const isDelegated = Boolean(
          t.delegatorBotId ||
          t.supervisionMissionId ||
          t.parentRunId ||
          t.parentTaskId ||
          (t.dispatchSource && t.dispatchSource !== 'user')
        );
        recordMessage({
          rawText,
          meta: {
            runtime: 'botstudio',
            delegated: isDelegated,
            delegationReason: isDelegated ? 'delegated_prompt_marker' : null
          },
          timestamp: normalizeTimestamp(t.createdAt || t.startedAt || t.endedAt),
          agentLabel: `Bot Studio · ${targetBot}`,
          sessionId: t.id || `task_${i}`,
          sessionTitle: t.title || String(rawText).slice(0, 80),
          cwd: t.cwd || null,
          model: typeof t.model === 'string' ? t.model : null,
          modelProvider: null,
          messageKey: `task:${t.id || i}`,
          index: i
        });
      }
    } catch (err) {
      sourceMeta.warnings.push(`tasks.json: ${err?.message || err}`);
    }
  }

  // 5. openbot.db
  const obDbPath = path.join(realDir, 'openbot.db');
  if (safePathExists(obDbPath)) {
    try {
      withReadOnlySqlite(obDbPath, (db) => {
        const tables = new Set(
          db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name)
        );
        if (tables.has('projection_threads') && tables.has('projection_thread_messages')) {
          const threads = new Map(
            db.prepare('SELECT thread_id, agent_id, title, created_at, updated_at FROM projection_threads')
              .all()
              .map(r => [r.thread_id, r])
          );
          const agentThreads = tables.has('projection_agent_threads')
            ? new Map(
                db.prepare('SELECT thread_id, origin FROM projection_agent_threads')
                  .all()
                  .map(r => [r.thread_id, r])
              )
            : new Map();
          sourceMeta.sessionsScanned += threads.size;

          const msgCols = new Set(
            db.prepare('PRAGMA table_info(projection_thread_messages)').all().map(c => c.name)
          );
          const textCol = msgCols.has('text') ? 'text' : msgCols.has('content') ? 'content' : null;
          if (textCol) {
            const rows = db.prepare(
              `SELECT thread_id, message_id, author, ${textCol} AS body, created_at FROM projection_thread_messages WHERE author IN ('user', 'owner')`
            ).all();
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              const th = threads.get(r.thread_id) || {};
              const ag = agentThreads.get(r.thread_id);
              const botName = (th.agent_id && botNameById.get(th.agent_id)) || th.agent_id || 'OpenBot';
              const botMeta = th.agent_id ? botMetaById.get(th.agent_id) : null;
              recordMessage({
                rawText: r.body || '',
                meta: {
                  runtime: 'botstudio',
                  origin: ag?.origin || 'user'
                },
                timestamp: normalizeTimestamp(r.created_at || th.updated_at || th.created_at),
                agentLabel: `Bot Studio · ${botName}`,
                sessionId: r.thread_id,
                sessionTitle: th.title || 'Bot Studio Thread',
                cwd: null,
                model: botMeta?.model || null,
                modelProvider: botMeta?.provider || null,
                messageKey: `obmsg:${r.thread_id}:${r.message_id}`,
                index: i
              });
            }
          }
        }

        if (tables.has('projection_mailbox_messages')) {
          const mailbox = db.prepare(
            'SELECT message_id, sender_kind, sender_agent_id, text, created_at FROM projection_mailbox_messages'
          ).all();
          for (let i = 0; i < mailbox.length; i++) {
            const r = mailbox[i];
            if (!r.text) continue;
            const isAgentSender = r.sender_kind && r.sender_kind !== 'user' && r.sender_kind !== 'owner';
            recordMessage({
              rawText: r.text,
              meta: {
                runtime: 'botstudio',
                delegated: isAgentSender,
                delegationReason: isAgentSender ? 'delegated_prompt_marker' : null
              },
              timestamp: normalizeTimestamp(r.created_at),
              agentLabel: `Bot Studio · ${r.sender_agent_id || 'Mailbox'}`,
              sessionId: `mailbox_${r.message_id}`,
              sessionTitle: 'Bot Studio Mailbox',
              cwd: null,
              messageKey: `obmail:${r.message_id}`,
              index: i
            });
          }
        }

        if (tables.has('agent_usage_records')) {
          const usageCols = new Set(
            db.prepare('PRAGMA table_info(agent_usage_records)').all().map(c => c.name)
          );
          if (usageCols.has('session_id') && usageCols.has('tokens_json')) {
            const usageRows = db.prepare(
              'SELECT agent_id, session_id, provider, model, occurred_at, tokens_json FROM agent_usage_records'
            ).all();
            for (const row of usageRows) {
              let parsedTok;
              try { parsedTok = JSON.parse(row.tokens_json); } catch { continue; }
              const tok = extractUsageTokens(parsedTok);
              const botName = (row.agent_id && botNameById.get(row.agent_id)) || row.agent_id || 'OpenBot';
              const sid = row.session_id || (row.agent_id ? `bot_${row.agent_id}` : null);
              if (!sid) continue;
              upsertMetric(sid, {
                agentLabel: `Bot Studio · ${botName}`,
                model: typeof row.model === 'string' ? row.model : null,
                modelProvider: typeof row.provider === 'string' ? row.provider : null,
                totalTokens: tok.totalTokens,
                inputTokens: tok.inputTokens,
                cacheReadTokens: tok.cacheReadTokens,
                cacheWriteTokens: tok.cacheWriteTokens,
                outputTokens: tok.outputTokens,
                hasSplit: tok.hasSplit,
                lastTimestamp: normalizeTimestamp(row.occurred_at)
              });
            }
          }
        }
      });
    } catch (err) {
      sourceMeta.warnings.push(`openbot.db: ${err?.message || err}`);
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
