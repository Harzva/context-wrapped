// All values come from this report. No raw log fields are inserted into HTML.
(() => {
  'use strict';
  const MODEL_PREVIEW_COUNT = 8;
  const get = id => document.getElementById(id);
  const put = (id, v) => { const n = get(id); if (n) n.textContent = v; };
  const hide = (id, flag) => { const n = get(id); if (n) n.hidden = Boolean(flag); };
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
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  };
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
  let activePersona = null;
  let activeTone = 'roast';
  let activeVoiceKey = 'intents';
  let selectedTracePhrase = '';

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
      if (isFree || pricingHidden) {
        actualUsd = 0;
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
        listCny: listUsd * fx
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
    const totalUsd = pricingHidden ? 0 : (summedActualUsd > 0 ? summedActualUsd : posNum(arc?.totalCostUsd ?? x.totalCostUsd));
    const totalListUsd = pricingHidden ? 0 : (summedListUsd > 0 ? summedListUsd : (posNum(arc?.totalListUsd ?? x.totalListUsd) || totalUsd));
    const totalCny = totalUsd * fx;
    const totalListCny = totalListUsd * fx;

    const namedRows = rows.filter(row => !row.isOther);
    const exactRows = namedRows.filter(row => row.tokens > 0 && !row.free && row.basis === 'exact');
    const estRows = namedRows.filter(row => row.tokens > 0 && !row.free && row.basis === 'estimated');
    const freeRows = namedRows.filter(row => row.free);
    const unpricedRows = namedRows.filter(row => row.tokens > 0 && !row.matched && !row.free);
    const pricedRows = namedRows.filter(row => row.tokens > 0 && row.matched && !row.free);
    const leadBySessions = namedRows.slice().sort((a, b) => (b.sessions - a.sessions) || (b.tokens - a.tokens))[0] || null;
    const leadByTokens = namedRows.find(row => row.tokens > 0) || null;
    const leadByCost = namedRows.slice().sort((a, b) => (b.actualUsd - a.actualUsd) || (b.tokens - a.tokens))[0] || null;

    return {
      isArchive: Boolean(arc),
      pricingHidden,
      rows,
      namedCount: Math.trunc(posNum(arc?.modelTotalCount)) || namedRows.length,
      tb,
      empiricalMix: arc?.empiricalMix || null,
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

  function renderTokenMix(summary) {
    const host = get('token-mix');
    if (!host) return;
    const tb = summary.tb;
    const emp = summary.empiricalMix;
    const hasExact = tb.total > 0;
    const hasEmpirical = !hasExact && emp && posNum(emp.sampleTokens) > 0 &&
      (posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.output) + posNum(emp.cacheWrite)) > 0;

    if (!hasExact && !hasEmpirical) {
      host.hidden = true;
      return;
    }
    host.hidden = false;

    let segments, totalBasis;
    if (hasExact) {
      const ratioNote = summary.totalTokens > tb.total * 1.02
        ? '实测拆分 ' + tokens(tb.total) + ' / 汇总 ' + tokens(summary.totalTokens) + ' Token'
        : '实测拆分合计 ' + tokens(tb.total) + ' Token';
      put('token-mix-total', ratioNote);
      totalBasis = tb.total;
      segments = [
        { cls: 'mix-cache-read', label: '缓存命中 Cache Read', value: tb.cacheRead, display: tokens(tb.cacheRead) },
        { cls: 'mix-input', label: '常规输入 Input', value: tb.input, display: tokens(tb.input) },
        { cls: 'mix-output', label: '模型输出 Output', value: tb.output, display: tokens(tb.output) },
        { cls: 'mix-cache-write', label: '缓存写入 Cache Write', value: tb.cacheWrite, display: tokens(tb.cacheWrite) }
      ].filter(s => s.value > 0);
    } else {
      const toolsNote = emp.toolsCount ? emp.toolsCount + ' 款工具 ' : '';
      put('token-mix-total', '基于 ' + toolsNote + tokens(emp.sampleTokens) + ' 实测样本拆分' + (summary.pricingHidden ? '' : '（LiteLLM 估值比例依据）'));
      totalBasis = posNum(emp.cacheRead) + posNum(emp.input) + posNum(emp.output) + posNum(emp.cacheWrite);
      const scale = summary.totalTokens || posNum(emp.sampleTokens);
      segments = [
        { cls: 'mix-cache-read', label: '缓存命中 Cache Read', value: posNum(emp.cacheRead), display: '≈ ' + tokens(scale * posNum(emp.cacheRead)) },
        { cls: 'mix-input', label: '常规输入 Input', value: posNum(emp.input), display: '≈ ' + tokens(scale * posNum(emp.input)) },
        { cls: 'mix-output', label: '模型输出 Output', value: posNum(emp.output), display: '≈ ' + tokens(scale * posNum(emp.output)) },
        { cls: 'mix-cache-write', label: '缓存写入 Cache Write', value: posNum(emp.cacheWrite), display: '≈ ' + tokens(scale * posNum(emp.cacheWrite)) }
      ].filter(s => s.value > 0);
    }

    const bar = get('token-mix-bar');
    const legend = get('token-mix-legend');
    if (bar) {
      bar.replaceChildren();
      for (const seg of segments) {
        const piece = el('i', 'mix-seg ' + seg.cls);
        piece.style.flexGrow = String(seg.value);
        piece.title = seg.label + '：' + seg.display + '（' + pctExact(seg.value, totalBasis) + '）';
        bar.append(piece);
      }
      bar.setAttribute('aria-label', 'Token 构成：' + segments.map(s => s.label + ' ' + pctExact(s.value, totalBasis)).join('，'));
    }
    if (legend) {
      legend.replaceChildren();
      for (const seg of segments) {
        const item = el('span', 'mix-item');
        const dot = el('i', 'mix-dot ' + seg.cls);
        dot.setAttribute('aria-hidden', 'true');
        item.append(dot, el('span', '', seg.label), el('strong', '', pctExact(seg.value, totalBasis)), el('small', '', seg.display));
        legend.append(item);
      }
    }
  }

  function renderModelBoard(summary, expanded) {
    const wrap = get('model-board-wrap');
    const board = get('model-board');
    const toggle = get('all-models');
    if (!wrap || !board) return;
    const rows = summary.rows;
    if (!rows.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    const hideCost = Boolean(summary.pricingHidden);
    wrap.classList.toggle('is-pricing-hidden', hideCost);
    const headCols = wrap.querySelectorAll('.model-board-head > span');
    headCols.forEach((col, i) => { if (i >= 3) col.hidden = hideCost; });
    board.replaceChildren();

    const P = globalThis.WrappedPricing;
    const visible = expanded ? rows : rows.slice(0, MODEL_PREVIEW_COUNT);
    const maxSessions = Math.max(1, ...rows.map(row => row.sessions));
    const maxCost = Math.max(0.0001, ...rows.map(row => row.actualUsd));

    visible.forEach((row, index) => {
      const item = el('div', 'model-row');
      item.setAttribute('role', 'listitem');

      // 1. Model Identity
      const cId = el('div', 'model-cell model-id');
      cId.append(el('span', 'model-rank', row.isOther ? '—' : String(index + 1).padStart(2, '0')));
      const meta = el('div', 'model-meta');
      const nameLine = el('div', 'model-name-line');
      nameLine.append(el('span', 'model-name', row.name));
      if (row.family && row.family !== 'Other') nameLine.append(el('span', 'model-family', row.family));
      if (row.free) nameLine.append(el('span', 'model-tag', '免费档'));
      else if (!row.isOther && !row.matched && row.tokens > 0) nameLine.append(el('span', 'model-tag', '未收录定价'));
      meta.append(nameLine);
      if (row.peakTokens > 0) {
        meta.append(el('span', 'model-sub', '单场峰值 ' + tokens(row.peakTokens) + ' Token'));
      }
      cId.append(meta);

      // 2. Sessions
      const cSess = el('div', 'model-cell model-sessions');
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
      const cTok = el('div', 'model-cell model-tokens');
      cTok.append(
        el('span', 'cell-k', 'Token 额度'),
        el('span', 'cell-v', row.tokens > 0 ? tokens(row.tokens) : '—')
      );
      if (row.hasSplit) {
        const subParts = [];
        if (row.cacheReadTokens > 0) subParts.push('缓 ' + pct(row.cacheReadTokens, row.splitSum));
        if (row.outputTokens > 0) subParts.push('出 ' + tokens(row.outputTokens));
        if (subParts.length) cTok.append(el('span', 'cell-sub', subParts.join(' · ')));
      } else if (row.tokens > 0 && summary.totalTokens > 0) {
        cTok.append(el('span', 'cell-sub', '占总量 ' + pctExact(row.tokens, summary.totalTokens)));
      } else if (row.tokens === 0) {
        cTok.append(el('span', 'cell-sub', '未记录用量'));
      }

      // 4. LiteLLM Unit Price
      const cUnit = el('div', 'model-cell model-unit');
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

      // 5. Estimated Value
      const cCost = el('div', 'model-cell model-cost');
      cCost.hidden = hideCost;
      if (!hideCost) {
        cCost.append(el('span', 'cell-k', '估算价值'));
        if (row.free) {
          cCost.append(el('strong', 'cell-v', '$0'));
          cCost.append(el('span', 'cell-sub', row.listUsd > 0 ? '免费档 · 折算 ' + fmtUsd(row.listUsd) : '免费档 · 零 API 账单'));
        } else if (row.tokens === 0) {
          cCost.append(el('strong', 'cell-v', '—'));
          cCost.append(el('span', 'cell-sub', '无 Token 用量'));
        } else if (row.actualUsd > 0) {
          cCost.append(el('strong', 'cell-v', fmtUsd(row.actualUsd)));
          const basisNote = row.basis === 'estimated' ? ' · 估算' : '';
          cCost.append(el('span', 'cell-sub', '约 ' + fmtCny(row.actualCny) + basisNote));
          const bar = el('span', 'cell-bar cell-bar-cost');
          bar.setAttribute('aria-hidden', 'true');
          const fill = document.createElement('i');
          fill.style.setProperty('--bar-width', (row.actualUsd / maxCost * 100).toFixed(2) + '%');
          bar.append(fill);
          cCost.append(bar);
        } else {
          cCost.append(el('strong', 'cell-v', '—'));
          cCost.append(el('span', 'cell-sub', '未计入估值'));
        }
      }

      item.append(cId, cSess, cTok, cUnit, cCost);
      board.append(item);
    });

    if (toggle) {
      const hasMore = rows.length > MODEL_PREVIEW_COUNT;
      toggle.hidden = !hasMore;
      toggle.setAttribute('aria-expanded', String(expanded));
      const hasOther = rows.some(r => r.isOther);
      const itemized = rows.filter(r => !r.isOther).length;
      toggle.textContent = expanded
        ? '收起模型列表 ↑'
        : hasOther
          ? '展开全部 ' + summary.namedCount + ' 款模型（' + itemized + ' 项明细 + 长尾）↓'
          : '展开全部 ' + rows.length + ' 个模型 ↓';
    }
  }

  function model(r, summary) {
    const x = r.insights || {}, archive = r.archive;
    const hasAny = Boolean(archive || summary.rows.length || summary.withModel || summary.withTokens || summary.totalTokens);
    hide('model-story', !hasAny);
    activeModelSummary = summary;
    modelsExpanded = false;

    if (!hasAny) {
      for (const k of ['model-label', 'model-hero', 'model-copy', 'model-basis']) put(k, '');
      hide('model-valuation', true);
      hide('token-mix', true);
      hide('model-board-wrap', true);
      hide('model-method', true);
    } else {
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

      // Valuation callout
      const showVal = !summary.pricingHidden && (summary.totalUsd > 0 || summary.totalListUsd > 0);
      hide('model-valuation', !showVal);
      if (showVal) {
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
      } else {
        put('model-val-usd', '—');
        put('model-val-cny', '');
        put('model-val-note', '');
      }

      renderTokenMix(summary);
      renderModelBoard(summary, false);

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
          el('p', '', '统计范围：总建会话统计完整日志中创建的全部会话（包含后台子代理、委派或工具会话）；其余章节的输入条数、词云与意图分析严格限定在去重过滤后的用户文字会话，二者分开披露。')
        );
      }
    }

    put('archive-note', archive ?
      archive.note :
      '仅统计有有效输入的会话。若包含可匹配的 Codex 或 Claude 用量，会累加可核对的计数增量或去重后的消息用量。缺少记录时不推算。');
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
        if (item.body) card.append(el('p', '', item.body));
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
      const { costUsd, listUsd, usd, unitInPerM, unitOutPerM, unitCachePerM, unitCacheWritePerM, ...rest } = m;
      return rest;
    }) : list;
    return {
      ...r,
      totalCostUsd: 0,
      insights: r.insights ? { ...r.insights, totalCostUsd: 0, totalListUsd: 0, totalCostCny: 0, models: stripModels(r.insights.models) } : r.insights,
      archive: r.archive ? { ...r.archive, totalCostUsd: 0, totalListUsd: 0, totalCostCny: 0, models: stripModels(r.archive.models) } : r.archive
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
      put('advice-note', '结合你的真实数据画像与 Web / 智能体工程实践生成的针对性建议，附权威参考文档。');
      for (const item of personaData.advice) {
        const row = el('div', 'advice-line');
        const evidence = el('span', 'advice-evidence', item.evidence || item.tag || '');
        const title = el('h3', '', item.title || '');
        const body = el('div', 'advice-body');
        if (item.tag) body.append(el('span', 'advice-tag', item.tag));
        if (item.takeaway) body.append(el('p', '', item.takeaway));
        if (item.roastLine) {
          const roast = el('p', 'advice-roast', item.roastLine);
          roast.hidden = activeTone !== 'roast';
          body.append(roast);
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
          if (refs.childNodes.length) body.append(refs);
        }
        row.append(evidence, title, body);
        host.append(row);
      }
      return;
    }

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
    const sameReport = Boolean(active && active.year === r.year && active.total === r.total);
    active = r;
    if (!sameReport) {
      activeVoiceKey = 'intents';
      selectedTracePhrase = '';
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
  get('all-models')?.addEventListener('click', () => {
    if (!activeModelSummary) return;
    modelsExpanded = !modelsExpanded;
    renderModelBoard(activeModelSummary, modelsExpanded);
    get('all-models')?.focus();
  });

  globalThis.WrappedStory = { draw, quote, summarizeModels };
})();
