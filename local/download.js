// Export a passive, standalone reader. Do not serialize the live DOM, which can
// contain draft text, other years, file controls or an unconfirmed quote.
(() => {
  'use strict';

  const LOCAL_PROJECTS_KEY = Symbol.for('WrappedStats.localProjects');
  const MODEL_PRICE_FIELDS = [
    'costUsd', 'listUsd', 'actualUsd', 'usd', 'costCny', 'listCny', 'actualCny',
    'cacheSavedUsd', 'cacheSavedCny',
    'unitInPerM', 'unitOutPerM', 'unitCachePerM', 'unitCacheWritePerM'
  ];
  const CONTAINER_PRICE_FIELDS = [
    'totalCostUsd', 'totalListUsd', 'totalCostCny', 'totalListCny',
    'totalCacheSavedUsd', 'totalCacheSavedCny'
  ];

  function deepClone(value) {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(value); } catch {}
    }
    return JSON.parse(JSON.stringify(value));
  }

  function normalizePrefs(prefs, report) {
    const src = prefs !== undefined && prefs !== null && typeof prefs === 'object'
      ? prefs
      : (report?.sharePrefs && typeof report.sharePrefs === 'object' ? report.sharePrefs : null);
    return {
      projects: src && 'projects' in src ? Boolean(src.projects) : false,
      pricing: src && 'pricing' in src ? Boolean(src.pricing) : !report?.pricingHidden,
      traces: src && 'traces' in src ? Boolean(src.traces) : true
    };
  }

  function stripPricingContainer(container) {
    if (!container || typeof container !== 'object') return;
    for (const key of CONTAINER_PRICE_FIELDS) delete container[key];
    for (const listKey of ['models', 'modelFamilies']) {
      if (!Array.isArray(container[listKey])) continue;
      for (const item of container[listKey]) {
        if (!item || typeof item !== 'object') continue;
        for (const field of MODEL_PRICE_FIELDS) delete item[field];
      }
    }
  }

  function redactPortfolio(pf) {
    if (!pf || typeof pf !== 'object') return;
    pf.projects = [];
    pf.projectsRedacted = true;
    if ('publicProjects' in pf) pf.publicProjects = false;
  }

  function redactWordTraceProjects(traces) {
    if (!traces || typeof traces !== 'object') return;
    for (const entry of Object.values(traces)) {
      if (entry && typeof entry === 'object') {
        entry.projects = [];
      }
    }
  }

  function hydrateLocalProjects(copy, localProjects) {
    if (!localProjects || typeof localProjects !== 'object') return;
    if (Array.isArray(localProjects.portfolioProjects) && localProjects.portfolioProjects.length) {
      const pf = copy.portfolio || copy.insights?.portfolio || copy.archive?.portfolio;
      if (pf && typeof pf === 'object' && (!Array.isArray(pf.projects) || !pf.projects.length)) {
        pf.projects = deepClone(localProjects.portfolioProjects);
        pf.publicProjects = true;
        delete pf.projectsRedacted;
      }
    }
    if (localProjects.wordTraceProjects && typeof localProjects.wordTraceProjects === 'object') {
      for (const map of [copy.wordTraces, copy.insights?.wordTraces, copy.archive?.wordTraces]) {
        if (!map || typeof map !== 'object') continue;
        for (const [word, entry] of Object.entries(map)) {
          if (!entry || typeof entry !== 'object') continue;
          const list = localProjects.wordTraceProjects[word];
          if (Array.isArray(list) && list.length && (!Array.isArray(entry.projects) || !entry.projects.length)) {
            entry.projects = deepClone(list);
          }
        }
      }
    }
  }

  function redactForShare(report, prefs) {
    if (!report || typeof report !== 'object') return report;
    const effective = normalizePrefs(prefs, report);
    const localProjects = report[LOCAL_PROJECTS_KEY];
    const copy = deepClone(report);
    delete copy.sharePrefs;

    if (effective.projects) {
      if (localProjects) hydrateLocalProjects(copy, localProjects);
      for (const pf of [copy.portfolio, copy.insights?.portfolio, copy.archive?.portfolio]) {
        if (pf && typeof pf === 'object' && Array.isArray(pf.projects) && pf.projects.length) {
          delete pf.projectsRedacted;
        }
      }
    } else {
      redactPortfolio(copy.portfolio);
      redactPortfolio(copy.insights?.portfolio);
      redactPortfolio(copy.archive?.portfolio);
      redactWordTraceProjects(copy.wordTraces);
      redactWordTraceProjects(copy.insights?.wordTraces);
      redactWordTraceProjects(copy.archive?.wordTraces);
    }

    if (!effective.pricing) {
      stripPricingContainer(copy);
      stripPricingContainer(copy.insights);
      stripPricingContainer(copy.archive);
      copy.pricingHidden = true;
    } else if (prefs && typeof prefs === 'object' && 'pricing' in prefs && copy.pricingHidden) {
      delete copy.pricingHidden;
    }

    if (!effective.traces) {
      delete copy.wordTraces;
      if (copy.insights && typeof copy.insights === 'object') delete copy.insights.wordTraces;
      if (copy.archive && typeof copy.archive === 'object') delete copy.archive.wordTraces;
    }

    return copy;
  }

  globalThis.redactForShare = redactForShare;

  const doc = typeof document !== 'undefined' ? document : null;
  const kit = globalThis.WrappedViewerKit;
  if (kit && doc) {
    const styleEl = doc.querySelector('style');
    if (styleEl) kit['style.css'] = styleEl.textContent;
    for (const el of doc.querySelectorAll('script[data-display]')) kit[el.dataset.display] = el.textContent;
    const htmlBtn = doc.querySelector('[data-action="html"]');
    if (htmlBtn) htmlBtn.hidden = false;
  }

  function currentPrefs(report) {
    if (report?.sharePrefs && typeof report.sharePrefs === 'object') {
      return normalizePrefs(report.sharePrefs, report);
    }
    if (doc) {
      const pEl = doc.getElementById('share-projects');
      const cEl = doc.getElementById('share-pricing');
      const tEl = doc.getElementById('share-traces');
      if (pEl || cEl || tEl) {
        return {
          projects: pEl ? Boolean(pEl.checked) : false,
          pricing: cEl ? Boolean(cEl.checked) : !report?.pricingHidden,
          traces: tEl ? Boolean(tEl.checked) : true
        };
      }
    }
    return normalizePrefs(null, report);
  }

  function shareToast(prefs) {
    const parts = [prefs.projects ? '含工程明细' : '已隐藏工程名称'];
    if (!prefs.pricing) parts.push('已隐藏估值');
    if (!prefs.traces) parts.push('已隐藏词条追踪');
    return '已保存只读年报（' + parts.join('，') + '）。分享前请检查文字和图表。';
  }

  function statsToast(prefs) {
    const parts = ['不含原句和解读'];
    if (!prefs.projects) parts.push('已隐藏工程名称');
    if (!prefs.pricing) parts.push('已隐藏估值');
    if (!prefs.traces) parts.push('已隐藏词条追踪');
    return '已请求保存统计（' + parts.join('，') + '）。';
  }

  globalThis.saveYear = (report, format) => {
    if (!doc) return;
    const html = format === 'html';
    if (html && !kit) return;
    const prefs = currentPrefs(report);
    const clean = redactForShare(report, prefs);
    const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    const { notes, signature, byline, theme, short, sharePrefs, ...statistics } = clean;
    const content = html
      ? WrappedShare.reader(kit, clean, false, nonce())
      : JSON.stringify(statistics, null, 2) + '\n';
    const file = new Blob([content], { type: html ? 'text/html;charset=utf-8' : 'application/json' });
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'context-wrapped-' + report.year + '.' + format;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    globalThis.toast?.(html ? shareToast(prefs) : statsToast(prefs));
  };
})();
