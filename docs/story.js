// All values come from this report. No raw log fields are inserted into HTML.
(() => {
  'use strict';
  const MODEL_PREVIEW_COUNT = 8;
  const get = id => document.getElementById(id);
  const put = (id, v) => { const n = get(id); if (n) n.textContent = v; };
  const setHidden = (n, flag) => {
    if (!n) return;
    const on = Boolean(flag);
    n.hidden = on;
    if (typeof n.toggleAttribute === 'function') n.toggleAttribute('hidden', on);
    else if (on) n.setAttribute?.('hidden', '');
    else n.removeAttribute?.('hidden');
  };
  const hide = (id, flag) => setHidden(get(id), flag);
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('zh-CN');
  const pct = (a, b) => !(b > 0) || !(a > 0) ? '0%' : a / b < .005 ? '不到 1%' : Math.round(a * 100 / b) + '%';
  const pctExact = (a, b) => {
    if (!(b > 0) || !(a > 0)) return '0%';
    const p = a * 100 / b;
    if (p < .1) return '<0.1%';
    return p < 10 ? p.toFixed(1) + '%' : Math.round(p) + '%';
  };
  const tokens = n => {
    const v = Number(n) || 0;
    if (globalThis.WrappedPricing?.formatTokens) return WrappedPricing.formatTokens(v);
    return v >= 1e8 ? (v / 1e8).toFixed(2) + ' 亿' : v >= 1e4 ? (v / 1e4).toFixed(1) + ' 万' : fmt(v);
  };
  const fmtUsd = n => {
    const v = Number(n) || 0;
    if (globalThis.WrappedPricing?.formatUsd) return WrappedPricing.formatUsd(v);
    if (v <= 0) return '$0';
    return v < 1000 ? '$' + v.toFixed(2) : '$' + Math.round(v).toLocaleString('en-US');
  };
  const fmtCny = n => {
    const v = Number(n) || 0;
    if (globalThis.WrappedPricing?.formatCny) return WrappedPricing.formatCny(v);
    if (v <= 0) return '¥0';
    return v >= 1e4 ? '¥' + (v / 1e4).toFixed(2) + ' 万' : '¥' + fmt(v);
  };
  const trimRate = v => {
    const n = Number(v) || 0;
    if (n <= 0) return '0';
    if (n >= 10) return Number(n.toFixed(1)).toString();
    if (n >= 1) return Number(n.toFixed(2)).toString();
    return Number(n.toFixed(3)).toString();
  };
  const posNum = v => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const fmtHitRate = rate => {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) return '—';
    const p = rate * 100;
    if (p <= 0) return '0%';
    if (p < 0.1) return '<0.1%';
    if (p >= 100) return '100%';
    if (p >= 99.95) return '99.9%';
    return p.toFixed(1) + '%';
  };
  const cacheTierInfo = rate => {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) return null;
    if (rate >= 0.85) return { id: 'high', label: '极高复用' };
    if (rate >= 0.65) return { id: 'good', label: '良好' };
    return { id: 'low', label: '可优化' };
  };
  const calcHitRate = (cacheRead, input, cacheWrite) => {
    const P = globalThis.WrappedPricing;
    if (typeof P?.cacheHitRate === 'function') return P.cacheHitRate(cacheRead, input, cacheWrite);
    const cr = posNum(cacheRead), inp = posNum(input), cw = posNum(cacheWrite);
    const prompt = cr + inp + cw;
    return prompt > 0 ? cr / prompt : null;
  };
  const calcCacheSavings = (entry, empiricalMix) => {
    const P = globalThis.WrappedPricing;
    if (typeof P?.cacheSavings === 'function') {
      return P.cacheSavings(empiricalMix ? { ...entry, empiricalMix } : entry);
    }
    if (!P?.lookup) return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: 'unpriced' };
    const rate = P.lookup(entry.model);
    if (!rate.matched || rate.free) {
      return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: rate.matched ? 'exact' : 'unpriced' };
    }
    const inT = posNum(entry.inputTokens), outT = posNum(entry.outputTokens);
    const crT = posNum(entry.cacheReadTokens), cwT = posNum(entry.cacheWriteTokens);
    const splitSum = inT + outT + crT + cwT;
    if (splitSum > 0) {
      const est = P.estimate(entry);
      const noCacheUsd = ((inT + crT + cwT) * rate.inputPerM + outT * rate.outputPerM) / 1e6;
      return {
        savedUsd: Math.max(0, noCacheUsd - est.actualUsd),
        noCacheUsd,
        actualUsd: est.actualUsd,
        hitRate: calcHitRate(crT, inT, cwT),
        basis: 'exact'
      };
    }
    const tot = posNum(entry.tokens);
    if (tot > 0) {
      const mix = empiricalMix && posNum(empiricalMix.cacheRead) > 0 ? empiricalMix : P.blendRatio;
      const crEst = tot * posNum(mix?.cacheRead);
      const savedUsd = (crEst * Math.max(0, rate.inputPerM - rate.cacheReadPerM)) / 1e6;
      const est = P.estimate(entry);
      return {
        savedUsd,
        noCacheUsd: est.actualUsd + savedUsd,
        actualUsd: est.actualUsd,
        hitRate: calcHitRate(mix?.cacheRead, mix?.input, mix?.cacheWrite),
        basis: 'estimated'
      };
    }
    return { savedUsd: 0, noCacheUsd: 0, actualUsd: 0, hitRate: null, basis: 'unpriced' };
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text != null) node.textContent = String(text);
    return node;
  }
  const safeHttps = url => typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(url.trim()) ? url.trim() : '';
  const getWordTraces = r => {
    if (!r || r.sharePrefs?.traces === false) return null;
    const raw = r.insights?.wordTraces || r.archive?.wordTraces || r.wordTraces;
    return raw && typeof raw === 'object' ? raw : null;
  };
  const hasTrace = (traces, word) => Boolean(traces && word && Object.prototype.hasOwnProperty.call(traces, word));
  const isPricingHidden = r => Boolean(r?.pricingHidden || r?.sharePrefs?.pricing === false);

  function date(report, day) {
    const d = new Date(Date.UTC(report.year, 0, day + 1));
    return (d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日';
  }

  let active;
  let activeModelSummary = null;
  let modelsExpanded = false;
  let costCompareMode = 'actual';
  let modelSortKey = 'tokens';
  let modelFamilyFilter = 'all';
  let modelViewMode = 'list';
  let pkModels = [];
  let expandedModelName = null;
  let ribbonDefaultReadout = '';
  let quadrantDefaultReadout = '';
  let pinnedMixFocus = '';
  let activePersona = null;
  let activeTone = 'roast';
  let activeVoiceKey = 'intents';
  let selectedTracePhrase = '';

  const isReducedMotion = () => (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  function scrollTargetIntoView(node) {
    if (!node || typeof node.scrollIntoView !== 'function') return;
    node.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
  }

  function shortModelName(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const stripped = s.replace(/^(?:magpie\/codex\/|google\/models\/|aliyun-token-plan\/|opencode-go\/|kimi-code\/|deepseek\/|qwen-vip\/|mistral\/|codex\/|openai\/|anthropic\/)/i, '');
    return stripped.length > 20 ? stripped.slice(0, 19) + '…' : stripped;
  }

  function pctShare(part, total) {
    if (!(part > 0) || !(total > 0)) return '0%';
    const p = (part * 100) / total;
    if (p < 0.1) return '<0.1%';
    if (p >= 99.95) return '100%';
    return p.toFixed(1) + '%';
  }

  function formatAxisTokens(v) {
    if (v >= 1e8) {
      const n = v / 1e8;
      return (n >= 10 ? Math.round(n) : Number(n.toFixed(1))) + '亿';
    }
    if (v >= 1e4) {
      const n = v / 1e4;
      return (n >= 10 ? Math.round(n) : Number(n.toFixed(1))) + '万';
    }
    return fmt(v);
  }

  function formatAxisUsd(v) {
    if (v >= 1000) return '$' + Math.round(v).toLocaleString('en-US');
    if (v >= 1) return '$' + Math.round(v);
    if (v >= 0.1) return '$' + Number(v.toFixed(1));
    return '$' + Number(v.toFixed(2));
  }

  function formatAxisSessions(v) {
    return Math.round(v).toLocaleString('zh-CN') + '场';
  }

  function findModelTraceWords(r, modelName) {
    const traces = getWordTraces(r);
    if (!traces || !modelName) return [];
    const target = String(modelName).trim().toLowerCase();
    if (!target) return [];
    const hits = [];
    for (const [word, trace] of Object.entries(traces)) {
      if (!trace || !Array.isArray(trace.models)) continue;
      let best = 0;
      for (const m of trace.models) {
        if (!m || !m.name) continue;
        if (String(m.name).trim().toLowerCase() === target) {
          best = Math.max(best, posNum(m.count));
        }
      }
      if (best > 0) {
        hits.push({ word, modelCount: best, totalCount: posNum(trace.count) });
      }
    }
    hits.sort((a, b) => (b.modelCount - a.modelCount) || (b.totalCount - a.totalCount) || a.word.localeCompare(b.word));
    return hits.slice(0, 3);
  }

  function jumpToXRayWord(word) {
    if (!word) return;
    selectedTracePhrase = word;
    const ok = globalThis.WrappedXRay?.selectWord?.(word, { scroll: true });
    if (!ok) {
      const pills = get('xray-pills');
      if (pills) {
        for (const btn of pills.children || []) {
          if (btn.dataset?.word === word) {
            btn.click?.();
            break;
          }
        }
      }
      scrollTargetIntoView(get('word-xray-panel'));
    }
  }

  function triggerTrace(word, scroll = true) {
    if (!word) return;
    selectedTracePhrase = word;
    const host = get('voice-chart');
    if (host) {
      for (const btn of host.querySelectorAll('button.rank-row.is-traceable')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.traceWord === word));
      }
    }
    globalThis.WrappedXRay?.selectWord?.(word, { scroll });
  }

  function bindTraceButton(btn) {
    if (!btn || btn.dataset.traceBound) return;
    btn.dataset.traceBound = '1';
    btn.addEventListener('click', () => {
      const word = btn.dataset.traceWord;
      if (word) triggerTrace(word, true);
    });
  }

  function quote(r) {
    const x = r.insights || {}, phrase = x.phrases?.[0], line = r.signature;
    const traces = getWordTraces(r);
    let tracedPhrase = '';
    put('words-title', line ? '这一年，反复说的那句话。' : phrase ? '常挂在嘴边的词。' : '每次开聊，都有自己的节奏。');
    if (line) {
      const phraseText = line.phrase.replace(/^(.{3,8}，)(.{2,8})$/, '$1\n$2');
      put('signature', '「' + phraseText + '」');
      put('voice-count', '在 ' + fmt(line.sessions) + ' 场对话中，完整说了 ' + fmt(line.count) + ' 次。');
      if (hasTrace(traces, line.phrase)) tracedPhrase = line.phrase;
    } else if (phrase) {
      put('signature', '「' + phrase.name + '」');
      put('voice-count', fmt(x.short) + ' 条短消息里，有 ' + fmt(phrase.count) + ' 条用到了这个词。');
      if (hasTrace(traces, phrase.name)) tracedPhrase = phrase.name;
    } else {
      put('signature', fmt(r.total - r.sessions) + ' 次追问');
      put('voice-count', '每场会话的首条输入之外，其余消息都算一次追问。');
    }
    const sigNode = get('signature');
    if (sigNode) {
      sigNode.classList.toggle('is-traceable', Boolean(tracedPhrase));
      if (tracedPhrase) {
        sigNode.dataset.traceWord = tracedPhrase;
        sigNode.setAttribute('role', 'button');
        sigNode.setAttribute('tabindex', '0');
        sigNode.setAttribute('aria-label', '穿透查看「' + tracedPhrase + '」对应的智能体、模型与工程');
      } else {
        delete sigNode.dataset.traceWord;
        sigNode.removeAttribute('role');
        sigNode.removeAttribute('tabindex');
        sigNode.removeAttribute('aria-label');
      }
      let cueBtn = get('signature-trace');
      if (!cueBtn && tracedPhrase && sigNode.parentNode) {
        cueBtn = el('button', 'text-button signature-trace', '点击穿透查看模型与工程 →');
        cueBtn.type = 'button';
        cueBtn.id = 'signature-trace';
        sigNode.insertAdjacentElement('afterend', cueBtn);
      }
      if (cueBtn) {
        bindTraceButton(cueBtn);
        cueBtn.hidden = !tracedPhrase;
        if (tracedPhrase) {
          cueBtn.dataset.traceWord = tracedPhrase;
          cueBtn.textContent = '点击穿透查看模型与工程 →';
        } else {
          delete cueBtn.dataset.traceWord;
        }
      }
    }
    put('voice-nudge', x.nudges ? '有 ' + fmt(x.nudges) + ' 次，整句话只有「继续」、continue 或意思相近的短句。' :
      x.repeat ? '同一句短消息，最多重复了 ' + fmt(x.repeat) + ' 次。' : '一场会话的输入中位数是 ' + fmt(x.median) + ' 条。');
    globalThis.updateQuoteOption?.(r);
  }

  function chart(key) {
    activeVoiceKey = key;
    const x = active.insights || {}, rows = Array.isArray(x[key]) ? x[key] : [];
    const host = get('voice-chart');
    if (!host) return;
    for (const b of document.querySelectorAll('[data-voice]')) b.setAttribute('aria-pressed', String(b.dataset.voice === key));
    host.replaceChildren();
    const peak = rows[0]?.count || 1;
    const traces = key === 'phrases' ? getWordTraces(active) : null;
    let anyTraceable = false;
    for (const item of rows) {
      const canTrace = hasTrace(traces, item.name);
      if (canTrace) anyTraceable = true;
      const row = el(canTrace ? 'button' : 'div', canTrace ? 'rank-row is-traceable' : 'rank-row');
      if (canTrace) {
        row.type = 'button';
        row.dataset.traceWord = item.name;
        row.setAttribute('aria-pressed', String(item.name === selectedTracePhrase));
        row.setAttribute('aria-label', '「' + item.name + '」' + fmt(item.count) + ' 条，点击穿透查看模型与工程');
        row.addEventListener('click', () => triggerTrace(item.name, true));
      }
      const track = el('span', 'rank-track'), fill = el('i', 'rank-fill');
      fill.style.setProperty('--bar-width', item.count / peak * 100 + '%');
      track.append(fill);
      row.append(el('span', 'rank-name', item.name), track, el('span', 'rank-count', fmt(item.count) + ' 条'));
      if (canTrace) {
        const cue = el('span', 'trace-cue', '穿透 →');
        cue.setAttribute('aria-hidden', 'true');
        row.append(cue);
      }
      host.append(row);
    }
    if (!rows.length) host.append(el('p', 'empty-chart', key === 'phrases' ? '暂时没有出现两次以上的常用词。' : '这些消息没有匹配到词库里的分类。'));
    put('voice-caption', key === 'phrases'
      ? '只统计不超过 120 个字符的输入，每条消息中的同一个词只计一次。' + (anyTraceable ? '点击词条可穿透查看模型与工程。' : '')
      : '共分析 ' + fmt(x.classified) + ' 条输入' + (key === 'intents' ? '，其中 ' + fmt(x.tagged) + ' 条能识别出动作' : '') + '。一条可以归入多类。');
  }

  function behavior(r) {
    const x = r.insights, m = x.shift;
    let text = '';
    if (m) {
      text = '到了追问时，「' + m.name + '」更常出现。从开场的 ' + pct(m.first, x.first) + ' 到追问的 ' + pct(m.follow, x.follow) + '。';
    } else if (x.first >= 5 && x.follow >= 5 && x.opening && x.next) {
      text = '纳入分类的 ' + fmt(x.first) + ' 条开场白里，「' + x.opening.name + '」最常见（' + fmt(x.opening.count) + ' 条）。在 ' + fmt(x.follow) + ' 条追问里，排第一的是「' + x.next.name + '」（' + fmt(x.next.count) + ' 条）。';
    } else if (x.multiDay) text = fmt(x.multiDay) + ' 场对话跨了不止一天。';
    put('follow-insight', text);
    hide('follow-insight', !text);
    const d = r.depth[3];
    const summary = d ? '超过 20 轮的会话只有 ' + pct(d, r.sessions) + '，却占了 ' + pct(x.deepInputs, r.total) + ' 的输入。' :
      '一场对话的输入中位数是 ' + fmt(x.median) + ' 条。';
    put('depth-insight', (d && d / r.sessions < .25 && x.deepInputs / r.total > d / r.sessions * 1.5 ? summary :
      '会话输入中位数为 ' + fmt(x.median) + ' 条，最长一次有 ' + fmt(r.longest) + ' 条。') +
      (x.multiDay ? '有 ' + fmt(x.multiDay) + ' 场跨日对话。' : ''));
  }

  function summarizeModels(r) {
    const P = globalThis.WrappedPricing;
    const fx = P?.FX_CNY || 7.25;
    const pricingHidden = isPricingHidden(r);
    const arc = r.archive && typeof r.archive === 'object' ? r.archive : null;
    const x = r.insights && typeof r.insights === 'object' ? r.insights : {};

    const rawList = Array.isArray(arc?.models) && arc.models.length
      ? arc.models
      : (Array.isArray(x.models) && x.models.length
        ? x.models
        : (arc?.model ? [{ name: arc.model, count: arc.modelCount || 0, tokens: 0 }] : []));

    const rows = [];
    let splitInSum = 0, splitOutSum = 0, splitCrSum = 0, splitCwSum = 0;

    for (const item of rawList) {
      const rawName = String(item?.name ?? item?.model ?? '').trim();
      if (!rawName) continue;
      const sessions = Math.trunc(posNum(item.sessions ?? item.count));
      const totalT = Math.round(posNum(item.tokens));
      const inT = Math.round(posNum(item.inputTokens));
      const outT = Math.round(posNum(item.outputTokens));
      const crT = Math.round(posNum(item.cacheReadTokens));
      const cwT = Math.round(posNum(item.cacheWriteTokens));
      const reasoningT = Math.round(posNum(item.reasoningTokens));
      const peakT = Math.round(posNum(item.peakTokens ?? item.peak));
      const splitSum = inT + outT + crT + cwT;
      const hasSplit = splitSum > 0;
      const effTokens = Math.max(totalT, splitSum);
      if (sessions === 0 && effTokens === 0) continue;

      splitInSum += inT;
      splitOutSum += outT;
      splitCrSum += crT;
      splitCwSum += cwT;

      const isOther = Boolean(item.isOther);
      const rate = !isOther && P ? P.lookup(rawName) : null;
      let est = null;
      if (!isOther && P) {
        if (hasSplit && effTokens > splitSum) {
          const estSplit = P.estimate({
            model: rawName,
            tokens: splitSum,
            inputTokens: inT,
            outputTokens: outT,
            cacheReadTokens: crT,
            cacheWriteTokens: cwT
          });
          const estRest = P.estimate({ model: rawName, tokens: effTokens - splitSum });
          est = {
            ...estSplit,
            actualUsd: estSplit.actualUsd + estRest.actualUsd,
            listUsd: estSplit.listUsd + estRest.listUsd,
            basis: estSplit.matched ? 'estimated' : 'unpriced'
          };
        } else {
          est = P.estimate({
            model: rawName,
            tokens: effTokens,
            inputTokens: inT,
            outputTokens: outT,
            cacheReadTokens: crT,
            cacheWriteTokens: cwT
          });
        }
      }

      const isFree = Boolean(item.free || est?.free || rate?.free);
      const matched = !isOther && Boolean(est?.matched || rate?.matched);
      let actualUsd = est ? posNum(est.actualUsd) : posNum(item.costUsd ?? item.usd);
      let listUsd = est ? posNum(est.listUsd) : (posNum(item.listUsd) || actualUsd);
      if (!matched && posNum(item.costUsd ?? item.usd) > 0) {
        actualUsd = isFree ? 0 : posNum(item.costUsd ?? item.usd);
        listUsd = posNum(item.listUsd) || posNum(item.costUsd ?? item.usd);
      }

      const promptTokens = inT + crT + cwT;
      const rowHitRate = promptTokens > 0 ? calcHitRate(crT, inT, cwT) : null;
      let cacheSavedUsd = 0;
      if (!pricingHidden && !isOther && !isFree && effTokens > 0) {
        if (hasSplit && effTokens > splitSum) {
          const savSplit = calcCacheSavings({
            model: rawName,
            tokens: splitSum,
            inputTokens: inT,
            outputTokens: outT,
            cacheReadTokens: crT,
            cacheWriteTokens: cwT
          });
          const savRest = calcCacheSavings({ model: rawName, tokens: effTokens - splitSum }, arc?.empiricalMix);
          cacheSavedUsd = posNum(savSplit?.savedUsd) + posNum(savRest?.savedUsd);
        } else {
          const sav = calcCacheSavings(
            {
              model: rawName,
              tokens: effTokens,
              inputTokens: inT,
              outputTokens: outT,
              cacheReadTokens: crT,
              cacheWriteTokens: cwT
            },
            hasSplit ? null : arc?.empiricalMix
          );
          cacheSavedUsd = posNum(sav?.savedUsd);
        }
        if (!matched && cacheSavedUsd === 0 && posNum(item.cacheSavedUsd) > 0) {
          cacheSavedUsd = posNum(item.cacheSavedUsd);
        }
      }

      if (isFree || pricingHidden) {
        actualUsd = 0;
        cacheSavedUsd = 0;
        if (pricingHidden) listUsd = 0;
      }

      const basis = isOther
        ? (posNum(item.costUsd ?? item.usd) > 0 && !pricingHidden ? 'estimated' : 'unpriced')
        : (est?.basis || (hasSplit ? 'exact' : effTokens > 0 ? 'estimated' : 'unpriced'));
      rows.push({
        name: rawName,
        label: item.label || est?.label || rate?.label || rawName,
        family: isOther ? '' : (item.family || est?.family || rate?.family || 'Other'),
        isOther,
        sessions,
        tokens: effTokens,
        inputTokens: inT,
        outputTokens: outT,
        cacheReadTokens: crT,
        cacheWriteTokens: cwT,
        promptTokens,
        cacheHitRate: rowHitRate,
        reasoningTokens: reasoningT,
        peakTokens: peakT,
        hasSplit,
        splitSum,
        free: isFree,
        matched,
        basis,
        priceBasis: est?.priceBasis || rate?.basis || 'unpriced',
        rate: rate || {
          matched: false,
          free: isFree,
          inputPerM: posNum(item.unitInPerM),
          outputPerM: posNum(item.unitOutPerM),
          cacheReadPerM: posNum(item.unitCachePerM),
          cacheWritePerM: posNum(item.unitCacheWritePerM)
        },
        actualUsd,
        actualCny: actualUsd * fx,
        listUsd,
        listCny: listUsd * fx,
        cacheSavedUsd,
        cacheSavedCny: cacheSavedUsd * fx,
        noCacheUsd: (isFree || pricingHidden) ? 0 : (actualUsd + cacheSavedUsd),
        noCacheCny: ((isFree || pricingHidden) ? 0 : (actualUsd + cacheSavedUsd)) * fx
      });
    }

    rows.sort((a, b) => (Number(a.isOther) - Number(b.isOther)) || (b.tokens - a.tokens) || (b.sessions - a.sessions) || a.name.localeCompare(b.name));

    const tbSrc = arc?.tokenBreakdown || x.tokenBreakdown;
    const tb = {
      cacheRead: Math.round(posNum(tbSrc?.cacheRead ?? tbSrc?.cacheReadTokens)) || splitCrSum,
      input: Math.round(posNum(tbSrc?.input ?? tbSrc?.inputTokens)) || splitInSum,
      output: Math.round(posNum(tbSrc?.output ?? tbSrc?.outputTokens)) || splitOutSum,
      cacheWrite: Math.round(posNum(tbSrc?.cacheWrite ?? tbSrc?.cacheWriteTokens)) || splitCwSum
    };
    tb.total = tb.cacheRead + tb.input + tb.output + tb.cacheWrite;

    const textSessions = Math.trunc(posNum(r.sessions));
    const createdSessions = Math.max(
      textSessions,
      Math.trunc(posNum(arc?.totalSessions ?? arc?.sessions ?? r.createdSessions ?? x.createdSessions))
    );
    const withModel = Math.trunc(posNum(arc?.withModel ?? x.modelSessions));
    const withTokens = Math.trunc(posNum(arc?.withTokens ?? x.tokenSessions));
    const summedTokens = rows.reduce((s, row) => s + row.tokens, 0);
    const totalTokens = Math.round(posNum(arc?.tokens ?? x.tokens)) || summedTokens;
    const peakTokens = Math.round(posNum(arc?.peak ?? arc?.peakTokens ?? x.peakTokens)) ||
      rows.reduce((m, row) => Math.max(m, row.peakTokens), 0);

    const summedActualUsd = pricingHidden ? 0 : rows.reduce((s, row) => s + row.actualUsd, 0);
    const summedListUsd = pricingHidden ? 0 : rows.reduce((s, row) => s + row.listUsd, 0);
    const summedSavedUsd = pricingHidden ? 0 : rows.reduce((s, row) => s + row.cacheSavedUsd, 0);
    const totalUsd = pricingHidden ? 0 : (summedActualUsd > 0 ? summedActualUsd : posNum(arc?.totalCostUsd ?? x.totalCostUsd));
    const totalListUsd = pricingHidden ? 0 : (summedListUsd > 0 ? summedListUsd : (posNum(arc?.totalListUsd ?? x.totalListUsd) || totalUsd));
    const totalCacheSavedUsd = pricingHidden ? 0 : (summedSavedUsd > 0 ? summedSavedUsd : posNum(arc?.totalCacheSavedUsd ?? x.totalCacheSavedUsd));
    const totalCny = totalUsd * fx;
    const totalListCny = totalListUsd * fx;
    const totalCacheSavedCny = totalCacheSavedUsd * fx;

    const tbPromptTotal = tb.cacheRead + tb.input + tb.cacheWrite;
    const emp = arc?.empiricalMix || null;
    const empPromptTotal = emp ? posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.cacheWrite) : 0;
    let cacheHitRate = null;
    let cacheHitMode = null;
    if (tbPromptTotal > 0) {
      cacheHitRate = calcHitRate(tb.cacheRead, tb.input, tb.cacheWrite);
      cacheHitMode = 'exact';
    } else if (emp && posNum(emp.sampleTokens) > 0 && empPromptTotal > 0) {
      cacheHitRate = calcHitRate(emp.cacheRead, emp.input, emp.cacheWrite);
      cacheHitMode = 'empirical';
    }

    const namedRows = rows.filter(row => !row.isOther);
    const exactRows = namedRows.filter(row => row.tokens > 0 && !row.free && row.basis === 'exact');
    const estRows = namedRows.filter(row => row.tokens > 0 && !row.free && row.basis === 'estimated');
    const freeRows = namedRows.filter(row => row.free);
    const unpricedRows = namedRows.filter(row => row.tokens > 0 && !row.matched && !row.free);
    const pricedRows = namedRows.filter(row => row.tokens > 0 && row.matched && !row.free);
    const leadBySessions = namedRows.slice().sort((a, b) => (b.sessions - a.sessions) || (b.tokens - a.tokens))[0] || null;
    const leadByTokens = namedRows.find(row => row.tokens > 0) || null;
    const leadByCost = namedRows.slice().sort((a, b) => (b.actualUsd - a.actualUsd) || (b.tokens - a.tokens))[0] || null;

    const familyMap = new Map();
    for (const row of namedRows) {
      const key = row.family || 'Other';
      const entry = familyMap.get(key) || { key, label: key === 'Other' ? '其他' : key, count: 0, tokens: 0 };
      entry.count += 1;
      entry.tokens += row.tokens;
      familyMap.set(key, entry);
    }
    const families = [...familyMap.values()].sort((a, b) => {
      if (a.key === 'Other' && b.key !== 'Other') return 1;
      if (b.key === 'Other' && a.key !== 'Other') return -1;
      return (b.tokens - a.tokens) || (b.count - a.count) || a.label.localeCompare(b.label);
    });
    const hasExactRowCache = namedRows.some(row => row.cacheHitRate !== null);
    const totalNoCacheUsd = pricingHidden ? 0 : (totalUsd + totalCacheSavedUsd);
    const totalNoCacheCny = totalNoCacheUsd * fx;

    return {
      isArchive: Boolean(arc),
      pricingHidden,
      rows,
      families,
      hasExactRowCache,
      namedCount: Math.trunc(posNum(arc?.modelTotalCount)) || namedRows.length,
      tb,
      empiricalMix: emp,
      cacheHitRate,
      cacheHitMode,
      cacheSavingsExact: exactRows.length > 0 && estRows.length === 0,
      textSessions,
      createdSessions,
      delegatedSessions: Math.trunc(posNum(arc?.delegatedSessions ?? arc?.nonTextSessions ?? r.delegatedSessions ?? x.delegatedSessions)),
      withModel,
      withTokens,
      totalTokens,
      peakTokens,
      totalUsd,
      totalCny,
      totalListUsd,
      totalListCny,
      totalCacheSavedUsd,
      totalCacheSavedCny,
      totalNoCacheUsd,
      totalNoCacheCny,
      fx,
      pricingSource: arc?.pricingSource || x.pricingSource || P?.source || 'LiteLLM',
      pricingDate: arc?.pricingDate || x.pricingDate || P?.updated || '2026-12',
      blendRatio: P?.blendRatio || { cacheRead: .9778, input: .0187, output: .0035, cacheWrite: 0 },
      exactCount: exactRows.length,
      estimatedCount: estRows.length,
      freeCount: freeRows.length,
      unpricedCount: unpricedRows.length,
      pricedCount: pricedRows.length,
      leadBySessions,
      leadByTokens,
      leadByCost
    };
  }

  function costBasisShort(summary) {
    if (summary.exactCount > 0 && summary.estimatedCount === 0) return '实测输入/缓存/输出拆分';
    if (summary.exactCount > 0 && summary.estimatedCount > 0) return '实测拆分 + 缓存估算';
    if (summary.estimatedCount > 0) return '按缓存比例折算';
    return 'API 等价参考';
  }

  function volume(r, summary) {
    const strip = get('volume-strip');
    if (!strip) return;
    const x = r.insights || {};
    const arc = r.archive || null;

    const totalChars = Math.round(posNum(x.totalChars ?? arc?.totalChars ?? r.totalChars));
    const totalWords = Math.round(posNum(x.totalWords ?? arc?.totalWords ?? r.totalWords));
    const avgLength = Math.round(posNum(x.avgLength)) || (totalChars > 0 && r.total > 0 ? Math.round(totalChars / r.total) : 0);

    const hasChars = totalChars > 0;
    const hasTokens = summary.totalTokens > 0;
    const hasCost = !summary.pricingHidden && (summary.totalUsd > 0 || summary.totalListUsd > 0);
    const hasCreatedExtra = summary.createdSessions > summary.textSessions;
    const showSessions = summary.createdSessions > 0 && (hasCreatedExtra || hasChars || hasTokens || hasCost);

    hide('vol-sessions', !showSessions);
    if (showSessions) {
      put('vol-sessions-val', fmt(summary.createdSessions) + ' 场');
      if (hasCreatedExtra) {
        const diff = summary.createdSessions - summary.textSessions;
        put('vol-sessions-sub', '含 ' + fmt(summary.textSessions) + ' 场文字会话 · ' + fmt(diff) + ' 场委派/非文字');
      } else {
        put('vol-sessions-sub', '均含可识别用户文字输入');
      }
    }

    hide('vol-chars', !hasChars);
    if (hasChars) {
      put('vol-chars-val', totalChars >= 1e4 ? (totalChars / 1e4).toFixed(1) + ' 万字' : fmt(totalChars) + ' 字');
      const parts = [];
      if (avgLength > 0) parts.push('均条 ' + fmt(avgLength) + ' 字');
      if (totalChars >= 50000) parts.push('≈ ' + (totalChars / 100000).toFixed(1) + ' 本 10 万字长篇');
      else if (totalWords > 0) parts.push('约 ' + (totalWords >= 1e4 ? (totalWords / 1e4).toFixed(1) + ' 万词' : fmt(totalWords) + ' 词'));
      put('vol-chars-sub', parts.join(' · '));
    }

    hide('vol-tokens', !hasTokens);
    if (hasTokens) {
      put('vol-tokens-val', tokens(summary.totalTokens));
      const parts = [];
      if (summary.withTokens > 0) parts.push('覆盖 ' + fmt(summary.withTokens) + ' 场用量');
      if (summary.peakTokens > 0) parts.push('单场峰值 ' + tokens(summary.peakTokens));
      put('vol-tokens-sub', parts.join(' · '));
    }

    hide('vol-cost', !hasCost);
    if (hasCost) {
      const displayUsd = summary.totalUsd > 0 ? summary.totalUsd : summary.totalListUsd;
      const displayCny = displayUsd * summary.fx;
      put('vol-cost-val', fmtUsd(displayUsd));
      const note = summary.totalUsd > 0 ? costBasisShort(summary) : '免费档 API 折算';
      put('vol-cost-sub', '约 ' + fmtCny(displayCny) + ' · ' + note);
    } else {
      put('vol-cost-val', '—');
      put('vol-cost-sub', '');
    }

    strip.hidden = !(showSessions || hasChars || hasTokens || hasCost);
  }

  function applyMixFocus(kind, pin = false) {
    const host = get('token-mix');
    if (!host) return;
    if (pin) {
      pinnedMixFocus = pinnedMixFocus === kind ? '' : (kind || '');
    }
    const eff = pin ? pinnedMixFocus : (pinnedMixFocus || kind || '');
    if (eff) host.dataset.mixFocus = eff;
    else delete host.dataset.mixFocus;
    const legend = get('token-mix-legend');
    if (legend) {
      for (const btn of legend.querySelectorAll?.('[data-mix-kind]') || []) {
        btn.setAttribute('aria-pressed', String(Boolean(pinnedMixFocus && btn.dataset.mixKind === pinnedMixFocus)));
      }
    }
  }

  function renderCacheMatrix(summary, tb, emp) {
    const wrap = get('cache-matrix-wrap');
    const svg = get('cache-matrix');
    if (summary.cacheHitRate === null || summary.cacheHitMode === null) {
      if (wrap) wrap.hidden = true;
      if (svg) svg.replaceChildren();
      put('cache-matrix-stat', '');
      return;
    }
    if (wrap) wrap.hidden = false;
    const isExact = summary.cacheHitMode === 'exact';
    const inp = isExact ? tb.input : posNum(emp?.input);
    const cw = isExact ? tb.cacheWrite : posNum(emp?.cacheWrite);
    const cacheCells = Math.min(100, Math.max(0, Math.round(summary.cacheHitRate * 100)));
    const rem = 100 - cacheCells;
    let cwCells = 0;
    let inCells = rem;
    if (cw > 0 && rem > 0) {
      if (inp <= 0) {
        cwCells = rem;
        inCells = 0;
      } else {
        cwCells = Math.min(rem, Math.max(rem >= 2 ? 1 : 0, Math.round(rem * cw / (inp + cw))));
        inCells = Math.max(0, rem - cwCells);
      }
    }

    const statParts = [cacheCells + ' 格缓存复用'];
    if (inCells > 0) statParts.push(inCells + ' 格新输入');
    if (cwCells > 0) statParts.push(cwCells + ' 格缓存写入');
    put('cache-matrix-stat', statParts.join(' · '));

    if (!svg) return;
    svg.setAttribute('viewBox', '0 0 260 66');
    const cells = [];
    for (let i = 0; i < 100; i++) {
      const col = i % 20;
      const row = Math.floor(i / 20);
      const x = (1.5 + col * 13).toFixed(1);
      const y = 2 + row * 13;
      let kind = 'cache-read';
      let cls = 'cache-cell is-cache-read';
      if (i >= cacheCells && i < cacheCells + inCells) {
        kind = 'input';
        cls = 'cache-cell is-input';
      } else if (i >= cacheCells + inCells) {
        kind = 'cache-write';
        cls = 'cache-cell is-cache-write';
      }
      cells.push(svgEl('rect', { x, y, width: 10, height: 10, rx: 2, class: cls, 'data-mix-kind': kind }));
    }
    svg.replaceChildren(...cells);
  }

  function renderCacheWaterfall(summary) {
    const svg = get('cache-waterfall');
    const toggle = get('cost-compare-toggle');
    const canShow = !summary.pricingHidden && summary.totalUsd > 0 && summary.totalCacheSavedUsd > 0;
    if (!canShow) {
      if (svg) {
        setHidden(svg, true);
        svg.replaceChildren();
        delete svg.dataset.costMode;
      }
      if (toggle) setHidden(toggle, true);
      return;
    }

    const isNoCache = costCompareMode === 'nocache';
    if (toggle) {
      setHidden(toggle, false);
      for (const btn of toggle.querySelectorAll?.('[data-cost-mode]') || []) {
        if (!btn.dataset.costBound) {
          btn.dataset.costBound = '1';
          btn.addEventListener('click', () => setCostCompareMode(btn.dataset.costMode));
        }
        btn.setAttribute('aria-pressed', String(btn.dataset.costMode === (isNoCache ? 'nocache' : 'actual')));
      }
    }

    if (!svg) return;
    const noCacheUsd = summary.totalUsd + summary.totalCacheSavedUsd;
    const actualRatio = noCacheUsd > 0 ? summary.totalUsd / noCacheUsd : 0;
    const savedRatio = noCacheUsd > 0 ? summary.totalCacheSavedUsd / noCacheUsd : 0;
    const fmtP = ratio => {
      const p = ratio * 100;
      if (p <= 0) return '0%';
      if (p < 0.1) return '<0.1%';
      return p.toFixed(1) + '%';
    };

    setHidden(svg, false);
    svg.setAttribute('viewBox', '0 0 420 74');
    svg.dataset.costMode = isNoCache ? 'nocache' : 'actual';
    svg.setAttribute(
      'aria-label',
      '无缓存全价账单 ' + fmtUsd(noCacheUsd) + '，当前实付等价 ' + fmtUsd(summary.totalUsd) +
      '（' + fmtP(actualRatio) + '），Prompt 缓存削减 ' + fmtUsd(summary.totalCacheSavedUsd) +
      '（省 ' + fmtP(savedRatio) + '）'
    );

    const trackW = 416;
    const gap = 2;
    const actualW = Math.max(8, Math.min(trackW - gap - 8, Math.round(trackW * actualRatio)));
    const savedX = 2 + actualW + gap;
    const savedW = Math.max(8, trackW - actualW - gap);

    const defs = svgEl('defs');
    const pat = svgEl('pattern', {
      id: 'wf-hatch',
      width: 6,
      height: 6,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)'
    });
    pat.append(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 6,
      stroke: 'var(--aqua)', 'stroke-width': 1.4, opacity: '0.45',
      class: 'wf-hatch-line'
    }));
    defs.append(pat);

    const g = svgEl('g', { 'font-family': 'Inter, "PingFang SC", sans-serif' });
    g.append(
      svgEl('text', { x: 2, y: 11, fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 600, class: 'wf-label wf-label-top' }, '无缓存全价账单'),
      svgEl('text', { x: 418, y: 11, 'text-anchor': 'end', fill: 'var(--heading)', 'font-size': 10.5, 'font-weight': 650, class: 'wf-num wf-num-top' }, fmtUsd(noCacheUsd) + ' · 100%'),
      svgEl('rect', { x: 2, y: 17, width: trackW, height: 12, rx: 2, fill: 'var(--soft)', stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '4 3', class: 'wf-bar-nocache' }),
      svgEl('line', { x1: 2 + actualW, y1: 29, x2: 2 + actualW, y2: 37, stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '2 2', opacity: '0.6', class: 'wf-connector' }),
      svgEl('rect', { x: 2, y: 37, width: actualW, height: 14, rx: 2, fill: 'var(--violet)', class: 'wf-bar-actual' }),
      svgEl('rect', { x: savedX, y: 37, width: savedW, height: 14, rx: 2, fill: 'var(--aqua)', opacity: '0.24', class: 'wf-bar-saved' }),
      svgEl('rect', { x: savedX, y: 37, width: savedW, height: 14, rx: 2, fill: 'url(#wf-hatch)', class: 'wf-bar-saved-hatch' }),
      svgEl('rect', { x: 2, y: 60, width: 7, height: 7, rx: 1, fill: 'var(--violet)', class: 'wf-dot-actual' }),
      svgEl('text', { x: 13, y: 68, fill: 'var(--heading)', 'font-size': 10.5, 'font-weight': 600, class: 'wf-label wf-label-actual' }, '当前实付 ' + fmtUsd(summary.totalUsd) + ' · ' + fmtP(actualRatio)),
      svgEl('text', { x: 418, y: 68, 'text-anchor': 'end', fill: 'var(--aqua)', 'font-size': 10.5, 'font-weight': 640, class: 'wf-label wf-label-saved' }, '缓存削减 -' + fmtUsd(summary.totalCacheSavedUsd) + ' · 省 ' + fmtP(savedRatio))
    );
    svg.replaceChildren(defs, g);
  }

  function renderModelValuation(summary) {
    const showVal = !summary.pricingHidden && (summary.totalUsd > 0 || summary.totalListUsd > 0);
    const canNoCache = showVal && summary.totalUsd > 0 && summary.totalCacheSavedUsd > 0;
    if (!canNoCache && costCompareMode === 'nocache') costCompareMode = 'actual';
    const isNoCache = canNoCache && costCompareMode === 'nocache';

    get('model-story')?.classList.toggle('is-nocache-mode', isNoCache);
    get('model-valuation')?.classList.toggle('is-nocache-mode', isNoCache);
    get('model-board-wrap')?.classList.toggle('is-nocache-mode', isNoCache);
    put('model-col-cost-head', isNoCache ? '无缓存全价' : '估算价值');

    hide('model-valuation', !showVal);
    if (showVal) {
      if (isNoCache) {
        const noCacheUsd = summary.totalUsd + summary.totalCacheSavedUsd;
        const noCacheCny = noCacheUsd * summary.fx;
        const mult = summary.totalUsd > 0 ? noCacheUsd / summary.totalUsd : 1;
        put('model-val-eyebrow', summary.pricingSource + ' 无缓存全价对比 · ' + summary.pricingDate);
        put('model-val-usd', fmtUsd(noCacheUsd));
        put('model-val-cny', '约 ' + fmtCny(noCacheCny) + '（1 USD ≈ ' + summary.fx + ' CNY）');
        put('model-val-note', '假设未开启 Prompt 缓存 · 成本放大 ' + mult.toFixed(1) + '×（较实付多 +' + fmtUsd(summary.totalCacheSavedUsd) + '）');
      } else {
        const usd = summary.totalUsd > 0 ? summary.totalUsd : summary.totalListUsd;
        const cny = usd * summary.fx;
        put('model-val-eyebrow', summary.pricingSource + ' 公开单价估值 · ' + summary.pricingDate);
        put('model-val-usd', fmtUsd(usd));
        put('model-val-cny', '约 ' + fmtCny(cny) + '（1 USD ≈ ' + summary.fx + ' CNY）');
        const notes = [];
        if (summary.pricedCount > 0) notes.push(fmt(summary.pricedCount) + ' 款可定价模型');
        notes.push(costBasisShort(summary));
        if (summary.freeCount > 0) notes.push(fmt(summary.freeCount) + ' 款免费档未计入实付');
        if (summary.unpricedCount > 0) notes.push(fmt(summary.unpricedCount) + ' 款未收录单价');
        put('model-val-note', notes.join(' · '));
      }
    } else {
      put('model-val-usd', '—');
      put('model-val-cny', '');
      put('model-val-note', '');
    }
  }

  function renderTokenMix(summary) {
    const host = get('token-mix');
    if (!host) return;
    pinnedMixFocus = '';
    delete host.dataset.mixFocus;
    const tb = summary.tb;
    const emp = summary.empiricalMix;
    const hasExact = tb.total > 0;
    const hasEmpirical = !hasExact && emp && posNum(emp.sampleTokens) > 0 &&
      (posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.output) + posNum(emp.cacheWrite)) > 0;

    if (!hasExact && !hasEmpirical) {
      host.hidden = true;
      hide('cache-band', true);
      hide('cache-matrix-wrap', true);
      get('cache-matrix')?.replaceChildren();
      hide('cache-savings', true);
      hide('cache-waterfall', true);
      get('cache-waterfall')?.replaceChildren();
      hide('cost-compare-toggle', true);
      return;
    }
    host.hidden = false;

    const band = get('cache-band');
    const showCache = summary.cacheHitRate !== null && summary.cacheHitMode !== null;
    if (band) {
      band.hidden = !showCache;
      if (showCache) {
        const tier = cacheTierInfo(summary.cacheHitRate);
        if (tier) band.dataset.tier = tier.id;
        else delete band.dataset.tier;
        put('cache-hit-eyebrow', 'PROMPT 缓存命中率');
        put('cache-hit-val', fmtHitRate(summary.cacheHitRate));
        const tierEl = get('cache-tier');
        if (tierEl) {
          tierEl.hidden = !tier;
          if (tier) put('cache-tier-label', tier.label);
        }
        if (summary.cacheHitMode === 'exact') {
          const promptTotal = tb.cacheRead + tb.input + tb.cacheWrite;
          put('cache-formula', '实测缓存命中率 · 缓存读取 ' + tokens(tb.cacheRead) + ' / 全部输入 ' + tokens(promptTotal) + ' Token');
        } else {
          const scale = summary.totalTokens || posNum(emp.sampleTokens);
          const empPrompt = posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.cacheWrite);
          put('cache-formula', '样本实测缓存命中率 · 缓存读取 ≈ ' + tokens(scale * posNum(emp.cacheRead)) + ' / 全部输入 ≈ ' + tokens(scale * empPrompt) + ' Token');
        }
        renderCacheMatrix(summary, tb, emp);

        const showSav = !summary.pricingHidden && summary.totalCacheSavedUsd > 0;
        hide('cache-savings', !showSav);
        band.classList.toggle('is-savings-hidden', !showSav);
        if (showSav) {
          put('cache-sav-eyebrow', 'Prompt 缓存预计省下');
          put('cache-sav-val', fmtUsd(summary.totalCacheSavedUsd));
          const basisTail = summary.cacheSavingsExact ? '对比无缓存全价账单' : '对比无缓存全价账单（估算）';
          put('cache-sav-sub', '约 ' + fmtCny(summary.totalCacheSavedCny) + ' · ' + basisTail);
        } else {
          put('cache-sav-val', '—');
          put('cache-sav-sub', '');
        }
        renderCacheWaterfall(summary);
      } else {
        delete band.dataset.tier;
        put('cache-hit-val', '—');
        put('cache-formula', '');
        hide('cache-tier', true);
        hide('cache-matrix-wrap', true);
        get('cache-matrix')?.replaceChildren();
        hide('cache-savings', true);
        hide('cache-waterfall', true);
        get('cache-waterfall')?.replaceChildren();
        hide('cost-compare-toggle', true);
        band.classList.add('is-savings-hidden');
        put('cache-sav-val', '—');
        put('cache-sav-sub', '');
      }
    }

    let segments, totalBasis;
    if (hasExact) {
      const ratioNote = summary.totalTokens > tb.total * 1.02
        ? '实测拆分 ' + tokens(tb.total) + ' / 汇总 ' + tokens(summary.totalTokens) + ' Token'
        : '实测拆分合计 ' + tokens(tb.total) + ' Token';
      put('token-mix-total', ratioNote);
      totalBasis = tb.total;
      segments = [
        { kind: 'cache-read', cls: 'mix-cache-read', label: '缓存命中 Cache Read', value: tb.cacheRead, display: tokens(tb.cacheRead) },
        { kind: 'input', cls: 'mix-input', label: '常规输入 Input', value: tb.input, display: tokens(tb.input) },
        { kind: 'output', cls: 'mix-output', label: '模型输出 Output', value: tb.output, display: tokens(tb.output) },
        { kind: 'cache-write', cls: 'mix-cache-write', label: '缓存写入 Cache Write', value: tb.cacheWrite, display: tokens(tb.cacheWrite) }
      ].filter(s => s.value > 0);
    } else {
      const toolsNote = emp.toolsCount ? emp.toolsCount + ' 款工具 ' : '';
      put('token-mix-total', '基于 ' + toolsNote + tokens(emp.sampleTokens) + ' 实测样本拆分' + (summary.pricingHidden ? '' : '（LiteLLM 估值比例依据）'));
      totalBasis = posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.output) + posNum(emp.cacheWrite);
      const scale = summary.totalTokens || posNum(emp.sampleTokens);
      segments = [
        { kind: 'cache-read', cls: 'mix-cache-read', label: '缓存命中 Cache Read', value: posNum(emp.cacheRead), display: '≈ ' + tokens(scale * posNum(emp.cacheRead)) },
        { kind: 'input', cls: 'mix-input', label: '常规输入 Input', value: posNum(emp.input), display: '≈ ' + tokens(scale * posNum(emp.input)) },
        { kind: 'output', cls: 'mix-output', label: '模型输出 Output', value: posNum(emp.output), display: '≈ ' + tokens(scale * posNum(emp.output)) },
        { kind: 'cache-write', cls: 'mix-cache-write', label: '缓存写入 Cache Write', value: posNum(emp.cacheWrite), display: '≈ ' + tokens(scale * posNum(emp.cacheWrite)) }
      ].filter(s => s.value > 0);
    }

    const bar = get('token-mix-bar');
    const legend = get('token-mix-legend');
    if (bar) {
      bar.replaceChildren();
      for (const seg of segments) {
        const piece = el('i', 'mix-seg ' + seg.cls);
        piece.dataset.mixKind = seg.kind;
        piece.style.flexGrow = String(seg.value);
        piece.title = seg.label + '：' + seg.display + '（' + pctExact(seg.value, totalBasis) + '）';
        bar.append(piece);
      }
      bar.setAttribute('aria-label', 'Token 构成：' + segments.map(s => s.label + ' ' + pctExact(s.value, totalBasis)).join('，'));
    }
    if (legend) {
      legend.replaceChildren();
      for (const seg of segments) {
        const item = el('button', 'text-button mix-item');
        item.type = 'button';
        item.dataset.mixKind = seg.kind;
        item.setAttribute('aria-pressed', 'false');
        const dot = el('i', 'mix-dot ' + seg.cls);
        dot.setAttribute('aria-hidden', 'true');
        item.append(dot, el('span', '', seg.label), el('strong', '', pctExact(seg.value, totalBasis)), el('small', '', seg.display));
        item.addEventListener('mouseenter', () => applyMixFocus(seg.kind, false));
        item.addEventListener('mouseleave', () => applyMixFocus('', false));
        item.addEventListener('focus', () => applyMixFocus(seg.kind, false));
        item.addEventListener('blur', () => applyMixFocus('', false));
        item.addEventListener('click', () => applyMixFocus(seg.kind, true));
        legend.append(item);
      }
    }
  }

  function normalizeModelControlsState(summary) {
    if (summary.pricingHidden || summary.totalCacheSavedUsd <= 0) costCompareMode = 'actual';
    if (summary.pricingHidden && (modelSortKey === 'cost' || modelSortKey === 'saved')) modelSortKey = 'tokens';
    if (modelSortKey === 'saved' && summary.totalCacheSavedUsd <= 0) modelSortKey = 'tokens';
    if (modelSortKey === 'cache' && !summary.hasExactRowCache) modelSortKey = 'tokens';
    if (modelFamilyFilter !== 'all') {
      const valid = modelFamilyFilter === '__free__'
        ? summary.freeCount > 0
        : (summary.families || []).some(f => f.key === modelFamilyFilter);
      if (!valid) modelFamilyFilter = 'all';
    }
    const plotEligible = summary.rows.filter(r => !r.isOther && r.tokens > 0).length;
    if (plotEligible < 2) modelViewMode = 'list';
    const validNames = new Set(summary.rows.filter(r => !r.isOther).map(r => r.name));
    pkModels = pkModels.filter(name => validNames.has(name)).slice(0, 3);
  }

  function pickPkPresetPair(summary) {
    if (!summary || !Array.isArray(summary.rows)) return null;
    const named = summary.rows.filter(r => !r.isOther && r.tokens > 0);
    const pool = named.length >= 2 ? named : summary.rows.filter(r => !r.isOther && r.sessions > 0);
    if (pool.length < 2) return null;

    if (summary.pricingHidden) {
      const byTok = pool.slice().sort((a, b) => (b.tokens - a.tokens) || (b.sessions - a.sessions));
      const primary = byTok[0];
      const bySess = pool.filter(r => r.name !== primary.name).sort((a, b) => (b.sessions - a.sessions) || (b.tokens - a.tokens));
      return bySess[0] ? [primary, bySess[0]] : null;
    }

    const byCost = pool.slice().sort((a, b) => (b.actualUsd - a.actualUsd) || (b.tokens - a.tokens));
    const primary = byCost[0];
    const others = pool.filter(r => r.name !== primary.name);
    const cheapPaid = others
      .filter(r => !r.free && r.rate?.matched && r.rate.inputPerM > 0 && r.rate.inputPerM <= 0.5 && (primary.rate?.inputPerM <= 0 || r.rate.inputPerM < primary.rate.inputPerM))
      .sort((a, b) => (b.tokens - a.tokens) || (b.sessions - a.sessions));
    if (cheapPaid[0]) return [primary, cheapPaid[0]];

    const cheaperPaid = others
      .filter(r => !r.free && r.rate?.matched && r.rate.inputPerM > 0 && (primary.rate?.inputPerM <= 0 || r.rate.inputPerM < primary.rate.inputPerM))
      .sort((a, b) => (a.rate.inputPerM - b.rate.inputPerM) || (b.tokens - a.tokens));
    if (cheaperPaid[0]) return [primary, cheaperPaid[0]];

    const fallback = others.slice().sort((a, b) => (b.tokens - a.tokens) || (b.sessions - a.sessions));
    return fallback[0] ? [primary, fallback[0]] : null;
  }

  function computeModelSwap(src, dst, summary, isNoCache = false) {
    const P = globalThis.WrappedPricing;
    if (!src || !dst || !P || !(src.tokens > 0)) return null;
    const srcPriced = src.free || src.actualUsd > 0 || src.rate?.matched;
    const dstPriced = dst.free || dst.rate?.matched;
    if (!srcPriced || !dstPriced) return null;

    const srcCostUsd = src.free ? 0 : (isNoCache ? posNum(src.noCacheUsd) : posNum(src.actualUsd));
    const mix = summary?.empiricalMix || summary?.blendRatio || P.blendRatio;
    let dstCostUsd = 0;

    if (!dst.free) {
      const dstRate = P.lookup(dst.name);
      if (!dstRate.matched) return null;
      const calcForSplit = (inT, outT, crT, cwT) => {
        if (isNoCache) {
          return ((inT + crT + cwT) * dstRate.inputPerM + outT * dstRate.outputPerM) / 1e6;
        }
        const est = P.estimate({
          model: dst.name,
          tokens: inT + outT + crT + cwT,
          inputTokens: inT,
          outputTokens: outT,
          cacheReadTokens: crT,
          cacheWriteTokens: cwT
        });
        return posNum(est.actualUsd);
      };

      if (src.hasSplit && src.splitSum > 0) {
        dstCostUsd += calcForSplit(src.inputTokens, src.outputTokens, src.cacheReadTokens, src.cacheWriteTokens);
        const rest = Math.max(0, src.tokens - src.splitSum);
        if (rest > 0) {
          dstCostUsd += calcForSplit(
            rest * posNum(mix.input),
            rest * posNum(mix.output),
            rest * posNum(mix.cacheRead),
            rest * posNum(mix.cacheWrite)
          );
        }
      } else {
        dstCostUsd = calcForSplit(
          src.tokens * posNum(mix.input),
          src.tokens * posNum(mix.output),
          src.tokens * posNum(mix.cacheRead),
          src.tokens * posNum(mix.cacheWrite)
        );
      }
    }

    const deltaUsd = dstCostUsd - srcCostUsd;
    const savedUsd = srcCostUsd - dstCostUsd;
    const pctDelta = srcCostUsd > 0 ? (deltaUsd / srcCostUsd) * 100 : null;
    const isSaving = savedUsd > 0.005;
    const isIncrease = deltaUsd > 0.005;
    let deltaLabel = '成本基本持平';
    if (isSaving) {
      const pctStr = dst.free ? '-100%' : '-' + Math.min(100, (savedUsd / srcCostUsd) * 100).toFixed(1) + '%';
      deltaLabel = '省 ' + fmtUsd(savedUsd) + ' · ' + pctStr;
    } else if (isIncrease) {
      if (srcCostUsd > 0) {
        const mult = dstCostUsd / srcCostUsd;
        const rateStr = mult >= 5 ? mult.toFixed(1) + '×' : '+' + ((deltaUsd / srcCostUsd) * 100).toFixed(1) + '%';
        deltaLabel = '多花 ' + fmtUsd(deltaUsd) + ' · ' + rateStr;
      } else {
        deltaLabel = '需新增 ' + fmtUsd(dstCostUsd) + '（原模型免费）';
      }
    } else if (src.free && dst.free) {
      deltaLabel = '二者均为免费档（$0）';
    }

    return {
      srcModel: src.name,
      dstModel: dst.name,
      tokens: src.tokens,
      srcCostUsd,
      dstCostUsd,
      deltaUsd,
      savedUsd,
      pctDelta,
      isSaving,
      isIncrease,
      deltaLabel,
      isNoCache: Boolean(isNoCache)
    };
  }

  function getRibbonMetric(summary, filtered) {
    const isNoCache = !summary.pricingHidden && costCompareMode === 'nocache' && summary.totalCacheSavedUsd > 0;
    const defs = {
      tokens: { key: 'tokens', label: '按 Token 分布', get: r => posNum(r.tokens), fmt: v => tokens(v) + ' Token' },
      cost: {
        key: 'cost',
        label: isNoCache ? '按无缓存全价分布' : '按花费分布',
        get: r => posNum(isNoCache ? r.noCacheUsd : r.actualUsd),
        fmt: v => fmtUsd(v)
      },
      saved: { key: 'saved', label: '按缓存省钱分布', get: r => posNum(r.cacheSavedUsd), fmt: v => '省 ' + fmtUsd(v) },
      sessions: { key: 'sessions', label: '按会话分布', get: r => posNum(r.sessions), fmt: v => fmt(v) + ' 场' },
      cache: {
        key: 'cache',
        label: '按缓存命中量分布',
        get: r => r.cacheReadTokens > 0 ? posNum(r.cacheReadTokens) : (r.cacheHitRate !== null ? posNum(r.tokens) * posNum(r.cacheHitRate) : 0),
        fmt: (v, r) => (r && r.cacheHitRate !== null ? '命中 ' + fmtHitRate(r.cacheHitRate) + ' · ' : '') + tokens(v)
      }
    };
    const chosen = defs[modelSortKey] || defs.tokens;
    const total = filtered.reduce((s, r) => s + chosen.get(r), 0);
    if (total > 0) return chosen;
    const tokTotal = filtered.reduce((s, r) => s + posNum(r.tokens), 0);
    if (tokTotal > 0) {
      return { ...defs.tokens, label: modelFamilyFilter === '__free__' ? '免费档按 Token 分布' : defs.tokens.label };
    }
    const sessTotal = filtered.reduce((s, r) => s + posNum(r.sessions), 0);
    if (sessTotal > 0) return defs.sessions;
    return chosen;
  }

  function setRibbonHoverState(modelName, readoutText) {
    const ribbon = get('model-ribbon');
    put('model-ribbon-readout', readoutText || ribbonDefaultReadout);
    if (ribbon) {
      if (modelName) ribbon.dataset.ribbonHover = modelName;
      else delete ribbon.dataset.ribbonHover;
    }
    const board = get('model-board');
    if (board) {
      for (const wrap of board.children || []) {
        wrap.classList?.toggle('is-ribbon-hot', Boolean(modelName && wrap.dataset?.model === modelName));
      }
    }
    const quad = get('model-quadrant');
    if (quad) {
      for (const node of quad.querySelectorAll?.('.quad-node') || []) {
        node.classList?.toggle('is-ribbon-hot', Boolean(modelName && node.dataset?.model === modelName));
      }
    }
    const wrap = get('model-ribbon-wrap');
    if (wrap) {
      for (const keyEl of wrap.querySelectorAll?.('.model-ribbon-key') || []) {
        keyEl.classList?.toggle('is-hot', Boolean(modelName && keyEl.dataset?.model === modelName));
      }
    }
  }

  function focusAndOpenModel(modelName) {
    if (!activeModelSummary || !modelName) return;
    expandedModelName = modelName;
    if (modelViewMode === 'quadrant') {
      renderModelQuadrant(activeModelSummary);
      scrollTargetIntoView(get('model-quadrant-detail'));
      return;
    }
    const board = get('model-board');
    const exists = [...(board?.children || [])].some(w => w.dataset?.model === modelName);
    if (!exists && !modelsExpanded) {
      modelsExpanded = true;
      renderModelBoard(activeModelSummary, true);
    } else {
      syncExpandedModelRows();
    }
    const target = [...(get('model-board')?.children || [])].find(w => w.dataset?.model === modelName);
    if (target) scrollTargetIntoView(target);
  }

  function renderPkPreset(summary) {
    const btn = get('model-pk-preset');
    if (!btn) return;
    const pair = pickPkPresetPair(summary);
    if (!pair || pkModels.length >= 2) {
      setHidden(btn, true);
      delete btn.dataset.presetPair;
      return;
    }
    if (!btn.dataset.presetBound) {
      btn.dataset.presetBound = '1';
      btn.addEventListener('click', () => {
        if (!activeModelSummary) return;
        const raw = btn.dataset.presetPair || '';
        const parts = raw.split('|').filter(Boolean);
        if (parts.length >= 2) {
          pkModels = [parts[0], parts[1]];
          syncPkUi(activeModelSummary);
          scrollTargetIntoView(get('model-pk-tray'));
        }
      });
    }
    setHidden(btn, false);
    if (pkModels.length === 1) {
      const picked = pkModels[0];
      const partner = pair[1].name !== picked ? pair[1] : pair[0];
      btn.textContent = '与 ' + shortModelName(partner.name) + ' 快速对比 ↗';
      btn.dataset.presetPair = picked + '|' + partner.name;
      btn.title = picked + ' vs ' + partner.name;
    } else {
      btn.textContent = summary.pricingHidden ? '试比高频 vs 大体量 ↗' : '试比主力 vs 高性价比 ↗';
      btn.dataset.presetPair = pair[0].name + '|' + pair[1].name;
      btn.title = pair[0].name + ' vs ' + pair[1].name;
    }
  }

  function renderModelRibbon(summary, filtered) {
    const wrap = get('model-ribbon-wrap');
    const ribbon = get('model-ribbon');
    if (!wrap || !ribbon) return;
    if (summary.rows.length <= 1 || !filtered.length) {
      setHidden(wrap, true);
      ribbon.replaceChildren();
      get('model-ribbon-legend')?.replaceChildren();
      put('model-ribbon-readout', '');
      return;
    }
    const metric = getRibbonMetric(summary, filtered);
    const namedPos = filtered
      .filter(r => !r.isOther && metric.get(r) > 0)
      .sort((a, b) => (metric.get(b) - metric.get(a)) || (b.tokens - a.tokens) || (b.sessions - a.sessions));
    const otherRows = filtered.filter(r => r.isOther && metric.get(r) > 0);
    const total = namedPos.reduce((s, r) => s + metric.get(r), 0) + otherRows.reduce((s, r) => s + metric.get(r), 0);

    if (!(total > 0) || (namedPos.length === 0 && otherRows.length === 0)) {
      setHidden(wrap, true);
      ribbon.replaceChildren();
      get('model-ribbon-legend')?.replaceChildren();
      put('model-ribbon-readout', '');
      return;
    }

    setHidden(wrap, false);
    const segments = [];
    const needOtherBucket = namedPos.length > 7 || (namedPos.length > 6 && otherRows.length > 0) || (namedPos.length > 0 && otherRows.length > 0);
    const topSlice = needOtherBucket ? namedPos.slice(0, 6) : namedPos;
    const restSlice = needOtherBucket ? namedPos.slice(6) : [];
    const restVal = restSlice.reduce((s, r) => s + metric.get(r), 0) + otherRows.reduce((s, r) => s + metric.get(r), 0);

    topSlice.forEach((row, idx) => {
      segments.push({
        idx,
        isOther: false,
        row,
        label: row.name,
        shortLabel: shortModelName(row.name),
        value: metric.get(row)
      });
    });
    if (restVal > 0) {
      const restCount = (otherRows.length > 0 && modelFamilyFilter === 'all')
        ? Math.max(restSlice.length + otherRows.length, summary.namedCount - topSlice.length)
        : (restSlice.length + otherRows.length);
      segments.push({
        idx: -1,
        isOther: true,
        row: null,
        label: '其余 ' + restCount + ' 款',
        shortLabel: '其余 ' + restCount + ' 款',
        value: restVal
      });
    }

    const leader = segments[0];
    const leaderShare = pctShare(leader.value, total);
    ribbonDefaultReadout = metric.label + ' · 居首 ' + leader.label + ' 占 ' + leaderShare + '（' + metric.fmt(leader.value, leader.row) + '）';
    put('model-ribbon-readout', ribbonDefaultReadout);
    ribbon.dataset.metric = metric.key;
    delete ribbon.dataset.ribbonHover;
    ribbon.replaceChildren();

    let legend = get('model-ribbon-legend') || (wrap.querySelectorAll?.('.model-ribbon-legend') || [])[0];
    if (!legend) {
      legend = el('div', 'model-ribbon-legend');
      legend.id = 'model-ribbon-legend';
      legend.setAttribute('aria-hidden', 'true');
      wrap.append(legend);
    }
    legend.replaceChildren();

    for (const seg of segments) {
      const shareStr = pctShare(seg.value, total);
      const shareRatio = (seg.value * 100) / total;
      const btn = el('button', seg.isOther ? 'model-ribbon-seg is-other' : 'model-ribbon-seg');
      btn.type = 'button';
      btn.style.flexGrow = String(seg.value);
      btn.style.setProperty('--seg-share', shareRatio.toFixed(2) + '%');
      btn.dataset.share = shareStr;
      if (seg.isOther) {
        btn.dataset.segOther = 'true';
        btn.setAttribute('aria-label', seg.label + '：' + metric.label + '合计占 ' + shareStr + '（' + metric.fmt(seg.value, null) + '），点击展开全部列表');
        btn.title = seg.label + ' · ' + shareStr + '（' + metric.fmt(seg.value, null) + '）';
      } else {
        btn.dataset.segIdx = String(seg.idx);
        btn.dataset.modelHover = seg.row.name;
        btn.dataset.model = seg.row.name;
        btn.setAttribute('aria-label', seg.row.name + '：' + metric.label + '占 ' + shareStr + '（' + metric.fmt(seg.value, seg.row) + '），点击展开剖析');
        btn.title = seg.row.name + ' · ' + shareStr + '（' + metric.fmt(seg.value, seg.row) + '）';
      }

      const hoverText = seg.isOther
        ? metric.label + ' · ' + seg.label + ' 合计占 ' + shareStr + '（' + metric.fmt(seg.value, null) + '）· 点击展开全部'
        : metric.label + ' · ' + seg.row.name + ' 占 ' + shareStr + '（' + metric.fmt(seg.value, seg.row) + '）· 点击展开剖析';
      const hoverKey = seg.isOther ? '' : seg.row.name;

      btn.addEventListener('mouseenter', () => setRibbonHoverState(hoverKey, hoverText));
      btn.addEventListener('mouseleave', () => setRibbonHoverState('', ''));
      btn.addEventListener('focus', () => setRibbonHoverState(hoverKey, hoverText));
      btn.addEventListener('blur', () => setRibbonHoverState('', ''));
      btn.addEventListener('click', () => {
        if (!activeModelSummary) return;
        if (seg.isOther) {
          if (modelViewMode === 'quadrant') modelViewMode = 'list';
          modelsExpanded = true;
          renderModelBoard(activeModelSummary, true);
          scrollTargetIntoView(get('model-board'));
        } else {
          focusAndOpenModel(seg.row.name);
        }
      });
      ribbon.append(btn);

      const keyItem = el('span', seg.isOther ? 'model-ribbon-key is-other' : 'model-ribbon-key');
      if (!seg.isOther) {
        keyItem.dataset.segIdx = String(seg.idx);
        keyItem.dataset.model = seg.row.name;
      }
      const dot = el('i', seg.isOther ? 'model-ribbon-dot is-other' : 'model-ribbon-dot');
      if (!seg.isOther) dot.dataset.segIdx = String(seg.idx);
      keyItem.append(dot, el('span', 'model-ribbon-key-name', seg.shortLabel), el('span', 'model-ribbon-key-pct', shareStr));
      legend.append(keyItem);
    }

    renderPkPreset(summary);
  }

  function renderModelPkTray(summary) {
    const tray = get('model-pk-tray');
    if (!tray) return;
    const rowMap = new Map(summary.rows.filter(r => !r.isOther).map(r => [r.name, r]));
    pkModels = pkModels.filter(name => rowMap.has(name)).slice(0, 3);
    const pkRows = pkModels.map(name => rowMap.get(name));
    if (pkRows.length < 2) {
      setHidden(tray, true);
      tray.replaceChildren();
      return;
    }

    setHidden(tray, false);
    const hideCost = Boolean(summary.pricingHidden);
    const isNoCache = !hideCost && costCompareMode === 'nocache' && summary.totalCacheSavedUsd > 0;
    const swap = !hideCost ? computeModelSwap(pkRows[0], pkRows[1], summary, isNoCache) : null;
    tray.replaceChildren();

    const head = el('div', 'model-pk-head');
    const headLeft = el('div', 'model-pk-head-left');
    headLeft.append(
      el('span', 'model-pk-eyebrow', 'MODEL PK · 模型横向对比'),
      el('span', 'model-pk-count', '已选 ' + pkRows.length + ' / 3 款')
    );
    const headActions = el('div', 'model-pk-actions');
    const clearBtn = el('button', 'text-button model-pk-action', '清空对比');
    clearBtn.type = 'button';
    clearBtn.dataset.pkClear = '1';
    clearBtn.addEventListener('click', () => {
      if (!activeModelSummary) return;
      pkModels = [];
      syncPkUi(activeModelSummary);
    });
    headActions.append(clearBtn);
    head.append(headLeft, headActions);
    tray.append(head);

    const pricedPaid = pkRows.filter(r => !r.free && r.rate?.matched && r.rate.inputPerM > 0);
    const minInputPerM = pricedPaid.length ? Math.min(...pricedPaid.map(r => r.rate.inputPerM)) : 0;
    const hasRowHit = pkRows.some(r => r.cacheHitRate !== null);
    const slots = ['A', 'B', 'C'];

    const grid = el('div', 'model-pk-grid');
    grid.dataset.cols = String(pkRows.length);

    pkRows.forEach((row, idx) => {
      const col = el('div', 'model-pk-col');
      col.dataset.pkCol = row.name;

      const colHead = el('div', 'model-pk-col-head');
      colHead.append(el('span', 'model-pk-slot', slots[idx] || String(idx + 1)));
      const idWrap = el('div', 'model-pk-id');
      idWrap.append(el('strong', 'model-pk-name', row.name));
      const metaParts = [];
      if (row.family && row.family !== 'Other') metaParts.push(row.family);
      if (row.free) metaParts.push('免费档');
      if (metaParts.length) idWrap.append(el('span', 'model-pk-family', metaParts.join(' · ')));
      const rmBtn = el('button', 'text-button model-pk-remove', '移除');
      rmBtn.type = 'button';
      rmBtn.dataset.pkRemove = row.name;
      rmBtn.setAttribute('aria-label', '移出模型对比：' + row.name);
      rmBtn.addEventListener('click', () => {
        if (!activeModelSummary) return;
        togglePkModel(row.name);
      });
      colHead.append(idWrap, rmBtn);
      col.append(colHead);

      const dl = el('dl', 'model-pk-kv');
      const addRow = (k, valNodeOrText, cls) => {
        const pair = el('div', cls ? 'model-pk-kv-item ' + cls : 'model-pk-kv-item');
        pair.append(el('dt', '', k));
        const dd = document.createElement('dd');
        if (typeof valNodeOrText === 'string') dd.textContent = valNodeOrText;
        else dd.append(valNodeOrText);
        pair.append(dd);
        dl.append(pair);
      };

      if (!hideCost) {
        const priceWrap = document.createElement('span');
        if (row.free && !row.rate.inputPerM && !row.rate.outputPerM) {
          priceWrap.textContent = '$0（官方免费档）';
        } else if (row.rate.matched) {
          priceWrap.append(document.createTextNode(
            '$' + trimRate(row.rate.inputPerM) + ' / $' + trimRate(row.rate.outputPerM) + ' / $' + trimRate(row.rate.cacheReadPerM)
          ));
          if (row.free) {
            priceWrap.append(el('span', 'model-pk-mult is-base', ' 免费档'));
          } else if (minInputPerM > 0 && row.rate.inputPerM > 0) {
            const mult = row.rate.inputPerM / minInputPerM;
            if (mult >= 1.05) {
              const multLabel = (mult >= 10 ? mult.toFixed(1) : Number(mult.toFixed(2))) + '×';
              priceWrap.append(el('span', 'model-pk-mult', ' ' + multLabel));
            } else if (pricedPaid.length >= 2) {
              priceWrap.append(el('span', 'model-pk-mult is-base', ' 1× 基准'));
            }
          }
        } else {
          priceWrap.textContent = '未收录单价';
        }
        addRow('单价 (入/出/缓)', priceWrap, 'is-price');
      }

      addRow('会话数', row.sessions > 0 ? fmt(row.sessions) + ' 场' : '—');
      addRow('累计 Token', row.tokens > 0 ? tokens(row.tokens) : '—');
      addRow('场均 Token', row.sessions > 0 && row.tokens > 0 ? tokens(row.tokens / row.sessions) + ' / 场' : '—');
      if (hasRowHit) {
        addRow('缓存命中率', row.cacheHitRate !== null ? fmtHitRate(row.cacheHitRate) : '按样本估算');
      }
      if (!hideCost) {
        const costLabel = isNoCache ? '无缓存全价' : '等价花费';
        if (row.free) {
          addRow(costLabel, '$0（免费档）', 'is-cost');
        } else {
          const usdVal = isNoCache ? row.noCacheUsd : row.actualUsd;
          const cnyVal = isNoCache ? row.noCacheCny : row.actualCny;
          addRow(costLabel, usdVal > 0 ? fmtUsd(usdVal) + ' · 约 ' + fmtCny(cnyVal) : '—', 'is-cost');
        }
      }

      col.append(dl);
      grid.append(col);
    });
    tray.append(grid);

    if (!hideCost && swap) {
      const swapBox = el('div', 'model-pk-swap');
      swapBox.id = 'model-pk-swap';
      const swapHead = el('div', 'model-pk-swap-head');
      const swapText = el('p', 'model-pk-swap-text');
      const modeName = isNoCache ? '无缓存全价' : '等价花费';
      swapText.append(
        document.createTextNode('假如把 '),
        el('strong', 'pk-model-a', swap.srcModel),
        document.createTextNode(' 的 '),
        el('strong', '', tokens(swap.tokens)),
        document.createTextNode(' Token 换给 '),
        el('strong', 'pk-model-b', swap.dstModel),
        document.createTextNode(' 跑：' + modeName + '将从 '),
        el('strong', '', fmtUsd(swap.srcCostUsd)),
        document.createTextNode(' 变为 '),
        el('strong', '', fmtUsd(swap.dstCostUsd)),
        document.createTextNode('（'),
        el('strong', 'pk-swap-delta' + (swap.isSaving ? ' is-saving' : swap.isIncrease ? ' is-increase' : ''), swap.deltaLabel),
        document.createTextNode('）')
      );
      const swapDirBtn = el('button', 'text-button model-pk-action model-pk-swap-btn', '⇄ 互换方向');
      swapDirBtn.type = 'button';
      swapDirBtn.dataset.pkSwap = '1';
      swapDirBtn.addEventListener('click', () => {
        if (!activeModelSummary || pkModels.length < 2) return;
        const first = pkModels[0];
        pkModels[0] = pkModels[1];
        pkModels[1] = first;
        syncPkUi(activeModelSummary);
      });
      swapHead.append(swapText, swapDirBtn);

      const maxBar = Math.max(swap.srcCostUsd, swap.dstCostUsd, 0.01);
      const bars = el('div', 'pk-swap-bars');
      bars.setAttribute('aria-hidden', 'true');
      const makeSwapBar = (label, usd, cls) => {
        const row = el('div', 'pk-swap-bar-row');
        const track = el('span', 'pk-swap-track');
        const fill = el('i', cls);
        const w = usd > 0 ? Math.max(1.2, (usd / maxBar) * 100) : 0;
        fill.style.setProperty('--bar-width', w.toFixed(2) + '%');
        track.append(fill);
        row.append(el('span', 'pk-swap-bar-name', shortModelName(label)), track, el('span', 'pk-swap-bar-val', fmtUsd(usd)));
        return row;
      };
      bars.append(
        makeSwapBar(swap.srcModel, swap.srcCostUsd, 'pk-swap-fill is-src'),
        makeSwapBar(swap.dstModel, swap.dstCostUsd, 'pk-swap-fill ' + (swap.isSaving ? 'is-saving' : 'is-increase'))
      );

      swapBox.append(swapHead, bars);
      tray.append(swapBox);
    }
  }

  function syncPkUi(summary) {
    renderModelPkTray(summary);
    renderPkPreset(summary);
    const selectedSet = new Set(pkModels);
    const board = get('model-board');
    if (board) {
      for (const btn of board.querySelectorAll?.('.model-pk-btn') || []) {
        const name = btn.dataset?.pkModel || '';
        const on = selectedSet.has(name);
        btn.setAttribute('aria-pressed', String(on));
        btn.textContent = on ? '已选' : '对比';
        btn.setAttribute('aria-label', (on ? '移出模型对比：' : '加入模型对比：') + name);
      }
    }
    const qDetail = get('model-quadrant-detail');
    if (qDetail) {
      for (const btn of qDetail.querySelectorAll?.('.model-pk-btn') || []) {
        const name = btn.dataset?.pkModel || '';
        const on = selectedSet.has(name);
        btn.setAttribute('aria-pressed', String(on));
        btn.textContent = on ? '已选对比' : '加入对比';
      }
    }
  }

  function togglePkModel(modelName) {
    if (!activeModelSummary || !modelName) return;
    const idx = pkModels.indexOf(modelName);
    if (idx !== -1) {
      pkModels.splice(idx, 1);
    } else {
      if (pkModels.length >= 3) pkModels.shift();
      pkModels.push(modelName);
    }
    syncPkUi(activeModelSummary);
  }

  function computeQuadrantLayout(summary, opts = {}) {
    const W = 920;
    const H = 340;
    const x0 = 78;
    const x1 = 894;
    const y0 = 24;
    const y1 = 302;
    const allNamed = (summary?.rows || []).filter(r => !r.isOther && r.tokens > 0);
    if (allNamed.length < 2) return null;

    const hideCost = Boolean(summary.pricingHidden);
    const isNoCache = !hideCost && Boolean(opts.isNoCache) && summary.totalCacheSavedUsd > 0;
    const familyFilter = opts.familyFilter || 'all';
    const selectedModel = opts.selectedModel || null;
    const costOf = r => isNoCache ? posNum(r.noCacheUsd) : posNum(r.actualUsd);
    const isFreePoint = r => !hideCost && (r.free || costOf(r) <= 0);
    const paidRows = hideCost ? allNamed : allNamed.filter(r => !isFreePoint(r));
    const freeRows = hideCost ? [] : allNamed.filter(r => isFreePoint(r));
    const hasFreeLane = !hideCost && freeRows.length > 0;

    const paidY0 = y0;
    const paidY1 = hasFreeLane ? 236 : y1;
    const laneDividerY = hasFreeLane ? 246 : null;
    const freeLaneY = hasFreeLane ? 274 : null;

    const minTok = Math.min(...allNamed.map(r => r.tokens));
    const maxTok = Math.max(...allNamed.map(r => r.tokens));
    let xMinLog = Math.log10(Math.max(1, minTok)) - 0.2;
    let xMaxLog = Math.log10(Math.max(1, maxTok)) + 0.2;
    if (xMaxLog - xMinLog < 1.2) {
      const mid = (xMinLog + xMaxLog) / 2;
      xMinLog = mid - 0.6;
      xMaxLog = mid + 0.6;
    }
    const plotX0 = x0 + 28;
    const plotX1 = x1 - 28;
    const mapX = tok => plotX0 + ((Math.log10(Math.max(1, tok)) - xMinLog) / (xMaxLog - xMinLog)) * (plotX1 - plotX0);

    const xTicks = [];
    for (let e = Math.ceil(xMinLog); e <= Math.floor(xMaxLog); e++) {
      const val = Math.pow(10, e);
      xTicks.push({ val, x: mapX(val), label: formatAxisTokens(val) });
    }
    if (xTicks.length < 2) {
      xTicks.length = 0;
      xTicks.push(
        { val: minTok, x: mapX(minTok), label: formatAxisTokens(minTok) },
        { val: maxTok, x: mapX(maxTok), label: formatAxisTokens(maxTok) }
      );
    }

    let yTicks = [];
    let mapY = () => (paidY0 + paidY1) / 2;
    if (hideCost) {
      const sVals = allNamed.map(r => Math.max(1, r.sessions));
      const minS = Math.min(...sVals);
      const maxS = Math.max(...sVals);
      let yMinLog = Math.log10(minS) - 0.18;
      let yMaxLog = Math.log10(maxS) + 0.22;
      if (yMaxLog - yMinLog < 1.0) {
        const mid = (yMinLog + yMaxLog) / 2;
        yMinLog = mid - 0.5;
        yMaxLog = mid + 0.5;
      }
      const pY0 = paidY0 + 24;
      const pY1 = paidY1 - 22;
      mapY = v => pY1 - ((Math.log10(Math.max(1, v)) - yMinLog) / (yMaxLog - yMinLog)) * (pY1 - pY0);
      for (let e = Math.ceil(yMinLog); e <= Math.floor(yMaxLog); e++) {
        const val = Math.pow(10, e);
        yTicks.push({ val, y: mapY(val), label: formatAxisSessions(val) });
      }
      if (yTicks.length < 2) {
        yTicks = [
          { val: minS, y: mapY(minS), label: formatAxisSessions(minS) },
          { val: maxS, y: mapY(maxS), label: formatAxisSessions(maxS) }
        ];
      }
    } else if (paidRows.length > 0) {
      const cVals = paidRows.map(r => costOf(r));
      const minC = Math.min(...cVals);
      const maxC = Math.max(...cVals);
      let yMinLog = Math.log10(Math.max(0.001, minC)) - 0.22;
      let yMaxLog = Math.log10(Math.max(minC * 2, maxC)) + 0.22;
      if (yMaxLog - yMinLog < 1.0) {
        const mid = (yMinLog + yMaxLog) / 2;
        yMinLog = mid - 0.5;
        yMaxLog = mid + 0.5;
      }
      const pY0 = paidY0 + 22;
      const pY1 = paidY1 - 18;
      mapY = v => pY1 - ((Math.log10(Math.max(0.001, v)) - yMinLog) / (yMaxLog - yMinLog)) * (pY1 - pY0);
      const allExps = [];
      for (let e = Math.ceil(yMinLog); e <= Math.floor(yMaxLog); e++) allExps.push(e);
      const step = allExps.length > 5 ? 2 : 1;
      for (let i = 0; i < allExps.length; i += step) {
        const val = Math.pow(10, allExps[i]);
        yTicks.push({ val, y: mapY(val), label: formatAxisUsd(val) });
      }
      if (yTicks.length < 2) {
        yTicks = [
          { val: minC, y: mapY(minC), label: formatAxisUsd(minC) },
          { val: maxC, y: mapY(maxC), label: formatAxisUsd(maxC) }
        ];
      }
    }

    const maxSess = Math.max(1, ...allNamed.map(r => r.sessions));
    const matches = row => {
      if (familyFilter === 'all') return true;
      if (familyFilter === '__free__') return Boolean(row.free);
      return (row.family || 'Other') === familyFilter;
    };

    const points = allNamed.map(row => {
      const inFreeLane = isFreePoint(row);
      const cx = mapX(row.tokens);
      const cy = hideCost ? mapY(Math.max(1, row.sessions)) : (inFreeLane ? freeLaneY : mapY(costOf(row)));
      const r = Math.max(7, Math.min(26, 7 + (Math.sqrt(Math.max(0, row.sessions)) / Math.sqrt(maxSess)) * 19));
      const matchedFilter = matches(row);
      let tier = 'value';
      if (row.free) tier = 'free';
      else if (hideCost) tier = (row.family === 'GPT' || row.family === 'Claude') ? 'value' : 'flagship';
      else tier = (row.rate?.inputPerM >= 4 || costOf(row) >= 1000) ? 'flagship' : 'value';

      return {
        row,
        name: row.name,
        shortName: shortModelName(row.name),
        cx: Number(cx.toFixed(1)),
        cy: Number(cy.toFixed(1)),
        r: Number(r.toFixed(1)),
        inFreeLane,
        matchedFilter,
        tier,
        costUsd: costOf(row)
      };
    });

    const midX = Number(((x0 + x1) / 2).toFixed(1));
    const midY = Number(((paidY0 + paidY1) / 2).toFixed(1));
    const watermarks = hideCost
      ? [
          { x: x1 - 10, y: paidY0 + 16, anchor: 'end', text: '高频主力' },
          { x: x1 - 10, y: paidY1 - 8, anchor: 'end', text: '单场长文重度' },
          { x: x0 + 10, y: paidY0 + 16, anchor: 'start', text: '高频轻量' },
          { x: x0 + 10, y: paidY1 - 8, anchor: 'start', text: '零星尝鲜' }
        ]
      : [
          { x: x1 - 10, y: paidY0 + 16, anchor: 'end', text: '重炮攻坚' },
          { x: x1 - 10, y: paidY1 - 8, anchor: 'end', text: '性价比主力' },
          { x: x0 + 10, y: paidY0 + 16, anchor: 'start', text: '精锐点杀' },
          { x: x0 + 10, y: paidY1 - 8, anchor: 'start', text: '免费 / 轻量高频' }
        ];

    // Collision-free smart labels for top 5-6 prominent matching bubbles
    const matching = points.filter(p => p.matchedFilter);
    const picked = [];
    const seen = new Set();
    const pickOne = pt => {
      if (pt && !seen.has(pt.name) && picked.length < 6) {
        seen.add(pt.name);
        picked.push(pt);
      }
    };
    if (selectedModel) pickOne(matching.find(p => p.name === selectedModel));
    if (!hideCost) pickOne(matching.slice().sort((a, b) => (b.costUsd - a.costUsd) || (b.row.tokens - a.row.tokens))[0]);
    pickOne(matching.slice().sort((a, b) => (b.row.tokens - a.row.tokens) || (b.row.sessions - a.row.sessions))[0]);
    pickOne(matching.slice().sort((a, b) => (b.row.sessions - a.row.sessions) || (b.row.tokens - a.row.tokens))[0]);
    if (!hideCost) {
      pickOne(
        matching
          .filter(p => !p.row.free && p.row.rate?.matched && p.row.rate.inputPerM > 0 && p.row.rate.inputPerM <= 0.5)
          .sort((a, b) => b.row.tokens - a.row.tokens)[0]
      );
    }
    const byProminence = matching.slice().sort((a, b) => {
      const sa = Math.log10(Math.max(10, a.row.tokens)) * 0.5 + Math.log10(a.row.sessions + 1) + (a.costUsd > 0 ? Math.log10(a.costUsd + 1) * 0.45 : 0);
      const sb = Math.log10(Math.max(10, b.row.tokens)) * 0.5 + Math.log10(b.row.sessions + 1) + (b.costUsd > 0 ? Math.log10(b.costUsd + 1) * 0.45 : 0);
      return sb - sa;
    });
    for (const pt of byProminence) {
      if (picked.length >= 6) break;
      pickOne(pt);
    }

    const occupied = watermarks.map(wm => {
      const w = wm.text.length * 11 + 8;
      const bx = wm.anchor === 'end' ? wm.x - w : wm.x;
      return { x: bx, y: wm.y - 12, w, h: 15 };
    });
    const overlaps = (a, b, pad = 4) => !(
      a.x + a.w + pad <= b.x ||
      b.x + b.w + pad <= a.x ||
      a.y + a.h + pad <= b.y ||
      b.y + b.h + pad <= a.y
    );

    const hitsOtherBubble = (box, selfName) => matching.some(other => {
      if (other.name === selfName) return false;
      const nearX = Math.max(box.x, Math.min(other.cx, box.x + box.w));
      const nearY = Math.max(box.y, Math.min(other.cy, box.y + box.h));
      const dx = other.cx - nearX;
      const dy = other.cy - nearY;
      return dx * dx + dy * dy < (other.r + 3) * (other.r + 3);
    });

    const labels = [];
    for (const pt of picked) {
      const text = pt.shortName;
      const w = Math.max(38, text.length * 6.8 + 8);
      const h = 14;
      const candidates = [
        { x: pt.cx + pt.r + 6, y: pt.cy + 4, anchor: 'start', bx: pt.cx + pt.r + 6, by: pt.cy - 8 },
        { x: pt.cx - pt.r - 6, y: pt.cy + 4, anchor: 'end', bx: pt.cx - pt.r - 6 - w, by: pt.cy - 8 },
        { x: pt.cx, y: pt.cy - pt.r - 6, anchor: 'middle', bx: pt.cx - w / 2, by: pt.cy - pt.r - 18 },
        { x: pt.cx, y: pt.cy + pt.r + 14, anchor: 'middle', bx: pt.cx - w / 2, by: pt.cy + pt.r + 2 },
        { x: pt.cx + pt.r + 4, y: pt.cy - pt.r - 1, anchor: 'start', bx: pt.cx + pt.r + 4, by: pt.cy - pt.r - 13 },
        { x: pt.cx - pt.r - 4, y: pt.cy - pt.r - 1, anchor: 'end', bx: pt.cx - pt.r - 4 - w, by: pt.cy - pt.r - 13 }
      ];
      const yMaxLimit = pt.inFreeLane ? y1 - 2 : paidY1 - 2;
      const yMinLimit = pt.inFreeLane ? (laneDividerY || y0) + 2 : paidY0 + 2;

      const valid = [];
      for (const c of candidates) {
        const box = { x: c.bx, y: c.by, w, h };
        if (box.x < x0 + 2 || box.x + box.w > x1 - 2) continue;
        if (box.y < yMinLimit || box.y + box.h > yMaxLimit) continue;
        if (occupied.some(o => overlaps(box, o, 4))) continue;
        valid.push({ c, box, clearOfBubbles: !hitsOtherBubble(box, pt.name) });
      }
      const chosen = valid.find(v => v.clearOfBubbles) || valid[0] || null;
      if (chosen) {
        labels.push({
          model: pt.name,
          text,
          x: Number(chosen.c.x.toFixed(1)),
          y: Number(chosen.c.y.toFixed(1)),
          anchor: chosen.c.anchor,
          bbox: chosen.box
        });
        occupied.push(chosen.box);
      }
    }

    return {
      width: W,
      height: H,
      plot: { x0, x1, y0, y1, paidY0, paidY1, laneDividerY, freeLaneY, midX, midY },
      hideCost,
      isNoCache,
      hasFreeLane,
      xAxisTitle: 'Token 额度（对数刻度）',
      yAxisTitle: hideCost ? '会话数' : (isNoCache ? '无缓存全价' : '等价花费'),
      xTicks,
      yTicks,
      watermarks,
      points,
      labels
    };
  }

  function formatQuadrantReadout(row, summary, hideCost, isNoCache) {
    if (!row) return '';
    const parts = [row.name];
    if (row.sessions > 0) parts.push(fmt(row.sessions) + ' 场');
    if (row.tokens > 0) parts.push(tokens(row.tokens) + ' Token');
    if (!hideCost) {
      if (row.free) {
        parts.push('$0 免费档');
      } else {
        const usd = isNoCache ? row.noCacheUsd : row.actualUsd;
        if (usd > 0) parts.push((isNoCache ? '无缓存 ' : '') + fmtUsd(usd));
        if (!isNoCache && row.cacheSavedUsd > 0) parts.push('缓存省 ' + fmtUsd(row.cacheSavedUsd));
      }
    }
    parts.push(expandedModelName === row.name ? '已展开剖析' : '点击气泡展开剖析');
    return parts.join(' · ');
  }

  function renderQuadrantDetail(summary) {
    const detail = get('model-quadrant-detail');
    if (!detail) return;
    if (!expandedModelName) {
      setHidden(detail, true);
      detail.replaceChildren();
      return;
    }
    const row = summary.rows.find(r => !r.isOther && r.name === expandedModelName);
    if (!row) {
      setHidden(detail, true);
      detail.replaceChildren();
      return;
    }
    const hideCost = Boolean(summary.pricingHidden);
    setHidden(detail, false);
    detail.replaceChildren();

    const bar = el('div', 'model-quadrant-detail-head');
    const titleWrap = el('div', 'model-quadrant-detail-title');
    titleWrap.append(el('strong', 'model-name', row.name));
    if (row.family && row.family !== 'Other') titleWrap.append(el('span', 'model-family', row.family));
    if (row.free) titleWrap.append(el('span', 'model-tag', '免费档'));

    const actions = el('div', 'model-quadrant-detail-actions');
    const isPk = pkModels.includes(row.name);
    const pkBtn = el('button', 'text-button model-pk-btn', isPk ? '已选对比' : '加入对比');
    pkBtn.type = 'button';
    pkBtn.dataset.pkModel = row.name;
    pkBtn.setAttribute('aria-pressed', String(isPk));
    pkBtn.addEventListener('click', () => togglePkModel(row.name));

    const closeBtn = el('button', 'text-button model-quadrant-close', '收起 ×');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => {
      expandedModelName = null;
      if (activeModelSummary) renderModelQuadrant(activeModelSummary);
    });

    actions.append(pkBtn, closeBtn);
    bar.append(titleWrap, actions);
    const drawer = buildModelDrawer(row, summary, hideCost, 'model-quadrant-drawer');
    drawer.hidden = false;
    detail.append(bar, drawer);
  }

  function renderModelQuadrant(summary) {
    const wrap = get('model-quadrant-wrap');
    const svg = get('model-quadrant');
    const detail = get('model-quadrant-detail');
    const legend = get('model-quadrant-legend');
    if (!wrap || !svg) return;

    if (modelViewMode !== 'quadrant') {
      setHidden(wrap, true);
      svg.replaceChildren();
      if (detail) {
        setHidden(detail, true);
        detail.replaceChildren();
      }
      return;
    }

    const hideCost = Boolean(summary.pricingHidden);
    const isNoCache = !hideCost && costCompareMode === 'nocache' && summary.totalCacheSavedUsd > 0;
    const layout = computeQuadrantLayout(summary, {
      familyFilter: modelFamilyFilter,
      isNoCache,
      selectedModel: expandedModelName
    });
    if (!layout) {
      setHidden(wrap, true);
      svg.replaceChildren();
      return;
    }

    setHidden(wrap, false);
    svg.setAttribute('viewBox', '0 0 ' + layout.width + ' ' + layout.height);
    svg.setAttribute(
      'aria-label',
      '模型效能象限图谱：横轴 ' + layout.xAxisTitle + '，纵轴 ' + layout.yAxisTitle + '，气泡面积表示会话数'
    );

    if (legend) {
      legend.replaceChildren();
      const items = hideCost
        ? [
            { tier: 'value', text: '主力家族' },
            { tier: 'flagship', text: '多元生态' },
            { tier: 'free', text: '免费档' }
          ]
        : [
            { tier: 'flagship', text: '旗舰重炮' },
            { tier: 'value', text: '高性价比付费' },
            { tier: 'free', text: '$0 免费档' }
          ];
      for (const it of items) {
        const chip = el('span', 'quad-legend-item');
        const dot = el('i', 'quad-legend-dot is-' + it.tier);
        chip.append(dot, document.createTextNode(it.text));
        legend.append(chip);
      }
      legend.append(el('span', 'quad-legend-size', '气泡大小 = 会话数'));
    }

    const matchingPts = layout.points.filter(p => p.matchedFilter);
    if (expandedModelName && !matchingPts.some(p => p.name === expandedModelName)) {
      expandedModelName = null;
    }
    const defaultPt = (expandedModelName && matchingPts.find(p => p.name === expandedModelName)) ||
      matchingPts.slice().sort((a, b) => (hideCost ? (b.row.tokens - a.row.tokens) : (b.costUsd - a.costUsd)) || (b.row.sessions - a.row.sessions))[0] ||
      layout.points[0];
    quadrantDefaultReadout = formatQuadrantReadout(defaultPt?.row, summary, hideCost, isNoCache);
    put('model-quadrant-readout', quadrantDefaultReadout);

    const { x0, x1, y0, y1, paidY0, paidY1, laneDividerY, freeLaneY, midX, midY } = layout.plot;
    const rootG = svgEl('g', { 'font-family': 'Inter, "PingFang SC", sans-serif' });

    // 1. Gridlines & axes
    const gridG = svgEl('g', { class: 'quad-grid', 'aria-hidden': 'true' });
    for (const xt of layout.xTicks) {
      gridG.append(
        svgEl('line', { x1: xt.x.toFixed(1), y1: y0, x2: xt.x.toFixed(1), y2: y1, stroke: 'var(--selected)', 'stroke-width': 1, class: 'quad-grid-line' }),
        svgEl('text', { x: xt.x.toFixed(1), y: y1 + 16, 'text-anchor': 'middle', fill: 'var(--muted)', 'font-size': 11, class: 'quad-axis-tick' }, xt.label)
      );
    }
    for (const yt of layout.yTicks) {
      gridG.append(
        svgEl('line', { x1: x0, y1: yt.y.toFixed(1), x2: x1, y2: yt.y.toFixed(1), stroke: 'var(--selected)', 'stroke-width': 1, class: 'quad-grid-line' }),
        svgEl('text', { x: x0 - 8, y: (yt.y + 4).toFixed(1), 'text-anchor': 'end', fill: 'var(--muted)', 'font-size': 11, class: 'quad-axis-tick' }, yt.label)
      );
    }
    // Quadrant mid dividers
    gridG.append(
      svgEl('line', { x1: midX, y1: paidY0, x2: midX, y2: paidY1, stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: '0.32', class: 'quad-mid-line' }),
      svgEl('line', { x1: x0, y1: midY, x2: x1, y2: midY, stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: '0.32', class: 'quad-mid-line' })
    );
    // Dedicated $0 free lane
    if (layout.hasFreeLane) {
      gridG.append(
        svgEl('rect', { x: x0, y: laneDividerY, width: x1 - x0, height: y1 - laneDividerY, rx: 2, fill: 'var(--surface)', class: 'quad-free-lane' }),
        svgEl('line', { x1: x0, y1: laneDividerY, x2: x1, y2: laneDividerY, stroke: 'var(--aqua)', 'stroke-width': 1, 'stroke-dasharray': '5 3', opacity: '0.65', class: 'quad-free-divider' }),
        svgEl('text', { x: x0 - 8, y: freeLaneY + 4, 'text-anchor': 'end', fill: 'var(--aqua)', 'font-size': 11, 'font-weight': 620, class: 'quad-axis-tick is-free-lane' }, '$0 免费档')
      );
    }
    // Axis titles & baseline
    gridG.append(
      svgEl('line', { x1: x0, y1: y1, x2: x1, y2: y1, stroke: 'var(--selected)', 'stroke-width': 1.2, class: 'quad-axis-base' }),
      svgEl('text', { x: x1, y: layout.height - 6, 'text-anchor': 'end', fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 580, class: 'quad-axis-title' }, layout.xAxisTitle + ' →'),
      svgEl('text', { x: x0, y: 14, 'text-anchor': 'start', fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 580, class: 'quad-axis-title' }, '↑ ' + layout.yAxisTitle)
    );
    // 4 quadrant watermarks
    for (const wm of layout.watermarks) {
      gridG.append(svgEl('text', { x: wm.x, y: wm.y, 'text-anchor': wm.anchor, fill: 'var(--muted)', 'font-size': 11, 'font-weight': 600, opacity: '0.58', class: 'quad-watermark' }, wm.text));
    }
    rootG.append(gridG);

    // 2. Bubbles (dimmed first, then matching largest-to-smallest, selected last)
    const orderedPts = layout.points.slice().sort((a, b) => {
      if (a.matchedFilter !== b.matchedFilter) return a.matchedFilter ? 1 : -1;
      const aSel = a.name === expandedModelName ? 1 : 0;
      const bSel = b.name === expandedModelName ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      return b.r - a.r;
    });

    const tierColor = tier => tier === 'free' ? 'var(--aqua)' : tier === 'flagship' ? 'var(--orchid)' : 'var(--violet)';
    const bubblesG = svgEl('g', { class: 'quad-bubbles' });
    for (const pt of orderedPts) {
      const isSelected = Boolean(expandedModelName && pt.name === expandedModelName);
      const cls = 'quad-node is-' + pt.tier +
        (pt.matchedFilter ? '' : ' is-dimmed') +
        (isSelected ? ' is-selected' : '');
      const attrs = {
        class: cls,
        'data-model': pt.name,
        'data-tier': pt.tier
      };
      if (pt.matchedFilter) {
        attrs.role = 'button';
        attrs.tabindex = '0';
        attrs['aria-pressed'] = String(isSelected);
        attrs['aria-label'] = formatQuadrantReadout(pt.row, summary, hideCost, isNoCache);
      } else {
        attrs['aria-hidden'] = 'true';
        attrs.opacity = '0.14';
      }
      const fillCol = tierColor(pt.tier);
      const g = svgEl('g', attrs);
      g.append(
        svgEl('circle', { cx: pt.cx, cy: pt.cy, r: Math.max(pt.r, 14), fill: 'transparent', class: 'quad-hit' }),
        svgEl('circle', { cx: pt.cx, cy: pt.cy, r: pt.r, fill: fillCol, 'fill-opacity': isSelected ? '0.88' : '0.72', stroke: fillCol, 'stroke-width': isSelected ? 2 : 1.4, class: 'quad-bubble is-' + pt.tier })
      );
      if (isSelected) {
        g.append(svgEl('circle', { cx: pt.cx, cy: pt.cy, r: (pt.r + 3.5).toFixed(1), fill: 'none', stroke: 'var(--heading)', 'stroke-width': 1.6, class: 'quad-select-ring' }));
      }

      if (pt.matchedFilter) {
        const hoverText = formatQuadrantReadout(pt.row, summary, hideCost, isNoCache);
        const onEnter = () => {
          g.classList.add('is-hovered');
          put('model-quadrant-readout', hoverText);
        };
        const onLeave = () => {
          g.classList.remove('is-hovered');
          put('model-quadrant-readout', quadrantDefaultReadout);
        };
        const onActivate = () => {
          if (!activeModelSummary) return;
          expandedModelName = expandedModelName === pt.name ? null : pt.name;
          renderModelQuadrant(activeModelSummary);
        };
        g.addEventListener('mouseenter', onEnter);
        g.addEventListener('mouseleave', onLeave);
        g.addEventListener('focus', onEnter);
        g.addEventListener('blur', onLeave);
        g.addEventListener('click', onActivate);
        g.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onActivate();
          }
        });
      }
      bubblesG.append(g);
    }
    rootG.append(bubblesG);

    // 3. Smart collision-free labels
    const labelsG = svgEl('g', { class: 'quad-labels', 'aria-hidden': 'true' });
    for (const lbl of layout.labels) {
      labelsG.append(svgEl('text', {
        x: lbl.x,
        y: lbl.y,
        'text-anchor': lbl.anchor,
        fill: 'var(--heading)',
        'font-size': 11,
        'font-weight': lbl.model === expandedModelName ? 700 : 600,
        class: 'quad-label' + (lbl.model === expandedModelName ? ' is-selected' : '')
      }, lbl.text));
    }
    rootG.append(labelsG);

    svg.replaceChildren(rootG);
    renderQuadrantDetail(summary);
  }

  function setModelView(mode) {
    if (!activeModelSummary) return;
    const plotEligible = activeModelSummary.rows.filter(r => !r.isOther && r.tokens > 0).length;
    const next = mode === 'quadrant' && plotEligible >= 2 ? 'quadrant' : 'list';
    if (modelViewMode === next) return;
    modelViewMode = next;
    renderModelBoard(activeModelSummary, modelsExpanded);
  }

  function getFilteredSortedRows(summary) {
    const isNoCache = !summary.pricingHidden && costCompareMode === 'nocache' && summary.totalCacheSavedUsd > 0;
    let list;
    if (modelFamilyFilter === 'all') {
      list = summary.rows.slice();
    } else if (modelFamilyFilter === '__free__') {
      list = summary.rows.filter(r => !r.isOther && r.free);
    } else {
      list = summary.rows.filter(r => !r.isOther && (r.family || 'Other') === modelFamilyFilter);
    }

    list.sort((a, b) => {
      const otherOrder = Number(a.isOther) - Number(b.isOther);
      if (otherOrder !== 0) return otherOrder;
      if (modelSortKey === 'cost') {
        const av = isNoCache ? a.noCacheUsd : a.actualUsd;
        const bv = isNoCache ? b.noCacheUsd : b.actualUsd;
        return (bv - av) || (b.listUsd - a.listUsd) || (b.tokens - a.tokens) || (b.sessions - a.sessions) || a.name.localeCompare(b.name);
      }
      if (modelSortKey === 'saved') {
        return (b.cacheSavedUsd - a.cacheSavedUsd) || (b.actualUsd - a.actualUsd) || (b.tokens - a.tokens) || a.name.localeCompare(b.name);
      }
      if (modelSortKey === 'sessions') {
        return (b.sessions - a.sessions) || (b.tokens - a.tokens) || a.name.localeCompare(b.name);
      }
      if (modelSortKey === 'cache') {
        const ar = a.cacheHitRate === null ? -1 : a.cacheHitRate;
        const br = b.cacheHitRate === null ? -1 : b.cacheHitRate;
        return (br - ar) || (b.tokens - a.tokens) || (b.sessions - a.sessions) || a.name.localeCompare(b.name);
      }
      return (b.tokens - a.tokens) || (b.sessions - a.sessions) || a.name.localeCompare(b.name);
    });
    return list;
  }

  function renderModelControls(summary, visibleCount, totalCount) {
    const controls = get('model-controls');
    const sortGroup = get('model-sort-group');
    const familyGroup = get('model-family-group');
    if (!controls) return;
    if (summary.rows.length <= 1) {
      controls.hidden = true;
      setHidden(get('model-view-toggle'), true);
      setHidden(get('model-pk-preset'), true);
      return;
    }
    controls.hidden = false;

    if (sortGroup) {
      const sortOpts = [
        { key: 'tokens', label: '按 Token' },
        ...(!summary.pricingHidden ? [{ key: 'cost', label: '按花费' }] : []),
        ...(!summary.pricingHidden && summary.totalCacheSavedUsd > 0 ? [{ key: 'saved', label: '按省钱' }] : []),
        { key: 'sessions', label: '按会话' },
        ...(summary.hasExactRowCache ? [{ key: 'cache', label: '按命中率' }] : [])
      ];
      const sortSig = sortOpts.map(o => o.key).join('|');
      if (sortGroup.dataset.sig !== sortSig) {
        sortGroup.dataset.sig = sortSig;
        sortGroup.replaceChildren();
        for (const opt of sortOpts) {
          const btn = el('button', 'text-button model-sort-btn', opt.label);
          btn.type = 'button';
          btn.dataset.modelSort = opt.key;
          btn.setAttribute('aria-pressed', String(modelSortKey === opt.key));
          btn.addEventListener('click', () => {
            if (!activeModelSummary || modelSortKey === opt.key) return;
            modelSortKey = opt.key;
            renderModelBoard(activeModelSummary, modelsExpanded);
          });
          sortGroup.append(btn);
        }
      } else {
        for (const btn of sortGroup.children || []) {
          btn.setAttribute('aria-pressed', String(btn.dataset?.modelSort === modelSortKey));
        }
      }
    }

    if (familyGroup) {
      const fams = summary.families || [];
      const showFamilies = fams.length >= 2 || summary.freeCount > 0;
      familyGroup.hidden = !showFamilies;
      if (showFamilies) {
        const itemizedTotal = summary.rows.filter(r => !r.isOther).length;
        const filterOpts = [
          { key: 'all', label: '全部', count: itemizedTotal },
          ...fams.map(f => ({ key: f.key, label: f.label, count: f.count })),
          ...(summary.freeCount > 0 ? [{ key: '__free__', label: '免费档', count: summary.freeCount }] : [])
        ];
        const famSig = filterOpts.map(o => o.key + ':' + o.count).join('|');
        if (familyGroup.dataset.sig !== famSig) {
          familyGroup.dataset.sig = famSig;
          familyGroup.replaceChildren();
          for (const opt of filterOpts) {
            const btn = el('button', 'text-button model-filter-btn');
            btn.type = 'button';
            btn.dataset.modelFamily = opt.key;
            btn.setAttribute('aria-pressed', String(modelFamilyFilter === opt.key));
            btn.append(document.createTextNode(opt.label + ' '), el('span', 'model-filter-count', String(opt.count)));
            btn.addEventListener('click', () => {
              if (!activeModelSummary || modelFamilyFilter === opt.key) return;
              modelFamilyFilter = opt.key;
              expandedModelName = null;
              renderModelBoard(activeModelSummary, modelsExpanded);
            });
            familyGroup.append(btn);
          }
        } else {
          for (const btn of familyGroup.children || []) {
            btn.setAttribute('aria-pressed', String(btn.dataset?.modelFamily === modelFamilyFilter));
          }
        }
      } else {
        delete familyGroup.dataset.sig;
        familyGroup.replaceChildren();
      }
    }

    const viewToggle = get('model-view-toggle');
    if (viewToggle) {
      const plotEligible = summary.rows.filter(r => !r.isOther && r.tokens > 0).length;
      const showViewToggle = plotEligible >= 2;
      setHidden(viewToggle, !showViewToggle);
      if (showViewToggle) {
        for (const btn of viewToggle.children || []) {
          if (!btn.dataset?.viewBound) {
            btn.dataset.viewBound = '1';
            btn.addEventListener('click', () => setModelView(btn.dataset.modelView));
          }
          btn.setAttribute('aria-pressed', String(btn.dataset?.modelView === modelViewMode));
        }
      }
    }

    put('model-filter-status', '当前显示 ' + fmt(visibleCount) + ' / ' + fmt(totalCount) + ' 款模型');
  }

  function buildModelDrawer(row, summary, hideCost, drawerId) {
    const drawer = el('div', 'model-drawer');
    drawer.id = drawerId;
    const grid = el('div', hideCost ? 'model-drawer-grid is-pricing-hidden' : 'model-drawer-grid');

    // Column 1: Price Ladder (omitted when pricingHidden)
    if (!hideCost) {
      const colPrice = el('div', 'drawer-col drawer-price');
      colPrice.append(el('h4', 'drawer-title', '单价阶梯标尺（每 1M Token）'));
      if (row.isOther) {
        colPrice.append(el('p', 'drawer-note', '多款长尾模型合并统计，未单列统一单价。'));
      } else if (row.free && !row.rate.inputPerM && !row.rate.outputPerM) {
        colPrice.append(el('p', 'drawer-note', '官方免费额度，输入、缓存与输出单价均为 $0。'));
      } else if (row.matched) {
        const ladder = el('div', 'price-ladder');
        const maxRate = Math.max(row.rate.outputPerM, row.rate.inputPerM, row.rate.cacheReadPerM, 0.001);
        const multText = (val, base) => {
          if (!(base > 0)) return '';
          const m = val / base;
          if (m < 0.1) return m.toFixed(2) + '×';
          if (m < 1) return Number(m.toFixed(2)) + '×';
          return Number(m.toFixed(1)) + '×';
        };
        const cacheDiscount = row.rate.inputPerM > 0 && row.rate.cacheReadPerM < row.rate.inputPerM
          ? multText(row.rate.cacheReadPerM, row.rate.inputPerM) + ' · 省 ' + Math.round((1 - row.rate.cacheReadPerM / row.rate.inputPerM) * 100) + '%'
          : '无缓存折扣';
        const items = [
          { cls: 'ladder-cache', label: 'Cache Read', price: '$' + trimRate(row.rate.cacheReadPerM), tag: cacheDiscount, val: row.rate.cacheReadPerM },
          { cls: 'ladder-input', label: 'Input 基准', price: '$' + trimRate(row.rate.inputPerM), tag: '1×', val: row.rate.inputPerM },
          { cls: 'ladder-output', label: 'Output 输出', price: '$' + trimRate(row.rate.outputPerM), tag: multText(row.rate.outputPerM, row.rate.inputPerM), val: row.rate.outputPerM }
        ];
        for (const it of items) {
          const rEl = el('div', 'ladder-row ' + it.cls);
          const head = el('div', 'ladder-head');
          head.append(el('span', 'ladder-label', it.label), el('span', 'ladder-val', it.price + (it.tag ? ' · ' + it.tag : '')));
          const track = el('span', 'ladder-track');
          track.setAttribute('aria-hidden', 'true');
          const fill = document.createElement('i');
          const pctW = it.val > 0 ? Math.max(2, (it.val / maxRate) * 100) : 0;
          fill.style.setProperty('--bar-width', pctW.toFixed(1) + '%');
          track.append(fill);
          rEl.append(head, track);
          ladder.append(rEl);
        }
        colPrice.append(ladder);
        if (row.free) {
          colPrice.append(el('p', 'drawer-note', '免费档按官方付费同款单价列出参考阶梯，实付记为 $0。'));
        }
      } else {
        colPrice.append(el('p', 'drawer-note', '暂未收录该模型的 LiteLLM 公开单价。'));
      }
      grid.append(colPrice);
    }

    // Column 2: Cache & Token Anatomy (always shown)
    const colTok = el('div', 'drawer-col drawer-tokens');
    colTok.append(el('h4', 'drawer-title', '缓存与 Token 剖析'));
    const dl = el('dl', 'drawer-kv');
    const addKv = (k, v) => {
      const pair = el('div', 'drawer-kv-item');
      pair.append(el('dt', '', k), el('dd', '', v));
      dl.append(pair);
    };
    const shareNote = summary.totalTokens > 0 && row.tokens > 0 ? '（占总量 ' + pctExact(row.tokens, summary.totalTokens) + '）' : '';
    addKv('累计 Token', (row.tokens > 0 ? tokens(row.tokens) : '未记录') + shareNote);
    addKv('单场峰值', row.peakTokens > 0 ? tokens(row.peakTokens) + ' Token' : '—');
    if (row.cacheHitRate !== null) {
      addKv('Prompt 缓存命中率', fmtHitRate(row.cacheHitRate) + '（该模型实测）');
    } else if (summary.cacheHitRate !== null && !row.isOther && row.tokens > 0) {
      addKv('Prompt 缓存命中率', '≈ ' + fmtHitRate(summary.cacheHitRate) + '（按样本比例估算）');
    } else {
      addKv('Prompt 缓存命中率', '暂无拆分记录');
    }
    colTok.append(dl);

    // Mini token split bar inside drawer
    let dSegs = [];
    let dSplitText = '';
    if (row.hasSplit) {
      dSegs = [
        { cls: 'mix-cache-read', v: row.cacheReadTokens },
        { cls: 'mix-input', v: row.inputTokens },
        { cls: 'mix-output', v: row.outputTokens },
        { cls: 'mix-cache-write', v: row.cacheWriteTokens }
      ].filter(s => s.v > 0);
      const parts = [];
      if (row.cacheReadTokens > 0) parts.push('缓存 ' + tokens(row.cacheReadTokens));
      if (row.inputTokens > 0) parts.push('输入 ' + tokens(row.inputTokens));
      if (row.outputTokens > 0) parts.push('输出 ' + tokens(row.outputTokens));
      if (row.cacheWriteTokens > 0) parts.push('写入 ' + tokens(row.cacheWriteTokens));
      dSplitText = '实测拆分：' + parts.join(' · ');
    } else if (!row.isOther && row.tokens > 0) {
      const mix = summary.empiricalMix || summary.blendRatio;
      const crEst = row.tokens * posNum(mix?.cacheRead);
      const inEst = row.tokens * posNum(mix?.input);
      const outEst = row.tokens * posNum(mix?.output);
      const cwEst = row.tokens * posNum(mix?.cacheWrite);
      dSegs = [
        { cls: 'mix-cache-read', v: crEst },
        { cls: 'mix-input', v: inEst },
        { cls: 'mix-output', v: outEst },
        { cls: 'mix-cache-write', v: cwEst }
      ].filter(s => s.v > 0);
      dSplitText = '估算拆分：缓存 ≈ ' + tokens(crEst) + ' · 输入 ≈ ' + tokens(inEst) + ' · 输出 ≈ ' + tokens(outEst);
    }
    if (dSegs.length) {
      const bar = el('span', 'drawer-mix-bar');
      bar.setAttribute('aria-hidden', 'true');
      for (const s of dSegs) {
        const piece = el('i', 'mix-seg ' + s.cls);
        piece.style.flexGrow = String(s.v);
        bar.append(piece);
      }
      colTok.append(bar, el('p', 'drawer-note', dSplitText));
    }
    grid.append(colTok);

    // Column 3: Uncached vs Actual Cost Comparison (omitted when pricingHidden)
    if (!hideCost) {
      const colCmp = el('div', 'drawer-col drawer-compare');
      colCmp.append(el('h4', 'drawer-title', '无缓存 vs 实付对比'));
      if (row.free) {
        const list = el('dl', 'drawer-kv');
        const addC = (k, v, cls) => {
          const pair = el('div', 'drawer-kv-item' + (cls ? ' ' + cls : ''));
          pair.append(el('dt', '', k), el('dd', '', v));
          list.append(pair);
        };
        addC('当前实付', '$0（官方免费档）', 'is-actual');
        if (row.listUsd > 0) {
          addC('按付费同款折算', fmtUsd(row.listUsd) + ' · 约 ' + fmtCny(row.listCny));
        } else {
          addC('API 账单影响', '零 API 账单消耗');
        }
        colCmp.append(list);
      } else if (row.actualUsd > 0) {
        const list = el('dl', 'drawer-kv');
        const addC = (k, v, cls) => {
          const pair = el('div', 'drawer-kv-item' + (cls ? ' ' + cls : ''));
          pair.append(el('dt', '', k), el('dd', '', v));
          list.append(pair);
        };
        addC('无缓存全价', fmtUsd(row.noCacheUsd) + ' · 约 ' + fmtCny(row.noCacheCny));
        if (row.cacheSavedUsd > 0) {
          const savePct = row.noCacheUsd > 0 ? ((row.cacheSavedUsd / row.noCacheUsd) * 100).toFixed(1) + '%' : '';
          addC('Prompt 缓存省下', '-' + fmtUsd(row.cacheSavedUsd) + (savePct ? '（省 ' + savePct + '）' : ''), 'is-saved');
        }
        const mult = row.noCacheUsd > row.actualUsd * 1.05 ? ' · 压缩 ' + (row.noCacheUsd / row.actualUsd).toFixed(1) + '×' : '';
        addC('等价实付', fmtUsd(row.actualUsd) + ' · 约 ' + fmtCny(row.actualCny) + mult, 'is-actual');
        colCmp.append(list);
        if (row.noCacheUsd > 0) {
          const cmpBar = el('span', 'drawer-compare-bar');
          cmpBar.setAttribute('aria-hidden', 'true');
          const aSeg = el('i', 'cost-seg cost-seg-actual');
          aSeg.style.setProperty('--bar-width', ((row.actualUsd / row.noCacheUsd) * 100).toFixed(2) + '%');
          cmpBar.append(aSeg);
          if (row.cacheSavedUsd > 0) {
            const sSeg = el('i', 'cost-seg cost-seg-saved');
            sSeg.style.setProperty('--bar-width', ((row.cacheSavedUsd / row.noCacheUsd) * 100).toFixed(2) + '%');
            cmpBar.append(sSeg);
          }
          colCmp.append(cmpBar);
        }
      } else {
        colCmp.append(el('p', 'drawer-note', '该项暂无计入估值的 API 费用记录。'));
      }
      grid.append(colCmp);
    }

    drawer.append(grid);

    // X-Ray Word Cross-Link footer when active report's wordTraces include this model
    if (!row.isOther && active) {
      const matchedWords = findModelTraceWords(active, row.name);
      if (matchedWords.length) {
        const xrayBar = el('div', 'drawer-xray-bar');
        xrayBar.append(el('span', 'drawer-xray-label', '高频关联词条'));
        const wordList = el('div', 'drawer-xray-words');
        for (const hit of matchedWords) {
          const wBtn = el('button', 'text-button drawer-xray-word');
          wBtn.type = 'button';
          wBtn.dataset.xrayWord = hit.word;
          wBtn.setAttribute('aria-label', '在词条穿透追踪中查看「' + hit.word + '」（' + row.name + ' 出现 ' + fmt(hit.modelCount) + ' 次）');
          wBtn.append(
            document.createTextNode('「' + hit.word + '」 '),
            el('span', 'drawer-xray-count', fmt(hit.modelCount))
          );
          wBtn.addEventListener('click', () => jumpToXRayWord(hit.word));
          wordList.append(wBtn);
        }
        const jumpBtn = el('button', 'text-button drawer-xray-jump', '在 X-Ray 追踪 ↑');
        jumpBtn.type = 'button';
        jumpBtn.dataset.xrayWord = matchedWords[0].word;
        jumpBtn.setAttribute('aria-label', '跳转词条穿透追踪，查看「' + matchedWords[0].word + '」');
        jumpBtn.addEventListener('click', () => jumpToXRayWord(matchedWords[0].word));
        xrayBar.append(wordList, jumpBtn);
        drawer.append(xrayBar);
      }
    }

    return drawer;
  }

  function syncExpandedModelRows() {
    const board = get('model-board');
    if (!board) return;
    for (const wrap of board.children || []) {
      const isOpen = Boolean(expandedModelName && wrap.dataset?.model === expandedModelName);
      if (wrap.dataset) wrap.dataset.expanded = String(isOpen);
      wrap.classList?.toggle('is-expanded', isOpen);
      const kids = [...(wrap.children || [])];
      const toggleBtn = kids.find(c => c.classList?.contains('model-row-toggle')) || kids[0];
      const drawer = kids.find(c => c.classList?.contains('model-drawer'));
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', String(isOpen));
        const cue = toggleBtn.querySelectorAll?.('.model-expand-cue')?.[0];
        if (cue) cue.textContent = isOpen ? '收起 ▴' : '剖析 ▾';
      }
      if (drawer) drawer.hidden = !isOpen;
    }
  }

  function toggleModelRow(modelName) {
    expandedModelName = expandedModelName === modelName ? null : modelName;
    syncExpandedModelRows();
  }

  function renderModelBoard(summary, expanded) {
    const wrap = get('model-board-wrap');
    const board = get('model-board');
    const toggle = get('all-models');
    if (!wrap || !board) return;
    normalizeModelControlsState(summary);
    const allRows = summary.rows;
    if (!allRows.length) {
      wrap.hidden = true;
      hide('model-controls', true);
      hide('model-view-toggle', true);
      hide('model-ribbon-wrap', true);
      hide('model-pk-tray', true);
      hide('model-quadrant-wrap', true);
      return;
    }
    wrap.hidden = false;
    const hideCost = Boolean(summary.pricingHidden);
    const isNoCache = !hideCost && costCompareMode === 'nocache' && summary.totalCacheSavedUsd > 0;
    const isQuad = modelViewMode === 'quadrant';
    wrap.classList.toggle('is-pricing-hidden', hideCost);
    wrap.classList.toggle('is-nocache-mode', isNoCache);
    wrap.classList.toggle('is-quadrant-view', isQuad);
    const pricingHeads = wrap.querySelectorAll?.('.col-pricing') || [];
    pricingHeads.forEach(col => { col.hidden = hideCost; });
    put('model-col-cost-head', isNoCache ? '无缓存全价' : '估算价值');
    board.replaceChildren();

    const filtered = getFilteredSortedRows(summary);
    const shouldSlice = !expanded && modelFamilyFilter === 'all' && filtered.length > MODEL_PREVIEW_COUNT;
    const visible = shouldSlice ? filtered.slice(0, MODEL_PREVIEW_COUNT) : filtered;
    const totalItemized = allRows.filter(r => !r.isOther).length || allRows.length;
    const visibleItemized = isQuad
      ? filtered.filter(r => !r.isOther).length
      : (visible.filter(r => !r.isOther).length || visible.length);
    renderModelControls(summary, visibleItemized, totalItemized);
    renderModelRibbon(summary, filtered);
    renderModelPkTray(summary);
    renderModelQuadrant(summary);

    setHidden(get('model-board-head'), isQuad);
    setHidden(board, isQuad);
    setHidden(get('model-board-foot'), isQuad);

    const P = globalThis.WrappedPricing;
    const maxSessions = Math.max(1, ...filtered.map(row => row.sessions));
    const maxCostScale = Math.max(0.0001, ...filtered.map(row => Math.max(row.noCacheUsd, row.actualUsd)));
    const pkSet = new Set(pkModels);

    visible.forEach((row, index) => {
      const isOpen = expandedModelName === row.name;
      const drawerId = 'model-drawer-' + index;
      const rowWrap = el('div', isOpen ? 'model-row-wrap is-expanded' : 'model-row-wrap');
      rowWrap.setAttribute('role', 'listitem');
      rowWrap.dataset.model = row.name;
      rowWrap.dataset.expanded = String(isOpen);

      const item = el('button', 'model-row model-row-toggle');
      item.type = 'button';
      item.setAttribute('aria-expanded', String(isOpen));
      item.setAttribute('aria-controls', drawerId);
      item.addEventListener('click', () => toggleModelRow(row.name));

      // 1. Model Identity
      const cId = el('span', 'model-cell model-id');
      cId.append(el('span', 'model-rank', row.isOther ? '—' : String(index + 1).padStart(2, '0')));
      const meta = el('span', 'model-meta');
      const nameLine = el('span', 'model-name-line');
      nameLine.append(el('span', 'model-name', row.name));
      if (row.family && row.family !== 'Other') nameLine.append(el('span', 'model-family', row.family));
      if (row.free) nameLine.append(el('span', 'model-tag', '免费档'));
      else if (!row.isOther && !row.matched && row.tokens > 0) nameLine.append(el('span', 'model-tag', '未收录定价'));
      const expandCue = el('span', 'model-expand-cue', isOpen ? '收起 ▴' : '剖析 ▾');
      expandCue.setAttribute('aria-hidden', 'true');
      nameLine.append(expandCue);
      meta.append(nameLine);
      if (row.peakTokens > 0) {
        meta.append(el('span', 'model-sub', '单场峰值 ' + tokens(row.peakTokens) + ' Token'));
      }
      cId.append(meta);

      // 2. Sessions
      const cSess = el('span', 'model-cell model-sessions');
      cSess.append(
        el('span', 'cell-k', '会话数'),
        el('span', 'cell-v', row.sessions > 0 ? fmt(row.sessions) + ' 场' : '—')
      );
      if (row.sessions > 0) {
        const bar = el('span', 'cell-bar');
        bar.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('i');
        fill.style.setProperty('--bar-width', (row.sessions / maxSessions * 100).toFixed(2) + '%');
        bar.append(fill);
        cSess.append(bar);
      }

      // 3. Tokens
      const cTok = el('span', 'model-cell model-tokens');
      cTok.append(
        el('span', 'cell-k', 'Token 额度'),
        el('span', 'cell-v', row.tokens > 0 ? tokens(row.tokens) : '—')
      );
      if (row.cacheHitRate !== null) {
        const tier = cacheTierInfo(row.cacheHitRate);
        const hitLine = el('span', 'cell-sub model-cache-hit');
        if (tier) hitLine.dataset.tier = tier.id;
        hitLine.append(document.createTextNode('缓存命中 '), el('strong', '', fmtHitRate(row.cacheHitRate)));
        if (row.outputTokens > 0) hitLine.append(document.createTextNode(' · 出 ' + tokens(row.outputTokens)));
        cTok.append(hitLine);
        const bar = el('span', 'cell-bar cell-bar-cache');
        if (tier) bar.dataset.tier = tier.id;
        bar.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('i');
        fill.style.setProperty('--bar-width', (row.cacheHitRate * 100).toFixed(1) + '%');
        bar.append(fill);
        cTok.append(bar);
      } else if (row.hasSplit) {
        if (row.outputTokens > 0) cTok.append(el('span', 'cell-sub', '出 ' + tokens(row.outputTokens)));
      } else if (row.tokens > 0 && summary.totalTokens > 0) {
        cTok.append(el('span', 'cell-sub', '占总量 ' + pctExact(row.tokens, summary.totalTokens)));
      } else if (row.tokens === 0) {
        cTok.append(el('span', 'cell-sub', '未记录用量'));
      }

      // 4. LiteLLM Unit Price
      const cUnit = el('span', 'model-cell model-unit');
      cUnit.hidden = hideCost;
      if (!hideCost) {
        const unitText = row.isOther ? '混合汇总' : (P?.formatUnitPrice ? P.formatUnitPrice(row.rate) : (row.free ? '免费档' : '—'));
        cUnit.append(el('span', 'cell-k', 'LiteLLM 单价'), el('span', 'cell-v', unitText));
        if (row.isOther) {
          cUnit.append(el('span', 'cell-sub', '多款长尾模型合计'));
        } else if (row.free && !row.rate.inputPerM && !row.rate.outputPerM) {
          cUnit.append(el('span', 'cell-sub', '官方免费额度'));
        } else if (row.matched) {
          const cacheHint = row.rate.cacheReadPerM > 0 ? ' · 缓 $' + trimRate(row.rate.cacheReadPerM) : '';
          cUnit.append(el('span', 'cell-sub', (row.free ? '参考付费档' : '入/出 /1M') + cacheHint));
        } else {
          cUnit.append(el('span', 'cell-sub', '暂缺公开单价'));
        }
      }

      // 5. Estimated Value (dual-segment stacked micro-bar + What-If no-cache mode)
      const cCost = el('span', 'model-cell model-cost');
      cCost.hidden = hideCost;
      if (!hideCost) {
        cCost.append(el('span', 'cell-k', isNoCache ? '无缓存全价' : '估算价值'));
        if (row.free) {
          cCost.append(el('strong', 'cell-v', '$0'));
          cCost.append(el('span', 'cell-sub', row.listUsd > 0 ? '免费档 · 折算 ' + fmtUsd(row.listUsd) : '免费档 · 零 API 账单'));
        } else if (row.tokens === 0) {
          cCost.append(el('strong', 'cell-v', '—'));
          cCost.append(el('span', 'cell-sub', '无 Token 用量'));
        } else if (row.actualUsd > 0) {
          if (isNoCache) {
            const mult = row.actualUsd > 0 ? row.noCacheUsd / row.actualUsd : 1;
            cCost.append(el('strong', 'cell-v is-nocache', fmtUsd(row.noCacheUsd)));
            cCost.append(el('span', 'cell-sub', '约 ' + fmtCny(row.noCacheCny) + (mult > 1.05 ? ' · ' + mult.toFixed(1) + '×' : '')));
            if (row.cacheSavedUsd > 0) {
              cCost.append(el('span', 'cell-sub model-cache-save', '实付 ' + fmtUsd(row.actualUsd) + ' · 缓存省 ' + fmtUsd(row.cacheSavedUsd)));
            }
          } else {
            cCost.append(el('strong', 'cell-v', fmtUsd(row.actualUsd)));
            const basisNote = row.basis === 'estimated' ? ' · 估算' : '';
            cCost.append(el('span', 'cell-sub', '约 ' + fmtCny(row.actualCny) + basisNote));
            if (row.cacheSavedUsd > 0) {
              cCost.append(el('span', 'cell-sub model-cache-save', '缓存省 ' + fmtUsd(row.cacheSavedUsd)));
            }
          }
          const bar = el('span', isNoCache ? 'cell-bar cell-bar-cost is-nocache-mode' : 'cell-bar cell-bar-cost');
          bar.setAttribute('aria-hidden', 'true');
          const fillActual = el('i', 'cost-seg cost-seg-actual');
          fillActual.style.setProperty('--bar-width', (row.actualUsd / maxCostScale * 100).toFixed(2) + '%');
          bar.append(fillActual);
          if (row.cacheSavedUsd > 0) {
            const fillSaved = el('i', 'cost-seg cost-seg-saved');
            fillSaved.style.setProperty('--bar-width', (row.cacheSavedUsd / maxCostScale * 100).toFixed(2) + '%');
            bar.append(fillSaved);
          }
          cCost.append(bar);
        } else {
          cCost.append(el('strong', 'cell-v', '—'));
          cCost.append(el('span', 'cell-sub', '未计入估值'));
        }
      }

      item.append(cId, cSess, cTok, cUnit, cCost);
      const drawer = buildModelDrawer(row, summary, hideCost, drawerId);
      drawer.hidden = !isOpen;
      if (!row.isOther) {
        const isPk = pkSet.has(row.name);
        const pkBtn = el('button', 'text-button model-pk-btn', isPk ? '已选' : '对比');
        pkBtn.type = 'button';
        pkBtn.dataset.pkModel = row.name;
        pkBtn.setAttribute('aria-pressed', String(isPk));
        pkBtn.setAttribute('aria-label', (isPk ? '移出模型对比：' : '加入模型对比：') + row.name);
        pkBtn.addEventListener('click', () => togglePkModel(row.name));
        rowWrap.append(item, pkBtn, drawer);
      } else {
        const spacer = el('span', 'model-pk-spacer');
        spacer.setAttribute('aria-hidden', 'true');
        rowWrap.append(item, spacer, drawer);
      }
      board.append(rowWrap);
    });

    if (toggle) {
      const hasMore = !isQuad && modelFamilyFilter === 'all' && filtered.length > MODEL_PREVIEW_COUNT;
      toggle.hidden = !hasMore;
      toggle.setAttribute('aria-expanded', String(expanded));
      const hasOther = filtered.some(r => r.isOther);
      const itemized = filtered.filter(r => !r.isOther).length;
      toggle.textContent = expanded
        ? '收起模型列表 ↑'
        : hasOther
          ? '展开全部 ' + summary.namedCount + ' 款模型（' + itemized + ' 项明细 + 长尾）↓'
          : '展开全部 ' + filtered.length + ' 个模型 ↓';
    }
  }

  function model(r, summary) {
    const x = r.insights || {}, archive = r.archive;
    const hasAny = Boolean(archive || summary.rows.length || summary.withModel || summary.withTokens || summary.totalTokens);
    hide('model-story', !hasAny);
    activeModelSummary = summary;

    if (!hasAny) {
      for (const k of ['model-label', 'model-hero', 'model-copy', 'model-basis']) put(k, '');
      hide('model-valuation', true);
      hide('cache-band', true);
      hide('cache-matrix-wrap', true);
      get('cache-matrix')?.replaceChildren();
      hide('cache-savings', true);
      hide('cache-waterfall', true);
      get('cache-waterfall')?.replaceChildren();
      hide('cost-compare-toggle', true);
      hide('token-mix', true);
      hide('model-controls', true);
      hide('model-view-toggle', true);
      hide('model-ribbon-wrap', true);
      get('model-ribbon')?.replaceChildren();
      get('model-ribbon-legend')?.replaceChildren();
      hide('model-pk-tray', true);
      get('model-pk-tray')?.replaceChildren();
      hide('model-quadrant-wrap', true);
      get('model-quadrant')?.replaceChildren();
      hide('model-quadrant-detail', true);
      get('model-quadrant-detail')?.replaceChildren();
      hide('model-board-wrap', true);
      hide('model-method', true);
    } else {
      normalizeModelControlsState(summary);
      const nModels = summary.namedCount;
      const leadSess = summary.leadBySessions;
      const leadTok = summary.leadByTokens;

      put('model-label', summary.pricingHidden
        ? (summary.isArchive ? 'MODELS & TOKEN QUOTA · 原档案全景' : 'MODELS & TOKEN QUOTA · 本机实测')
        : (summary.isArchive ? 'MODELS, QUOTA & LITELLM VALUATION · 原档案全景' : 'MODELS, QUOTA & LITELLM VALUATION · 本机实测'));

      if (nModels > 1) {
        put('model-hero', '横跨 ' + fmt(nModels) + ' 款模型' + (summary.totalTokens > 0 ? '，共 ' + tokens(summary.totalTokens) + ' Token' : ''));
      } else if (summary.rows.length === 1) {
        put('model-hero', summary.rows[0].name);
      } else if (summary.totalTokens > 0) {
        put('model-hero', tokens(summary.totalTokens) + ' Token');
      } else {
        put('model-hero', '模型与额度');
      }

      const copyParts = [];
      if (summary.withModel > 0 && leadSess) {
        copyParts.push('在 ' + fmt(summary.withModel) + ' 场记录了模型的会话里，出场最多的是 ' + leadSess.name + '（' + fmt(leadSess.sessions) + ' 场）');
      }
      if (leadTok && leadTok.name !== leadSess?.name) {
        copyParts.push('Token 消耗居首的是 ' + leadTok.name + '（' + tokens(leadTok.tokens) + ' Token）');
      }
      if (summary.totalTokens > 0) {
        copyParts.push((summary.withTokens > 0 ? fmt(summary.withTokens) + ' 场记录了用量，' : '') +
          '合计 ' + tokens(summary.totalTokens) + ' Token' +
          (summary.peakTokens > 0 ? '，单场峰值 ' + tokens(summary.peakTokens) : ''));
      } else if (nModels > 0) {
        copyParts.push('这批记录包含模型标记，暂无可核对的 Token 用量字段');
      }
      put('model-copy', copyParts.length ? copyParts.join('；') + '。' : '');

      // Valuation callout (supports What-If actual vs no-cache mode)
      const showVal = !summary.pricingHidden && (summary.totalUsd > 0 || summary.totalListUsd > 0);
      renderModelValuation(summary);

      renderTokenMix(summary);
      renderModelBoard(summary, modelsExpanded);

      // Basis & Methodology disclosure
      const basisParts = [];
      if (summary.createdSessions > summary.textSessions) {
        basisParts.push('总建会话 ' + fmt(summary.createdSessions) + ' 场（含 ' + fmt(summary.textSessions) + ' 场文字会话及 ' +
          fmt(summary.createdSessions - summary.textSessions) + ' 场委派/非文字会话），模型与用量覆盖范围互有重叠');
      } else if (summary.withModel > 0) {
        basisParts.push('一场会话可调用多款模型；只汇总可核对的本地用量，缺失记录不凭空补全');
      }
      if (showVal) {
        basisParts.push('估值按 ' + summary.pricingSource + ' 公开 API 单价折算等价算力价值，包月订阅与免费额度实际账单会显著低于 API 标价');
      }
      put('model-basis', basisParts.join('。') + (basisParts.length ? '。' : ''));

      const methodBox = get('model-method');
      const methodBody = get('model-method-body');
      if (methodBox && methodBody) {
        methodBox.hidden = !nModels;
        methodBox.open = false;
        methodBody.replaceChildren();
        const b = summary.blendRatio;
        const blendParts = [
          b.cacheRead > 0 ? 'Cache Read ' + (b.cacheRead * 100).toFixed(2).replace(/\.00$/, '') + '%' : '',
          b.input > 0 ? 'Input ' + (b.input * 100).toFixed(2).replace(/\.00$/, '') + '%' : '',
          b.output > 0 ? 'Output ' + (b.output * 100).toFixed(2).replace(/\.00$/, '') + '%' : '',
          b.cacheWrite > 0 ? 'Cache Write ' + (b.cacheWrite * 100).toFixed(2).replace(/\.00$/, '') + '%' : ''
        ].filter(Boolean);
        const blendText = blendParts.join(' / ');
        if (!summary.pricingHidden) {
          methodBody.append(
            el('p', '', '单价来源：内嵌 ' + summary.pricingSource + ' 开源模型价格参考表（' + summary.pricingDate + '，汇率 1 USD = ' + summary.fx + ' CNY），全程离线计算，不发任何网络请求。'),
            el('p', '', '计价方式：具备精确 input / cache_read / output / cache_write 拆分的模型按各档单价精确累加（标为实测）；仅有总 Token 数的记录按透明的编程智能体缓存比例（' + blendText + '）估算并明确标注「估算」；标记为免费档的模型实付记为 $0。')
          );
        }
        methodBody.append(
          el('p', '', '缓存命中率：按行业标准口径 Cache Read / (Cache Read + Input + Cache Write) 计算' + (summary.pricingHidden ? '。' : '；缓存预计节省金额对比全部输入按无缓存原价计费与含缓存折扣账单的差额。')),
          el('p', '', '统计范围：总建会话统计完整日志中创建的全部会话（包含后台子代理、委派或工具会话）；其余章节的输入条数、词云与意图分析严格限定在去重过滤后的用户文字会话，二者分开披露。')
        );
      }
    }

    put('archive-note', archive ?
      archive.note :
      '仅统计有有效输入的会话。若包含可匹配的 Codex 或 Claude 用量，会累加可核对的计数增量或去重后的消息用量。缺少记录时不推算。');
  }

  function appendHighlighted(parent, text, highlights) {
    const raw = String(text ?? '');
    const terms = Array.isArray(highlights) ? highlights.filter(t => typeof t === 'string' && t.length) : [];
    if (!terms.length) { parent.textContent = raw; return; }
    let pos = 0;
    while (pos < raw.length) {
      let bestIdx = -1, bestTerm = '';
      for (const term of terms) {
        const idx = raw.indexOf(term, pos);
        if (idx !== -1 && (bestIdx === -1 || idx < bestIdx || (idx === bestIdx && term.length > bestTerm.length))) {
          bestIdx = idx;
          bestTerm = term;
        }
      }
      if (bestIdx === -1) {
        parent.append(document.createTextNode(raw.slice(pos)));
        break;
      }
      if (bestIdx > pos) parent.append(document.createTextNode(raw.slice(pos, bestIdx)));
      parent.append(el('span', 'roast-hl', bestTerm));
      pos = bestIdx + bestTerm.length;
    }
  }

  function buildAdviceDiagram(item) {
    const kind = item.diagram || 'spec-template';
    const svg = svgEl('svg', { viewBox: '0 0 360 98', class: 'advice-svg', 'aria-hidden': 'true' });
    const g = svgEl('g', { 'font-family': 'Inter, "PingFang SC", sans-serif' });
    svg.append(g);

    if (kind === 'checkpoint') {
      // Left: bloated fading single thread -> Right: 3 crisp checkpointed stages
      g.append(svgEl('text', { x: 10, y: 17, fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 600 }, '单线堆叠 · 上下文稀释'));
      g.append(svgEl('rect', { x: 10, y: 27, width: 132, height: 10, rx: 2, fill: 'var(--orchid)', opacity: '0.26' }));
      g.append(svgEl('rect', { x: 10, y: 27, width: 34, height: 10, rx: 2, fill: 'var(--orchid)', opacity: '0.82' }));
      g.append(svgEl('line', { x1: 10, y1: 48, x2: 142, y2: 48, stroke: 'var(--selected)', 'stroke-width': 1 }));
      for (const px of [10, 44, 78, 112, 142]) {
        g.append(svgEl('line', { x1: px, y1: 45, x2: px, y2: 51, stroke: 'var(--muted)', 'stroke-width': 1, opacity: '0.55' }));
      }
      g.append(svgEl('text', { x: 10, y: 68, fill: 'var(--orchid)', 'font-size': 11, 'font-weight': 680 }, item.stat || '206 轮'));
      g.append(svgEl('text', { x: 142, y: 68, 'text-anchor': 'end', fill: 'var(--muted)', 'font-size': 10 }, '约束衰减'));
      // Arrow
      g.append(svgEl('path', { d: 'M154 38 L172 38 M167 33 L173 38 L167 43', fill: 'none', stroke: 'var(--violet)', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      // Right: 3 clean sliced stages
      g.append(svgEl('text', { x: 186, y: 17, fill: 'var(--heading)', 'font-size': 10.5, 'font-weight': 650 }, '检查点切片 · 30 轮/段'));
      const segs = [[186, 'S1'], [244, 'S2'], [302, 'S3']];
      segs.forEach(([x, lbl], idx) => {
        g.append(svgEl('rect', { x, y: 27, width: 42, height: 10, rx: 2, fill: idx === 1 ? 'var(--violet)' : 'var(--aqua)' }));
        g.append(svgEl('circle', { cx: x + 42, cy: 32, r: 4, fill: 'var(--page)', stroke: 'var(--violet)', 'stroke-width': 1.8 }));
        g.append(svgEl('text', { x: x + 21, y: 55, 'text-anchor': 'middle', fill: 'var(--ink)', 'font-size': 10.5, 'font-weight': 640 }, lbl));
        if (idx < 2) g.append(svgEl('line', { x1: x + 47, y1: 32, x2: x + 57, y2: 32, stroke: 'var(--muted)', 'stroke-dasharray': '2 2', 'stroke-width': 1.2 }));
      });
      g.append(svgEl('text', { x: 186, y: 78, fill: 'var(--aqua)', 'font-size': 10.5, 'font-weight': 640 }, '● 10 行快照交接'));
      g.append(svgEl('text', { x: 350, y: 78, 'text-anchor': 'end', fill: 'var(--violet)', 'font-size': 10.5, 'font-weight': 640 }, '明确停止条件'));
    } else if (kind === 'viewport-gate') {
      // 4 crisp proportional viewport frames: 1440 / 768 / 390 / 320 + checkmarks
      const frames = [
        { x: 12, y: 12, w: 122, h: 60, label: '1440', col: 'var(--violet)' },
        { x: 152, y: 12, w: 72, h: 60, label: '768', col: 'var(--aqua)' },
        { x: 242, y: 16, w: 46, h: 56, label: '390', col: 'var(--orchid)' },
        { x: 304, y: 22, w: 38, h: 50, label: '320', col: 'var(--aqua)' }
      ];
      for (const f of frames) {
        g.append(svgEl('rect', { x: f.x, y: f.y, width: f.w, height: f.h, rx: 3, fill: 'var(--surface)', stroke: f.col, 'stroke-width': 1.5 }));
        g.append(svgEl('line', { x1: f.x + 6, y1: f.y + 12, x2: f.x + f.w - 6, y2: f.y + 12, stroke: 'var(--selected)', 'stroke-width': 2 }));
        g.append(svgEl('rect', { x: f.x + 6, y: f.y + 19, width: Math.max(12, f.w * 0.45), height: 6, rx: 1, fill: f.col, opacity: '0.28' }));
        g.append(svgEl('circle', { cx: f.x + f.w - 9, cy: f.y + f.h - 9, r: 4.5, fill: f.col }));
        g.append(svgEl('path', { d: `M${f.x + f.w - 11} ${f.y + f.h - 9} L${f.x + f.w - 9.4} ${f.y + f.h - 7.3} L${f.x + f.w - 6.7} ${f.y + f.h - 10.8}`, fill: 'none', stroke: 'var(--page)', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        g.append(svgEl('text', { x: f.x + f.w / 2, y: 89, 'text-anchor': 'middle', fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 640 }, f.label + 'px'));
      }
    } else if (kind === 'web-vitals') {
      // 3 crisp horizontal ruler gauges for LCP / INP / CLS
      const gauges = [
        { y: 22, name: 'LCP', target: '< 2.5s', pct: 0.72, col: 'var(--aqua)' },
        { y: 51, name: 'INP', target: '< 200ms', pct: 0.64, col: 'var(--violet)' },
        { y: 80, name: 'CLS', target: '< 0.10', pct: 0.56, col: 'var(--orchid)' }
      ];
      for (const r of gauges) {
        g.append(svgEl('text', { x: 10, y: r.y + 4, fill: 'var(--heading)', 'font-size': 11.5, 'font-weight': 700 }, r.name));
        g.append(svgEl('rect', { x: 54, y: r.y - 4, width: 220, height: 6, rx: 3, fill: 'var(--soft)' }));
        const goodW = Math.round(220 * r.pct);
        g.append(svgEl('rect', { x: 54, y: r.y - 4, width: goodW, height: 6, rx: 3, fill: r.col, opacity: '0.88' }));
        const mx = 54 + goodW;
        g.append(svgEl('polygon', { points: `${mx},${r.y - 7} ${mx + 4.5},${r.y - 1} ${mx},${r.y + 5} ${mx - 4.5},${r.y - 1}`, fill: 'var(--heading)' }));
        g.append(svgEl('text', { x: 350, y: r.y + 4, 'text-anchor': 'end', fill: 'var(--muted)', 'font-size': 10.5, 'font-weight': 620 }, r.target));
      }
    } else if (kind === 'layout-primitives') {
      // Blueprint showing Stack / Grid / Cluster structural primitives & type scale
      g.append(svgEl('text', { x: 12, y: 16, fill: 'var(--muted)', 'font-size': 10, 'font-weight': 680 }, 'STACK'));
      g.append(svgEl('rect', { x: 12, y: 23, width: 92, height: 14, rx: 2, fill: 'var(--violet)', opacity: '0.82' }));
      g.append(svgEl('rect', { x: 12, y: 42, width: 92, height: 11, rx: 2, fill: 'var(--violet)', opacity: '0.32' }));
      g.append(svgEl('rect', { x: 12, y: 58, width: 64, height: 11, rx: 2, fill: 'var(--soft)' }));
      g.append(svgEl('text', { x: 12, y: 88, fill: 'var(--ink)', 'font-size': 10.5, 'font-weight': 560 }, '字号 · 留白秩序'));

      g.append(svgEl('text', { x: 128, y: 16, fill: 'var(--muted)', 'font-size': 10, 'font-weight': 680 }, 'GRID'));
      for (let c = 0; c < 3; c++) {
        g.append(svgEl('rect', { x: 128 + c * 36, y: 23, width: 30, height: 46, rx: 2, fill: c === 0 ? 'var(--aqua)' : 'var(--soft)', opacity: c === 0 ? '0.78' : '1' }));
      }
      g.append(svgEl('text', { x: 128, y: 88, fill: 'var(--ink)', 'font-size': 10.5, 'font-weight': 560 }, '对称网格零孤卡'));

      g.append(svgEl('text', { x: 254, y: 16, fill: 'var(--muted)', 'font-size': 10, 'font-weight': 680 }, 'CLUSTER'));
      g.append(svgEl('rect', { x: 254, y: 23, width: 42, height: 16, rx: 2, fill: 'var(--orchid)', opacity: '0.8' }));
      g.append(svgEl('rect', { x: 302, y: 23, width: 46, height: 16, rx: 2, fill: 'var(--soft)' }));
      g.append(svgEl('rect', { x: 254, y: 45, width: 62, height: 16, rx: 2, fill: 'var(--soft)' }));
      g.append(svgEl('rect', { x: 322, y: 45, width: 26, height: 16, rx: 2, fill: 'var(--aqua)', opacity: '0.45' }));
      g.append(svgEl('text', { x: 254, y: 88, fill: 'var(--ink)', 'font-size': 10.5, 'font-weight': 560 }, '内容驱动换行'));
    } else if (kind === 'debug-loop') {
      const steps = [
        { x: 12, label: '01 复现命令', sub: '输入 + 实测报错', col: 'var(--orchid)' },
        { x: 131, label: '02 只读定位', sub: '查根因不盲改', col: 'var(--violet)' },
        { x: 250, label: '03 原命令复验', sub: '断言通过收口', col: 'var(--aqua)' }
      ];
      steps.forEach((s, i) => {
        g.append(svgEl('rect', { x: s.x, y: 22, width: 98, height: 52, rx: 3, fill: 'var(--surface)', stroke: s.col, 'stroke-width': 1.5 }));
        g.append(svgEl('text', { x: s.x + 10, y: 44, fill: 'var(--heading)', 'font-size': 10.5, 'font-weight': 680 }, s.label));
        g.append(svgEl('text', { x: s.x + 10, y: 62, fill: 'var(--muted)', 'font-size': 9.5 }, s.sub));
        if (i < 2) g.append(svgEl('path', { d: `M${s.x + 102} 48 L${s.x + 115} 48 M${s.x + 111} 44 L${s.x + 116} 48 L${s.x + 111} 52`, fill: 'none', stroke: 'var(--muted)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }));
      });
    } else {
      // spec-template: 3 layered blueprint bands
      const rows = [
        { y: 12, idx: '01', label: '目标场景与读者', col: 'var(--violet)', w: 220 },
        { y: 40, idx: '02', label: '硬约束与禁止项', col: 'var(--orchid)', w: 260 },
        { y: 68, idx: '03', label: '合格样例 + 窄屏底线', col: 'var(--aqua)', w: 295 }
      ];
      for (const r of rows) {
        g.append(svgEl('rect', { x: 12, y: r.y, width: r.w, height: 22, rx: 2, fill: 'var(--surface)' }));
        g.append(svgEl('rect', { x: 12, y: r.y, width: 4, height: 22, rx: 1, fill: r.col }));
        g.append(svgEl('text', { x: 24, y: r.y + 14.5, fill: r.col, 'font-size': 10.5, 'font-weight': 700 }, r.idx));
        g.append(svgEl('text', { x: 46, y: r.y + 14.5, fill: 'var(--heading)', 'font-size': 11, 'font-weight': 620 }, r.label));
      }
    }
    return svg;
  }

  function renderTone(tone) {
    if (!activePersona) return;
    activeTone = tone === 'editorial' ? 'editorial' : 'roast';
    for (const btn of document.querySelectorAll('[data-tone]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tone === activeTone));
    }
    const host = get('persona-roasts');
    if (host) {
      host.replaceChildren();
      const items = activePersona.roasts?.[activeTone] || [];
      for (const item of items) {
        const card = el('article', 'roast-item');
        if (item.tag) card.append(el('span', 'roast-tag', item.tag));
        if (item.headline) card.append(el('h4', 'roast-headline', item.headline));
        if (item.body) {
          const p = document.createElement('p');
          appendHighlighted(p, item.body, item.highlights);
          card.append(p);
        }
        host.append(card);
      }
    }
    for (const roastNote of document.querySelectorAll('#advice-list .advice-roast')) {
      roastNote.hidden = activeTone !== 'roast';
    }
  }

  function scrubPersonaInput(r) {
    if (!isPricingHidden(r)) return r;
    const stripModels = list => Array.isArray(list) ? list.map(m => {
      if (!m || typeof m !== 'object') return m;
      const { costUsd, listUsd, usd, cacheSavedUsd, unitInPerM, unitOutPerM, unitCachePerM, unitCacheWritePerM, ...rest } = m;
      return rest;
    }) : list;
    return {
      ...r,
      totalCostUsd: 0,
      totalCacheSavedUsd: 0,
      insights: r.insights ? { ...r.insights, totalCostUsd: 0, totalListUsd: 0, totalCostCny: 0, totalCacheSavedUsd: 0, models: stripModels(r.insights.models) } : r.insights,
      archive: r.archive ? { ...r.archive, totalCostUsd: 0, totalListUsd: 0, totalCostCny: 0, totalCacheSavedUsd: 0, models: stripModels(r.archive.models) } : r.archive
    };
  }

  function persona(r) {
    const studio = get('persona-studio');
    if (!globalThis.WrappedPersona || !studio) {
      if (studio) studio.hidden = true;
      activePersona = null;
      return null;
    }
    const data = WrappedPersona.build(scrubPersonaInput(r));
    activePersona = data;
    studio.hidden = false;
    put('persona-title', data.archetype.title);
    put('persona-sub', data.archetype.subtitle);

    const traitsHost = get('persona-traits');
    if (traitsHost) {
      traitsHost.replaceChildren();
      for (const t of data.archetype.traits || []) {
        const li = document.createElement('li');
        if (t.detail) li.title = t.detail;
        li.append(el('span', '', t.label), el('strong', '', t.value));
        traitsHost.append(li);
      }
    }
    renderTone(activeTone || data.defaultMode || 'roast');
    return data;
  }

  function advice(r, personaData) {
    const host = get('advice-list');
    if (!host) return;
    host.replaceChildren();

    if (personaData?.advice?.length) {
      host.className = 'advice-grid';
      put('advice-note', '围绕你的真实高频动作提炼，配机制图解与权威参考。');
      personaData.advice.forEach((item, idx) => {
        const card = el('article', 'advice-card');

        const head = el('div', 'advice-card-head');
        const meta = el('div', 'advice-card-meta');
        meta.append(
          el('span', 'advice-num', String(idx + 1).padStart(2, '0')),
          el('span', 'advice-tag', item.tag || '')
        );
        const metric = el('div', 'advice-metric');
        metric.append(
          el('strong', 'advice-stat', item.stat || item.evidence || ''),
          el('span', 'advice-stat-sub', item.statSub || item.evidence || '')
        );
        head.append(meta, metric);

        const visual = el('div', 'advice-visual');
        visual.append(buildAdviceDiagram(item));

        const title = el('h3', 'advice-card-title', item.title || '');
        const copy = el('p', 'advice-copy', item.takeaway || '');

        card.append(head, visual, title, copy);

        if (item.roastLine) {
          const roast = el('p', 'advice-roast', item.roastLine);
          roast.hidden = activeTone !== 'roast';
          card.append(roast);
        }

        if (Array.isArray(item.refs) && item.refs.length) {
          const refs = el('div', 'advice-refs');
          for (const ref of item.refs) {
            const href = safeHttps(ref?.url);
            if (!href) continue;
            const link = document.createElement('a');
            link.className = 'advice-ref';
            link.href = href;
            link.target = '_blank';
            link.rel = 'noreferrer';
            if (ref.why) link.title = ref.why;
            link.textContent = (ref.name || href) + ' ↗';
            refs.append(link);
          }
          if (refs.childNodes.length) card.append(refs);
        }

        host.append(card);
      });
      return;
    }

    host.className = '';
    const list = WrappedChapters.tips(r);
    put('advice-note', list.length ? '根据这批记录挑出的建议。输入次数只能说明使用方式，无法衡量工作质量。' : '');
    if (!list.length) host.append(el('p', 'chart-insight', '这批记录暂时不足以判断重复习惯。保留几次完整的多轮讨论，再来看看。'));
    for (const [title, evidence, copy] of list.slice(0, 3)) {
      const row = el('div', 'advice-line');
      row.append(el('span', 'advice-evidence', evidence), el('h3', '', title), el('p', '', copy));
      host.append(row);
    }
  }

  function privacy(personaData) {
    const info = personaData?.privacy || globalThis.WrappedPersona?.privacy;
    const pillarsHost = get('privacy-pillars');
    if (!info || !pillarsHost) return;
    if (info.eyebrow) put('privacy-eyebrow', info.eyebrow);
    if (info.title) put('privacy-title', info.title);
    if (info.summary) put('privacy-summary', info.summary);
    if (Array.isArray(info.pillars) && info.pillars.length) {
      pillarsHost.replaceChildren();
      for (const p of info.pillars) {
        const card = el('article', 'privacy-pillar');
        card.append(el('h3', '', p.title || ''));
        if (p.badge) card.append(el('span', 'privacy-badge', p.badge));
        card.append(el('p', '', p.body || ''));
        pillarsHost.append(card);
      }
    }
  }

  function draw(r) {
    const sameReport = Boolean(
      active &&
      active.year === r.year &&
      active.total === r.total &&
      active.sessions === r.sessions &&
      Boolean(active.archive) === Boolean(r.archive) &&
      (active.archive?.tokens || active.insights?.tokens || 0) === (r.archive?.tokens || r.insights?.tokens || 0)
    );
    active = r;
    if (!sameReport) {
      activeVoiceKey = 'intents';
      selectedTracePhrase = '';
      costCompareMode = 'actual';
      modelSortKey = 'tokens';
      modelFamilyFilter = 'all';
      modelViewMode = 'list';
      pkModels = [];
      expandedModelName = null;
      ribbonDefaultReadout = '';
      quadrantDefaultReadout = '';
      modelsExpanded = false;
      pinnedMixFocus = '';
    }
    put('notes-title', r.archive ? '这半年的三个发现。' : '我的智能体读到了什么');
    hide('reading-notes', !r.notes?.length);
    get('observations')?.replaceChildren(...(r.notes || []).map(text => el('p', '', text)));
    const x = r.insights || {};
    const first = date(r, Math.max(0, r.daily.findIndex(Boolean)));
    const lastIdx = r.daily.findLastIndex(Boolean);
    const last = date(r, lastIdx >= 0 ? lastIdx : 0);
    const scope = first === last ? first : first + ' 至 ' + last;
    put('report-owner', r.byline ? r.byline + ' ' : r.archive ? 'Harzva ' : document.body.classList.contains('personal-view') ? '我' : '你');
    put('overview-lede', scope + '，活跃日平均输入 ' + (r.total / Math.max(1, r.days)).toFixed(1) + ' 次。');
    put('report-mode-note', (r.byline ? r.byline + ' 的记录' : r.archive ? 'Harzva 的真实记录 · 上海时间' : '仅统计所选记录') +
      (x.projects ? ' · ' + fmt(x.projects) + ' 个项目' : '') + (x.agents ? ' · ' + fmt(x.agents) + ' 个助手标识' : '') + ' · 缺少记录的月份显示为零');
    const peak = x.peakDay ?? 0, month = r.months.indexOf(Math.max(...r.months));
    put('month-title', r.days > 1 ? (month + 1) + ' 月最忙，' + fmt(r.months[month]) + ' 次输入。' : '每个月的记录。');
    const ordered = r.months.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n);
    const pair = ordered.slice(0, 2).sort((a, b) => a.i - b.i);
    const share = r.total > 0 ? (pair[0].n + pair[1].n) / r.total : 0;
    put('month-narrative', share >= .45 && r.months.filter(Boolean).length >= 4
      ? (pair[0].i + 1) + ' 月和 ' + (pair[1].i + 1) + ' 月占了全部输入的 ' + Math.round(share * 100) + '%。点选月份查看细节。' : '点选月份，查看活跃天数、最忙的一天和常用工具。');
    put('rhythm-title', date(r, peak) + '，一天聊了 ' + fmt(r.daily[peak]) + ' 次。');
    put('collab-title', r.depth[3] && x.deepInputs / Math.max(1, r.total) > .5 && r.depth[3] / Math.max(1, r.sessions) < .2 ?
      fmt(r.depth[3]) + ' 场长对话，占了过半输入。' : '一问一答，还是深入讨论？');

    const modelSummary = summarizeModels(r);
    volume(r, modelSummary);
    quote(r);
    chart(activeVoiceKey || 'intents');
    behavior(r);
    model(r, modelSummary);
    const xrayOpts = r.sharePrefs ? { prefs: r.sharePrefs } : undefined;
    globalThis.WrappedXRay?.mountWordXRay?.(r, xrayOpts);
    globalThis.WrappedXRay?.mountPortfolio?.(r, xrayOpts);
    const personaData = persona(r);
    advice(r, personaData);
    privacy(personaData);
    globalThis.WrappedLanguages?.mount(r);
  }

  const sigInit = get('signature');
  if (sigInit) {
    sigInit.addEventListener('click', () => {
      const word = sigInit.dataset.traceWord;
      if (word) triggerTrace(word, true);
    });
    sigInit.addEventListener('keydown', event => {
      const word = sigInit.dataset.traceWord;
      if (word && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        triggerTrace(word, true);
      }
    });
  }
  bindTraceButton(get('signature-trace'));
  for (const tab of document.querySelectorAll('[data-voice]')) tab.addEventListener('click', () => chart(tab.dataset.voice));
  for (const tab of document.querySelectorAll('[data-tone]')) tab.addEventListener('click', () => renderTone(tab.dataset.tone));
  function setCostCompareMode(mode) {
    if (!activeModelSummary || activeModelSummary.pricingHidden || activeModelSummary.totalCacheSavedUsd <= 0) return;
    const next = mode === 'nocache' ? 'nocache' : 'actual';
    if (costCompareMode === next) return;
    costCompareMode = next;
    renderModelValuation(activeModelSummary);
    renderCacheWaterfall(activeModelSummary);
    renderModelBoard(activeModelSummary, modelsExpanded);
  }

  for (const btn of document.querySelectorAll('[data-cost-mode]')) {
    if (!btn.dataset.costBound) {
      btn.dataset.costBound = '1';
      btn.addEventListener('click', () => setCostCompareMode(btn.dataset.costMode));
    }
  }
  get('model-board')?.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expandedModelName) {
      const board = get('model-board');
      const openWrap = [...(board?.children || [])].find(w => w.dataset?.model === expandedModelName);
      expandedModelName = null;
      syncExpandedModelRows();
      openWrap?.children?.[0]?.focus?.();
    }
  });
  get('model-quadrant-wrap')?.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expandedModelName && activeModelSummary) {
      const prevName = expandedModelName;
      expandedModelName = null;
      renderModelQuadrant(activeModelSummary);
      const quad = get('model-quadrant');
      const prevNode = [...(quad?.querySelectorAll?.('.quad-node') || [])].find(n => n.dataset?.model === prevName);
      prevNode?.focus?.();
    }
  });
  for (const btn of document.querySelectorAll('[data-model-view]')) {
    if (!btn.dataset.viewBound) {
      btn.dataset.viewBound = '1';
      btn.addEventListener('click', () => setModelView(btn.dataset.modelView));
    }
  }
  get('all-models')?.addEventListener('click', () => {
    if (!activeModelSummary) return;
    modelsExpanded = !modelsExpanded;
    renderModelBoard(activeModelSummary, modelsExpanded);
    get('all-models')?.focus();
  });

  globalThis.WrappedStory = {
    draw,
    quote,
    summarizeModels,
    setCostCompareMode,
    setModelView,
    togglePkModel,
    computeModelSwap,
    computeQuadrantLayout
  };
})();
