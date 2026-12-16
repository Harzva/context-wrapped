// Classic script shared by the browser and the offline CLI. No storage or I/O.
(() => {
  'use strict';

  const tools = new Map([
    ['codex', 'Codex'], ['claude', 'Claude Code'], ['claude code', 'Claude Code'],
    ['kimi', 'Kimi Code'], ['kimi code', 'Kimi Code'], ['chatgpt', 'ChatGPT']
  ]);
  for (const tool of globalThis.WrappedInsights?.tools ?? []) tools.set(tool.toLowerCase(),tool);
  const id = v => typeof v === 'string' ? v.trim() : Number.isSafeInteger(v) ? String(v) : '';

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

  function create({ suggestQuotes = false } = {}) {
    const sessions = new Map(), seenIds = new Set(), seenMessages = new Set(), events = [];
    const insights = globalThis.WrappedInsights, usage = globalThis.WrappedUsage?.create();
    const privateLabels = new Map();
    // Optional browser-only suggestion. Keep text outside events and statistics.
    const candidates = new Map();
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
      file = {
        number: ++fileNumber, sid: '', turn: '', wire: wire?.[1],
        ignore: /(?:^|\/)subagents?\/|(?:^|\/)agents\/(?!main\/)[^/]+\/wire\.jsonl$/i.test(path),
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
            !/密码|电话|密钥|令牌|秘钥|住址|帐号|账号|邮箱|身份|联系|验证码|口令|地址|姓名/.test(text)) row.quote = text;
        if (text.length > 160) signs.template = numberFor(text);
        if (labels) {
          signs.project = numberFor(labels.project);
          signs.agent = numberFor(labels.agent);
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
      while (node) {
        if (visited.has(node) || !Object.hasOwn(map, node) || !map[node]) { skipped++; break; }
        visited.add(node);
        const { message, parent } = map[node];
        if (message?.author?.role === 'user' && !message.metadata?.is_visually_hidden_from_conversation &&
            !message.metadata?.is_user_system_message && !delegated(message)) {
          add('ChatGPT', sid, message.create_time, message.content?.parts, message.id || node);
        }
        if (message?.author?.role === 'assistant' && !delegated(message)) {
          usage?.observe(scopeOf('ChatGPT',sid), millis(message.create_time), message.metadata?.model_slug);
        }
        node = id(parent);
      }
    }
    function record(r) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) { skipped++; return; }
      if (r.mapping && r.current_node !== undefined) { chat(r); return; }
      const p = r.payload;
      if (r.type === 'session_meta' && p) {
        file.sid = id(p.id) || id(p.session_id);
        file.ignore = delegated(p);
        return;
      }
      if (p && ['turn_context', 'turn_attribution', 'event_msg', 'response_item'].includes(r.type)) {
        const explicit = id(p.turn_id) || id(p.turnId);
        if (r.type === 'turn_context' || p.type === 'task_started') file.turn = explicit;
        const turn = explicit || file.turn;
        if (delegated(p) || delegated(r)) {
          if (turn) file.excluded.add(turn);
          return;
        }
        if (usage && (r.type === 'turn_context' || p.type === 'token_count')) {
          const key = sessionOf('Codex',scopeOf('Codex',file.sid || p.session_id));
          usage.observe(key, millis(r.timestamp ?? p.timestamp), p.model,
            p.type === 'token_count' ? usage.codex(p.info) : null, null, {id:turn, excluded:file.excluded});
        }
        const primary = r.type === 'event_msg' && p.type === 'user_message';
        if (primary || (r.type === 'response_item' && p.type === 'message' && p.role === 'user')) {
          add('Codex', file.sid || p.session_id, r.timestamp ?? p.timestamp, p.message ?? p.content, p.id, { turn, primary });
        }
        return;
      }
      if (delegated(r)) return;
      if (usage && r.type === 'assistant' && r.message?.role === 'assistant' &&
          !r.agentId && !delegated(r.message)) {
        const key = sessionOf('Claude Code',scopeOf('Claude Code',r.sessionId));
        usage.observe(key,millis(r.timestamp),r.message.model,usage.claude(r.message.usage),
          id(r.message.id) ? fingerprint(id(r.message.id)) : null);
      }
      if (r.type === 'user' && r.message?.role === 'user') {
        if (!r.agentId && !r.toolUseResult && !delegated(r.message)) {
          add('Claude Code', r.sessionId, r.timestamp, r.message.content, r.uuid ?? r.message.id);
        }
      } else if (r.type === 'agent.message.appended') {
        const m = r.message?.message, meta = r.message?.meta ?? {};
        if (m?.role === 'assistant' && !delegated(meta)) {
          const key = sessionOf('Kimi Code',scopeOf('Kimi Code',r.sessionId ?? meta.sessionId ?? file.wire));
          usage?.observe(key,millis(r.time ?? meta.createdAt),meta.model ?? m.model);
        }
        if (m?.role === 'user' && (!meta.source || meta.source === 'input') && !delegated(meta)) {
          add('Kimi Code', r.sessionId ?? meta.sessionId ?? file.wire, r.time ?? meta.createdAt,
              m.content, meta.promptId ?? m.id);
        }
      } else if (r.role === 'user' && (!r.type || r.type === 'message')) {
        add('Other', r.sessionId ?? r.session_id, r.timestamp, r.content, r.id);
      }
    }
    function json(value) {
      if (file.ignore) return;
      if (Array.isArray(value)) {
        for (const r of value) {
        if (file.ignore) break;
        record(r);
      }
      } else record(value);
    }
    function shards(value) {
      if (!Array.isArray(value)) { skipped++; return; }
      for (const r of value) {
        if (r?.classification !== 'human' || delegated(r)) continue;
        const tool = tools.get(id(r.software).toLowerCase()) ?? tools.get(id(r.runtime).toLowerCase()) ?? 'Other';
        add(tool, r.sessionId, r.timestamp, r.text, r.id, null, r);
      }
    }
    function line(raw) {
      if (file.ignore || typeof raw !== 'string') return;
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
      usage?.attach(sessions,events);
      return { events, skipped, duplicates };
    }
    startFile();
    return { startFile, line, json, finish, suggestion };
  }
  globalThis.WrappedParser = Object.freeze({ create });
})();
