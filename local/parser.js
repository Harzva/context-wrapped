// Classic script shared by the browser and the offline CLI. No storage or I/O.
(() => {
  'use strict';

  const tools = new Map([
    ['codex', 'Codex'], ['claude', 'Claude Code'], ['claude code', 'Claude Code'],
    ['kimi', 'Kimi Code'], ['kimi code', 'Kimi Code'], ['chatgpt', 'ChatGPT']
  ]);
  for (const tool of globalThis.WrappedInsights?.tools ?? []) tools.set(tool.toLowerCase(),tool);
  const id = v => typeof v === 'string' ? v.trim() : Number.isSafeInteger(v) ? String(v) : '';

  const PROJECT_ALLOW_RE = /^[A-Za-z0-9\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff._ -]{0,31}$/;
  const PROJECT_SECRET_RE = /(?:^|[_ .-])(?:sk|pk|rk|wk|gh[pousr]|glpat|xox[baprs]|hf|npm|pypi)[_-][a-z0-9_-]{8,}|(?:^|[_ .-])(?:github_pat_[a-z0-9_]{8,}|AIza[0-9A-Za-z_-]{12,}|AKIA[0-9A-Z]{12,})|(?:^|[_ .-])(?:bearer|apikey|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|secret[_-]?key|password|passwd|credential)|(?:密钥|秘钥|密码|令牌|口令|凭据|验证码)/i;
  const PROJECT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}(?:-[0-9a-f]{4}(?:-[0-9a-f]{12})?)?$/i;
  const PROJECT_HEX_RE = /^[0-9a-f]{16,}$/i;
  const PROJECT_NUM_DATE_RE = /^\d+(?:[-_.]\d+)*$/;
  const PROJECT_SENSITIVE_EXT_RE = /\.(?:env|pem|key|p12|pfx|crt|cer|jks|kdbx|secret|jsonl|ndjson|json|log|sqlite|db)$/i;
  const PROJECT_ROOT_HOME_OR_VOL_RE = /^(?:[a-z]:)?\/(?:users|home|volumes|mnt|media)\/[^/]+$/i;
  const PROJECT_ENCODED_PATH_RE = /^(?:proj[_-])?(?:[a-z][-_])?(?:users|home|volumes|mnt|media|private[-_]var|var[-_]folders|library[-_]caches|library[-_]application)[-_]/i;
  const GENERIC_DIRS = new Set([
    'home', 'users', 'user', 'mac', 'root', 'admin', 'administrator',
    'desktop', 'downloads', 'download', 'tmp', 'temp', 'documents', 'document',
    'src', 'source', 'app', 'apps', 'applications', 'volumes',
    'var', 'etc', 'usr', 'opt', 'bin', 'lib', 'library', 'system', 'mnt', 'media',
    'workspace', 'workspaces', 'work', 'projects', 'project', 'repos', 'repo',
    'builds', 'build', 'dist', 'out', 'output', 'public', 'default', 'unknown',
    'none', 'null', 'undefined', 'untitled', 'new folder', 'unassigned', 'unattributed',
    '桌面', '下载', '文稿', '文档', '新建文件夹', '未归属工程', '未归属', '其他工程', '未命名', '未命名项目', '未命名工程'
  ]);

  function sanitizeProject(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 512) return '';
    if (/[\u0000-\u001f\u007f<>]/.test(trimmed) || trimmed.includes('://')) return '';
    const normalized = trimmed.replaceAll('\\', '/').replace(/\/+$/, '');
    if (!normalized || PROJECT_ROOT_HOME_OR_VOL_RE.test(normalized)) return '';
    const base = (normalized.includes('/') ? normalized.slice(normalized.lastIndexOf('/') + 1) : normalized).trim();
    if (!base || base.includes('..') || base.endsWith('.')) return '';
    if (!PROJECT_ALLOW_RE.test(base)) return '';
    if (GENERIC_DIRS.has(base.toLowerCase())) return '';
    if (PROJECT_ENCODED_PATH_RE.test(base)) return '';
    if (PROJECT_SENSITIVE_EXT_RE.test(base)) return '';
    if (PROJECT_UUID_RE.test(base) || PROJECT_HEX_RE.test(base) || PROJECT_NUM_DATE_RE.test(base)) return '';
    if (/\d{10,}/.test(base) || PROJECT_SECRET_RE.test(base)) return '';
    return base;
  }

  function pickProject(obj, fallback = '') {
    if (obj && typeof obj === 'object') {
      const v = id(obj.project) || id(obj.projectPath) || id(obj.project_path) || id(obj.cwd) || id(obj.workdir) || id(obj.workspace);
      if (v) return v;
    }
    return id(fallback);
  }

  function pickProjectSlug(obj, fallback = '') {
    if (obj && typeof obj === 'object') {
      for (const candidate of [obj.project, obj.projectPath, obj.project_path, obj.cwd, obj.workdir, obj.workspace]) {
        const slug = sanitizeProject(candidate);
        if (slug) return slug;
      }
    }
    return sanitizeProject(fallback);
  }

  // Non-cryptographic, transient matching keys. Never exported as an identifier.
  function fingerprint(text) {
    let a = 2166136261, b = 5381;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619);
      b = Math.imul(b, 33) ^ c;
    }
    return a + '.' + b;
  }
  function millis(value) {
    if (typeof value === 'string') {
      value = value.trim();
      if (/^\d{10,13}(?:\.\d+)?$/.test(value)) value = Number(value);
      else if (/^20\d\d-\d\d-\d\d(?:[T ]|$)/.test(value)) value = Date.parse(value);
    }
    if (!Number.isFinite(value)) return null;
    const ts = Math.round(value < 1e11 ? value * 1000 : value);
    return ts >= Date.UTC(2000, 0) && ts < Date.UTC(2100, 0) ? ts : null;
  }
  function humanText(content) {
    const parts = Array.isArray(content) ? content : [content];
    const texts = [];
    for (const part of parts) {
      if (part?.type === 'tool_result' || part?.type === 'function_response') return '';
      if (part?.synthetic || part?.ignored) continue;
      const text = typeof part === 'string' ? part :
        (!part?.type || part.type === 'text' || part.type === 'input_text') && part?.text;
      if (typeof text === 'string') texts.push(text);
    }
    let text = texts.join('\n').trim();
    // Strip injected context only at the beginning, preserving any following request.
    while (text[0] === '<') {
      const tag = /^<(environment_context|session_context|user_info|instructions|agents\.md|system-reminder|local-command-caveat|skills_instructions)\b/i.exec(text);
      if (!tag) break;
      const end = '</' + tag[1] + '>';
      const index = text.indexOf(end);
      if (index < 0) return '';
      text = text.slice(index + end.length).trimStart();
    }
    if (/^(?:#\s*AGENTS\.md instructions\b|<(?:subagent_notification|codex_delegation|realtime_delegation|codex_internal_context|turn_aborted|system_message|task-notification|teammate-message|tool_result|local-command-stdout|local-command-stderr|conversation_history_summary)\b|\[(?:heartbeat|cron|subagent-task|botstudio-dispatch|Request interrupted by user)\b)/i.test(text)) return '';
    return text;
  }
  function delegated(r) {
    const source = r.source;
    return Boolean(r.parent_thread_id || r.parentThreadId || r.agent_role || r.agentRole ||
      r.parent_turn_id || r.parentTurnId || r.turnAttribution?.parent_turn_id ||
      r.isSidechain || r.isMeta || r.isCompactSummary || r.synthetic || r.delegated ||
      source?.subagent || source?.exec || source?.parent_thread_id ||
      (typeof source === 'string' && /^(?:subagent|exec|agent)$|"(?:subagent|exec|parent_thread_id)"\s*:/.test(source)));
  }

  const META_KEY = Symbol.for('WrappedParser.meta');

  function create({ suggestQuotes = false } = {}) {
    const sessions = new Map(), seenIds = new Set(), seenMessages = new Set(), events = [];
    const createdByYear = new Map(), delegatedByYear = new Map(), humanByYear = new Map();
    const insights = globalThis.WrappedInsights, usage = globalThis.WrappedUsage?.create();
    const privateLabels = new Map();
    const sessionProjects = new Map();
    let lastMeta = null;
    // Optional browser-only suggestion. Keep text outside events and statistics.
    const candidates = new Map();
    function trackSession(map, sessionKey, ts) {
      if (!sessionKey || ts === null) return;
      const year = new Date(ts).getFullYear();
      if (!(year >= 2000 && year < 2100)) return;
      let set = map.get(year);
      if (!set) { set = new Set(); map.set(year, set); }
      set.add(sessionKey);
    }
    const noteCreated = (sessionKey, ts) => trackSession(createdByYear, sessionKey, ts);
    const noteDelegated = (sessionKey, ts) => {
      trackSession(delegatedByYear, sessionKey, ts);
      trackSession(createdByYear, sessionKey, ts);
    };
    const noteHuman = (sessionKey, ts) => {
      trackSession(humanByYear, sessionKey, ts);
      trackSession(createdByYear, sessionKey, ts);
    };
    function buildMeta(usageSummary) {
      const years = {};
      const allYears = new Set([...createdByYear.keys(), ...delegatedByYear.keys(), ...humanByYear.keys()]);
      if (usageSummary?.byYear) {
        for (const y of Object.keys(usageSummary.byYear)) allYears.add(Number(y));
      }
      for (const year of allYears) {
        if (!(year >= 2000 && year < 2100)) continue;
        const created = createdByYear.get(year);
        const human = humanByYear.get(year);
        const del = delegatedByYear.get(year);
        let delegatedSessions = 0;
        if (del) {
          for (const k of del) if (!human?.has(k)) delegatedSessions++;
        }
        const observed = usageSummary?.byYear?.[year]?.observedSessions || 0;
        const createdSessions = Math.max(created?.size || 0, human?.size || 0, observed);
        years[year] = { createdSessions, delegatedSessions };
      }
      return { years };
    }
    function kimiModel(raw) {
      const s = id(raw);
      return !s || s === 'agent-loop' ? '' : s;
    }
    function kimiUsage(u) {
      if (!usage?.claude || !u || typeof u !== 'object') return null;
      const input = u.inputOther ?? u.input_other ?? u.input_tokens;
      const output = u.output ?? u.output_tokens;
      const cacheRead = u.inputCacheRead ?? u.input_cache_read ?? u.cache_read_input_tokens;
      const cacheWrite = u.inputCacheCreation ?? u.input_cache_creation ?? u.cache_creation_input_tokens;
      if (input === undefined && output === undefined && cacheRead === undefined && cacheWrite === undefined) return null;
      return usage.claude({
        input_tokens: input ?? 0,
        output_tokens: output ?? 0,
        cache_read_input_tokens: cacheRead ?? 0,
        cache_creation_input_tokens: cacheWrite ?? 0
      });
    }
    function peekIgnoredTimestamp(rawOrObj) {
      if (!file.delegatedPending) return;
      let ts = null;
      if (typeof rawOrObj === 'string') {
        const m = /"(?:timestamp|time|createdAt|create_time)"\s*:\s*(?:"([^"]+)"|(\d+(?:\.\d+)?))/.exec(rawOrObj);
        if (m) ts = millis(m[1] ?? Number(m[2]));
      } else if (rawOrObj && typeof rawOrObj === 'object') {
        ts = millis(rawOrObj.timestamp ?? rawOrObj.time ?? rawOrObj.payload?.timestamp ?? rawOrObj.message?.create_time);
      }
      if (ts !== null) {
        noteDelegated(file.delegatedPending, ts);
        file.delegatedPending = null;
      }
    }
    function suggestion(year) {
      let best;
      for (const item of candidates.get(year)?.values() ?? []) {
        if (item.count >= 3 && (!best || item.count > best.count)) best = item;
      }
      return best ? {phrase:best.phrase,count:best.count,sessions:best.sessions.size} : null;
    }
    function numberFor(value) {
      if (!id(value)) return 0;
      const key = fingerprint(id(value));
      if (!privateLabels.has(key)) privateLabels.set(key, privateLabels.size+1);
      return privateLabels.get(key);
    }
    // The IDE and CLI can mirror the same Antigravity session.
    const scopeOf = (tool, sid) => id(sid) ?
      (tool.startsWith('Antigravity ') ? 'Antigravity' : tool) + ':' + fingerprint(id(sid)) : tool;
    const sessionOf = (tool, scope) => scope === tool ? scope + ':file' + file.number : scope;
    let skipped = 0, duplicates = 0, fileNumber = 0, file;
    function accept(row) {
      const { tool, sessionKey, scope, ts, signature, key } = row;
      // When no session ID exists, match copies by tool, timestamp and text.
      const byTime = scope + ':' + ts + ':' + signature;
      if ((key && seenIds.has(key)) || seenMessages.has(byTime)) {
        duplicates++;
        return;
      }
      if (key) seenIds.add(key);
      seenMessages.add(byTime);
      if (!sessions.has(sessionKey)) sessions.set(sessionKey, sessions.size + 1);
      noteHuman(sessionKey, ts);
      const event = { ts, session: sessions.get(sessionKey), tool };
      if (row.signs) event.signs = row.signs;
      events.push(event);
      if (suggestQuotes && row.quote) {
        const year = new Date(ts).getFullYear();
        if (!candidates.has(year)) candidates.set(year,new Map());
        const map = candidates.get(year);
        const item = map.get(row.quote) || {phrase:row.quote,count:0,sessions:new Set()};
        item.count++;
        item.sessions.add(event.session);
        map.set(row.quote,item);
      }
    }

    // Wait for turn_attribution, which may appear *after* the user message.
    function flush() {
      if (!file || !file.pending.length) return;
      const turns = new Set(), byText = new Map();
      for (const row of file.pending) {
        if (file.excluded.has(row.turn) || !row.primary) continue;
        if (row.turn) turns.add(row.turn);
        const bucket = row.signature + ':' + Math.floor(row.ts / 15000);
        const bounds = byText.get(bucket);
        if (!bounds) byText.set(bucket, { min: row.ts, max: row.ts });
        else {
          bounds.min = Math.min(bounds.min, row.ts);
          bounds.max = Math.max(bounds.max, row.ts);
        }
        accept(row);
      }
      for (const row of file.pending) {
        if (file.excluded.has(row.turn) || row.primary) continue;
        // Event and response can be on opposite sides of a turn_context.
        // Check three time buckets instead of scanning all repeated prompts.
        const bucket = Math.floor(row.ts / 15000);
        const nearby = [-1, 0, 1].some(offset => {
          const b = byText.get(row.signature + ':' + (bucket + offset));
          return b && b.min <= row.ts + 15000 && b.max >= row.ts - 15000;
        });
        if (turns.has(row.turn) || nearby) {
          duplicates++;
        } else accept(row);
      }
      file.pending.length = 0;
    }
    function startFile(name) {
      flush();
      const path = String(name ?? '').replaceAll('\\', '/');
      const wire = /(?:^|\/)([^/]+)\/agents\/main\/wire\.jsonl$/i.exec(path);
      const ignore = /(?:^|\/)subagents?\/|(?:^|\/)agents\/(?!main\/)[^/]+\/wire\.jsonl$/i.test(path);
      file = {
        number: ++fileNumber, sid: '', turn: '', model: '', wire: wire?.[1],
        kimiUsageSeen: false, ignore,
        delegatedPending: ignore ? 'delegated:' + (path ? fingerprint(path) : 'file' + fileNumber) : null,
        excluded: new Set(), pending: []
      };
    }
    function add(tool, sid, when, content, messageId, codex, labels) {
      const text = humanText(content);
      if (!text) return;
      const ts = millis(when);
      if (ts === null) { skipped++; return; }
      const scope = scopeOf(tool, sid);
      const sessionKey = sessionOf(tool, scope);
      const key = id(messageId) ? scope + ':' + fingerprint(id(messageId)) : '';
      const row = { tool, sessionKey, scope, ts, signature: fingerprint(text), key };
      if (insights) {
        const signs = row.signs = insights.classify(text);
        if (text.length <= 48 && !/[<>]/.test(text)) signs.repeat = numberFor(text);
        // Only short, plain Chinese sentences. Never suggest links, paths,
        // digits, handles or text with common private-data labels.
        if (suggestQuotes && /^[\u4e00-\u9fff，。？！、]{5,16}$/.test(text) &&
            !/密码|电话|密钥|令牌|秘钥|住址|帐号|账号|邮箱|身份|联系|验证码|口令|地址|姓名/.test(text)) {
          row.quote = text;
          Object.defineProperty(signs, 'quote', { value: text, enumerable: false, configurable: true });
        }
        if (text.length > 160) signs.template = numberFor(text);
        if (labels) {
          const rawProject = pickProject(labels);
          signs.project = numberFor(rawProject);
          if (Object.hasOwn(labels, 'agent')) signs.agent = numberFor(labels.agent);
          const projectName = pickProjectSlug(labels);
          if (projectName) {
            Object.defineProperty(signs, 'projectName', { value: projectName, enumerable: false, configurable: true });
          }
        }
      }
      if (codex) file.pending.push({ ...row, ...codex });
      else accept(row);
    }
    function chat(conversation) {
      const map = conversation.mapping;
      const visited = new Set();
      let node = id(conversation.current_node);
      if (!node || !map || typeof map !== 'object') { skipped++; return; }
      const sid = id(conversation.conversation_id) || id(conversation.id) || node;
      const convKey = scopeOf('ChatGPT', sid);
      let convTs = millis(conversation.create_time ?? conversation.update_time);
      while (node) {
        if (visited.has(node) || !Object.hasOwn(map, node) || !map[node]) { skipped++; break; }
        visited.add(node);
        const { message, parent } = map[node];
        const msgTs = millis(message?.create_time);
        if (convTs === null && msgTs !== null) convTs = msgTs;
        if (message?.author?.role === 'user' && !message.metadata?.is_visually_hidden_from_conversation &&
            !message.metadata?.is_user_system_message && !delegated(message)) {
          add('ChatGPT', sid, message.create_time, message.content?.parts, message.id || node);
        }
        if (message?.author?.role === 'assistant' && !delegated(message)) {
          if (msgTs !== null) noteCreated(convKey, msgTs);
          usage?.observe(convKey, msgTs, message.metadata?.model_slug);
        }
        node = id(parent);
      }
      if (convTs !== null) noteCreated(convKey, convTs);
    }
    function record(r) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) { skipped++; return; }
      if (r.mapping && r.current_node !== undefined) { chat(r); return; }
      const p = r.payload;
      if (r.type === 'session_meta' && p) {
        file.sid = id(p.id) || id(p.session_id);
        if (id(p.model)) file.model = id(p.model);
        file.ignore = delegated(p);
        const metaTs = millis(r.timestamp ?? p.timestamp);
        const metaKey = sessionOf('Codex', scopeOf('Codex', file.sid));
        const metaProj = pickProject(p);
        if (metaProj && !file.ignore) sessionProjects.set(metaKey, metaProj);
        if (file.ignore) {
          if (metaTs !== null) noteDelegated(metaKey, metaTs);
          else file.delegatedPending = metaKey;
        } else if (metaTs !== null) {
          noteCreated(metaKey, metaTs);
        }
        return;
      }
      if (p && ['turn_context', 'turn_attribution', 'event_msg', 'response_item'].includes(r.type)) {
        const explicit = id(p.turn_id) || id(p.turnId);
        if (r.type === 'turn_context' || p.type === 'task_started') file.turn = explicit;
        const turn = explicit || file.turn;
        if (r.type === 'turn_context' && id(p.model)) file.model = id(p.model);
        if (delegated(p) || delegated(r)) {
          if (turn) file.excluded.add(turn);
          return;
        }
        const ts = millis(r.timestamp ?? p.timestamp);
        const key = sessionOf('Codex', scopeOf('Codex', file.sid || p.session_id));
        if (r.type === 'turn_context') {
          const turnProj = pickProject(p);
          if (turnProj) sessionProjects.set(key, turnProj);
        }
        if (ts !== null) noteCreated(key, ts);
        if (usage && (r.type === 'turn_context' || p.type === 'token_count')) {
          const activeModel = id(p.model) || (p.type === 'token_count' ? file.model : '');
          usage.observe(key, ts, activeModel,
            p.type === 'token_count' ? usage.codex(p.info) : null, null, {id:turn, excluded:file.excluded});
        }
        const primary = r.type === 'event_msg' && p.type === 'user_message';
        if (primary || (r.type === 'response_item' && p.type === 'message' && p.role === 'user')) {
          const proj = pickProject(p, sessionProjects.get(key));
          if (proj) sessionProjects.set(key, proj);
          add('Codex', file.sid || p.session_id, r.timestamp ?? p.timestamp, p.message ?? p.content, p.id,
            { turn, primary }, proj ? { project: proj } : null);
        }
        return;
      }
      if (delegated(r)) {
        const ts = millis(r.timestamp ?? r.time);
        if (ts !== null && (r.type === 'user' || r.type === 'assistant' || r.isSidechain || r.agentId)) {
          const tool = r.sessionId || r.type === 'user' || r.type === 'assistant' ? 'Claude Code' : 'Other';
          const delSid = r.agentId ? (id(r.sessionId) || 'file' + file.number) + ':agent:' + id(r.agentId) : (r.sessionId ?? r.session_id);
          noteDelegated(sessionOf(tool, scopeOf(tool, delSid)), ts);
        }
        return;
      }
      if (r.type === 'assistant' && r.message?.role === 'assistant') {
        const ts = millis(r.timestamp);
        if (!r.agentId && !delegated(r.message)) {
          const key = sessionOf('Claude Code', scopeOf('Claude Code', r.sessionId));
          const proj = pickProject(r);
          if (proj) sessionProjects.set(key, proj);
          if (ts !== null) noteCreated(key, ts);
          usage?.observe(key, ts, r.message.model, usage.claude(r.message.usage),
            id(r.message.id) ? fingerprint(id(r.message.id)) : null);
        } else if (r.agentId && ts !== null) {
          noteDelegated(scopeOf('Claude Code', (id(r.sessionId) || 'file' + file.number) + ':agent:' + id(r.agentId)), ts);
        }
      }
      if (r.type === 'user' && r.message?.role === 'user') {
        const ts = millis(r.timestamp);
        if (!r.agentId && !r.toolUseResult && !delegated(r.message)) {
          const key = sessionOf('Claude Code', scopeOf('Claude Code', r.sessionId));
          const proj = pickProject(r, sessionProjects.get(key));
          if (proj) sessionProjects.set(key, proj);
          if (ts !== null) noteCreated(key, ts);
          add('Claude Code', r.sessionId, r.timestamp, r.message.content, r.uuid ?? r.message.id,
            null, proj ? { project: proj } : null);
        } else if (!r.agentId && !delegated(r.message)) {
          const key = sessionOf('Claude Code', scopeOf('Claude Code', r.sessionId));
          const proj = pickProject(r);
          if (proj) sessionProjects.set(key, proj);
          if (ts !== null) noteCreated(key, ts);
        } else if (r.agentId && ts !== null) {
          noteDelegated(scopeOf('Claude Code', (id(r.sessionId) || 'file' + file.number) + ':agent:' + id(r.agentId)), ts);
        }
      } else if (r.type === 'llm.request') {
        if (!r.agentId || r.agentId === 'main') {
          const model = kimiModel(r.model);
          if (model) file.model = model;
          const ts = millis(r.time ?? r.timestamp);
          const key = sessionOf('Kimi Code', scopeOf('Kimi Code', r.sessionId ?? file.wire));
          const proj = pickProject(r);
          if (proj) sessionProjects.set(key, proj);
          if (ts !== null) {
            noteCreated(key, ts);
            if (model) usage?.observe(key, ts, model);
          }
        }
      } else if (r.type === 'usage.record') {
        if ((!r.agentId || r.agentId === 'main') && r.usage) {
          file.kimiUsageSeen = true;
          const ts = millis(r.time ?? r.timestamp);
          const key = sessionOf('Kimi Code', scopeOf('Kimi Code', r.sessionId ?? file.wire));
          const proj = pickProject(r);
          if (proj) sessionProjects.set(key, proj);
          const model = kimiModel(r.model) || file.model;
          if (ts !== null) noteCreated(key, ts);
          const rec = kimiUsage(r.usage);
          const u = r.usage;
          const dedupKey = rec && ts !== null ? fingerprint('kimi:' + ts + ':' + (u.inputOther ?? u.input_tokens ?? 0) + ':' +
            (u.output ?? u.output_tokens ?? 0) + ':' + (u.inputCacheRead ?? u.cache_read_input_tokens ?? 0) + ':' +
            (u.inputCacheCreation ?? u.cache_creation_input_tokens ?? 0)) : null;
          usage?.observe(key, ts, model, rec, dedupKey);
        }
      } else if (r.type === 'agent.message.appended') {
        const m = r.message?.message, meta = r.message?.meta ?? {};
        const ts = millis(r.time ?? meta.createdAt);
        const key = sessionOf('Kimi Code', scopeOf('Kimi Code', r.sessionId ?? meta.sessionId ?? file.wire));
        if (delegated(meta)) {
          if (ts !== null) noteDelegated(key, ts);
        } else {
          const proj = pickProject(meta, pickProject(r, sessionProjects.get(key)));
          if (proj) sessionProjects.set(key, proj);
          if (ts !== null) noteCreated(key, ts);
          if (m?.role === 'assistant') {
            const rawModel = typeof meta.model === 'string' ? meta.model :
              (typeof meta.model?.model === 'string' ? meta.model.model : (typeof m.model === 'string' ? m.model : ''));
            const model = kimiModel(rawModel) || file.model;
            if (usage) {
              const rec = !file.kimiUsageSeen && meta.usage ? kimiUsage(meta.usage) : null;
              const u = meta.usage;
              const dedupKey = rec ? (id(meta.messageId) ? fingerprint('kimi-msg:' + id(meta.messageId)) :
                (ts !== null ? fingerprint('kimi-app:' + ts + ':' + (u.inputOther ?? u.input_tokens ?? 0) + ':' + (u.output ?? u.output_tokens ?? 0)) : null)) : null;
              usage.observe(key, ts, model, rec, dedupKey);
            }
          }
          if (m?.role === 'user' && (!meta.source || meta.source === 'input')) {
            add('Kimi Code', r.sessionId ?? meta.sessionId ?? file.wire, r.time ?? meta.createdAt,
                m.content, meta.promptId ?? m.id, null, proj ? { project: proj } : null);
          }
        }
      } else if (r.role === 'user' && (!r.type || r.type === 'message')) {
        const ts = millis(r.timestamp);
        const sid = r.sessionId ?? r.session_id;
        const key = sessionOf('Other', scopeOf('Other', sid));
        const proj = pickProject(r, sessionProjects.get(key));
        if (proj) sessionProjects.set(key, proj);
        if (ts !== null) noteCreated(key, ts);
        add('Other', sid, r.timestamp, r.content, r.id, null, proj ? { project: proj } : null);
      } else if (r.role === 'assistant' && (!r.type || r.type === 'message')) {
        const ts = millis(r.timestamp);
        const sid = r.sessionId ?? r.session_id;
        const key = sessionOf('Other', scopeOf('Other', sid));
        const proj = pickProject(r);
        if (proj) sessionProjects.set(key, proj);
        if (ts !== null) noteCreated(key, ts);
        if (usage && ts !== null && (r.model || r.usage)) {
          const rec = r.usage && typeof r.usage === 'object' ? (usage.direct?.(r.usage) ?? null) : null;
          usage.observe(key, ts, id(r.model), rec, id(r.id) ? fingerprint(id(r.id)) : null);
        }
      } else if ((r.type === 'system' || r.type === 'summary' || r.type === 'progress') && id(r.sessionId) && !r.agentId) {
        const ts = millis(r.timestamp);
        const key = sessionOf('Claude Code', scopeOf('Claude Code', r.sessionId));
        const proj = pickProject(r);
        if (proj) sessionProjects.set(key, proj);
        if (ts !== null) noteCreated(key, ts);
      } else if (file.wire && (!r.agentId || r.agentId === 'main')) {
        const proj = pickProject(r);
        if (proj) sessionProjects.set(sessionOf('Kimi Code', scopeOf('Kimi Code', r.sessionId ?? file.wire)), proj);
      }
    }
    function json(value) {
      if (file.ignore) {
        if (file.delegatedPending) {
          for (const r of (Array.isArray(value) ? value : [value])) {
            peekIgnoredTimestamp(r);
            if (!file.delegatedPending) break;
          }
        }
        return;
      }
      if (Array.isArray(value)) {
        for (const r of value) {
          if (file.ignore) {
            if (file.delegatedPending) {
              peekIgnoredTimestamp(r);
              if (!file.delegatedPending) break;
              continue;
            }
            break;
          }
          record(r);
        }
      } else record(value);
    }
    function shards(value) {
      if (!Array.isArray(value)) { skipped++; return; }
      for (const r of value) {
        if (!r || typeof r !== 'object') continue;
        const tool = tools.get(id(r.software).toLowerCase()) ?? tools.get(id(r.runtime).toLowerCase()) ?? 'Other';
        const scope = scopeOf(tool, r.sessionId);
        const sessionKey = sessionOf(tool, scope);
        const ts = millis(r.timestamp);
        const isDel = r.classification === 'delegated' || delegated(r);
        if (ts !== null) {
          if (isDel) noteDelegated(sessionKey, ts);
          else noteCreated(sessionKey, ts);
        }
        if (usage && !isDel && ts !== null && (r.model || r.usage || r.tokens || r.total_tokens || r.inputTokens || r.outputTokens)) {
          const rec = r.usage && typeof r.usage === 'object'
            ? (usage.direct?.(r.usage) ?? null)
            : ((r.tokens || r.total_tokens || r.inputTokens || r.outputTokens) ? (usage.direct?.(r) ?? null) : null);
          usage.observe(sessionKey, ts, id(r.model), rec, id(r.id) ? fingerprint('shard:' + id(r.id)) : null);
        }
        if (r.classification !== 'human' || delegated(r)) continue;
        add(tool, r.sessionId, r.timestamp, r.text, r.id, null, r);
      }
    }
    function line(raw) {
      if (file.ignore) {
        if (file.delegatedPending && typeof raw === 'string') peekIgnoredTimestamp(raw);
        return;
      }
      if (typeof raw !== 'string') return;
      let text = raw.trim();
      if (!text) return;
      // Legacy monthly shards are JS assignments. Only the JSON literal is read.
      const init = 'window.__UIA_SHARDS__ = window.__UIA_SHARDS__ || {};';
      if (text.startsWith(init)) text = text.slice(init.length).trimStart();
      if (!text) return;
      const header = /^window\.__UIA_SHARDS__\[\s*"(?:\d{4}-\d{2}|unknown)"\s*\]\s*=\s*/.exec(text);
      if (header) text = text.slice(header[0].length).replace(/;$/, '');
      let value;
      try { value = JSON.parse(text); }
      catch { skipped++; return; }
      if (header) shards(value);
      else json(value);
    }
    function finish() {
      flush();
      events.sort((a, b) => a.ts - b.ts);
      const usageSummary = usage?.attach(sessions, events) || null;
      lastMeta = buildMeta(usageSummary);
      Object.defineProperty(events, META_KEY, { value: lastMeta, enumerable: false, configurable: true });
      const result = { events, skipped, duplicates };
      Object.defineProperty(result, 'meta', { value: lastMeta, enumerable: false, configurable: true });
      return result;
    }
    startFile();
    return { startFile, line, json, finish, suggestion, meta: () => lastMeta ?? buildMeta(usage?.summary?.()) };
  }
  globalThis.WrappedParser = Object.freeze({ create, sanitizeProject });
})();
