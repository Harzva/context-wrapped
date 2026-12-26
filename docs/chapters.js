// Read-only yearbook scenes. No encoder, file access or network connection.
(() => {
  'use strict';

  const W = 720, H = 1280, BPM = 112.5;
  const BEAT = 60 / BPM;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
  const INTENT_LABELS = new Set(['查资料','做功能','改细节','排故障','做验证','做内容','发上线','发布部署']);
  const TOPIC_LABELS = new Set(['界面设计','代码工程','模型与智能体','视频与图像','自动化','写作与研究','产品与运营','环境与设备']);
  const PHRASE_LABELS = new Set(['继续','看看','帮我','能不能','可不可以','我觉得','我希望','我想','再来','试试','确认一下','检查一下','看一下','优化一下','再改','为什么','怎么做','有没有','不要','注意','先把','直接','再就是','please','can you','let’s','continue','could you','make sure','how do']);
  const TOOL_LABELS = new Set(['Codex','Claude Code','Kimi Code','ChatGPT','WorkBuddy','Bot Studio','ZCode','Pi','CodeBuddy','OpenCode','Antigravity CLI','Antigravity IDE','Hermes','Grok','Cursor','Gemini CLI','Windsurf','Copilot']);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
  const integer = n => Math.trunc(num(n));
  const digits = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 1});
  const fmt = n => digits.format(num(n));
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mod1 = n => ((n % 1) + 1) % 1;
  const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

  function safeList(raw, allowed, min = 2, limit = 6) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 30).map(row => ({
      name: typeof row?.name === 'string' ? row.name.trim() : '',
      count: Math.max(0, integer(row?.count))
    })).filter(row => allowed.has(row.name) && row.count >= min).slice(0, limit);
  }

  function safeSignature(value) {
    if (!value || typeof value.phrase !== 'string') return null;
    const phrase = value.phrase.trim().replace(/[\r\n\t]+/g, ' ');
    if (!phrase || [...phrase].length > 36 || /[~/\\]|(?:^|\s)(?:Users|Volumes)(?:\s|$)/i.test(phrase)) return null;
    const count = Math.max(0, integer(value.count));
    if (!count) return null;
    return { phrase, count, sessions: Math.max(0, integer(value.sessions)) };
  }

  function makeView(report, isDemo) {
    const year = integer(report.year) || 2026;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInYear = leap ? 366 : 365;
    const daily = Array.from({length: daysInYear}, (_, i) => Math.max(0, num(report.daily?.[i])));
    const hours = Array.from({length: 24}, (_, i) => Math.max(0, num(report.hours?.[i])));
    const months = Array.from({length: 12}, (_, i) => Math.max(0, num(report.months?.[i])));
    const dailyLast = typeof daily.findLastIndex === 'function'
      ? daily.findLastIndex(Boolean)
      : (() => { for (let i = daily.length - 1; i >= 0; i--) if (daily[i]) return i; return -1; })();
    const insight = report.insights && typeof report.insights === 'object' ? report.insights : {};
    const phrases = safeList(insight.phrases, PHRASE_LABELS, 2, 6);
    const intents = safeList(insight.intents, INTENT_LABELS, 2, 6);
    const topics = safeList(insight.topics, TOPIC_LABELS, 2, 6);
    const tools = (Array.isArray(report.tools) ? report.tools : []).slice(0, 24).map(row => ({
      name: typeof row?.name === 'string' && TOOL_LABELS.has(row.name) ? row.name : '其他工具',
      count: Math.max(0, integer(row?.count))
    })).filter(row => row.count > 0).slice(0, 5);
    const computedPeak = daily.reduce((best, v, i, all) => v > all[best] ? i : best, 0);
    const suggestedPeak = insight.peakDay == null ? -1 : integer(insight.peakDay);
    const peakDay = suggestedPeak >= 0 && suggestedPeak < daily.length ? suggestedPeak : (daily[computedPeak] ? computedPeak : -1);
    const signature = safeSignature(report.signature);
    const nudgeCount = Math.max(0, integer(insight.nudges));
    const deepInputs = Math.max(0, integer(insight.deepInputs));
    const deepSessions = Math.max(0, integer(report.depth?.[3]));
    const night = Math.max(0, integer(insight.night || hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4]));
    const median = Math.max(0, num(insight.median));
    const topPhrase = phrases[0] || null;
    const topIntent = intents[0] || null;
    const topTopic = topics[0] || null;
    const topTool = tools[0] || null;
    const maxMonth = Math.max(0, ...months);
    const cutoffDate = dailyLast >= 0 ? new Date(Date.UTC(year, 0, dailyLast + 1)) : null;
    return {
      year, total: Math.max(0, integer(report.total)), days: Math.max(0, integer(report.days)),
      sessions: Math.max(0, integer(report.sessions)), longest: Math.max(0, integer(report.longest)),
      streak: Math.max(0, integer(report.streak)), daily, hours, months, daysInYear, dailyLast, cutoffDate,
      peakDay, peakCount: peakDay >= 0 ? daily[peakDay] : 0, deepInputs, deepSessions,
      deepShare: report.total > 0 ? clamp(Math.round(deepInputs / num(report.total) * 1000)/10, 0, 100) : 0,
      night, median, nudgeCount, signature, topPhrase, topIntent, topTopic, topTool, tools,
      phrases, intents, topics, byline: isDemo || report.archive ? 'Harzva' :
        /^[\p{L}\p{N}_-]{1,18}$/u.test(report.byline || '') ? report.byline : '我的年报', maxMonth
    };
  }

  function tips(r) {
    const x = r.insights || {};
    const pct = (a,b)=>a>0 && a/b<.005 ? '不到 1%' : Math.round(a*100/b)+'%';
    const list = [];
    if (x.nudges >= 3) list.push(['给「继续」加一个终点',fmt(x.nudges)+' 次简短续聊',
      '下次补上停止条件。例如「继续改到手机上不换行，发我前后对比图」。']);
    if (r.longest > 20) list.push(['在长对话里留个书签','最长 '+fmt(r.longest)+' 轮',
      '做完一个阶段，让 AI 写下已定的决定、没解决的问题和下一步。隔天从这里接着做。']);
    if (x.night>=10 && x.night/r.total>=.18) list.push(['把夜里的收尾交给清单',pct(x.night,r.total)+' 的输入在深夜',
      '23 点到次日 5 点前有 '+fmt(x.night)+' 条输入。收工前让 AI 列出明早最需要确认的三件事。']);
    if (x.multiDay>=2) list.push(['把跨日进度写在一起',fmt(x.multiDay)+' 场跨日会话',
      '每次结束时更新一份进度摘要，写清上次做到了哪、这次还有哪些变化。']);
    if (x.repeat>=3) list.push(['把常用指令存成模板','同一句话出现 '+fmt(x.repeat)+' 次',
      '把相同的要求留下来，给目标、输入和交付形式各留一个空位。']);
    if (r.sessions>=5 && r.depth?.[0]/r.sessions>.55) list.push(['把验收要求放进第一句',fmt(r.depth?.[0])+' 场只发了一条消息',
      '对于希望一次完成的请求，先说用途和读者，再给一个合格结果的例子。']);
    if (r.longest>=6 && !list.length) list.push(['试试先定一份提纲','单场最多 '+fmt(r.longest)+' 轮',
      '先把结果拆成几步，逐步核对。下次可以比较，哪些步骤还需要反复说明。']);
    return list;
  }

  // One timing source for the interactive reader and the local MP4. Eight
  // beats make exactly 128 frames and 200 AAC blocks at 48 kHz per chapter.
  const FPS = 30, FRAMES = 128;
  const titles = {
    cover:'年度年轮', phrase:'常说的话', cloud:'心智词云', intent:'协作方向', tools:'常用工具',
    model:'常用模型', tokens:'Token 用量', months:'月度轨迹', calendar:'忙碌时刻', depth:'多轮跟进',
    radar:'协作画像', advice:'下次试试', finale:'年度分享卡'
  };
  const TOYBOX_TITLES = {
    cover:'封面总览', projects:'工程版图', rhythm:'星期节奏', peak:'火力全开', year:'年度热力',
    cloud:'心智词云', radar:'八维画像', hours:'昼夜作息', depth:'对话深度', phrase:'招牌口头禅',
    intent:'意图与主题', tools:'星际舰队', models:'算力账本', advice:'明年小纸条',
    close:'专属年份卡', finale:'专属年份卡'
  };
  const modelNames = new Set(['GPT','Claude','Kimi','Gemini','DeepSeek','Qwen','GLM','Grok','Llama','Hunyuan']);
  const ALLOWED_FAMILIES = new Set(['GPT','Claude','Gemini','Kimi','DeepSeek','Qwen','GLM','Grok','Llama','Hunyuan','Other']);
  const MODEL_PROVIDERS = new Set([
    'openrouter','litellm','openai','anthropic','google','gemini','models','vertex_ai','vertex',
    'moonshot','moonshotai','kimi','kimi-code','deepseek','deepseek-ai','qwen','qwen-vip',
    'dashscope','alibaba','aliyun-token-plan','zai','zai-org','zhipu','zhipuai','bigmodel','thudm',
    'xai','x-ai','meta','meta-llama','hunyuan','tencent','mistral','mistralai','minimax',
    'volcengine','doubao','bytedance','bedrock','azure','together','together_ai','groq',
    'fireworks','fireworks_ai','perplexity','cohere','cloudflare','ollama','lmstudio','vllm',
    'github','copilot','nvidia','microsoft','amazon','stepfun','01-ai','baichuan','baidu',
    'iflytek','sensetime','nousresearch','allenai','magpie','codex','zcode','opencode-go',
    'opencode','coding','custom','proxy'
  ]);
  const KNOWN_MODEL_RE = /^(?:gpt[-.]?\d|chatgpt|o[134](?:[-.]|$)|codex(?:[-.]|$)|claude(?:[-.\d]|$)|gemini(?:[-.\d]|$)|(?:kimi|moonshot|k3(?:\.\d)?)(?:[-.\d]|$)|deepseek(?:[-.\d]|$)|(?:qwen|qwq|qvq)(?:[-.\d]|$)|(?:glm|chatglm|codegeex)(?:[-.\d]|$)|grok(?:[-.\d]|$)|(?:llama|codellama)(?:[-.\d]|$)|(?:hy\d|hunyuan)(?:[-.\d]|$)|minimax(?:[-.\d]|$)|(?:mistral|codestral|devstral)(?:[-.\d]|$)|doubao(?:[-.\d]|$)|space-bunny$)/i;
  const SECRET_MODEL_RE = /(?:^|[_:/-])(?:sk|pk|gh[pousr]|glpat|xox[baprs]|aiza|bearer)[_-]?[a-z0-9]{8,}/i;
  const UUID_MODEL_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const PRIVATE_PATH_RE = /(?:^|[/\\])(?:Users|Volumes|home|private|etc|var|tmp)(?:[/\\]|$)/i;

  function safeModelName(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 64) return null;
    if (/[\s\u0000-\u001f\u007f<>'"\\@?#&=]/.test(trimmed)) return null;
    if (trimmed.includes('://') || trimmed.includes('..') || /^[/.~]/.test(trimmed) || PRIVATE_PATH_RE.test(trimmed)) return null;
    if (SECRET_MODEL_RE.test(trimmed) || UUID_MODEL_RE.test(trimmed) || /\d{10,}/.test(trimmed) || /[a-f0-9]{32,}/i.test(trimmed)) return null;
    if (modelNames.has(trimmed)) return trimmed;
    const P = globalThis.WrappedPricing;
    if (P?.cleanModel) {
      const clean = P.cleanModel(trimmed);
      if (!clean || (P.isKnown && !P.isKnown(trimmed))) return null;
      return clean.length <= 32 ? clean : clean.slice(0, 31) + '…';
    }
    let s = trimmed;
    for (let i = 0; i < 2; i++) {
      const idx = s.indexOf('/');
      if (idx <= 0) break;
      if (!MODEL_PROVIDERS.has(s.slice(0, idx).toLowerCase())) return null;
      s = s.slice(idx + 1);
    }
    if (!s || s.includes('/')) return null;
    s = s.toLowerCase().replace(/^(?:anthropic|meta|amazon|mistral|cohere|deepseek|ai21)\.(?=[a-z0-9])/, '');
    if (!/^[a-z0-9][a-z0-9._-]{0,47}$/i.test(s) || !KNOWN_MODEL_RE.test(s)) return null;
    return s.length <= 32 ? s : s.slice(0, 31) + '…';
  }

  function safeFamily(raw, cleanedName) {
    if (typeof raw === 'string' && ALLOWED_FAMILIES.has(raw.trim())) return raw.trim();
    if (globalThis.WrappedPricing?.family) return globalThis.WrappedPricing.family(cleanedName);
    return 'Other';
  }

  function calcHitRate(cacheRead, input, cacheWrite) {
    const P = globalThis.WrappedPricing;
    if (typeof P?.cacheHitRate === 'function') return P.cacheHitRate(cacheRead, input, cacheWrite);
    const cr = Math.max(0, num(cacheRead)), inp = Math.max(0, num(input)), cw = Math.max(0, num(cacheWrite));
    const prompt = cr + inp + cw;
    return prompt > 0 ? cr / prompt : null;
  }

  function calcCacheSavings(entry, empiricalMix) {
    const P = globalThis.WrappedPricing;
    if (typeof P?.cacheSavings === 'function') {
      return P.cacheSavings(empiricalMix ? { ...entry, empiricalMix } : entry);
    }
    if (!P?.lookup) return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: 'unpriced' };
    const rate = P.lookup(entry.model);
    if (!rate.matched || rate.free) {
      return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: rate.matched ? 'exact' : 'unpriced' };
    }
    const inT = Math.max(0, num(entry.inputTokens)), outT = Math.max(0, num(entry.outputTokens));
    const crT = Math.max(0, num(entry.cacheReadTokens)), cwT = Math.max(0, num(entry.cacheWriteTokens));
    const splitSum = inT + outT + crT + cwT;
    if (splitSum > 0) {
      const est = P.estimate(entry);
      const noCacheUsd = ((inT + crT + cwT) * rate.inputPerM + outT * rate.outputPerM) / 1e6;
      return { savedUsd: Math.max(0, noCacheUsd - est.actualUsd), noCacheUsd, actualUsd: est.actualUsd, hitRate: calcHitRate(crT, inT, cwT), basis: 'exact' };
    }
    const tot = Math.max(0, num(entry.tokens));
    if (tot > 0) {
      const mix = empiricalMix && num(empiricalMix.cacheRead) > 0 ? empiricalMix : P.blendRatio;
      const crEst = tot * Math.max(0, num(mix?.cacheRead));
      const savedUsd = (crEst * Math.max(0, rate.inputPerM - rate.cacheReadPerM)) / 1e6;
      const est = P.estimate(entry);
      return { savedUsd, noCacheUsd: est.actualUsd + savedUsd, actualUsd: est.actualUsd, hitRate: calcHitRate(mix?.cacheRead, mix?.input, mix?.cacheWrite), basis: 'estimated' };
    }
    return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: 'unpriced' };
  }

  function safeModels(rawList, hideCost = false, empiricalMix = null) {
    if (!Array.isArray(rawList)) return [];
    const P = globalThis.WrappedPricing;
    const rows = [];
    for (const item of rawList.slice(0, 80)) {
      if (!item || typeof item !== 'object' || item.isOther) continue;
      const rawName = typeof item.name === 'string' ? item.name.trim() : (typeof item.model === 'string' ? item.model.trim() : '');
      const name = safeModelName(rawName);
      if (!name) continue;
      const count = Math.max(0, integer(item.sessions ?? item.count));
      const inT = Math.max(0, Math.round(num(item.inputTokens)));
      const outT = Math.max(0, Math.round(num(item.outputTokens)));
      const crT = Math.max(0, Math.round(num(item.cacheReadTokens)));
      const cwT = Math.max(0, Math.round(num(item.cacheWriteTokens)));
      const splitSum = inT + outT + crT + cwT;
      const tok = Math.max(Math.max(0, Math.round(num(item.tokens))), splitSum);
      if (count === 0 && tok === 0) continue;

      let est = null;
      if (P?.estimate && !modelNames.has(rawName)) {
        if (splitSum > 0 && tok > splitSum) {
          const estSplit = P.estimate({ model: rawName, tokens: splitSum, inputTokens: inT, outputTokens: outT, cacheReadTokens: crT, cacheWriteTokens: cwT });
          const estRest = P.estimate({ model: rawName, tokens: tok - splitSum });
          est = {
            ...estSplit,
            actualUsd: estSplit.actualUsd + estRest.actualUsd,
            listUsd: estSplit.listUsd + estRest.listUsd,
            basis: estSplit.matched ? 'estimated' : 'unpriced'
          };
        } else {
          est = P.estimate({ model: rawName, tokens: tok, inputTokens: inT, outputTokens: outT, cacheReadTokens: crT, cacheWriteTokens: cwT });
        }
      }

      const free = Boolean(item.free || est?.free);
      const matched = Boolean(est?.matched);
      let actualUsd = est ? Math.max(0, num(est.actualUsd)) : Math.max(0, num(item.costUsd ?? item.usd));
      let listUsd = est ? Math.max(0, num(est.listUsd)) : Math.max(actualUsd, num(item.listUsd));
      if (!matched && num(item.costUsd ?? item.usd) > 0) {
        actualUsd = free ? 0 : Math.max(0, num(item.costUsd ?? item.usd));
        listUsd = Math.max(actualUsd, num(item.listUsd));
      }
      const promptTokens = inT + crT + cwT;
      const cacheHitRate = promptTokens > 0 ? calcHitRate(crT, inT, cwT) : null;
      let cacheSavedUsd = 0;
      if (!hideCost && !free && tok > 0 && !modelNames.has(rawName)) {
        if (splitSum > 0 && tok > splitSum) {
          const savSplit = calcCacheSavings({ model: rawName, tokens: splitSum, inputTokens: inT, outputTokens: outT, cacheReadTokens: crT, cacheWriteTokens: cwT });
          const savRest = calcCacheSavings({ model: rawName, tokens: tok - splitSum }, empiricalMix);
          cacheSavedUsd = Math.max(0, num(savSplit?.savedUsd)) + Math.max(0, num(savRest?.savedUsd));
        } else {
          const sav = calcCacheSavings({ model: rawName, tokens: tok, inputTokens: inT, outputTokens: outT, cacheReadTokens: crT, cacheWriteTokens: cwT }, splitSum > 0 ? null : empiricalMix);
          cacheSavedUsd = Math.max(0, num(sav?.savedUsd));
        }
        if (!matched && cacheSavedUsd === 0 && num(item.cacheSavedUsd) > 0) {
          cacheSavedUsd = Math.max(0, num(item.cacheSavedUsd));
        }
      }
      if (free || hideCost) {
        actualUsd = 0;
        cacheSavedUsd = 0;
        if (hideCost) listUsd = 0;
      }

      const rawBasis = typeof item.basis === 'string' && /^(?:exact|estimated|unpriced)$/.test(item.basis) ? item.basis : null;
      const basis = est?.basis || rawBasis || (splitSum > 0 ? 'exact' : tok > 0 ? 'estimated' : 'unpriced');
      rows.push({
        name,
        family: safeFamily(item.family || est?.family, name),
        count,
        tokens: tok,
        inputTokens: inT,
        outputTokens: outT,
        cacheReadTokens: crT,
        cacheWriteTokens: cwT,
        cacheHitRate,
        cacheSavedUsd,
        actualUsd,
        listUsd,
        free,
        basis
      });
    }
    rows.sort((a, b) => (b.tokens - a.tokens) || (b.count - a.count) || a.name.localeCompare(b.name));
    return rows;
  }

  function details(report) {
    const x = report.insights && typeof report.insights === 'object' ? report.insights : {};
    const original = report.archive && typeof report.archive === 'object' ? report.archive : null;
    const P = globalThis.WrappedPricing;
    const fx = P?.FX_CNY || 7.25;
    const pricingHidden = Boolean(report.pricingHidden || report.sharePrefs?.pricing === false);

    const rawSource = original
      ? (Array.isArray(original.models) && original.models.length
        ? original.models
        : (original.model ? [{ name: original.model, count: original.modelCount }] : []))
      : (Array.isArray(x.models) ? x.models : []);
    const models = safeModels(rawSource, pricingHidden, original?.empiricalMix || null);

    const topModels = [];
    const seenNames = new Set();
    for (const row of models) {
      if (seenNames.has(row.name)) continue;
      seenNames.add(row.name);
      if (topModels.length < 5) topModels.push(row);
    }

    const model = topModels[0] || null;
    const leadBySessions = models.slice().sort((a, b) => (b.count - a.count) || (b.tokens - a.tokens))[0] || null;
    const modelTotalCount = Math.max(seenNames.size, Math.max(0, integer(original?.modelTotalCount)));
    const modelSessions = Math.max(0, integer(original?.withModel ?? x.modelSessions));
    const tokenSessions = Math.max(0, integer(original?.withTokens ?? x.tokenSessions));
    const summedTokens = models.reduce((s, m) => s + m.tokens, 0);
    const tokens = Math.max(0, Math.round(num(original?.tokens ?? x.tokens))) || summedTokens;
    const peakTokens = Math.max(0, Math.round(num(original?.peak ?? original?.peakTokens ?? x.peakTokens)));

    const splitIn = models.reduce((s, m) => s + m.inputTokens, 0);
    const splitOut = models.reduce((s, m) => s + m.outputTokens, 0);
    const splitCr = models.reduce((s, m) => s + m.cacheReadTokens, 0);
    const splitCw = models.reduce((s, m) => s + m.cacheWriteTokens, 0);
    const tbSrc = original?.tokenBreakdown || x.tokenBreakdown;
    const tbCr = Math.max(0, Math.round(num(tbSrc?.cacheRead ?? tbSrc?.cacheReadTokens))) || splitCr;
    const tbIn = Math.max(0, Math.round(num(tbSrc?.input ?? tbSrc?.inputTokens))) || splitIn;
    const tbOut = Math.max(0, Math.round(num(tbSrc?.output ?? tbSrc?.outputTokens))) || splitOut;
    const tbCw = Math.max(0, Math.round(num(tbSrc?.cacheWrite ?? tbSrc?.cacheWriteTokens))) || splitCw;
    const tbTotal = tbCr + tbIn + tbOut + tbCw;

    let tokenMix = null;
    if (tbTotal > 0) {
      tokenMix = { exact: true, cacheRead: tbCr, input: tbIn, output: tbOut, cacheWrite: tbCw, total: tbTotal };
    } else if (original?.empiricalMix && num(original.empiricalMix.sampleTokens) > 0) {
      const emp = original.empiricalMix;
      const eCr = Math.max(0, num(emp.cacheRead));
      const eIn = Math.max(0, num(emp.input));
      const eOut = Math.max(0, num(emp.output));
      const eCw = Math.max(0, num(emp.cacheWrite));
      const eSum = eCr + eIn + eOut + eCw;
      if (eSum > 0) {
        tokenMix = {
          exact: false,
          cacheRead: eCr,
          input: eIn,
          output: eOut,
          cacheWrite: eCw,
          total: eSum,
          sampleTokens: Math.round(num(emp.sampleTokens)),
          toolsCount: Math.max(0, integer(emp.toolsCount))
        };
      }
    }

    const summedActualUsd = pricingHidden ? 0 : models.reduce((s, m) => s + m.actualUsd, 0);
    const summedListUsd = pricingHidden ? 0 : models.reduce((s, m) => s + m.listUsd, 0);
    const summedSavedUsd = pricingHidden ? 0 : models.reduce((s, m) => s + m.cacheSavedUsd, 0);
    const totalCostUsd = pricingHidden ? 0 : (summedActualUsd > 0 ? summedActualUsd : Math.max(0, num(original?.totalCostUsd ?? x.totalCostUsd)));
    const totalListUsd = pricingHidden ? 0 : (summedListUsd > 0 ? summedListUsd : Math.max(totalCostUsd, num(original?.totalListUsd ?? x.totalListUsd)));
    const totalCacheSavedUsd = pricingHidden ? 0 : (summedSavedUsd > 0 ? summedSavedUsd : Math.max(0, num(original?.totalCacheSavedUsd ?? x.totalCacheSavedUsd)));
    const displayUsd = totalCostUsd > 0 ? totalCostUsd : totalListUsd;
    const displayCny = displayUsd * fx;
    const mixPromptTotal = tokenMix ? tokenMix.cacheRead + tokenMix.input + tokenMix.cacheWrite : 0;
    const cacheHitRate = tokenMix && mixPromptTotal > 0
      ? calcHitRate(tokenMix.cacheRead, tokenMix.input, tokenMix.cacheWrite)
      : null;
    const cacheHitExact = Boolean(tokenMix?.exact && cacheHitRate !== null);
    const exactCount = models.filter(m => m.tokens > 0 && !m.free && m.basis === 'exact').length;
    const estimatedCount = models.filter(m => m.tokens > 0 && !m.free && m.basis === 'estimated').length;
    const costBasisNote = totalCostUsd <= 0 && totalListUsd > 0
      ? '免费档 API 等价参考'
      : (exactCount > 0 && estimatedCount === 0
        ? '实测输入/缓存/输出拆分'
        : (exactCount > 0 && estimatedCount > 0 ? '实测拆分 + 缓存估算' : '按实测缓存比例折算'));

    const createdSessions = Math.max(
      Math.max(0, integer(report.sessions)),
      Math.max(0, integer(original?.totalSessions ?? original?.sessions ?? report.createdSessions ?? x.createdSessions))
    );
    const totalChars = Math.max(0, Math.round(num(x.totalChars ?? original?.totalChars ?? report.totalChars)));
    const totalWords = Math.max(0, Math.round(num(x.totalWords ?? original?.totalWords ?? report.totalWords)));
    const avgLength = Math.max(0, Math.round(num(x.avgLength))) || (totalChars > 0 && report.total > 0 ? Math.round(totalChars / num(report.total)) : 0);

    const rawSourceName = original?.pricingSource || x.pricingSource || P?.source || 'LiteLLM';
    const pricingSource = typeof rawSourceName === 'string' && /^[a-z0-9 ._-]{1,24}$/i.test(rawSourceName.trim()) ? rawSourceName.trim() : 'LiteLLM';
    const rawDate = original?.pricingDate || x.pricingDate || P?.updated || '2026-12';
    const pricingDate = typeof rawDate === 'string' && /^20\d{2}-\d{2}$/.test(rawDate.trim()) ? rawDate.trim() : '2026-12';

    const rawPf = report.portfolio || x.portfolio || original?.portfolio;
    const pfProjects = Math.max(0, integer(rawPf?.totalProjects));
    const pfWebsites = Math.max(0, integer(rawPf?.deliverables?.websites));
    const pfSoftware = Math.max(0, integer(rawPf?.deliverables?.software));
    const pfTools = Math.max(0, integer(rawPf?.deliverables?.agentTools ?? rawPf?.deliverables?.tools));
    const portfolio = pfProjects > 0 || pfWebsites > 0 || pfSoftware > 0 || pfTools > 0
      ? { totalProjects: pfProjects, websites: pfWebsites, software: pfSoftware, agentTools: pfTools }
      : null;

    const words = (x.wordCloud || []).filter(w=>w.count>=2 && /^[\p{Script=Han}a-z0-9]{1,18}$/iu.test(w.name));
    const radar = x.radar?.length===8 ? x.radar : [];
    return {
      words, radar, model, models, topModels, leadBySessions, modelTotalCount,
      modelSessions, tokenSessions, tokens, peakTokens, tokenMix,
      cacheHitRate, cacheHitExact, totalCacheSavedUsd,
      totalCostUsd, totalListUsd, displayUsd, displayCny, costBasisNote, fx,
      pricingSource, pricingDate, pricingHidden, portfolio,
      createdSessions, totalChars, totalWords, avgLength,
      archive: original?.sessions, tips: tips(report)
    };
  }
  function plan(report) {
    const view = makeView(report), d = details(report);
    const cloud = d.words.length>=3;
    const enabled = {
      cover:true, phrase:true, cloud, intent:!!(view.topIntent || view.topTopic),
      tools:!!view.topTool && view.topTool.name!=='其他工具',
      model:d.model && d.modelSessions>0, tokens:d.tokens>0 && d.tokenSessions>0,
      months:view.months.filter(Boolean).length>1, calendar:true, depth:true,
      radar:d.radar.filter(a=>a.count>0).length>=2, advice:d.tips.length>0, finale:true
    };
    const isToybox = Boolean(
      globalThis.WrappedToyboxScenes?.render &&
      globalThis.WrappedThemes?.get?.(report.theme)?.id === 'toybox'
    );
    let scenes;
    if (isToybox) {
      const hasExtra = Boolean(globalThis.WrappedToyboxExtraScenes?.render);
      const closingKey = hasExtra ? 'close' : 'finale';
      if (report.short) {
        scenes = ['cover','projects','rhythm','peak','year',closingKey];
      } else if (hasExtra) {
        const hasDepth = (Array.isArray(report.depth) && report.depth.some(n => num(n) > 0))
          || view.longest > 0 || d.totalChars > 0;
        const extraEnabled = {
          cloud: enabled.cloud,
          radar: enabled.radar,
          hours: view.hours.some(h => h > 0),
          depth: hasDepth,
          phrase: Boolean(view.signature || view.nudgeCount >= 3 || view.topPhrase),
          intent: enabled.intent,
          tools: Boolean(enabled.tools || view.tools.length > 0),
          models: Boolean(enabled.model || enabled.tokens),
          advice: enabled.advice
        };
        const extras = ['cloud','radar','hours','depth','phrase','intent','tools','models','advice']
          .filter(k => extraEnabled[k]);
        scenes = ['cover','projects','rhythm','peak','year',...extras,'close'];
      } else {
        const extras = ['phrase','cloud','tools','model','tokens','depth','radar'].filter(k=>enabled[k]);
        scenes = ['cover','projects','rhythm','peak','year',...extras,'finale'];
      }
    } else {
      scenes = report.short
        ? ['cover','phrase',cloud?'cloud':enabled.intent?'intent':enabled.tools?'tools':'months','calendar','depth','finale'].filter(k=>enabled[k])
        : Object.keys(titles).filter(k=>enabled[k]);
    }
    // Keep the existing spoken-phrase scene when it has its own evidence.
    if (!report.short && globalThis.WrappedLanguages?.ranking(report).length) {
      const at = scenes.findIndex(key => ['phrase','intent','tools','advice','finale','close'].includes(key));
      scenes.splice(at < 0 ? scenes.length - 1 : at, 0, 'languages');
    }
    const frames = scenes.length*FRAMES;
    const labels = scenes.map(k=>{
      if (k==='languages') return '编程语言榜';
      if (isToybox && TOYBOX_TITLES[k]) return TOYBOX_TITLES[k];
      return k==='phrase' && !view.signature && view.nudgeCount<3 && !view.topPhrase ? '对话的开头' : titles[k];
    });
    return {scenes,labels,frames,duration:frames/FPS,step:FRAMES/FPS,fps:FPS};
  }

  // Pack once using actual glyph widths. Never reposition type during playback.
  function layoutCloud(ctx,words,width=592,height=584,limit=36) {
    if (!words?.length) return [];
    const placed = [], max = words[0].count, min = words[Math.min(limit,words.length)-1].count;
    ctx.save();
    for (const item of words.slice(0,limit)) {
      const weight = item.count>=.6*max ? 650 : 550;
      const t = max===min ? .34 : (item.count-min)/(max-min);
      let size = Math.round(29+61*Math.pow(t,.85));
      let box;
      for (;size>=26 && !box;size-=4) {
        ctx.font=font(size,weight);
        const w=Math.ceil(ctx.measureText(item.name).width)+18, h=Math.ceil(size*1.14)+9;
        if (w>width) continue;
        for (let i=0;i<1700;i++) {
          const a=i*.88, r=8.4*Math.sqrt(i);
          const x=Math.round(width/2+r*Math.cos(a)), y=Math.round(height/2+r*Math.sin(a)*height/width);
          if (x-w/2<0 || x+w/2>width || y-h/2<0 || y+h/2>height) continue;
          if (placed.some(b=>Math.abs(x-b.x)*2<w+b.w && Math.abs(y-b.y)*2<h+b.h)) continue;
          box={...item,x,y,w,h,size,weight};
          break;
        }
      }
      if (box) placed.push(box);
    }
    ctx.restore();
    return placed;
  }
  function radarPoints(rows,radius) {
    const peak=Math.max(1,...rows.map(a=>a.count));
    return rows.map(({name,count},i)=>{
      const a=i*Math.PI/4-Math.PI/2;
      return {name,count,r:count/peak,x:Math.cos(a)*radius,y:Math.sin(a)*radius};
    });
  }
  const tokenLabel = n => {
    const v = Math.max(0, num(n));
    if (globalThis.WrappedPricing?.formatTokens) return globalThis.WrappedPricing.formatTokens(v);
    return v>=1e8 ? (v/1e8).toFixed(2)+' 亿' : v>=1e4 ? (v/1e4).toFixed(1)+' 万' : fmt(v);
  };
  const charsLabel = n => {
    const v = Math.max(0, num(n));
    return v >= 1e4 ? (v / 1e4).toFixed(1) + ' 万字' : fmt(Math.round(v)) + ' 字';
  };
  const usdLabel = n => {
    const v = Math.max(0, num(n));
    if (globalThis.WrappedPricing?.formatUsd) return globalThis.WrappedPricing.formatUsd(v);
    if (v <= 0) return '$0';
    if (v < 0.01) return '<$0.01';
    return v < 1000 ? '$' + v.toFixed(2) : '$' + Math.round(v).toLocaleString('en-US');
  };
  const cnyLabel = n => {
    const v = Math.max(0, num(n));
    if (globalThis.WrappedPricing?.formatCny) return globalThis.WrappedPricing.formatCny(v);
    if (v <= 0) return '¥0';
    if (v < 0.1) return '<¥0.1';
    if (v < 100) return '¥' + v.toFixed(2);
    return v >= 1e4 ? '¥' + (v / 1e4).toFixed(2) + ' 万' : '¥' + Math.round(v).toLocaleString('zh-CN');
  };
  const ratio = (n,d) => {
    if (!(d > 0) || !(n > 0)) return '0%';
    return n/d<.0005 ? '不到 0.1%' : fmt(n/d*100)+'%';
  };
  const hitRateLabel = rate => {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) return '—';
    const p = rate * 100;
    if (p <= 0) return '0%';
    if (p < 0.1) return '<0.1%';
    if (p >= 100) return '100%';
    if (p >= 99.95) return '99.9%';
    return p.toFixed(1) + '%';
  };


  function create(canvas, report, isDemo) {
    const C = WrappedThemes.get(report.theme);
    const DAY_COLORS = [C.violet,C.orchid,C.aqua];
    const timeline = plan(report);
    const ctx = canvas.getContext('2d',{alpha:false});
    const view = {...makeView(report, isDemo),...details(report)};
    view.signal = buildSignal(view.daily);
    view.traceFactory = globalThis.ringTraces(view.signal,C.ring);
    view.layout = layoutCloud(ctx,view.words);

    function text(ctx, value, x, y, size, color = C.ink, weight = 400, align = 'left', alpha = 1) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.font = font(size, weight);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(value ?? ''), x, y);
      ctx.restore();
    }

    function fitText(ctx, value, x, y, maxWidth, size, minSize = 26, color = C.ink, weight = 500, align = 'left') {
      let chosen = size;
      ctx.save();
      while (chosen > minSize) {
        ctx.font = font(chosen, weight);
        if (ctx.measureText(value).width <= maxWidth) break;
        chosen -= 1;
      }
      ctx.restore();
      text(ctx, value, x, y, chosen, color, weight, align);
      return chosen;
    }

    function wrapLines(ctx, value, maxWidth, size, weight = 500, maxLines = 3) {
      const input = String(value ?? '').replace(/\s+/g, ' ').trim();
      if (!input) return [];
      ctx.save(); ctx.font = font(size, weight);
      const lines = [];
      let line = '';
      for (const char of [...input]) {
        const test = line + char;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line); line = char;
        } else line = test;
      }
      if (line) lines.push(line);
      ctx.restore();
      if (lines.length <= maxLines) return lines;
      const shortened = lines.slice(0, maxLines);
      let last = shortened[maxLines - 1];
      ctx.save(); ctx.font = font(size, weight);
      while (last && ctx.measureText(last + '…').width > maxWidth) last = [...last].slice(0, -1).join('');
      ctx.restore();
      shortened[maxLines - 1] = last + '…';
      return shortened;
    }

    function wrapped(ctx, value, x, y, maxWidth, size, lineHeight, color = C.ink, weight = 500, maxLines = 3) {
      const lines = wrapLines(ctx, value, maxWidth, size, weight, maxLines);
      lines.forEach((line, index) => text(ctx, line, x, y + index * lineHeight, size, color, weight));
      return lines.length;
    }

    function rule(ctx, x1, y, x2, color = C.line, alpha = .72, width = 1) {
      ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore();
    }

    function circle(ctx, x, y, r, color, alpha = 1, width = 1, fill = false) {
      ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = color; ctx.fill(); }
      else { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
      ctx.restore();
    }

    function drawBackdrop(ctx, scene, seconds) {
      WrappedThemes.paint(ctx,C,W,H,seconds,scene,Math.exp(-7*mod1(seconds/BEAT)));
      if (C.id!=='aurora') return;
      ctx.save();
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.globalAlpha = .22;
      for (let i = 0; i < 5; i++) {
        const y = 210 + i * 211;
        ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(664, y); ctx.stroke();
      }
      ctx.globalAlpha = .13;
      ctx.beginPath(); ctx.moveTo(72, 119); ctx.lineTo(648, 119); ctx.stroke();
      ctx.restore();

      // A restrained, beat-led orbit in the safe margin; it never competes with text.
      const phase = mod1(seconds * BPM / 60);
      circle(ctx, 360, 630, 326 + Math.sin(phase * Math.PI * 2) * 2, C.violet, .06, 1);
      circle(ctx, 360, 630, 306, C.aqua, .035, 1);
      ctx.save(); ctx.globalAlpha = .14; ctx.fillStyle = C.orchid;
      const y = 170 + scene * 3;
      ctx.fillRect(72, y, 4, 42); ctx.restore();
    }

    function drawHeader(ctx, view, section, seconds) {
      const pulse = .6 + .4 * Math.exp(-7 * mod1(seconds * BPM / 60));
      circle(ctx, 78, 72, 13, C.aqua, .95, 1.2);
      circle(ctx, 78, 72, 7, C.orchid, pulse, 0, true);
      text(ctx, 'Context Wrapped', 103, 79, 20, C.pale, 650);
      const tag = view.byline;
      fitText(ctx, tag, 648, 79, 332, 20, 16, C.aqua, 600, 'right');
      rule(ctx, 72, 119, 648, C.line, .8);
      const cutoff = view.cutoffDate;
      const cutoffText = cutoff
        ? `统计截至 ${cutoff.getUTCFullYear()} 年 ${cutoff.getUTCMonth() + 1} 月 ${cutoff.getUTCDate()} 日`
        : `统计截至 ${view.year} 年（暂无活动日）`;
      text(ctx, cutoffText, 72, 1206, 19, C.muted, 450);
      text(ctx, section, 648, 1206, 19, C.muted, 500, 'right');
    }

    function monthStarts(year) {
      const starts = [];
      for (let m = 0; m <= 12; m++) starts.push((Date.UTC(year, m) - Date.UTC(year, 0)) / 86400000);
      return starts;
    }

    function buildSignal(daily) {
      const max = Math.max(1, ...daily);
      return daily.map(value => Math.sqrt(Math.max(0, value) / max));
    }

    function drawExternalTraces(ctx, factory, time, beat, scale, cx, cy) {
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-450, -340);
      let open = false;
      factory(time, beat,
        (x, y, start) => {
          if (start || !open) { ctx.beginPath(); ctx.moveTo(x, y); open = true; }
          else ctx.lineTo(x, y);
        },
        color => {
          if (!open) return;
          ctx.closePath(); ctx.strokeStyle = color; ctx.globalAlpha = .84; ctx.lineWidth = 1.45; ctx.stroke(); open = false;
        });
      ctx.restore();
    }

    function drawWheel(ctx, view, seconds, cx = 360, cy = 750, scale = .73, center = true, opacity = 1) {
      ctx.save(); ctx.globalAlpha *= opacity;
      const beatPhase = mod1(seconds * BPM / 60);
      const beat = Math.exp(-7 * beatPhase);
      // Month marks and day ticks remain fixed while the inner contours drift.
      circle(ctx, cx, cy, 262 * scale, C.line, .78, 1.1);
      circle(ctx, cx, cy, 252 * scale, C.line, .35, .8);
      const starts = monthStarts(view.year), signal = view.signal;
      for (let i = 0; i < view.daysInYear; i++) {
        const angle = Math.PI * 2 * i / view.daysInYear - Math.PI / 2;
        const strength = signal[i];
        const r1 = 258, r2 = 262 + strength * 31;
        const color = strength ? DAY_COLORS[starts.findIndex(day=>day>i)%3] : C.line;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r1 * scale, cy + Math.sin(angle) * r1 * scale);
        ctx.lineTo(cx + Math.cos(angle) * r2 * scale, cy + Math.sin(angle) * r2 * scale);
        ctx.strokeStyle = color; ctx.globalAlpha = opacity * (strength ? .82 : .28); ctx.lineWidth = 1.45 * scale; ctx.stroke();
      }
      ctx.globalAlpha = opacity;
      const traceFactory = view.traceFactory;
      drawExternalTraces(ctx, traceFactory, seconds, beat, scale, cx, cy);

      for (let m = 0; m < 12; m++) {
        const mid = (starts[m] + starts[m + 1]) / 2;
        const a = Math.PI * 2 * mid / view.daysInYear - Math.PI / 2;
        const x = cx + Math.cos(a) * 294 * scale, y = cy + Math.sin(a) * 294 * scale;
        text(ctx, String(m + 1).padStart(2, '0'), x, y + 4, 15, C.muted, 500, 'center', opacity);
      }
      if (center) {
        const r = 72 * scale;
        circle(ctx, cx, cy, r, C.bg, 1, 0, true);
        circle(ctx, cx, cy, r, C.orchid, .85, 1.1);
        text(ctx, String(view.year), cx, cy - 24 * scale, 15, C.aqua, 600, 'center', opacity);
        text(ctx, fmt(view.days), cx, cy + 15 * scale, 43 * scale, C.ink, 620, 'center');
        text(ctx, '活跃日', cx, cy + 34 * scale, 15, C.orchid, 500, 'center', opacity);
      }
      ctx.restore();
    }

    function chapter(ctx, name, progress = 0) {
      text(ctx, name, 72, 164, 21, C.aqua, 560);
      const trackX = 72, trackY = 184, trackW = 576;
      rule(ctx, trackX, trackY, trackX + trackW, C.dim, .48, 1);
      ctx.save(); ctx.fillStyle = C.orchid; ctx.fillRect(trackX, trackY - 1, Math.max(2, trackW * clamp(progress, .05, 1)), 2); ctx.restore();
    }

    function drawStatsRow(ctx, items, y, options = {}) {
      const left = options.left ?? 72, totalW = options.width ?? 576;
      const colW = totalW / items.length;
      items.forEach((item, i) => {
        const x = left + i * colW;
        const pad = i ? 20 : 0;
        const maxW = Math.max(140, colW - pad - 12);
        if (i) {
          ctx.save(); ctx.strokeStyle = C.line; ctx.globalAlpha = .8; ctx.beginPath(); ctx.moveTo(x, y - 50); ctx.lineTo(x, y + 15); ctx.stroke(); ctx.restore();
        }
        fitText(ctx, item.value, x + pad, y, maxW, options.valueSize ?? 34, 20, item.color ?? C.ink, 600, 'left');
        fitText(ctx, item.label, x + pad, y + 31, maxW, 21, 16, C.muted, 450, 'left');
      });
    }

    function drawCover(ctx, view, seconds, progress) {
      chapter(ctx, `${view.year} · 年度协作年轮`, progress);
      text(ctx, '我和 AI 的', 72, 272, 67, C.ink, 600, 'left');
      text(ctx, '一年。', 72, 350, 67, C.ink, 600, 'left');
      const hasScale = view.createdSessions > view.sessions || view.totalChars > 0;
      const subtitle = view.createdSessions > view.sessions && view.totalChars > 0
        ? `${fmt(view.total)} 条输入 · ${charsLabel(view.totalChars)} · ${fmt(view.sessions)} 场文字对话`
        : (view.totalChars > 0
          ? `${fmt(view.sessions)} 场对话 · ${fmt(view.total)} 条输入 · ${charsLabel(view.totalChars)}`
          : `${fmt(view.sessions)} 场对话 · ${fmt(view.total)} 条输入`);
      fitText(ctx, subtitle, 74, 401, 574, hasScale ? 25 : 26, 17, C.muted, 500);
      drawWheel(ctx, view, seconds, 360, hasScale ? 718 : 731, hasScale ? .89 : .93, true, 1);
      if (hasScale) {
        drawStatsRow(ctx, [
          {value: fmt(view.createdSessions), label: view.createdSessions > view.sessions ? '总建会话' : '场会话', color: C.aqua},
          view.totalChars > 0
            ? {value: charsLabel(view.totalChars), label: '用户输入', color: C.orchid}
            : {value: fmt(view.sessions), label: '文字会话', color: C.orchid},
          {value: fmt(view.streak) + ' 天', label: '最长连续', color: C.ink}
        ], 1054, {valueSize: 36});
        const parts = [`最长单场 ${fmt(view.longest)} 轮`];
        if (view.avgLength > 0) parts.push(`均条 ${fmt(view.avgLength)} 字`);
        if (view.totalChars >= 50000) parts.push(`≈ ${(view.totalChars / 100000).toFixed(1)} 本 10 万字长篇`);
        fitText(ctx, parts.join(' · '), 72, 1140, 576, 21, 16, C.muted, 450);
      } else {
        drawStatsRow(ctx, [
          {value: fmt(view.days), label: '活跃日', color: C.aqua},
          {value: fmt(view.streak), label: '最长连续天数', color: C.orchid},
          {value: fmt(view.longest), label: '最长单场输入', color: C.ink}
        ], 1065, {valueSize: 38});
      }
    }

    function quoteLines(phrase, ctx, maxWidth, size) {
      const comma = phrase.indexOf('，') >= 0 ? phrase.indexOf('，') : phrase.indexOf(',');
      if (comma > 0 && comma <= 8 && phrase.length-comma<=10 && comma < phrase.length - 1) {
        return [`「${phrase.slice(0, comma + 1)}`, `${phrase.slice(comma + 1)}」`];
      }
      return wrapLines(ctx, `「${phrase}」`, maxWidth, size, 600, 2);
    }

    function drawRibbon(ctx, seconds, cy, count) {
      // Counter-moving standing waves connect the type to the beat.
      const t = seconds * Math.PI / BEAT, a = Math.sin(t)*.5+.5;
      const colors = [C.aqua,C.ring[4],C.ring[2],C.orchid];
      const shift = (count % 19) * .15;
      for (let k=0;k<46;k++) {
        const f = k/45;
        ctx.beginPath();
        for (let x=-8;x<=W+8;x+=4) {
          const dx = x/W;
          const envelope = 1-.24*Math.cos(dx*Math.PI);
          const h = (70 + 14*a)*Math.sin(5.7*dx + 3.3*f - t*.42 + shift)
            + 38*Math.sin(10*dx - 2.8*f + t*.29) + 12*Math.sin(16*dx + t*.22 + f);
          const y = cy + (f-.5)*139 + h*envelope;
          if (x === -8) ctx.moveTo(x,y); else ctx.lineTo(x,y);
        }
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = colors[Math.floor(f*3.999)];
        ctx.globalAlpha = .36 + .4*Math.sin(Math.PI*f);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawSignatureScene(ctx, view, seconds, progress) {
      chapter(ctx, view.signature || view.nudgeCount >= 3 || view.topPhrase ? '常说的话' : '对话的开头',progress);
      if (view.signature) {
        const lines = quoteLines(view.signature.phrase,ctx,555,54);
        text(ctx,'我对 AI 说过',72,281,34,C.muted,550);
        let y=397;
        lines.forEach((line,i)=>{
          fitText(ctx,line,68,y,558,65,32,i ? C.orchid : C.ink,650,'left');
          y+=85;
        });
        fitText(ctx,fmt(view.signature.count)+' 次',72,652,540,103,55,C.aqua,650,'left');
        text(ctx,'同一句话，出现在 '+fmt(view.signature.sessions)+' 场对话里。',74,707,25,C.ink,500);
        if (view.nudgeCount>=3) fitText(ctx,'另外 '+fmt(view.nudgeCount)+' 次，我只说了「继续」或类似的话。',74,761,574,23,18,C.muted,500);
      } else if (view.nudgeCount >= 3 || view.topPhrase) {
        const nudge = view.nudgeCount>=3;
        const phrase = nudge ? '继续' : view.topPhrase.name;
        text(ctx,nudge?'我只说了一句':'我常用的词',72,300,40,C.ink,550);
        fitText(ctx,'「'+phrase+'」',60,460,555,102,36,C.orchid,650,'left');
        fitText(ctx,fmt(nudge?view.nudgeCount:view.topPhrase.count)+' 次',72,644,560,88,39,C.aqua,640,'left');
        text(ctx,nudge?'包括 continue 等意思相近的短句。':'按提到这个词的短消息计数。',74,701,26,C.muted,500);
      } else {
        text(ctx,'打开一场新对话',72,298,43,C.ink,560);
        fitText(ctx,fmt(view.sessions)+' 次',72,468,558,96,40,C.aqua,650,'left');
        const follows=view.total-view.sessions;
        text(ctx,follows ? '第一句之后，我又问了' : '每一次，都从一句话开始。',72,608,30,C.ink,500);
        if (follows) fitText(ctx,fmt(follows)+' 次',72,728,555,76,38,C.orchid,600,'left');
      }
      drawRibbon(ctx,seconds,960,view.signature?.count || view.nudgeCount || view.total);
    }

    function drawIntentScene(ctx, view, seconds, progress) {
      const primary = view.topIntent || view.topTopic;
      const rows = view.topIntent ? view.intents : view.topics;
      chapter(ctx, '聊得最多的事',progress);
      text(ctx,view.topIntent?'我最常请 AI':'我最常聊到',72,295,43,C.ink,550);
      fitText(ctx,primary.name,67,435,555,106,45,C.orchid,640,'left');
      text(ctx,fmt(primary.count)+' 条消息提到这件事。',74,500,28,C.ink,500);
      if (view.topTopic && view.topIntent) {
        text(ctx,'常聊的主题',74,621,24,C.muted,500);
        fitText(ctx,view.topTopic.name,72,691,556,46,30,C.aqua,550,'left');
      }
      const peak = Math.max(1,...rows.map(row=>row.count));
      rows.slice(0,4).forEach((row,i)=>{
        const y = 800 + i*88;
        text(ctx,row.name,72,y,24,C.ink,500);
        text(ctx,fmt(row.count)+' 条',628,y,23,C.pale,500,'right');
        const rise = .18+.82*ease((seconds/BEAT-i*.23)/1.35);
        const width = 556*row.count/peak*rise;
        ctx.fillStyle = C.dim2; ctx.fillRect(72,y+20,556,8);
        ctx.fillStyle = [C.aqua,C.orchid,C.violet,C.aqua][i];
        ctx.fillRect(72,y+20,width,8);
        if (width>8) circle(ctx,72+width, y+24,5+2*Math.sin(seconds*6-i),C.ink,.87,0,true);
      });
    }


    function drawCalendarScene(ctx, view, seconds, progress) {
      chapter(ctx, '最忙的时刻', progress);
      text(ctx, '最忙的那一天', 72, 258, 43, C.ink, 560, 'left');
      if (view.peakDay >= 0) {
        const date = new Date(Date.UTC(view.year, 0, view.peakDay + 1));
        const dateText = `${String(date.getUTCMonth() + 1).padStart(2,'0')} · ${String(date.getUTCDate()).padStart(2,'0')}`;
        fitText(ctx,dateText,72,401,317,97,64,C.ink,600);
        text(ctx, `${fmt(view.peakCount)} 条输入`, 77, 470, 27, C.aqua, 560, 'left');
        text(ctx, `${date.getUTCMonth() + 1} 月的每日轨迹`, 76, 560, 23, C.muted, 450);
        drawPeakMonth(ctx, view, date.getUTCMonth(), view.peakDay, seconds, 660);
      } else {
        text(ctx, '这一年还没有可识别的活跃日。', 72, 410, 27, C.ink, 520);
      }
      drawHourDial(ctx, view, seconds, 527, 351);
      text(ctx, '这一年，深夜发出的消息', 72, 883, 28, C.muted, 450);
      text(ctx, fmt(view.night)+' 条', 72, 1004, 85, C.orchid, 580, 'left');
      text(ctx, '23:00 至次日 04:59', 75, 1057, 25, C.muted, 450);

    }

    function drawHourDial(ctx, view, seconds, cx, cy) {
      const max = Math.max(1, ...view.hours), peak = view.hours.reduce((best, value, index, all) => value > all[best] ? index : best, 0);
      const beat = seconds * BPM * Math.PI * 2 / 60;
      circle(ctx, cx, cy, 114, C.violet, .65, 1);
      for (let hour = 0; hour < 24; hour++) {
        const angle = hour / 24 * Math.PI * 2 - Math.PI / 2;
        const strength = view.hours[hour] / max;
        const motion = .86 + .14 * ((Math.sin(beat - hour * .55) + 1) / 2);
        const inner = 69, outer = inner + Math.max(3, 39 * strength * motion);
        ctx.save(); ctx.globalAlpha = hour === peak ? 1 : .46 + .4 * strength;
        ctx.strokeStyle = hour === peak ? C.aqua : (hour < 6 || hour >= 22 ? C.orchid : C.violet);
        ctx.lineWidth = hour === peak ? 2.4 : 1.7;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer); ctx.stroke(); ctx.restore();
      }
      const hour = String(peak).padStart(2,'0');
      text(ctx, hour+' 时', cx, cy + 1, 27, C.ink, 600, 'center');
      text(ctx, '最活跃', cx, cy + 34, 21, C.muted, 450, 'center');
    }

    function drawPeakMonth(ctx, view, month, peakDay, seconds, y) {
      const starts = monthStarts(view.year), first = starts[month], days = starts[month + 1] - first;
      const left = 72, width = 576, gap = 4, barW = (width - gap * (days - 1)) / days;
      const max = Math.max(1, ...view.daily.slice(first, first + days));
      for (let d = 0; d < days; d++) {
        const value = view.daily[first + d], x = left + d * (barW + gap);
        const pulse = .19+.81*ease((seconds/BEAT - d*.045)/1.1);
        const h = 142 * value / max * pulse;
        ctx.save();
        ctx.fillStyle = (first + d) === peakDay ? C.aqua : (value ? C.violet : C.dim2);
        ctx.globalAlpha = (first + d) === peakDay ? 1 : value ? .58 : .72;
        ctx.fillRect(x, y + 78 - Math.max(2, h), Math.max(2, barW), Math.max(2, h));
        ctx.restore();
      }
      const peakDate = new Date(Date.UTC(view.year, 0, peakDay + 1));
      text(ctx, '01', left, y + 110, 20, C.quiet, 450);
      text(ctx, String(days), left + width, y + 110, 20, C.quiet, 450, 'right');
      text(ctx, `${peakDate.getUTCMonth() + 1} 月 ${peakDate.getUTCDate()} 日`, left + width / 2, y + 110, 22, C.aqua, 500, 'center');
    }

    function drawDepthScene(ctx,view,seconds,progress) {
      chapter(ctx, '长短之间',progress);
      const deep = view.deepSessions>0;
      const n = deep ? view.deepSessions : view.longest;
      text(ctx,deep?'超过 20 轮的长对话':'聊得最久的那一次',72,296,42,C.ink,550);
      fitText(ctx,fmt(n)+(deep?' 场':' 轮'),70,454,556,124,44,C.aqua,640,'left');
      const fact = deep ? '占了全部输入的 '+view.deepShare+'%' : '总共聊过 '+fmt(view.sessions)+' 场';
      fitText(ctx,fact,72,558,554,44,29,C.orchid,570,'left');
      if (deep) {
        const share = view.deepSessions/Math.max(view.sessions,1);
        const bars = [['会话占比',share],['输入占比',view.deepInputs/Math.max(view.total,1)]];
        bars.forEach(([label,ratio],i)=>{
          const y=736+i*153;
          text(ctx,label,72,y,26,C.ink,500);
          text(ctx,(ratio>0&&ratio<.0005?'<0.1':fmt(ratio*100))+'%',628,y,29,i?C.orchid:C.aqua,600,'right');
          const part=.24+.76*ease((seconds/BEAT-i*.35)/1.5);
          for(let j=0;j<76;j++){
            const lit = j < Math.round(76*ratio*part);
            const h = lit ? 49+14*Math.sin(j*.3-seconds*5) : 37;
            ctx.fillStyle=lit?(i?C.orchid:C.aqua):C.line;
            ctx.fillRect(72+j*7.3,y+54-h/2,4.4,h);
          }
        });
        text(ctx,'最长一场，我发了 '+fmt(view.longest)+' 条消息。',73,1075,27,C.ink,500);
      } else {
        text(ctx,'每场输入的中位数是 '+fmt(view.median)+' 条。',73,659,27,C.ink,500);
        drawRibbon(ctx,seconds,912,view.longest);
      }
    }


    function drawFinale(ctx, view, seconds, progress) {
      chapter(ctx, '我的年度记录', progress);
      const quote=view.signature?.phrase;
      const heading=quote && [...quote].length<=20 ? '「'+quote+'」' : view.topPhrase ? '「'+view.topPhrase.name+'」' : '明年，我们接着聊。';
      text(ctx, view.year+' 年，留给自己的一句话', 72, 275, 35, C.muted, 550);
      fitText(ctx,heading,61,370,600,63,24,C.ink,640);
      drawWheel(ctx, view, seconds, 360, 684, .86, true, 1);
      const thirdStat = view.displayUsd > 0
        ? {value: usdLabel(view.displayUsd), label: view.pricingSource + ' 估值', color: C.ink}
        : (view.totalChars > 0
          ? {value: charsLabel(view.totalChars), label: '用户输入', color: C.ink}
          : {value: fmt(view.streak), label: '最长连续天数', color: C.ink});
      drawStatsRow(ctx, [
        {value: fmt(view.total), label: '条输入', color: C.aqua},
        {value: fmt(view.createdSessions), label: view.createdSessions > view.sessions ? '总建会话' : '场会话', color: C.orchid},
        thirdStat
      ], 1026, {valueSize: 39});
      const pfBrief = view.portfolio
        ? [
            view.portfolio.totalProjects > 0 ? fmt(view.portfolio.totalProjects) + ' 工程' : '',
            view.portfolio.websites > 0 ? fmt(view.portfolio.websites) + ' 站点' : '',
            view.portfolio.software > 0 ? fmt(view.portfolio.software) + ' 软件' : ''
          ].filter(Boolean).join(' · ')
        : '';
      const summary=[
        view.totalChars > 0 && view.displayUsd > 0 ? charsLabel(view.totalChars) : null,
        pfBrief || null,
        view.topTool?.name,
        view.topIntent?.name,
        pfBrief ? null : view.topTopic?.name
      ].filter(Boolean);
      if (summary.length) fitText(ctx,summary.join('   /   '),72,1138,575,25,17,C.aqua,550);
    }

    function drawCloud(ctx,v,t,p) {
      chapter(ctx, '心智词云',p);
      text(ctx,'这一年，我常提到',72,288,47,C.ink,600);
      const colors=[C.ink,C.aqua,C.violet,C.orchid,C.muted];
      // Only the satellites move. Every word has a measured, fixed slot.
      for (let j=0;j<3;j++) {
        const a=t*(j%2?-.4:.5)+j*Math.PI*2/3;
        circle(ctx,360,657,313+j*8,C.line,.38,1);
        circle(ctx,360+Math.cos(a)*(313+j*8),657+Math.sin(a)*(313+j*8),4+j,C.orchid,.9,0,true);
      }
      for (const b of v.layout) {
        text(ctx,b.name,64+b.x,365+b.y+Math.round(b.size*.34),b.size,colors[b.group]||C.ink,b.weight,'center');
      }
      const main=v.words[0];
      fitText(ctx,'「'+main.name+'」出现在 '+fmt(main.count)+' 条输入里。',66,1052,586,33,22,C.ink,600);
      text(ctx,'同一条消息内，每个词只计一次。',72,1114,24,C.muted,450);
    }

    function drawTools(ctx,v,t,p) {
      chapter(ctx, '常用工具',p);
      text(ctx,'最常用的 AI 搭档',72,289,42,C.ink,550);
      fitText(ctx,v.topTool.name,68,435,582,105,38,C.aqua,650);
      text(ctx,fmt(v.topTool.count)+' 条输入，占全年 '+ratio(v.topTool.count,v.total),74,505,29,C.ink,500);
      const rows=v.tools;
      rows.forEach((row,i)=>{
        const y=661+92*i, len=573*row.count/rows[0].count;
        text(ctx,row.name,72,y,26,C.ink,550);
        text(ctx,fmt(row.count),646,y,26,C.muted,500,'right');
        ctx.fillStyle=C.dim2;
        ctx.fillRect(72,y+22,576,13);
        ctx.fillStyle=[C.aqua,C.orchid,C.violet,C.ink,C.muted][i];
        const width=Math.max(3,len*(.19+.81*ease((t-.07*i)/.82)));
        ctx.fillRect(72,y+22,width,13);
        circle(ctx,72+width, y+28,8+2*Math.sin(t*6-i),ctx.fillStyle,1,0,true);
      });
      if (rows.length<3) drawRibbon(ctx,t,975,v.total);
      else {
        const pfParts = v.portfolio
          ? [
              v.portfolio.totalProjects > 0 ? fmt(v.portfolio.totalProjects) + ' 个工程' : '',
              v.portfolio.websites > 0 ? fmt(v.portfolio.websites) + ' 个站点' : '',
              v.portfolio.software > 0 ? fmt(v.portfolio.software) + ' 款软件' : '',
              v.portfolio.agentTools > 0 ? fmt(v.portfolio.agentTools) + ' 套工具' : ''
            ].filter(Boolean)
          : [];
        if (pfParts.length >= 2) fitText(ctx, '落地版图：' + pfParts.join(' · '), 72, 1136, 576, 22, 16, C.muted, 500);
        else text(ctx,'按我发出的消息条数排序',72,1136,23,C.muted,450);
      }
    }

    function drawModel(ctx,v,t,p) {
      chapter(ctx, '常用模型',p);
      const top = v.topModels || (v.model ? [v.model] : []);
      if (top.length < 2) {
        const solo = top[0] || v.model;
        text(ctx,v.archive?'最常出现的模型':'最常出现的模型系列',72,280,40,C.ink,550);
        fitText(ctx,solo.name,70,392,578,83,34,C.aqua,650);
        const x=360,y=704;
        circle(ctx,x,y,245,C.bg,.9,0,true);
        for(let i=0;i<44;i++) {
          const radius=115+i*3;
          circle(ctx,x,y,radius,C.line,.7,1.2);
          const start=t*1.1+i*.013;
          for (const a of [start,start+Math.PI]) {
            ctx.save(); ctx.globalAlpha=.32+.4*Math.pow(Math.sin(i*.086),2);
            ctx.beginPath(); ctx.arc(x,y,radius,a,a+.36+.22*Math.sin(i*.07));
            ctx.strokeStyle=i<22?C.orchid:C.aqua;ctx.lineWidth=1.9;ctx.stroke();ctx.restore();
          }
        }
        circle(ctx,x,y,108,C.aqua,1,0,true);
        fitText(ctx,fmt(solo.count),x,y+10,176,61,26,C.bg,650,'center');
        text(ctx,'场会话',x,y+52,24,C.bg,600,'center');
        fitText(ctx,fmt(v.modelSessions)+' 场有模型记录，其中 '+ratio(solo.count,v.modelSessions)+' 用过它。',72,1042,576,30,22,C.ink,550);
        const soloNote = v.displayUsd > 0
          ? `${v.pricingSource} 估值 ${usdLabel(v.displayUsd)}（约 ${cnyLabel(v.displayCny)}） · 共 ${fmt(v.createdSessions)} 场会话。`
          : (v.archive ? '原档共 ' + fmt(v.createdSessions) + ' 场，含没有文字的会话。' : '同一场会话可能用到多个系列。');
        fitText(ctx,soloNote,72,1103,580,24,18,C.muted,450);
        if (v.cacheHitRate !== null) {
          const hitText = (v.cacheHitExact ? '缓存命中率 ' : '样本缓存命中率 ') + hitRateLabel(v.cacheHitRate) +
            (!v.pricingHidden && v.totalCacheSavedUsd > 0 ? ' · 预计省下 ' + usdLabel(v.totalCacheSavedUsd) : '');
          fitText(ctx, hitText, 72, 1152, 576, 22, 16, C.aqua, 600);
        }
        return;
      }

      const useTokens = top.some(m => m.tokens > 0);
      const lead = top[0];
      const palette = [C.aqua, C.orchid, C.violet, C.ring[4] || C.pale, C.muted];
      const maxMetric = Math.max(1, ...top.map(m => useTokens ? m.tokens : m.count));
      const totalMetric = useTokens ? Math.max(1, v.tokens) : Math.max(1, v.modelSessions);
      const hasCache = v.cacheHitRate !== null;

      text(ctx, v.archive ? '原档全景 · 多模型协作' : '本机实测 · 多模型协作', 72, hasCache ? 248 : 254, 22, C.muted, 550);
      fitText(ctx, lead.name, 70, hasCache ? 316 : 326, 352, hasCache ? 54 : 56, 26, C.aqua, 650);
      fitText(
        ctx,
        useTokens && lead.tokens > 0
          ? `用量居首 · ${tokenLabel(lead.tokens)} Token`
          : `出场居首 · ${fmt(lead.count)} 场会话`,
        72, hasCache ? 362 : 374, 356, hasCache ? 22 : 23, 17, C.ink, 520
      );
      fitText(
        ctx,
        v.leadBySessions && v.leadBySessions.name !== lead.name
          ? `场次最多 · ${v.leadBySessions.name}（${fmt(v.leadBySessions.count)} 场）`
          : `${fmt(v.modelSessions)} / ${fmt(v.createdSessions)} 场有模型记录`,
        72, hasCache ? 396 : 412, 360, 20, 15, C.muted, 480
      );
      fitText(
        ctx,
        v.displayUsd > 0
          ? `${v.pricingSource} 估值 ${usdLabel(v.displayUsd)} · 约 ${cnyLabel(v.displayCny)}`
          : `共识别 ${fmt(v.modelTotalCount)} 款模型`,
        72, hasCache ? 430 : 448, 362, 20, 15, v.displayUsd > 0 ? C.orchid : C.muted, 560
      );
      if (hasCache) {
        const cacheLine = !v.pricingHidden && v.totalCacheSavedUsd > 0
          ? `${v.cacheHitExact ? '缓存命中率' : '样本缓存命中率'} ${hitRateLabel(v.cacheHitRate)} · 预计省下 ${usdLabel(v.totalCacheSavedUsd)}`
          : `${v.cacheHitExact ? '缓存命中率' : '样本缓存命中率'} ${hitRateLabel(v.cacheHitRate)} · ${fmt(v.modelTotalCount)} 款模型`;
        fitText(ctx, cacheLine, 72, 472, 576, 22, 16, C.aqua, 620);
      }

      // Compact multi-ring kinetic orbital vinyl disc on the right.
      const cx = 548, cy = hasCache ? 330 : 342;
      circle(ctx, cx, cy, 98, C.bg, .92, 0, true);
      top.forEach((row, i) => {
        const radius = 92 - i * 9;
        const share = (useTokens ? row.tokens : row.count) / totalMetric;
        const color = palette[i % palette.length];
        circle(ctx, cx, cy, radius, C.line, .44, 1);
        const sweep = clamp(.42 + share * 4.8, .44, Math.PI * 1.72);
        const speed = (.78 - i * .1) * (i % 2 ? -1 : 1);
        const start = t * speed + i * 1.3 - Math.PI / 2;
        const end = start + sweep;
        ctx.save();
        ctx.globalAlpha = .92;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, end);
        ctx.stroke();
        ctx.restore();
        circle(ctx, cx + Math.cos(end) * radius, cy + Math.sin(end) * radius, 3.2, color, 1, 0, true);
      });
      circle(ctx, cx, cy, 45, C.bg, 1, 0, true);
      circle(ctx, cx, cy, 45, C.aqua, .85, 1.3);
      fitText(ctx, fmt(v.modelTotalCount), cx, cy + 4, 72, 34, 20, C.ink, 650, 'center');
      text(ctx, '款模型', cx, cy + 27, 15, C.muted, 520, 'center');

      rule(ctx, 72, hasCache ? 496 : 484, 648, C.line, .6);

      top.forEach((row, i) => {
        const y = hasCache ? 542 + i * 92 : 532 + i * 96;
        const color = palette[i % palette.length];
        const metric = useTokens ? row.tokens : row.count;
        text(ctx, String(i + 1).padStart(2, '0'), 72, y, 20, C.quiet, 600);
        fitText(ctx, row.name, 108, y, 290, 25, 17, C.ink, 600);
        const metricText = useTokens && row.tokens > 0
          ? `${tokenLabel(row.tokens)}${row.count > 0 ? ' · ' + fmt(row.count) + ' 场' : ''}`
          : `${fmt(row.count)} 场`;
        fitText(ctx, metricText, 648, y, 236, 21, 15, C.pale, 550, 'right');

        const targetW = 570 * metric / maxMetric;
        const barW = Math.max(4, targetW * (.2 + .8 * ease((t - .08 * i) / .85)));
        const barY = y + (hasCache ? 17 : 18);
        ctx.save();
        ctx.fillStyle = C.dim2;
        ctx.fillRect(72, barY, 576, 10);
        ctx.fillStyle = color;
        ctx.fillRect(72, barY, barW, 10);
        ctx.restore();
        circle(ctx, Math.min(643, 72 + barW), barY + 5, 5.2 + 1.3 * Math.sin(t * 6 - i), color, .95, 0, true);

        const shareStr = useTokens && v.tokens > 0
          ? '占总量 ' + ratio(row.tokens, v.tokens)
          : (v.modelSessions > 0 ? '占比 ' + ratio(row.count, v.modelSessions) : '');
        const leftSub = [
          row.family && row.family !== 'Other' ? row.family : '',
          row.free ? '免费档' : '',
          row.cacheHitRate !== null ? '缓存 ' + hitRateLabel(row.cacheHitRate) : '',
          shareStr
        ].filter(Boolean).join(' · ');
        const subY = y + (hasCache ? 49 : 50);
        if (leftSub) fitText(ctx, leftSub, 108, subY, 290, 18, 14, C.muted, 450);

        const rightSub = row.free
          ? (row.listUsd > 0 ? '免费 · 折算 ' + usdLabel(row.listUsd) : '免费档')
          : (row.actualUsd > 0 ? `${usdLabel(row.actualUsd)} · 约 ${cnyLabel(row.actualUsd * v.fx)}` : '');
        if (rightSub) fitText(ctx, rightSub, 648, subY, 236, 18, 14, color, 540, 'right');
      });

      rule(ctx, 72, hasCache ? 996 : 1002, 648, C.line, .55);
      fitText(
        ctx,
        v.modelTotalCount > top.length
          ? `除前 ${top.length} 外，还有其余 ${fmt(v.modelTotalCount - top.length)} 款模型参与协作。`
          : `${fmt(v.modelSessions)} 场有模型记录，覆盖 ${ratio(v.modelSessions, v.createdSessions)} 的全部会话。`,
        72, hasCache ? 1044 : 1046, 576, 25, 18, C.ink, 520
      );
      fitText(
        ctx,
        v.archive
          ? `原档共新建 ${fmt(v.createdSessions)} 场会话（含 ${fmt(v.sessions)} 场文字对话），${fmt(v.modelSessions)} 场记有模型。`
          : `共 ${fmt(v.createdSessions)} 场会话，同一场对话可能切换多个模型。`,
        72, hasCache ? 1096 : 1098, 576, 21, 15, C.muted, 450
      );
    }

    function drawTokens(ctx,v,t,p) {
      chapter(ctx, 'Token 用量',p);
      text(ctx,'有用量记录的对话累计',72,256,28,C.muted,550);
      fitText(ctx,tokenLabel(v.tokens),68,368,580,106,42,C.orchid,650);
      fitText(ctx,`Token · 覆盖 ${fmt(v.tokenSessions)} / ${fmt(v.createdSessions)} 场会话`,72,418,576,24,17,C.ink,520);

      const mix = v.tokenMix;
      const barCount = 80;
      const sweep = .18 + .82 * ease(t / .95);
      if (mix) {
        const rawSegs = [
          {label: '缓存命中', value: mix.cacheRead, color: C.aqua},
          {label: '常规输入', value: mix.input, color: C.violet},
          {label: '模型输出', value: mix.output, color: C.orchid},
          {label: '缓存写入', value: mix.cacheWrite, color: C.ring[4] || C.pale}
        ].filter(s => s.value > 0);
        // Reserve at least 3 visible bars for each tiny non-zero segment so every active bucket reads clearly.
        let assigned = 0;
        const visualCounts = rawSegs.map(s => {
          const n = Math.max(3, Math.round(barCount * s.value / mix.total));
          assigned += n;
          return n;
        });
        if (assigned > barCount && visualCounts.length) {
          const maxIdx = visualCounts.reduce((b, n, i, a) => n > a[b] ? i : b, 0);
          visualCounts[maxIdx] = Math.max(3, visualCounts[maxIdx] - (assigned - barCount));
        }
        const barColors = [];
        rawSegs.forEach((s, idx) => {
          for (let k = 0; k < visualCounts[idx] && barColors.length < barCount; k++) barColors.push(s.color);
        });
        while (barColors.length < barCount) barColors.push(rawSegs[0]?.color || C.aqua);

        const litLimit = Math.round(barCount * sweep);
        ctx.save();
        for (let i = 0; i < barCount; i++) {
          const lit = i < litLimit;
          const h = lit ? 96 + 34 * Math.sin(i * .12 - t * 2.5) + 20 * Math.cos(i * .22 + t * 2) : 44;
          ctx.fillStyle = lit ? barColors[i] : C.line;
          ctx.fillRect(72 + 7.21 * i, 532 - h / 2, 4.4, h);
        }
        ctx.restore();

        // Static color-coded legend tying the 3-4 spectrum bands to their percentages.
        const segLabels = rawSegs.map(s => ({ color: s.color, text: `${s.label} ${ratio(s.value, mix.total)}` }));
        let legSize = 20;
        const gap = 24, dotR = 5, dotGap = 11;
        ctx.save();
        while (legSize > 14) {
          ctx.font = font(legSize, 520);
          const totalW = segLabels.reduce((sum, item, idx) => sum + dotR * 2 + dotGap + ctx.measureText(item.text).width + (idx ? gap : 0), 0);
          if (totalW <= 576) break;
          legSize -= 1;
        }
        ctx.font = font(legSize, 520);
        const segWidths = segLabels.map(item => ctx.measureText(item.text).width);
        ctx.restore();
        let lx = 72;
        segLabels.forEach((item, idx) => {
          circle(ctx, lx + dotR, 621, dotR, item.color, 1, 0, true);
          text(ctx, item.text, lx + dotR * 2 + dotGap, 628, legSize, C.ink, 520);
          lx += dotR * 2 + dotGap + segWidths[idx] + gap;
        });
        const hitPrefix = v.cacheHitRate !== null
          ? (mix.exact ? `实测缓存命中率 ${hitRateLabel(v.cacheHitRate)} · ` : `样本缓存命中率 ${hitRateLabel(v.cacheHitRate)} · `)
          : '';
        const mixNote = mix.exact
          ? `${hitPrefix}实测 Token 拆分（共 ${tokenLabel(mix.total)}）`
          : `${hitPrefix}基于 ${mix.toolsCount ? mix.toolsCount + ' 款工具 ' : ''}${tokenLabel(mix.sampleTokens)} 样本`;
        fitText(ctx, mixNote, 72, 660, 576, 18, 14, C.muted, 450);
      } else {
        const share = clamp(v.tokenSessions / Math.max(1, v.createdSessions), 0, 1);
        ctx.save();
        for (let i = 0; i < barCount; i++) {
          const lit = i < Math.round(barCount * share * sweep);
          const h = lit ? 104 + 36 * Math.sin(i * .12 - t * 2.5) + 22 * Math.cos(i * .22 + t * 2) : 46;
          ctx.fillStyle = lit ? C.aqua : C.line;
          ctx.fillRect(72 + 7.21 * i, 540 - h / 2, 4.4, h);
        }
        ctx.restore();
        fitText(ctx, `${v.archive ? '原档 ' : ''}${fmt(v.createdSessions)} 场会话里，有 ${fmt(v.tokenSessions)} 场记录用量。`, 72, 646, 576, 24, 17, C.muted, 480);
      }

      rule(ctx, 72, 688, 648, C.line, .6);
      if (v.displayUsd > 0) {
        fitText(ctx, `按 ${v.pricingSource} 公开单价估算（${v.pricingDate}）`, 72, 734, 576, 23, 17, C.muted, 540);
        fitText(ctx, usdLabel(v.displayUsd), 68, 832, 580, 90, 40, C.aqua, 650);
        fitText(ctx, `约 ${cnyLabel(v.displayCny)} · ${v.costBasisNote}`, 72, 884, 576, 25, 17, C.ink, 540);
      } else {
        text(ctx, '单场最高消耗', 72, 740, 26, C.muted, 520);
        fitText(ctx, tokenLabel(v.peakTokens) + ' Token', 68, 834, 580, 72, 32, C.aqua, 640);
        fitText(ctx, '当前记录暂缺公开模型单价，未换算估值。', 72, 884, 576, 22, 16, C.muted, 450);
      }

      rule(ctx, 72, 926, 648, C.line, .55);
      drawStatsRow(ctx, [
        {value: tokenLabel(v.peakTokens), label: '单场峰值 Token', color: C.orchid},
        v.totalChars > 0
          ? {value: charsLabel(v.totalChars), label: '用户累计输入', color: C.aqua}
          : {value: fmt(v.tokenSessions) + ' 场', label: '有用量记录会话', color: C.aqua}
      ], 1014, {valueSize: 38});

      fitText(
        ctx,
        v.displayUsd > 0
          ? '仅统计已记录用量，参考 LiteLLM 公开价格估算，非实际账单。'
          : '只汇总已记录的用量，缺失部分不估算。',
        72, 1134, 576, 20, 15, C.muted, 450
      );
    }

    function drawMonthsScene(ctx,v,t,p) {
      chapter(ctx, '月度轨迹',p);
      const peak=v.months.indexOf(v.maxMonth);
      text(ctx,'消息最多的月份',72,280,42,C.ink,560);
      text(ctx,(peak+1)+' 月',66,441,122,C.aqua,650);
      text(ctx,fmt(v.maxMonth)+' 条输入，占全年 '+ratio(v.maxMonth,v.total),72,513,30,C.ink,500);
      const start=monthStarts(v.year);
      for (let i=0;i<12;i++) {
        const x=73+i*48, h=Math.max(3,331*v.months[i]/v.maxMonth*(.22+.78*ease((t-i*.05)/.8)));
        ctx.fillStyle=i===peak?C.aqua:v.months[i]?C.violet:C.line;
        ctx.fillRect(x,936-h,38,h);
        text(ctx,String(i+1).padStart(2,'0'),x+19,982,21,i===peak?C.aqua:C.muted,500,'center');
      }
      const n=v.daily.slice(start[peak],start[peak+1]).filter(Boolean).length;
      fitText(ctx,'这个月有 '+n+' 个活跃日，平均每天 '+fmt(v.maxMonth/Math.max(1,n))+' 条。',72,1084,579,28,22,C.ink,500);
      text(ctx,'平均值只计算有记录的日子。',72,1130,22,C.muted,450);
    }

    function drawRadar(ctx,v,t,p) {
      chapter(ctx, '协作画像',p);
      const top=v.radar.reduce((a,b)=>a.count>=b.count?a:b);
      text(ctx,'我的八个协作方向',72,282,44,C.ink,560);
      fitText(ctx,'最常聊到的是'+top.name+'，共 '+fmt(top.count)+' 条。',72,354,580,32,23,C.aqua,560);
      const cx=360,cy=713,points=radarPoints(v.radar,194);
      function outline(scale,color,area=false) {
        ctx.beginPath();
        points.forEach(({x,y,r},i)=>{
          const k=scale*(area?r:1);
          if(!i) ctx.moveTo(cx+x*k,cy+y*k); else ctx.lineTo(cx+x*k,cy+y*k);
        });
        ctx.closePath(); ctx.strokeStyle=color; ctx.lineWidth=area?3.5:1.35;ctx.stroke();
        if(area) {
          ctx.save();ctx.globalAlpha=.17;ctx.fillStyle=color;ctx.fill();ctx.restore();
        }
      }
      points.forEach(({x,y,name,count})=>{
        ctx.strokeStyle=C.line;ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+x,cy+y);ctx.stroke();
        text(ctx,name,cx+x*1.28,cy+y*1.29-6,24,C.ink,550,'center');
        text(ctx,fmt(count),cx+x*1.28,cy+y*1.29+29,23,C.muted,500,'center');
      });
      for(let i=1;i<=4;i++) outline(i/4,C.line);
      const reveal=.26+.74*ease(t/.85);
      outline(reveal,C.aqua,true);
      points.forEach(({x,y,r},i)=>{
        if(r) circle(ctx,cx+x*r*reveal,cy+y*r*reveal,6+1.6*Math.sin(t*4-i),C.orchid,1,0,true);
      });
      text(ctx,'按提到各方向的输入条数统计。',72,1084,26,C.ink,500);
      text(ctx,'一条可以涉及多个方向，最长轴代表最高频次。',72,1133,22,C.muted,450);
    }

    function drawAdvice(ctx,v,t,p) {
      chapter(ctx, '下次试试',p);
      const [title,evidence,copy]=v.tips[0];
      fitText(ctx,evidence,72,302,576,34,25,C.muted,550);
      fitText(ctx,title,70,465,580,62,34,C.aqua,640);
      wrapped(ctx,copy,73,603,562,33,55,C.ink,500,4);
      drawRibbon(ctx,t,1001,v.total);
    }


    const draws = {
      cover:drawCover, phrase:drawSignatureScene, cloud:drawCloud, intent:drawIntentScene,
      tools:drawTools, model:drawModel, tokens:drawTokens, months:drawMonthsScene,
      calendar:drawCalendarScene, depth:drawDepthScene, radar:drawRadar,
      advice:drawAdvice, finale:drawFinale
    };
    return function draw(seconds) {
      const time = clamp(num(seconds),0,timeline.duration);
      const frame = Math.min(timeline.frames-1,Math.floor(time*FPS+1e-7));
      const index = Math.floor(frame/FRAMES);
      const elapsed = (frame%FRAMES)/FPS;
      const progress = (frame%FRAMES)/(FRAMES-1);
      const sceneName = timeline.scenes[index];
      ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      ctx.globalAlpha=1;
      if (sceneName === 'languages') {
        const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        globalThis.WrappedLanguages.draw(ctx,report,progress,reduced);
        return {frame,scene:index,progress,duration:timeline.duration};
      }
      if (C.id === 'toybox' && globalThis.WrappedToyboxScenes?.isHandled?.(sceneName)) {
        const reduced = typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const handled = globalThis.WrappedToyboxScenes.render(ctx, sceneName, view, {
          report, theme: C, seconds: elapsed, progress, reduced, index, width: W, height: H
        });
        if (handled) return {frame,scene:index,progress,duration:timeline.duration};
      }
      drawBackdrop(ctx,index,time);
      drawHeader(ctx,view,timeline.labels[index],time);
      // Hard cuts. Only chart geometry can follow the beat. All text remains
      // on its final baseline, including frame zero and the last frame.
      (draws[sceneName] || draws.finale)(ctx,view,elapsed,progress);
      return {frame,scene:index,progress,duration:timeline.duration};
    };
  }
  globalThis.WrappedChapters = Object.freeze({create,plan,layoutCloud,radarPoints,tips,font});
})();
