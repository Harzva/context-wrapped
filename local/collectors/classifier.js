import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { redactSecrets } from './redactor.js';

const STRIP_WRAPPER_TAGS = [
  /<environment_context\b[^>]*>[\s\S]*?<\/environment_context>/gi,
  /<user_info\b[^>]*>[\s\S]*?<\/user_info>/gi,
  /<skills_instructions\b[^>]*>[\s\S]*?<\/skills_instructions>/gi,
  /<permissions\s+instructions\b[^>]*>[\s\S]*?<\/permissions\s+instructions>/gi,
  /<INSTRUCTIONS\b[^>]*>[\s\S]*?<\/INSTRUCTIONS>/g,
  /<session_context\b[^>]*>[\s\S]*?<\/session_context>/gi,
  /<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/gi,
  /<local-command-caveat\b[^>]*>[\s\S]*?<\/local-command-caveat>/gi,
  /<AGENTS\.md>[\s\S]*?<\/AGENTS\.md>/gi,
  /<skill\b[^>]*>[\s\S]*?<\/skill>/gi,
  /<external_codex_apps_open_page\b[^>]*>[\s\S]*?<\/external_codex_apps_open_page>/gi,
  /<in-app-browser-context\b[^>]*>[\s\S]*?<\/in-app-browser-context>/gi,
  /<git-context\b[^>]*>[\s\S]*?<\/git-context>/gi,
  /<openbot-developer-instructions\b[^>]*>[\s\S]*?<\/openbot-developer-instructions>/gi,
  /<openbot_saved_memories\b[^>]*>[\s\S]*?<\/openbot_saved_memories>/gi
];

const PURE_SYSTEM_NOISE_PATTERNS = [
  /^\s*(?:The following is a\s*)?<SYSTEM_MESSAGE>[\s\S]*$/i,
  /^\s*\[board\]\s+the latest message is\b/i,
  /^\s*#\s*AGENTS\.md instructions\b/i,
  /^\s*\[plan review\]/i,
  /\bBROWSER_HOST_FACTS\b/,
  /^\s*\[(?:heartbeat|cron|auto-retry|timer|scheduled[- ]task)\]/i,
  /^\s*(?:HEARTBEAT_OK|Read HEARTBEAT\.md)\b/i,
  /^\s*This turn was triggered automatically\b/i,
  /^\s*\[Request interrupted by user(?: for tool use)?\]\s*$/i,
  /^\s*(?:<tool_result>[\s\S]*<\/tool_result>|<function_response>[\s\S]*<\/function_response>)\s*$/i,
  /^\s*(?:Tool output|Function call output|\[Tool Result\]|\[Command output\])\s*:/i,
  /^\s*<codex_internal_context\b[^>]*>[\s\S]*<\/codex_internal_context>\s*$/i,
  /^\s*<task-notification\b[^>]*>[\s\S]*<\/task-notification>\s*$/i,
  /^\s*<subagent_notification\b[^>]*>[\s\S]*<\/subagent_notification>\s*$/i,
  /^\s*<conversation_history_summary\b[^>]*>[\s\S]*<\/conversation_history_summary>\s*$/i,
  /^\s*<cb_summary\b[^>]*>[\s\S]*<\/cb_summary>\s*$/i,
  /^\s*<turn_aborted\b[^>]*>[\s\S]*<\/turn_aborted>\s*$/i,
  /^\s*<notification\b[^>]*>[\s\S]*<\/notification>\s*$/i,
  /^\s*<heartbeat\b[^>]*>[\s\S]*<\/heartbeat>\s*$/i,
  /^\s*<teammate-message\b[^>]*>[\s\S]*<\/teammate-message>\s*$/i
];

const DELEGATED_MARKER_PATTERNS = [
  /\[botstudio-dispatch\]/i,
  /\[(?:mailbox|bot-handoff|inter-bot|subagent-task)\]/i,
  /^\s*You are (?:a |an (?:autonomous )?)?subagent\b/im,
  /^\s*You have just started\.\s*Your assignment\b/i,
  /^\s*你是OpenBot已批准监督任务的独立执行者/,
  /^\s*只读咨询请求\s+OPENBOT-/i,
  /^\s*只执行以下任务书\b/,
  /^\s*请按以下任务书(?:独立)?执行\b/,
  /^\s*(?:TaskId|Task ID|ParentTaskId|ParentRunId|DelegatedBy)\s*:\s*\S+/im,
  /^\s*Role\s*:\s*[^\n]{2,}\n[\s\S]{0,400}^\s*Brief\s*:/im,
  /^\s*Brief\s*:\s*[^\n]{5,}/im
];

function unwrapUserText(raw) {
  const text = typeof raw === 'string' ? raw : String(raw ?? '');

  const replyMatch = text.match(/^\s*<send_user_message_question_reply>\s*([\s\S]*?)\s*<\/send_user_message_question_reply>\s*$/);
  if (replyMatch) {
    try {
      const arr = JSON.parse(replyMatch[1]);
      if (Array.isArray(arr)) {
        const answers = arr
          .map(item => (typeof item?.answer === 'string' ? item.answer.trim() : ''))
          .filter(Boolean);
        if (answers.length > 0) return { text: answers.join('\n'), forcedNoise: false };
      }
    } catch {}
  }

  for (const re of PURE_SYSTEM_NOISE_PATTERNS) {
    if (re.test(text)) {
      return { text: '', forcedNoise: true };
    }
  }

  let stripped = text;
  for (const re of STRIP_WRAPPER_TAGS) {
    stripped = stripped.replace(re, ' ');
  }
  stripped = stripped.trim();

  const uqMatch = stripped.match(/^\s*<user_query>\r?\n?([\s\S]*?)\r?\n?<\/user_query>\s*$/);
  if (uqMatch) stripped = uqMatch[1].trim();

  if (
    stripped.startsWith('{') &&
    stripped.endsWith('}') &&
    /"type"\s*:\s*"(?:tool_result|function_response|system)"/.test(stripped)
  ) {
    return { text: '', forcedNoise: true };
  }

  return { text: stripped, forcedNoise: false };
}

function isSubagentSource(meta) {
  if (!meta || typeof meta !== 'object') return false;
  if (meta.delegationReason === 'subagent_source') return true;
  if (meta.origin === 'agent') return true;
  if (meta.parentTurnId || meta.turnAttribution?.parent_turn_id || meta.parent_turn_id) return true;
  if (meta.parentThreadId || meta.parent_thread_id) return true;
  if (meta.agentRole || meta.agent_role) return true;

  const src = meta.source ?? meta.sessionSource;
  if (!src) return false;
  if (typeof src === 'object') {
    return Boolean(src.subagent || src.exec || src.parent_thread_id || src.parentThreadId);
  }
  if (typeof src === 'string') {
    const trimmed = src.trim();
    if (trimmed === 'subagent' || trimmed === 'exec') return true;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Boolean(parsed?.subagent || parsed?.exec || parsed?.parent_thread_id);
      } catch {
        return trimmed.includes('subagent');
      }
    }
  }
  return false;
}

function stripCodeAndLogs(text) {
  let out = text;
  let hasCodeOrLog = false;

  out = out.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, () => {
    hasCodeOrLog = true;
    return ' ';
  });

  out = out.replace(/Traceback \(most recent call last\):[\s\S]*?(?=\n\n|$)/g, () => {
    hasCodeOrLog = true;
    return ' ';
  });
  out = out.replace(/(?:^|\n)(?:[^\n]*(?:Error|Exception):[^\n]*\n)?(?:\s+at\s+[^\n]+(?:\n|$)){3,}/g, () => {
    hasCodeOrLog = true;
    return '\n';
  });

  out = out.replace(/(?:^|\n)\s*(?:\{[\s\S]{120,}?\}|\[[\s\S]{120,}?\])\s*(?=\n|$)/g, (match) => {
    const t = match.trim();
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        JSON.parse(t);
        hasCodeOrLog = true;
        return '\n';
      } catch {
        if (t.includes('":') && t.length >= 160) {
          hasCodeOrLog = true;
          return '\n';
        }
      }
    }
    return match;
  });
  out = out.replace(/\{(?:"[^"]{1,40}"\s*:\s*[^}]{80,})\}/g, () => {
    hasCodeOrLog = true;
    return ' ';
  });

  out = out.replace(/data:[a-z0-9/+.-]+;base64,[A-Za-z0-9+/=]{32,}/gi, () => {
    hasCodeOrLog = true;
    return ' ';
  });
  out = out.replace(/\b[A-Za-z0-9+/=_-]{80,}\b/g, () => {
    hasCodeOrLog = true;
    return ' ';
  });

  const lines = out.split('\n');
  const keptLines = [];
  let logRun = [];
  const isLogLine = (line) =>
    /^\s*(?:\[\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}|(?:npm|pnpm|yarn|cargo|pytest|vite|tsc)\s+(?:ERR!|WARN|error)|error\s+TS\d+:|(?:FAIL|PASS|DEBUG|TRACE|INFO|WARN|ERROR)\s+|\+\+\+\s|---\s|@@\s)/.test(
      line
    );
  const flushLogRun = () => {
    if (logRun.length >= 5) {
      hasCodeOrLog = true;
    } else {
      keptLines.push(...logRun);
    }
    logRun = [];
  };
  for (const line of lines) {
    if (isLogLine(line)) {
      logRun.push(line);
    } else {
      flushLogRun();
      keptLines.push(line);
    }
  }
  flushLogRun();

  const analysisText = keptLines
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { analysisText, hasCodeOrLog };
}

/**
 * Classifies a raw user-role message as 'human', 'delegated', or 'system_noise',
 * redacts secrets in `cleanText`, and strips code/logs/JSON/base64 for `analysisText`.
 */
export function classifyMessage(rawText, meta = {}) {
  if (meta?.isMeta === true || meta?.synthetic === true || meta?.syntheticReason) {
    return {
      classification: 'system_noise',
      delegationReason: null,
      cleanText: '',
      analysisText: '',
      hasCodeOrLog: false,
      redactions: 0
    };
  }

  const { text: unwrapped, forcedNoise } = unwrapUserText(rawText);
  if (forcedNoise || !unwrapped || !unwrapped.trim()) {
    return {
      classification: 'system_noise',
      delegationReason: null,
      cleanText: '',
      analysisText: '',
      hasCodeOrLog: false,
      redactions: 0
    };
  }

  const { text: cleanText, hits: redactions } = redactSecrets(unwrapped);

  let classification = 'human';
  let delegationReason = null;

  if (isSubagentSource(meta)) {
    classification = 'delegated';
    delegationReason = 'subagent_source';
  } else if (meta?.delegated === true || meta?.delegationReason === 'delegated_prompt_marker') {
    classification = 'delegated';
    delegationReason = 'delegated_prompt_marker';
  } else if (DELEGATED_MARKER_PATTERNS.some((re) => re.test(cleanText))) {
    classification = 'delegated';
    delegationReason = 'delegated_prompt_marker';
  }

  const { analysisText, hasCodeOrLog } = stripCodeAndLogs(cleanText);

  return {
    classification,
    delegationReason,
    cleanText,
    analysisText,
    hasCodeOrLog,
    redactions
  };
}

/**
 * Extracts plain text from string or structured content arrays (OpenAI/Anthropic/Gemini/Pi parts).
 */
export function extractContentText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) {
    if (content && typeof content === 'object' && typeof content.text === 'string') {
      return content.text;
    }
    return '';
  }
  const parts = [];
  for (const part of content) {
    if (typeof part === 'string') {
      parts.push(part);
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    if (part.synthetic === true || part.ignored === true || part.thought === true) continue;
    if (['thought', 'thinking', 'reasoning', 'functionCall', 'functionResponse', 'tool_use', 'tool_result'].includes(part.type)) {
      continue;
    }
    if (typeof part.text === 'string') parts.push(part.text);
    else if (typeof part.content === 'string') parts.push(part.content);
  }
  return parts.join('\n');
}

/**
 * Normalizes epoch seconds/ms or ISO date strings into UTC ISO-8601.
 */
export function normalizeTimestamp(value, fallbackMs = null) {
  if (value != null && value !== '') {
    let ms = NaN;
    if (typeof value === 'number') {
      ms = Math.abs(value) < 1e11 ? value * 1000 : value;
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
        const num = Number(trimmed);
        ms = Math.abs(num) < 1e11 ? num * 1000 : num;
      } else {
        ms = Date.parse(trimmed);
      }
    }
    if (Number.isFinite(ms) && ms > 946684800000 && ms < 4102444800000) {
      return new Date(ms).toISOString();
    }
  }
  if (Number.isFinite(fallbackMs) && fallbackMs > 946684800000 && fallbackMs < 4102444800000) {
    return new Date(fallbackMs).toISOString();
  }
  return null;
}

function isUsefulProjectCwd(resolved, homeDir = null) {
  if (!resolved || !path.isAbsolute(resolved)) return false;
  if (resolved === path.parse(resolved).root) return false;
  const norm = resolved.replaceAll('\\', '/').replace(/\/+$/, '');
  if (!norm || norm === '/Volumes' || /^(?:[a-z]:)?\/(?:users|home|volumes|mnt|media)\/[^/]+$/i.test(norm)) {
    return false;
  }

  const homes = new Set();
  for (const h of [os.homedir(), homeDir].filter(Boolean)) {
    homes.add(path.resolve(h));
    try { homes.add(fs.realpathSync(h)); } catch {}
  }
  if (homes.has(resolved)) return false;

  const tmp = path.resolve(os.tmpdir());
  let tmpReal = '';
  try { tmpReal = fs.realpathSync(tmp); } catch {}
  const blocked = [
    '/tmp',
    '/private/tmp',
    '/var/folders',
    '/private/var/folders',
    '/System',
    '/Library',
    '/Applications',
    tmp,
    tmpReal
  ].filter(Boolean);
  for (const b of blocked) {
    if (resolved === b || resolved.startsWith(b + path.sep)) return false;
  }
  for (const h of homes) {
    const lib = path.join(h, 'Library');
    if (resolved === lib || resolved.startsWith(lib + path.sep)) return false;
  }
  if (/^\/Users\/[^/]+\/Library(?:\/|$)/i.test(norm)) return false;
  if (/^(?:[a-z]:)?\/Users\/[^/]+\/AppData\/Local\/Temp(?:\/|$)/i.test(norm)) return false;
  return true;
}

/**
 * Resolves a raw cwd/workspace path into `{ project, projectPath }`.
 */
export function resolveProjectMeta(rawCwd, { homeDir = null } = {}) {
  if (typeof rawCwd !== 'string' || !rawCwd.trim() || rawCwd.includes('\0') || !path.isAbsolute(rawCwd.trim())) {
    return { project: '未归属工程', projectPath: null };
  }
  const trimmed = rawCwd.trim();
  let canonical = path.resolve(trimmed);
  try {
    canonical = fs.realpathSync(trimmed);
  } catch {}
  if (!isUsefulProjectCwd(canonical, homeDir)) {
    return { project: '未归属工程', projectPath: null };
  }
  const rawName = path.basename(canonical) || canonical;
  const cleanName = redactSecrets(rawName).text.trim() || 'Project';
  return { project: cleanName, projectPath: canonical };
}

/**
 * Builds a canonical InputRecord from a classified message and provenance metadata.
 */
export function makeInputRecord({
  classified,
  timestamp,
  software,
  agent,
  runtime,
  sessionId,
  sessionTitle,
  cwd,
  homeDir = null,
  messageKey = '',
  index = 0
}) {
  const isoTs = normalizeTimestamp(timestamp);
  const month = isoTs ? isoTs.slice(0, 7) : 'unknown';
  const { project, projectPath } = resolveProjectMeta(cwd, { homeDir });
  const titleSource = sessionTitle && String(sessionTitle).trim()
    ? String(sessionTitle).trim()
    : classified.cleanText.slice(0, 80);
  const cleanTitle = redactSecrets(titleSource).text.replace(/\s+/g, ' ').trim().slice(0, 160) || 'Untitled session';
  const digest = createHash('sha256')
    .update([runtime, agent, sessionId, messageKey, String(index), isoTs || '', classified.cleanText].join('\0'))
    .digest('hex')
    .slice(0, 16);

  return {
    id: `inp_${digest}`,
    text: classified.cleanText,
    analysisText: classified.analysisText,
    hasCodeOrLog: classified.hasCodeOrLog,
    classification: classified.classification,
    delegationReason: classified.delegationReason,
    timestamp: isoTs,
    month,
    software,
    agent,
    runtime,
    sessionId: String(sessionId || 'unknown'),
    sessionTitle: cleanTitle,
    project,
    projectPath,
    charCount: classified.cleanText.length,
    redactions: classified.redactions
  };
}

/**
 * Extracts normalized `{ inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens, totalTokens, hasSplit }`
 * from heterogeneous provider usage/token objects, keeping `inputTokens` strictly uncached.
 * Returns nulls and `hasSplit: false` when no numeric token counts exist.
 */
export function extractUsageTokens(usage, opts = {}) {
  if (!usage || typeof usage !== 'object') {
    return {
      inputTokens: null,
      cacheReadTokens: null,
      cacheWriteTokens: null,
      outputTokens: null,
      totalTokens: null,
      hasSplit: false
    };
  }
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

  const inputBase =
    num(usage.input_tokens) ??
    num(usage.inputTokens) ??
    num(usage.input) ??
    num(usage.inputOther) ??
    num(usage.input_other) ??
    num(usage.prompt_tokens) ??
    num(usage.promptTokenCount);

  const openAICached =
    num(usage.cached_input_tokens) ??
    num(usage.prompt_tokens_details?.cached_tokens) ??
    num(usage.input_tokens_details?.cached_tokens) ??
    num(usage.cachedContentTokenCount);

  const otherCacheRead =
    num(usage.cache_read_input_tokens) ??
    num(usage.cacheRead) ??
    num(usage.cacheReadTokens) ??
    num(usage.inputCacheRead) ??
    num(usage.input_cache_read) ??
    num(usage.cache_read_tokens) ??
    num(usage.cache?.read) ??
    num(usage.cached);

  const rawCacheRead = openAICached !== null ? openAICached : otherCacheRead;

  const cacheWrite =
    num(usage.cache_creation_input_tokens) ??
    num(usage.cache_write_input_tokens) ??
    num(usage.cacheWrite) ??
    num(usage.cacheWriteTokens) ??
    num(usage.inputCacheCreation) ??
    num(usage.input_cache_creation) ??
    num(usage.cache_write_tokens) ??
    num(usage.cache?.write);

  const outputBase =
    num(usage.output_tokens) ??
    num(usage.outputTokens) ??
    num(usage.output) ??
    num(usage.completion_tokens) ??
    num(usage.candidatesTokenCount);

  // OpenAI `reasoning_output_tokens` is a subset of `output_tokens` and must not be double-counted.
  const reasoning =
    num(usage.reasoning_tokens) ??
    num(usage.reasoning) ??
    num(usage.thoughts);

  const explicitTotal =
    num(usage.total_tokens) ??
    num(usage.totalTokens) ??
    num(usage.totalTokenCount) ??
    num(usage.total) ??
    num(usage.tokens_used);

  let outputTokens = null;
  if (outputBase !== null || reasoning !== null) {
    const outB = outputBase || 0;
    const reas = reasoning || 0;
    const reasoningAlreadyInOutput =
      explicitTotal !== null &&
      outputBase !== null &&
      reas > 0 &&
      (
        (inputBase !== null && inputBase + outB === explicitTotal) ||
        (inputBase !== null && inputBase + (rawCacheRead || 0) + (cacheWrite || 0) + outB === explicitTotal)
      );
    outputTokens = reasoningAlreadyInOutput ? outB : outB + reas;
  }

  const explicitInclusive = opts?.inclusiveInput === true || openAICached !== null;
  const explicitExclusive = opts?.inclusiveInput === false;
  const inferredInclusive =
    !explicitExclusive &&
    explicitTotal !== null &&
    inputBase !== null &&
    outputTokens !== null &&
    inputBase + outputTokens === explicitTotal &&
    rawCacheRead !== null &&
    rawCacheRead > 0 &&
    inputBase >= rawCacheRead;

  const isInclusive = explicitInclusive || inferredInclusive;

  const cacheReadTokens = rawCacheRead !== null
    ? (isInclusive && inputBase !== null ? Math.min(inputBase, rawCacheRead) : rawCacheRead)
    : null;
  const cacheWriteTokens = cacheWrite;

  const crVal = cacheReadTokens || 0;
  const cwVal = cacheWriteTokens || 0;
  const cwInRaw =
    !explicitExclusive &&
    explicitTotal !== null &&
    inputBase !== null &&
    outputTokens !== null &&
    inputBase + outputTokens === explicitTotal &&
    cwVal > 0 &&
    inputBase >= (isInclusive ? crVal : 0) + cwVal;

  let inputTokens = null;
  if (inputBase !== null) {
    if (isInclusive) {
      inputTokens = Math.max(0, inputBase - crVal - (cwInRaw ? cwVal : 0));
    } else if (cwInRaw) {
      inputTokens = Math.max(0, inputBase - cwVal);
    } else {
      inputTokens = inputBase;
    }
  } else if (cacheReadTokens !== null || cacheWriteTokens !== null) {
    inputTokens = 0;
  }

  const hasAnySplitPart =
    inputTokens !== null ||
    cacheReadTokens !== null ||
    cacheWriteTokens !== null ||
    outputTokens !== null;

  const computedTotal = hasAnySplitPart
    ? (inputTokens || 0) + (cacheReadTokens || 0) + (cacheWriteTokens || 0) + (outputTokens || 0)
    : null;

  const totalTokens =
    explicitTotal !== null
      ? (computedTotal !== null ? Math.max(explicitTotal, computedTotal) : explicitTotal)
      : computedTotal;

  const hasSplit =
    (cacheReadTokens !== null || cacheWriteTokens !== null || (inputTokens !== null && outputTokens !== null)) &&
    (computedTotal > 0 || explicitTotal === null || explicitTotal === 0);

  return {
    inputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    outputTokens,
    totalTokens,
    hasSplit
  };
}

/**
 * Builds a canonical sessionMetrics entry for CollectionResult.
 */
export function buildSessionMetric({
  sessionId,
  software,
  agent,
  runtime,
  title,
  cwd,
  homeDir = null,
  project,
  model = null,
  modelProvider = null,
  totalTokens = null,
  inputTokens = null,
  cacheReadTokens = null,
  cacheWriteTokens = null,
  outputTokens = null,
  hasSplit = false,
  humanInputs = 0,
  delegatedInputs = 0,
  lastTimestamp = null
}) {
  const proj = project || resolveProjectMeta(cwd, { homeDir }).project;
  const rawTitle = title && String(title).trim() ? String(title).trim() : 'Untitled session';
  const cleanTitle = redactSecrets(rawTitle).text.replace(/\s+/g, ' ').trim().slice(0, 160) || 'Untitled session';
  const cleanModel = typeof model === 'string' && model.trim() && model.trim() !== '<synthetic>'
    ? model.trim().slice(0, 200)
    : null;
  const cleanProvider = typeof modelProvider === 'string' && modelProvider.trim()
    ? modelProvider.trim().slice(0, 128)
    : null;
  const normNum = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const normIn = normNum(inputTokens);
  const normCR = normNum(cacheReadTokens);
  const normCW = normNum(cacheWriteTokens);
  const normOut = normNum(outputTokens);
  const normHasSplit = Boolean(
    hasSplit && (normCR !== null || normCW !== null || (normIn !== null && normOut !== null))
  );

  return {
    sessionId: String(sessionId || 'unknown'),
    software,
    agent,
    runtime,
    title: cleanTitle,
    project: proj || '未归属工程',
    model: cleanModel,
    modelProvider: cleanProvider,
    totalTokens: normNum(totalTokens),
    inputTokens: normIn,
    cacheReadTokens: normCR,
    cacheWriteTokens: normCW,
    outputTokens: normOut,
    hasSplit: normHasSplit,
    humanInputs: Number.isFinite(humanInputs) ? humanInputs : 0,
    delegatedInputs: Number.isFinite(delegatedInputs) ? delegatedInputs : 0,
    lastTimestamp: normalizeTimestamp(lastTimestamp)
  };
}
