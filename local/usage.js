// Optional telemetry from assistant records. Never infer cost or fill in missing sessions.
(() => {
  'use strict';

  const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12 ? n : null;

  const FALLBACK_PROVIDERS = new Set([
    'openrouter', 'litellm', 'openai', 'anthropic', 'google', 'gemini', 'models',
    'vertex_ai', 'vertex', 'moonshot', 'moonshotai', 'kimi', 'kimi-code', 'deepseek',
    'deepseek-ai', 'qwen', 'qwen-vip', 'dashscope', 'alibaba', 'aliyun-token-plan',
    'zai', 'zai-org', 'zhipu', 'zhipuai', 'bigmodel', 'thudm', 'xai', 'x-ai',
    'meta', 'meta-llama', 'hunyuan', 'tencent', 'mistral', 'mistralai', 'minimax',
    'volcengine', 'doubao', 'bytedance', 'bedrock', 'azure', 'together', 'together_ai',
    'groq', 'fireworks', 'fireworks_ai', 'perplexity', 'cohere', 'cloudflare',
    'ollama', 'lmstudio', 'vllm', 'github', 'copilot', 'magpie', 'codex', 'zcode',
    'opencode-go', 'opencode', 'stealth', 'coding', 'custom', 'proxy'
  ]);
  const FALLBACK_FAMILIES = [
    ['GPT', /^(?:gpt[-.]?\d|chatgpt|o[134](?:[-.]|$)|codex(?:[-.]|$)|text-embedding|davinci)/],
    ['Claude', /^claude(?:-|\.|\d|$)/],
    ['Gemini', /^gemini(?:-|\.|\d|$)/],
    ['Kimi', /^(?:kimi|moonshot|k3(?:\.\d)?)(?:-|\.|\d|$)/],
    ['DeepSeek', /^deepseek(?:-|\.|\d|$)/],
    ['Qwen', /^(?:qwen|qwq|qvq)(?:\d|-|\.|$)/],
    ['GLM', /^(?:glm|chatglm|codegeex)(?:-|\.|\d|$)/],
    ['Grok', /^grok(?:-|\.|\d|$)/],
    ['Llama', /^(?:llama|codellama)(?:\d|-|\.|$)/],
    ['Hunyuan', /^(?:hy\d|hunyuan)(?:-|\.|\d|$)/]
  ];
  const SECRET_RE = /(?:^|[_:/-])(?:sk|pk|gh[pousr]|glpat|xox[baprs]|aiza|bearer)[_-]?[a-z0-9]{8,}/i;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function fallbackCleanModel(raw) {
    if (typeof raw !== 'string') return null;
    let s = raw.trim();
    if (!s || s.length > 128) return null;
    if (/[\s\u0000-\u001f\u007f<>'"\\@?#&=]/.test(s)) return null;
    if (s.includes('://') || s.includes('..') || /^[/.~]/.test(s)) return null;
    if (SECRET_RE.test(s) || UUID_RE.test(s) || /\d{10,}/.test(s) || /[a-f0-9]{32,}/i.test(s) || /[a-z0-9]{40,}/i.test(s)) return null;
    for (let i = 0; i < 2; i++) {
      const idx = s.indexOf('/');
      if (idx <= 0) break;
      if (!FALLBACK_PROVIDERS.has(s.slice(0, idx).toLowerCase())) return null;
      s = s.slice(idx + 1);
    }
    if (!s || s.includes('/')) return null;
    s = s.toLowerCase().replace(/^(?:anthropic|meta|amazon|mistral|cohere|deepseek|ai21)\.(?=[a-z0-9])/, '');
    if (!/^[a-z0-9][a-z0-9._:/-]{0,63}$/i.test(s) || SECRET_RE.test(s) || UUID_RE.test(s) || /\d{10,}/.test(s)) return null;
    return s;
  }

  function fallbackFamily(clean) {
    for (const [name, re] of FALLBACK_FAMILIES) if (re.test(clean)) return name;
    return 'Other';
  }

  function resolveModel(raw) {
    const pricing = globalThis.WrappedPricing;
    const clean = pricing?.cleanModel ? pricing.cleanModel(raw) : fallbackCleanModel(raw);
    if (!clean) return { name: null, family: null, mask: 0 };
    const mask = globalThis.WrappedInsights?.family ? WrappedInsights.family(clean) : 0;
    const fam = pricing?.family ? pricing.family(clean) : fallbackFamily(clean);
    const known = Boolean(mask || (fam && fam !== 'Other') || pricing?.isKnown?.(clean));
    if (!known) return { name: null, family: null, mask: 0 };
    return { name: clean, family: fam || 'Other', mask };
  }

  function codexSnapshot(u) {
    if (!u || typeof u !== 'object') return null;
    const total = count(u.total_tokens);
    const rawInput = count(u.input_tokens);
    const cached = count(u.cached_input_tokens);
    const cacheWrite = count(u.cache_write_input_tokens);
    const output = count(u.output_tokens);
    const reasoning = count(u.reasoning_output_tokens);
    if (total === null && rawInput === null && output === null) return null;
    const hasSplit = rawInput !== null || output !== null || cached !== null || cacheWrite !== null;
    const rawIn = rawInput ?? 0;
    const cr = rawInput !== null ? Math.min(rawIn, cached ?? 0) : (cached ?? 0);
    const cw = cacheWrite ?? 0;
    const out = output ?? 0;
    const reas = output !== null ? Math.min(out, reasoning ?? 0) : (reasoning ?? 0);
    // OpenAI Codex input_tokens includes cached_input_tokens (and output_tokens includes reasoning_output_tokens).
    const cwInRaw = total !== null && rawInput !== null && output !== null && rawIn + out === total;
    const uncachedInput = rawInput !== null
      ? Math.max(0, rawIn - cr - (cwInRaw ? cw : 0))
      : 0;
    const effTotal = total !== null ? total : (uncachedInput + cr + cw + out);
    if (!Number.isSafeInteger(effTotal) || effTotal > 1e12) return null;
    return {
      total: effTotal,
      input: uncachedInput,
      output: out,
      cacheRead: cr,
      cacheWrite: cw,
      reasoning: reas,
      rawInput: rawIn,
      cwInRaw,
      hasSplit
    };
  }

  function makeMetric() {
    return {
      models: 0,
      tokens: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      splitTokens: 0,
      byModel: new Map()
    };
  }

  function getBucket(metric, name, fam) {
    if (!name) return null;
    let b = metric.byModel.get(name);
    if (!b) {
      b = {
        name,
        family: fam || 'Other',
        tokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        reasoningTokens: 0,
        splitTokens: 0
      };
      metric.byModel.set(name, b);
    }
    return b;
  }

  function applyDelta(target, delta, sign) {
    if (!target || !delta || !delta.total) return;
    target.tokens = Math.max(0, target.tokens + sign * delta.total);
    if (delta.hasSplit) {
      target.inputTokens = Math.max(0, target.inputTokens + sign * delta.input);
      target.outputTokens = Math.max(0, target.outputTokens + sign * delta.output);
      target.cacheReadTokens = Math.max(0, target.cacheReadTokens + sign * delta.cacheRead);
      target.cacheWriteTokens = Math.max(0, target.cacheWriteTokens + sign * delta.cacheWrite);
      target.reasoningTokens = Math.max(0, target.reasoningTokens + sign * delta.reasoning);
      target.splitTokens = Math.max(0, target.splitTokens + sign * delta.total);
    }
  }

  function serializeMetric(metric) {
    const byModel = [...metric.byModel.values()]
      .map(b => ({
        name: b.name,
        family: b.family,
        tokens: b.tokens,
        inputTokens: b.inputTokens,
        outputTokens: b.outputTokens,
        cacheReadTokens: b.cacheReadTokens,
        cacheWriteTokens: b.cacheWriteTokens,
        reasoningTokens: b.reasoningTokens,
        hasSplit: b.tokens > 0 && b.splitTokens === b.tokens
      }))
      .sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name));
    return {
      models: metric.models,
      tokens: metric.tokens,
      inputTokens: metric.inputTokens,
      outputTokens: metric.outputTokens,
      cacheReadTokens: metric.cacheReadTokens,
      cacheWriteTokens: metric.cacheWriteTokens,
      reasoningTokens: metric.reasoningTokens,
      hasSplit: metric.tokens > 0 && metric.splitTokens === metric.tokens,
      byModel
    };
  }

  function create() {
    const sources = new Map();
    let seq = 0;
    let lastSummary = null;

    function observe(session, ts, model, record, key, turn) {
      if (!session || ts === null || !Number.isFinite(ts)) return;
      const resolved = resolveModel(model);
      if (!resolved.name && !resolved.mask && !record) return;
      if (!sources.has(session)) sources.set(session, []);
      sources.get(session).push({
        ts,
        seq: ++seq,
        family: resolved.mask,
        familyName: resolved.family,
        modelName: resolved.name,
        record: record || null,
        key: key || null,
        turn: turn || null
      });
    }

    function codex(info) {
      const total = codexSnapshot(info?.total_token_usage);
      if (!total) return null;
      const last = codexSnapshot(info?.last_token_usage);
      return { kind: 'codex', total, last };
    }

    function claude(usage) {
      if (!usage || typeof usage !== 'object') return null;
      const input = count(usage.input_tokens);
      const output = count(usage.output_tokens);
      if (input === null || output === null) return null;
      const cacheRead = count(usage.cache_read_input_tokens) ?? 0;
      const cacheWrite = count(usage.cache_creation_input_tokens) ?? 0;
      const message = input + output + cacheRead + cacheWrite;
      if (!Number.isSafeInteger(message) || message > 1e12) return null;
      return {
        kind: 'claude',
        message,
        total: message,
        input,
        output,
        cacheRead,
        cacheWrite,
        reasoning: 0,
        hasSplit: true
      };
    }

    function kimi(usage) {
      if (!usage || typeof usage !== 'object') return null;
      const input = count(usage.inputOther ?? usage.input_other);
      const output = count(usage.output);
      const cacheRead = count(usage.inputCacheRead ?? usage.input_cache_read);
      const cacheWrite = count(usage.inputCacheCreation ?? usage.input_cache_creation);
      if (input === null && output === null && cacheRead === null && cacheWrite === null) return null;
      const inT = input ?? 0, outT = output ?? 0, cr = cacheRead ?? 0, cw = cacheWrite ?? 0;
      const total = inT + outT + cr + cw;
      if (!Number.isSafeInteger(total) || total > 1e12) return null;
      return {
        kind: 'direct',
        total,
        input: inT,
        output: outT,
        cacheRead: cr,
        cacheWrite: cw,
        reasoning: 0,
        hasSplit: true
      };
    }

    function direct(usage) {
      if (!usage || typeof usage !== 'object') return null;
      const total = count(usage.total_tokens ?? usage.totalTokens ?? usage.tokens ?? usage.total ?? usage.totalTokenCount);
      const input = count(usage.input_tokens ?? usage.inputTokens ?? usage.prompt_tokens ?? usage.promptTokenCount ?? usage.input ?? usage.inputOther ?? usage.input_other);
      const output = count(usage.output_tokens ?? usage.outputTokens ?? usage.completion_tokens ?? usage.candidatesTokenCount ?? usage.output);
      const openAICached = count(
        usage.cached_input_tokens ??
        usage.prompt_tokens_details?.cached_tokens ??
        usage.input_tokens_details?.cached_tokens ??
        usage.cachedContentTokenCount
      );
      const additiveCached = count(
        usage.cache_read_input_tokens ??
        usage.cacheReadTokens ??
        usage.cacheRead ??
        usage.inputCacheRead ??
        usage.input_cache_read ??
        usage.cache_read_tokens ??
        usage.cache?.read ??
        usage.cached
      );
      const cacheRead = openAICached !== null ? openAICached : additiveCached;
      const cacheWrite = count(
        usage.cache_creation_input_tokens ??
        usage.cache_write_input_tokens ??
        usage.cacheWriteTokens ??
        usage.cacheWrite ??
        usage.inputCacheCreation ??
        usage.input_cache_creation ??
        usage.cache_write_tokens ??
        usage.cache?.write
      );
      const reasoning = count(usage.reasoning_output_tokens ?? usage.reasoningTokens ?? usage.completion_tokens_details?.reasoning_tokens);
      if (total === null && input === null && output === null && cacheRead === null && cacheWrite === null) return null;
      const rawIn = input ?? 0;
      const outT = output ?? 0;
      const rawCR = cacheRead ?? 0;
      const cw = cacheWrite ?? 0;
      const reas = output !== null ? Math.min(outT, reasoning ?? 0) : (reasoning ?? 0);
      const inclusiveCR = input !== null && rawCR > 0 && (
        openAICached !== null ||
        (total !== null && output !== null && rawIn + outT === total && rawIn >= rawCR)
      );
      const cr = inclusiveCR ? Math.min(rawIn, rawCR) : rawCR;
      const cwInRaw = total !== null && input !== null && output !== null && rawIn + outT === total && cw > 0 && rawIn >= (inclusiveCR ? cr : 0) + cw;
      const inT = inclusiveCR
        ? Math.max(0, rawIn - cr - (cwInRaw ? cw : 0))
        : (cwInRaw ? Math.max(0, rawIn - cw) : rawIn);
      const splitSum = inT + outT + cr + cw;
      const effTotal = total !== null ? Math.max(total, splitSum) : splitSum;
      const hasSplit = (input !== null || output !== null || cacheRead !== null || cacheWrite !== null) && (splitSum > 0 || effTotal === 0);
      if (!Number.isSafeInteger(effTotal) || effTotal > 1e12) return null;
      return {
        kind: 'direct',
        total: effTotal,
        input: inT,
        output: outT,
        cacheRead: cr,
        cacheWrite: cw,
        reasoning: reas,
        hasSplit
      };
    }

    function attach(sessions, events) {
      const index = new Map();
      const observedKeys = new Set();
      const byYearAgg = new Map();

      function yearAgg(year) {
        let agg = byYearAgg.get(year);
        if (!agg) {
          agg = {
            observedSessions: 0,
            matchedSessions: 0,
            unmatchedSessions: 0,
            withModel: 0,
            withTokens: 0,
            tokens: 0,
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            reasoningTokens: 0,
            byModel: new Map()
          };
          byYearAgg.set(year, agg);
        }
        return agg;
      }

      for (const [sessionKey, rows] of sources) {
        const session = sessions?.get(sessionKey);
        let previous = null;
        let activeModel = null;
        let activeFamily = null;
        let activeMask = 0;
        const messages = new Map();
        const years = new Map();

        for (const row of rows.slice().sort((a, b) => a.ts - b.ts || a.seq - b.seq)) {
          if (row.turn?.excluded?.has(row.turn.id)) continue;
          const year = new Date(row.ts).getFullYear();
          if (!(year >= 2000 && year < 2100)) continue;
          if (!years.has(year)) years.set(year, makeMetric());
          const metric = years.get(year);

          if (row.modelName) {
            activeModel = row.modelName;
            activeFamily = row.familyName;
            activeMask = row.family;
            metric.models |= row.family;
            getBucket(metric, row.modelName, row.familyName);
          } else if (row.family) {
            activeMask = row.family;
            metric.models |= row.family;
          }

          const m = row.record;
          if (!m) continue;

          const effModel = row.modelName || activeModel;
          const effFamily = row.modelName ? row.familyName : activeFamily;
          if (!row.modelName && activeMask) metric.models |= activeMask;
          const bucket = effModel ? getBucket(metric, effModel, effFamily) : null;

          if (m.kind === 'codex') {
            // One cumulative snapshot can recur many times. At a new year or
            // a counter reset use only the latest documented increment.
            let delta = null;
            if (previous && previous.year === year && m.total.total >= previous.total) {
              const dTotal = m.total.total - previous.total;
              if (dTotal > 0) {
                if (m.total.hasSplit && previous.hasSplit) {
                  const dRawIn = Math.max(0, m.total.rawInput - previous.rawInput);
                  const dCacheRead = Math.min(dRawIn, Math.max(0, m.total.cacheRead - previous.cacheRead));
                  const dCacheWrite = Math.max(0, m.total.cacheWrite - previous.cacheWrite);
                  const dOutput = Math.max(0, m.total.output - previous.output);
                  const dReasoning = Math.min(dOutput, Math.max(0, m.total.reasoning - previous.reasoning));
                  const dInput = Math.max(0, dRawIn - dCacheRead - (m.total.cwInRaw ? dCacheWrite : 0));
                  delta = {
                    total: dTotal,
                    input: dInput,
                    output: dOutput,
                    cacheRead: dCacheRead,
                    cacheWrite: dCacheWrite,
                    reasoning: dReasoning,
                    hasSplit: true
                  };
                } else if (m.last && m.last.hasSplit && m.last.total === dTotal) {
                  delta = m.last;
                } else {
                  delta = { total: dTotal, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, hasSplit: false };
                }
              }
            } else if (m.last !== null) {
              delta = m.last.total <= m.total.total ? m.last : m.total;
            }
            if (delta && delta.total > 0) {
              applyDelta(metric, delta, 1);
              applyDelta(bucket, delta, 1);
            }
            previous = {
              year,
              total: m.total.total,
              rawInput: m.total.rawInput,
              cacheRead: m.total.cacheRead,
              cacheWrite: m.total.cacheWrite,
              output: m.total.output,
              reasoning: m.total.reasoning,
              hasSplit: m.total.hasSplit
            };
          } else if (m.kind === 'claude') {
            if (row.key) {
              // Streaming Claude content blocks can repeat a message's usage.
              const old = messages.get(row.key);
              if (!old || m.message > old.value) {
                if (old) {
                  applyDelta(old.metric, old.delta, -1);
                  applyDelta(old.bucket, old.delta, -1);
                }
                const delta = {
                  total: m.message,
                  input: m.input,
                  output: m.output,
                  cacheRead: m.cacheRead,
                  cacheWrite: m.cacheWrite,
                  reasoning: 0,
                  hasSplit: m.hasSplit
                };
                applyDelta(metric, delta, 1);
                applyDelta(bucket, delta, 1);
                messages.set(row.key, { value: m.message, delta, metric, bucket });
              }
            }
          } else if (m.kind === 'direct') {
            if (row.key) {
              const old = messages.get(row.key);
              if (!old || m.total > old.value) {
                if (old) {
                  applyDelta(old.metric, old.delta, -1);
                  applyDelta(old.bucket, old.delta, -1);
                }
                applyDelta(metric, m, 1);
                applyDelta(bucket, m, 1);
                messages.set(row.key, { value: m.total, delta: m, metric, bucket });
              }
            } else if (m.total > 0) {
              applyDelta(metric, m, 1);
              applyDelta(bucket, m, 1);
            }
          }
        }

        const serializedYears = new Map();
        for (const [year, metric] of years) {
          if (!(metric.models || metric.tokens || metric.byModel.size)) continue;
          const out = serializeMetric(metric);
          serializedYears.set(year, out);
          observedKeys.add(sessionKey);

          const agg = yearAgg(year);
          agg.observedSessions++;
          if (session) agg.matchedSessions++;
          else agg.unmatchedSessions++;
          if (out.models || out.byModel.length) agg.withModel++;
          if (out.tokens > 0) {
            agg.withTokens++;
            agg.tokens += out.tokens;
            agg.inputTokens += out.inputTokens;
            agg.outputTokens += out.outputTokens;
            agg.cacheReadTokens += out.cacheReadTokens;
            agg.cacheWriteTokens += out.cacheWriteTokens;
            agg.reasoningTokens += out.reasoningTokens;
          }
          for (const bm of out.byModel) {
            let mb = agg.byModel.get(bm.name);
            if (!mb) {
              mb = {
                name: bm.name,
                family: bm.family,
                sessions: 0,
                tokens: 0,
                inputTokens: 0,
                outputTokens: 0,
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
                reasoningTokens: 0
              };
              agg.byModel.set(bm.name, mb);
            }
            mb.sessions++;
            mb.tokens += bm.tokens;
            mb.inputTokens += bm.inputTokens;
            mb.outputTokens += bm.outputTokens;
            mb.cacheReadTokens += bm.cacheReadTokens;
            mb.cacheWriteTokens += bm.cacheWriteTokens;
            mb.reasoningTokens += bm.reasoningTokens;
          }
        }
        if (session && serializedYears.size) index.set(session, serializedYears);
      }

      const linked = new Set();
      for (const e of events || []) {
        const metric = index.get(e.session)?.get(new Date(e.ts).getFullYear());
        if (!metric || linked.has(metric) || !(metric.models || metric.tokens || metric.byModel.length)) continue;
        e.usage = {
          ...metric,
          byModel: metric.byModel.map(b => ({ ...b }))
        };
        linked.add(metric);
      }

      const byYear = {};
      for (const [year, agg] of byYearAgg) {
        byYear[year] = {
          observedSessions: agg.observedSessions,
          matchedSessions: agg.matchedSessions,
          unmatchedSessions: agg.unmatchedSessions,
          withModel: agg.withModel,
          withTokens: agg.withTokens,
          tokens: agg.tokens,
          inputTokens: agg.inputTokens,
          outputTokens: agg.outputTokens,
          cacheReadTokens: agg.cacheReadTokens,
          cacheWriteTokens: agg.cacheWriteTokens,
          reasoningTokens: agg.reasoningTokens,
          byModel: [...agg.byModel.values()]
            .sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions || a.name.localeCompare(b.name))
        };
      }
      lastSummary = { observedSessions: observedKeys.size, byYear };
      return lastSummary;
    }

    return {
      codex,
      claude,
      kimi,
      direct,
      observe,
      attach,
      observedSessions: () => lastSummary ? lastSummary.observedSessions : sources.size,
      summary: () => lastSummary
    };
  }

  globalThis.WrappedUsage = Object.freeze({ create });
})();
