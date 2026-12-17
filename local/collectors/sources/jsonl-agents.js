import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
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

/**
 * Recursively finds files matching `predicate(fullPath, entryName)` up to `maxDepth`.
 * Safely follows a top-level symlinked `rootDir` (e.g. `~/.codex/sessions -> external drive`),
 * while skipping symlinks inside subdirectories to prevent symlink loops or directory escapes.
 */
export function walkMatchingFiles(rootDir, predicate, maxDepth = 6) {
  const results = [];
  if (!rootDir || !safePathExists(rootDir)) return results;

  let resolvedRoot;
  try {
    resolvedRoot = fs.realpathSync(rootDir);
  } catch {
    return results;
  }

  const visitedDirs = new Set([resolvedRoot]);

  function visit(dir, depth) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.DS_Store') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth > 0) {
          const realSub = safeRealpath(fullPath);
          if (visitedDirs.has(realSub)) continue;
          visitedDirs.add(realSub);
          visit(fullPath, depth - 1);
        }
      } else if (entry.isFile()) {
        if (predicate(fullPath, entry.name)) results.push(fullPath);
      }
    }
  }

  visit(resolvedRoot, maxDepth);
  return results;
}

/**
 * Streams a JSONL file line-by-line with an optional fast substring pre-filter
 * before `JSON.parse`, keeping memory bounded even on multi-hundred-MB files.
 */
export async function streamJsonlLines(filePath, prefilter, onRecord) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8', highWaterMark: 256 * 1024 });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNo = 0;
  try {
    for await (const line of rl) {
      const idx = lineNo++;
      if (!line || !line.trim()) continue;
      if (prefilter && !prefilter(line)) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      if (parsed && typeof parsed === 'object') {
        await onRecord(parsed, idx);
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

function createSourceStats(spec, homeDir) {
  return {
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
}

function createTokenAccumulator() {
  return {
    model: null,
    modelProvider: null,
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    splitTokens: 0,
    hasTokens: false,
    hasSplit: false,
    byMessageId: new Map()
  };
}

function addUsageToAcc(acc, model, provider, usage, dedupKey = null, opts = {}) {
  if (typeof model === 'string') {
    const clean = model.trim();
    if (clean && clean !== '<synthetic>' && clean !== 'agent-loop') {
      acc.model = clean;
    }
  }
  if (typeof provider === 'string' && provider.trim()) {
    acc.modelProvider = provider.trim();
  }
  const tok = extractUsageTokens(usage, opts);
  if (tok.totalTokens === null || tok.totalTokens <= 0) return;

  if (dedupKey) {
    const prev = acc.byMessageId.get(dedupKey);
    if (prev) {
      const shouldReplace =
        tok.totalTokens > prev.totalTokens ||
        (tok.totalTokens === prev.totalTokens && tok.hasSplit && !prev.hasSplit);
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
    acc.byMessageId.set(dedupKey, tok);
  }

  acc.hasTokens = true;
  acc.totalTokens += tok.totalTokens;
  if (tok.hasSplit) {
    acc.hasSplit = true;
    acc.splitTokens += tok.totalTokens;
    acc.inputTokens += tok.inputTokens || 0;
    acc.cacheReadTokens += tok.cacheReadTokens || 0;
    acc.cacheWriteTokens += tok.cacheWriteTokens || 0;
    acc.outputTokens += tok.outputTokens || 0;
  }
}

function accToMetricFields(acc) {
  if (!acc.hasTokens || acc.totalTokens <= 0) {
    return {
      totalTokens: null,
      inputTokens: null,
      cacheReadTokens: null,
      cacheWriteTokens: null,
      outputTokens: null,
      hasSplit: false
    };
  }
  const fullSplit = Boolean(acc.hasSplit && acc.splitTokens > 0 && acc.splitTokens === acc.totalTokens);
  return {
    totalTokens: acc.totalTokens,
    inputTokens: fullSplit ? acc.inputTokens : null,
    cacheReadTokens: fullSplit ? acc.cacheReadTokens : null,
    cacheWriteTokens: fullSplit ? acc.cacheWriteTokens : null,
    outputTokens: fullSplit ? acc.outputTokens : null,
    hasSplit: fullSplit
  };
}

function pushClassified(bucket, spec, {
  rawText,
  meta,
  timestamp,
  sessionId,
  sessionTitle,
  cwd,
  homeDir,
  agent,
  messageKey,
  index
}) {
  const classified = classifyMessage(rawText, meta);
  if (classified.classification === 'system_noise') {
    bucket.source.noiseDropped += 1;
    return null;
  }
  const rec = makeInputRecord({
    classified,
    timestamp,
    software: spec.software,
    agent: agent || spec.agent,
    runtime: spec.runtime,
    sessionId,
    sessionTitle,
    cwd,
    homeDir,
    messageKey,
    index
  });
  bucket.secretsRedacted += rec.redactions;
  if (classified.classification === 'delegated') {
    bucket.source.delegatedInputs += 1;
    bucket.delegated.push(rec);
  } else {
    bucket.source.humanInputs += 1;
    bucket.records.push(rec);
  }
  return rec;
}

async function collectClaudeOrBuddy(spec, homeDir) {
  const bucket = {
    source: createSourceStats(spec, homeDir),
    records: [],
    delegated: [],
    sessionMetrics: [],
    secretsRedacted: 0
  };
  if (!safePathExists(spec.rootPath)) return bucket;

  const realRoot = safeRealpath(spec.rootPath);
  bucket.source.status = 'available';
  const projectsDir = path.join(realRoot, 'projects');
  if (!safePathExists(projectsDir)) return bucket;

  const dbSessions = new Map();
  if (spec.runtime === 'workbuddy') {
    const dbPath = path.join(realRoot, 'workbuddy.db');
    if (safePathExists(dbPath)) {
      try {
        withReadOnlySqlite(dbPath, (db) => {
          const rows = db.prepare(
            'SELECT id, cwd, title, custom_title, created_at, updated_at, deleted_at, model FROM sessions'
          ).all();
          for (const r of rows) dbSessions.set(r.id, r);
        });
      } catch (err) {
        bucket.source.warnings.push(`workbuddy.db: ${err?.message || err}`);
      }
    }
  }

  const files = walkMatchingFiles(projectsDir, (f) => f.endsWith('.jsonl'), 4);
  for (const file of files) {
    let st;
    try { st = fs.statSync(file); } catch { continue; }
    const fallbackSid = path.basename(file, '.jsonl');
    const dbRow = dbSessions.get(fallbackSid);
    if (dbRow?.deleted_at) continue;

    bucket.source.sessionsScanned += 1;
    let sessionId = fallbackSid;
    let cwd = dbRow?.cwd || null;
    let title = dbRow?.custom_title || dbRow?.title || null;
    const isSubagentFile = file.replaceAll('\\', '/').includes('/subagents/');
    const pendingUsers = [];
    const usageAcc = createTokenAccumulator();
    if (typeof dbRow?.model === 'string' && dbRow.model.trim()) {
      usageAcc.model = dbRow.model.trim();
    }

    try {
      await streamJsonlLines(
        file,
        (line) =>
          line.includes('"user"') ||
          line.includes('"custom-title"') ||
          line.includes('"ai-title"') ||
          line.includes('"session-meta"') ||
          (line.length < 131072 &&
            !line.includes('"function_call_output"') &&
            (line.includes('"cwd"') || line.includes('"usage"') || line.includes('"model"'))),
        (r, idx) => {
          if (!cwd && typeof r.cwd === 'string' && path.isAbsolute(r.cwd)) cwd = r.cwd;
          if (r.sessionId && typeof r.sessionId === 'string') sessionId = r.sessionId;
          if (r.type === 'custom-title' && typeof r.customTitle === 'string') title = r.customTitle;
          if (r.type === 'ai-title' && typeof r.aiTitle === 'string' && !title) title = r.aiTitle;

          const lineModel = r.message?.model || r.model || r.providerData?.model || null;
          const lineUsage = r.message?.usage || r.usage || r.providerData?.usage || null;
          if (lineModel || lineUsage) {
            const dedupKey = r.message?.id || r.id || null;
            addUsageToAcc(usageAcc, lineModel, null, lineUsage, dedupKey);
          }

          const isClaudeUser = spec.runtime === 'claude' && r.type === 'user';
          const isBuddyUser =
            spec.runtime !== 'claude' &&
            ((r.type === 'message' && r.role === 'user') || (r.type === 'user' && r.message?.role === 'user'));

          if (isClaudeUser || isBuddyUser) {
            if (r.isMeta === true || r.isCompactSummary === true) {
              bucket.source.noiseDropped += 1;
              return;
            }
            const rawContent = r.message?.content ?? r.content;
            const rawText = extractContentText(rawContent);
            const ts = normalizeTimestamp(r.timestamp, st.mtimeMs);
            pendingUsers.push({
              rawText,
              ts,
              idx,
              id: r.uuid || r.id || `line_${idx}`,
              isSidechain: r.isSidechain === true || isSubagentFile
            });
          }
        }
      );
    } catch (err) {
      bucket.source.warnings.push(`${path.basename(file)}: ${err?.message || err}`);
      continue;
    }

    let sessHuman = 0;
    let sessDelegated = 0;
    let sessLastTs = normalizeTimestamp(dbRow?.updated_at, st.mtimeMs);
    let resolvedTitle = title;

    for (const u of pendingUsers) {
      const rec = pushClassified(bucket, spec, {
        rawText: u.rawText,
        meta: {
          runtime: spec.runtime,
          delegationReason: u.isSidechain ? 'subagent_source' : null
        },
        timestamp: u.ts,
        sessionId,
        sessionTitle: resolvedTitle,
        cwd,
        homeDir,
        messageKey: u.id,
        index: u.idx
      });
      if (!rec) continue;
      if (!resolvedTitle) resolvedTitle = rec.sessionTitle;
      if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
      if (rec.classification === 'delegated') sessDelegated += 1;
      else sessHuman += 1;
    }

    bucket.sessionMetrics.push(
      buildSessionMetric({
        sessionId,
        software: spec.software,
        agent: spec.agent,
        runtime: spec.runtime,
        title: resolvedTitle,
        cwd,
        homeDir,
        model: usageAcc.model,
        modelProvider: usageAcc.modelProvider,
        ...accToMetricFields(usageAcc),
        humanInputs: sessHuman,
        delegatedInputs: sessDelegated,
        lastTimestamp: sessLastTs
      })
    );
  }

  return bucket;
}

async function processKimiWire({ bucket, spec, wireFile, sid, title, cwd, homeDir, fallbackTs }) {
  let st;
  try { st = fs.statSync(wireFile); } catch { return; }
  bucket.source.sessionsScanned += 1;
  const usageAcc = createTokenAccumulator();
  let sessHuman = 0;
  let sessDelegated = 0;
  let sessLastTs = fallbackTs || normalizeTimestamp(null, st.mtimeMs);
  let resolvedTitle = title;

  try {
    await streamJsonlLines(
      wireFile,
      (line) =>
        (line.includes('"agent.message.appended"') && line.includes('"user"')) ||
        line.includes('"usage.record"') ||
        line.includes('"profile.bind"') ||
        line.includes('"llm.request"'),
      (r, idx) => {
        if (r.type === 'profile.bind' && typeof r.modelAlias === 'string') {
          addUsageToAcc(usageAcc, r.modelAlias, null, null);
          return;
        }
        if (r.type === 'llm.request' && typeof r.model === 'string') {
          addUsageToAcc(usageAcc, r.model, null, null);
          return;
        }
        if (r.type === 'usage.record') {
          const u = r.usage && typeof r.usage === 'object' ? r.usage : null;
          const dedupKey = r.id || r.requestId || (u && r.time != null
            ? `kimi:${r.time}:${u.inputOther ?? u.input_tokens ?? 0}:${u.output ?? u.output_tokens ?? 0}:${u.inputCacheRead ?? u.cache_read_input_tokens ?? 0}:${u.inputCacheCreation ?? u.cache_creation_input_tokens ?? 0}`
            : null);
          addUsageToAcc(usageAcc, r.model, null, u, dedupKey);
          return;
        }
        if (r.type !== 'agent.message.appended') return;
        const m = r.message?.message;
        const meta = r.message?.meta || {};
        if (!m || m.role !== 'user') return;
        const rawText = extractContentText(m.content);
        const ts = normalizeTimestamp(r.time || meta.createdAt) || sessLastTs;
        const rec = pushClassified(bucket, spec, {
          rawText,
          meta: {
            runtime: 'kimi',
            source: meta.source && meta.source !== 'input' ? meta.source : null
          },
          timestamp: ts,
          sessionId: sid,
          sessionTitle: resolvedTitle,
          cwd,
          homeDir,
          messageKey: meta.promptId || m.id || `line_${idx}`,
          index: idx
        });
        if (!rec) return;
        if (!resolvedTitle) resolvedTitle = rec.sessionTitle;
        if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
        if (rec.classification === 'delegated') sessDelegated += 1;
        else sessHuman += 1;
      }
    );
  } catch (err) {
    bucket.source.warnings.push(`${path.basename(wireFile)}: ${err?.message || err}`);
    return;
  }

  bucket.sessionMetrics.push(
    buildSessionMetric({
      sessionId: sid,
      software: spec.software,
      agent: spec.agent,
      runtime: spec.runtime,
      title: resolvedTitle,
      cwd,
      homeDir,
      model: usageAcc.model,
      modelProvider: usageAcc.modelProvider,
      ...accToMetricFields(usageAcc),
      humanInputs: sessHuman,
      delegatedInputs: sessDelegated,
      lastTimestamp: sessLastTs
    })
  );
}

async function collectKimi(spec, homeDir) {
  const bucket = {
    source: createSourceStats(spec, homeDir),
    records: [],
    delegated: [],
    sessionMetrics: [],
    secretsRedacted: 0
  };
  if (!safePathExists(spec.rootPath)) return bucket;

  const realRoot = safeRealpath(spec.rootPath);
  bucket.source.status = 'available';

  const sessionsDir = path.join(realRoot, 'sessions');
  if (!safePathExists(sessionsDir)) return bucket;

  const stateFiles = walkMatchingFiles(sessionsDir, (_f, name) => name === 'state.json', 3);
  const seenWires = new Set();

  for (const stateFile of stateFiles) {
    let state;
    try {
      state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    } catch {
      continue;
    }
    const sessionDir = path.dirname(stateFile);
    const sid = state?.id || path.basename(sessionDir);
    const wireFile = path.join(sessionDir, 'agents', 'main', 'wire.jsonl');
    if (!fs.existsSync(wireFile)) continue;
    seenWires.add(wireFile);
    await processKimiWire({
      bucket,
      spec,
      wireFile,
      sid,
      title: state?.custom?.title || null,
      cwd: state?.cwd || null,
      homeDir,
      fallbackTs: normalizeTimestamp(state?.updatedAt || state?.createdAt)
    });
  }

  const allWires = walkMatchingFiles(sessionsDir, (_f, name) => name === 'wire.jsonl', 5);
  for (const wireFile of allWires) {
    if (seenWires.has(wireFile)) continue;
    const sid = path.basename(path.dirname(path.dirname(path.dirname(wireFile))));
    await processKimiWire({
      bucket,
      spec,
      wireFile,
      sid,
      title: null,
      cwd: null,
      homeDir,
      fallbackTs: null
    });
  }

  return bucket;
}

async function collectGemini(spec, homeDir) {
  const bucket = {
    source: createSourceStats(spec, homeDir),
    records: [],
    delegated: [],
    sessionMetrics: [],
    secretsRedacted: 0
  };
  if (!safePathExists(spec.rootPath)) return bucket;

  const realRoot = safeRealpath(spec.rootPath);
  bucket.source.status = 'available';

  const slugToRoot = new Map();
  const projectsJson = path.join(realRoot, 'projects.json');
  if (fs.existsSync(projectsJson)) {
    try {
      const pj = JSON.parse(fs.readFileSync(projectsJson, 'utf8'));
      if (pj && typeof pj.projects === 'object') {
        for (const [rootPath, slug] of Object.entries(pj.projects)) {
          if (typeof slug === 'string' && path.isAbsolute(rootPath)) slugToRoot.set(slug, rootPath);
        }
      }
    } catch {}
  }

  const tmpDir = path.join(realRoot, 'tmp');
  if (!safePathExists(tmpDir)) return bucket;

  const files = walkMatchingFiles(
    tmpDir,
    (f) => /\/chats\/session-[^/]+\.jsonl?$/.test(f.replaceAll('\\', '/')),
    4
  );
  for (const file of files) {
    let st;
    try { st = fs.statSync(file); } catch { continue; }
    const slugDir = path.dirname(path.dirname(file));
    const slug = path.basename(slugDir);
    let cwd = slugToRoot.get(slug) || null;
    const projectRootFile = path.join(slugDir, '.project_root');
    if (!cwd && fs.existsSync(projectRootFile)) {
      try {
        const val = fs.readFileSync(projectRootFile, 'utf8').trim();
        if (path.isAbsolute(val)) cwd = val;
      } catch {}
    }

    bucket.source.sessionsScanned += 1;
    const usageAcc = createTokenAccumulator();

    if (file.endsWith('.json')) {
      let doc;
      try {
        doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (err) {
        bucket.source.warnings.push(`${path.basename(file)}: ${err?.message || err}`);
        continue;
      }
      const sid = doc?.sessionId || path.basename(file, '.json');
      let title = doc?.title || null;
      let sessLastTs = normalizeTimestamp(doc?.lastUpdated || doc?.startTime, st.mtimeMs);
      let sessHuman = 0;
      let sessDelegated = 0;
      const msgs = Array.isArray(doc?.messages) ? doc.messages : [];
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i];
        if (!m) continue;
        if (m.model || m.tokens || m.usage) {
          addUsageToAcc(usageAcc, m.model, null, m.tokens || m.usage, m.id || null);
        }
        if (m.type !== 'user') continue;
        const rec = pushClassified(bucket, spec, {
          rawText: extractContentText(m.content),
          meta: { runtime: 'gemini' },
          timestamp: normalizeTimestamp(m.timestamp || m.time) || sessLastTs,
          sessionId: sid,
          sessionTitle: title,
          cwd,
          homeDir,
          messageKey: m.id || `msg_${i}`,
          index: i
        });
        if (!rec) continue;
        if (!title) title = rec.sessionTitle;
        if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
        if (rec.classification === 'delegated') sessDelegated += 1;
        else sessHuman += 1;
      }
      bucket.sessionMetrics.push(
        buildSessionMetric({
          sessionId: sid,
          software: spec.software,
          agent: spec.agent,
          runtime: spec.runtime,
          title,
          cwd,
          homeDir,
          model: usageAcc.model,
          modelProvider: usageAcc.modelProvider,
          ...accToMetricFields(usageAcc),
          humanInputs: sessHuman,
          delegatedInputs: sessDelegated,
          lastTimestamp: sessLastTs
        })
      );
    } else {
      let sid = path.basename(file, '.jsonl');
      let fallbackTs = normalizeTimestamp(null, st.mtimeMs);
      const pending = [];
      try {
        await streamJsonlLines(
          file,
          (line) =>
            line.includes('"user"') ||
            line.includes('"sessionId"') ||
            line.includes('"$set"') ||
            line.includes('"model"') ||
            line.includes('"tokens"'),
          (r, idx) => {
            if (r.sessionId && typeof r.sessionId === 'string') sid = r.sessionId;
            if (r.startTime || r.lastUpdated) {
              fallbackTs = normalizeTimestamp(r.lastUpdated || r.startTime) || fallbackTs;
            }
            if (r.$set?.lastUpdated) {
              fallbackTs = normalizeTimestamp(r.$set.lastUpdated) || fallbackTs;
            }
            if (r.model || r.tokens || r.usage) {
              addUsageToAcc(usageAcc, r.model, null, r.tokens || r.usage, r.id || null);
            }
            if (r.type === 'user') {
              pending.push({
                rawText: extractContentText(r.content),
                ts: normalizeTimestamp(r.timestamp || r.time),
                id: r.id || `line_${idx}`,
                idx
              });
            }
          }
        );
      } catch (err) {
        bucket.source.warnings.push(`${path.basename(file)}: ${err?.message || err}`);
        continue;
      }
      let sessHuman = 0;
      let sessDelegated = 0;
      let sessLastTs = fallbackTs;
      let resolvedTitle = null;
      for (const u of pending) {
        const rec = pushClassified(bucket, spec, {
          rawText: u.rawText,
          meta: { runtime: 'gemini' },
          timestamp: u.ts || fallbackTs,
          sessionId: sid,
          sessionTitle: resolvedTitle,
          cwd,
          homeDir,
          messageKey: u.id,
          index: u.idx
        });
        if (!rec) continue;
        if (!resolvedTitle) resolvedTitle = rec.sessionTitle;
        if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
        if (rec.classification === 'delegated') sessDelegated += 1;
        else sessHuman += 1;
      }
      bucket.sessionMetrics.push(
        buildSessionMetric({
          sessionId: sid,
          software: spec.software,
          agent: spec.agent,
          runtime: spec.runtime,
          title: resolvedTitle,
          cwd,
          homeDir,
          model: usageAcc.model,
          modelProvider: usageAcc.modelProvider,
          ...accToMetricFields(usageAcc),
          humanInputs: sessHuman,
          delegatedInputs: sessDelegated,
          lastTimestamp: sessLastTs
        })
      );
    }
  }

  return bucket;
}

async function collectPi(spec, homeDir) {
  const bucket = {
    source: createSourceStats(spec, homeDir),
    records: [],
    delegated: [],
    sessionMetrics: [],
    secretsRedacted: 0
  };
  if (!safePathExists(spec.rootPath)) return bucket;

  const realRoot = safeRealpath(spec.rootPath);
  bucket.source.status = 'available';

  const sessionsDir = path.join(realRoot, 'sessions');
  if (!safePathExists(sessionsDir)) return bucket;

  const files = walkMatchingFiles(sessionsDir, (f) => f.endsWith('.jsonl'), 4);
  for (const file of files) {
    let st;
    try { st = fs.statSync(file); } catch { continue; }
    bucket.source.sessionsScanned += 1;

    let sid = path.basename(file, '.jsonl');
    let cwd = null;
    let fallbackTs = normalizeTimestamp(null, st.mtimeMs);
    const items = [];
    const tree = new Map();
    const usageAcc = createTokenAccumulator();
    let tip = null;

    try {
      await streamJsonlLines(file, null, (r, idx) => {
        if (r.type === 'session') {
          if (r.id) sid = r.id;
          if (r.cwd) cwd = r.cwd;
          if (r.timestamp) fallbackTs = normalizeTimestamp(r.timestamp) || fallbackTs;
          return;
        }
        if (r.type === 'model_change') {
          addUsageToAcc(usageAcc, r.modelId, r.provider, null);
        }
        if (typeof r.id === 'string') {
          tree.set(r.id, r);
          tip = r.id;
        }
        if (r.type === 'message') {
          if (r.message?.role === 'assistant') {
            addUsageToAcc(usageAcc, r.message.model, r.message.provider, r.message.usage, r.id || null);
          } else if (r.message?.role === 'user') {
            items.push({ r, idx });
          }
        }
      });
    } catch (err) {
      bucket.source.warnings.push(`${path.basename(file)}: ${err?.message || err}`);
      continue;
    }

    let activeBranch = null;
    if (tip && tree.size > 0) {
      activeBranch = new Set();
      let cur = tip;
      let guard = 0;
      while (cur && guard++ < 50000) {
        if (activeBranch.has(cur)) break;
        activeBranch.add(cur);
        cur = tree.get(cur)?.parentId;
      }
    }

    let sessHuman = 0;
    let sessDelegated = 0;
    let sessLastTs = fallbackTs;
    let resolvedTitle = null;

    for (const { r, idx } of items) {
      if (activeBranch && typeof r.id === 'string' && !activeBranch.has(r.id)) continue;
      const rawText = extractContentText(r.message?.content);
      const ts = normalizeTimestamp(r.timestamp) || fallbackTs;
      const rec = pushClassified(bucket, spec, {
        rawText,
        meta: { runtime: 'pi' },
        timestamp: ts,
        sessionId: sid,
        sessionTitle: resolvedTitle,
        cwd,
        homeDir,
        messageKey: r.id || `line_${idx}`,
        index: idx
      });
      if (!rec) continue;
      if (!resolvedTitle) resolvedTitle = rec.sessionTitle;
      if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
      if (rec.classification === 'delegated') sessDelegated += 1;
      else sessHuman += 1;
    }

    bucket.sessionMetrics.push(
      buildSessionMetric({
        sessionId: sid,
        software: spec.software,
        agent: spec.agent,
        runtime: spec.runtime,
        title: resolvedTitle,
        cwd,
        homeDir,
        model: usageAcc.model,
        modelProvider: usageAcc.modelProvider,
        ...accToMetricFields(usageAcc),
        humanInputs: sessHuman,
        delegatedInputs: sessDelegated,
        lastTimestamp: sessLastTs
      })
    );
  }

  return bucket;
}

async function collectGrok(spec, homeDir) {
  const bucket = {
    source: createSourceStats(spec, homeDir),
    records: [],
    delegated: [],
    sessionMetrics: [],
    secretsRedacted: 0
  };
  if (!safePathExists(spec.rootPath)) return bucket;

  const realRoot = safeRealpath(spec.rootPath);
  bucket.source.status = 'available';

  const sessionsDir = path.join(realRoot, 'sessions');
  if (!safePathExists(sessionsDir)) return bucket;

  const summaryFiles = walkMatchingFiles(sessionsDir, (_f, name) => name === 'summary.json', 4);
  for (const summaryFile of summaryFiles) {
    let summary;
    try {
      summary = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
    } catch {
      continue;
    }
    const sessionDir = path.dirname(summaryFile);
    const sid = summary?.info?.id || path.basename(sessionDir);
    const cwd = summary?.info?.cwd || null;
    const title = summary?.generated_title || summary?.session_summary || null;
    const chatFile = path.join(sessionDir, 'chat_history.jsonl');
    if (!fs.existsSync(chatFile)) continue;

    bucket.source.sessionsScanned += 1;
    let st;
    try { st = fs.statSync(chatFile); } catch { continue; }
    const fallbackTs = normalizeTimestamp(summary?.updated_at || summary?.last_active_at || summary?.created_at, st.mtimeMs);
    const usageAcc = createTokenAccumulator();
    addUsageToAcc(usageAcc, summary?.current_model_id || summary?.model_id || summary?.model, null, null);

    let sessHuman = 0;
    let sessDelegated = 0;
    let sessLastTs = fallbackTs;
    let resolvedTitle = title;

    try {
      await streamJsonlLines(
        chatFile,
        (line) => line.includes('"user"') || line.includes('"model') || line.includes('"usage"'),
        (r, idx) => {
          if (r.model_id || r.model || r.usage) {
            addUsageToAcc(usageAcc, r.model_id || r.model, null, r.usage, r.id || r.uuid || null);
          }
          if (r.type !== 'user') return;
          const rawText = extractContentText(r.content);
          const ts = normalizeTimestamp(r.timestamp || r.time || r.created_at) || fallbackTs;
          const rec = pushClassified(bucket, spec, {
            rawText,
            meta: {
              runtime: 'grok',
              isMeta: r.isMeta === true,
              synthetic: r.synthetic === true,
              syntheticReason: r.synthetic_reason || null
            },
            timestamp: ts,
            sessionId: sid,
            sessionTitle: resolvedTitle,
            cwd,
            homeDir,
            messageKey: r.id || r.uuid || `line_${idx}`,
            index: idx
          });
          if (!rec) return;
          if (!resolvedTitle) resolvedTitle = rec.sessionTitle;
          if (rec.timestamp && (!sessLastTs || rec.timestamp > sessLastTs)) sessLastTs = rec.timestamp;
          if (rec.classification === 'delegated') sessDelegated += 1;
          else sessHuman += 1;
        }
      );
    } catch (err) {
      bucket.source.warnings.push(`${path.basename(chatFile)}: ${err?.message || err}`);
    }

    bucket.sessionMetrics.push(
      buildSessionMetric({
        sessionId: sid,
        software: spec.software,
        agent: spec.agent,
        runtime: spec.runtime,
        title: resolvedTitle,
        cwd,
        homeDir,
        model: usageAcc.model,
        modelProvider: usageAcc.modelProvider,
        ...accToMetricFields(usageAcc),
        humanInputs: sessHuman,
        delegatedInputs: sessDelegated,
        lastTimestamp: sessLastTs
      })
    );
  }

  return bucket;
}

export function getJsonlSourceSpecs(homeDir = os.homedir()) {
  return [
    {
      id: 'claude',
      software: 'Claude Code',
      runtime: 'claude',
      agent: 'Claude Code',
      rootPath: path.join(homeDir, '.claude'),
      collector: collectClaudeOrBuddy
    },
    {
      id: 'kimi',
      software: 'Kimi Code',
      runtime: 'kimi',
      agent: 'Kimi Code',
      rootPath: path.join(homeDir, '.kimi-code'),
      collector: collectKimi
    },
    {
      id: 'gemini',
      software: 'Gemini CLI',
      runtime: 'gemini',
      agent: 'Gemini CLI',
      rootPath: path.join(homeDir, '.gemini'),
      collector: collectGemini
    },
    {
      id: 'workbuddy',
      software: 'WorkBuddy',
      runtime: 'workbuddy',
      agent: 'WorkBuddy',
      rootPath: path.join(homeDir, '.workbuddy'),
      collector: collectClaudeOrBuddy
    },
    {
      id: 'codebuddy',
      software: 'CodeBuddy',
      runtime: 'codebuddy',
      agent: 'CodeBuddy',
      rootPath: path.join(homeDir, '.codebuddy'),
      collector: collectClaudeOrBuddy
    },
    {
      id: 'pi',
      software: 'Pi',
      runtime: 'pi',
      agent: 'Pi',
      rootPath: path.join(homeDir, '.pi', 'agent'),
      collector: collectPi
    },
    {
      id: 'grok',
      software: 'Grok',
      runtime: 'grok',
      agent: 'Grok',
      rootPath: path.join(homeDir, '.grok'),
      collector: collectGrok
    }
  ];
}

export function listJsonlSources(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const filterSet = resolveFilterSet(options);
  return getJsonlSourceSpecs(homeDir)
    .filter(spec => matchesSourceSpec(spec, filterSet))
    .map(spec => {
      const exists = safePathExists(spec.rootPath);
      return {
        id: spec.id,
        name: spec.agent,
        software: spec.software,
        runtime: spec.runtime,
        agent: spec.agent,
        status: exists ? 'available' : 'missing',
        exists,
        symlink: isSymlinkPath(spec.rootPath),
        path: sanitizeSourcePath(spec.rootPath, homeDir)
      };
    });
}

export async function collectJsonlAgents(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const filterSet = resolveFilterSet(options);
  const specs = getJsonlSourceSpecs(homeDir).filter(spec => matchesSourceSpec(spec, filterSet));
  const sources = [];
  const records = [];
  const delegated = [];
  const sessionMetrics = [];
  let secretsRedacted = 0;

  for (const spec of specs) {
    const res = await spec.collector(spec, homeDir);
    sources.push(res.source);
    records.push(...res.records);
    delegated.push(...res.delegated);
    sessionMetrics.push(...res.sessionMetrics);
    secretsRedacted += res.secretsRedacted;
  }

  return { sources, records, delegated, sessionMetrics, secretsRedacted };
}
