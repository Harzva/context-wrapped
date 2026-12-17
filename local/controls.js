(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const fmt = value => value.toLocaleString('zh-CN');
  const put = (id, text) => { const node = get(id); if (node) node.textContent = text; };
  const STATS_LOCAL_PROJECTS_KEY = Symbol.for('WrappedStats.localProjects');
  const INSIGHTS_LOCAL_PROJECTS_KEY = Symbol.for('WrappedInsights.localProjects');
  const suggested = new WeakMap();
  const previewOwners = new WeakMap();
  let active;

  function hasLocalProjectData(report) {
    if (!report || typeof report !== 'object') return false;
    const local = report[STATS_LOCAL_PROJECTS_KEY] || report.insights?.[INSIGHTS_LOCAL_PROJECTS_KEY];
    if (!local || typeof local !== 'object') return false;
    if (Array.isArray(local.portfolioProjects) && local.portfolioProjects.length > 0) return true;
    if (local.wordTraceProjects && typeof local.wordTraceProjects === 'object' && Object.keys(local.wordTraceProjects).length > 0) return true;
    return false;
  }

  function defaultSharePrefs(report, isDemo) {
    const prev = report?.sharePrefs && typeof report.sharePrefs === 'object' ? report.sharePrefs : null;
    const portfolios = [report?.insights?.portfolio, report?.portfolio, report?.archive?.portfolio].filter(
      pf => pf && typeof pf === 'object'
    );
    const projectsRedacted = portfolios.some(pf => pf.projectsRedacted === true);
    const hasPublicProjects = Boolean(
      isDemo ||
      portfolios.some(pf => pf.publicProjects === true || (Array.isArray(pf.projects) && pf.projects.length > 0)) ||
      hasLocalProjectData(report)
    );
    const tracesStripped = Boolean(
      report?.insights &&
      !report.wordTraces &&
      !report.insights.wordTraces &&
      !report.archive?.wordTraces
    );
    return {
      projects: prev && 'projects' in prev ? Boolean(prev.projects) : (!projectsRedacted && hasPublicProjects),
      pricing: prev && 'pricing' in prev ? Boolean(prev.pricing) : !report?.pricingHidden,
      traces: prev && 'traces' in prev ? Boolean(prev.traces) : !tracesStripped
    };
  }

  function syncShareCheckboxes(prefs) {
    const pEl = get('share-projects');
    const cEl = get('share-pricing');
    const tEl = get('share-traces');
    if (pEl) pEl.checked = Boolean(prefs.projects);
    if (cEl) cEl.checked = Boolean(prefs.pricing);
    if (tEl) tEl.checked = Boolean(prefs.traces);
  }

  function readShareCheckboxes(report) {
    const pEl = get('share-projects');
    const cEl = get('share-pricing');
    const tEl = get('share-traces');
    return {
      projects: pEl ? Boolean(pEl.checked) : Boolean(report?.sharePrefs?.projects),
      pricing: cEl ? Boolean(cEl.checked) : (report?.sharePrefs && 'pricing' in report.sharePrefs ? Boolean(report.sharePrefs.pricing) : !report?.pricingHidden),
      traces: tEl ? Boolean(tEl.checked) : (report?.sharePrefs && 'traces' in report.sharePrefs ? Boolean(report.sharePrefs.traces) : true)
    };
  }

  function previewFor(report) {
    if (!report) return report;
    const prefs = report.sharePrefs || readShareCheckboxes(report);
    const preview = typeof globalThis.redactForShare === 'function'
      ? globalThis.redactForShare(report, prefs)
      : report;
    if (preview && preview !== report) {
      preview.sharePrefs = { ...prefs };
      previewOwners.set(preview, report);
    }
    return preview;
  }

  function applySharePrefs() {
    if (!active) return;
    const prefs = readShareCheckboxes(active);
    active.sharePrefs = prefs;
    const preview = previewFor(active);
    if (typeof globalThis.WrappedStory?.draw === 'function') {
      globalThis.WrappedStory.draw(preview);
    }
    if (typeof globalThis.WrappedXRay?.applyPrefs === 'function') {
      globalThis.WrappedXRay.applyPrefs(prefs);
    }
  }

  globalThis.localControls = (report, isDemo, years) => {
    active = report;
    const year = report.year;
    const prefs = defaultSharePrefs(report, isDemo);
    report.sharePrefs = prefs;
    syncShareCheckboxes(prefs);

    document.querySelector('.browse-link').firstChild.textContent = isDemo ? '读年报 ' : '查看年报 ';
    document.querySelector('.hero-actions button').firstChild.textContent = isDemo ? '生成我的年报 ' : '导出音乐视频 ';
    document.querySelector('.hero-actions button').dataset.action = isDemo ? 'import' : 'video';
    get('author-link').hidden = !isDemo;
    get('short-cut').checked = !!report.short;
    if (!isDemo && !get('export-music').checked) document.querySelector('.hero-actions button').firstChild.textContent = '导出无声视频 ';
    document.querySelector('.hero-deck').textContent = isDemo
      ? '从本机对话里，找回这一年常说的话、最投入的那一天。把它们做成一支音乐短片。'
      : year + ' 年，你在 ' + fmt(report.days) + ' 天里，和 AI 展开了 ' + fmt(report.sessions) + ' 场对话，发出了 ' + fmt(report.total) + ' 条消息。';
    document.querySelector('[data-action="reset"]').hidden = !!isDemo;
    put('hero-mode', isDemo ? `${year} 年 · Harzva 的真实年报` : `${year} 年 · 本机数据`);
    const select = get('year-select');
    if (select) {
      const available = Array.isArray(years) ? years.map(Number).filter(n => Number.isInteger(n) && n >= 2000 && n < 2100) : [];
      if (!available.includes(year)) available.push(year);
      available.sort((a, b) => b - a);
      select.replaceChildren(...available.map(y => {
        const option = document.createElement('option');
        option.value = String(y);
        option.textContent = `${y} 年`;
        return option;
      }));
      select.value = String(year);
      select.disabled = available.length < 2;
      select.closest('label').hidden = select.disabled;
      select.closest('.report-tools').hidden = isDemo;
    }
  };
  function callCW(name, ...args) {
    const fn = globalThis.CW?.[name];
    if (typeof fn === 'function') fn(...args);
  }

  function showImport() {
    const dialog = get('import-dialog');
    if (!dialog) return;
    const status = get('import-status');
    if (status && !dialog.open) {
      status.textContent = '等待选择文件，或把文件拖到上方。';
      status.classList.remove('is-error');
    }
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
  }

  function closeImport() {
    const dialog = get('import-dialog');
    if (dialog?.open) dialog.close();
  }

  function loadState(state = {}) {
    const dialog = get('import-dialog');
    const feedback = document.querySelector('.import-feedback');
    const status = get('import-status');
    const progress = get('import-progress');
    const cancel = document.querySelector('.cancel-button');
    const busy = Boolean(state.busy);
    if (dialog) dialog.setAttribute('aria-busy', String(busy));
    if (feedback) feedback.setAttribute('aria-busy', String(busy));
    if (status && state.message !== undefined) {
      status.textContent = String(state.message ?? '');
      status.classList.toggle('is-error', Boolean(state.error));
      status.setAttribute('aria-live', state.error ? 'assertive' : 'polite');
    } else if (status && !state.error) status.classList.remove('is-error');
    if (progress) { progress.hidden = !busy; progress.toggleAttribute('aria-hidden', !busy); }
    if (cancel) cancel.hidden = !busy;
    for (const button of document.querySelectorAll('.import-actions button:not(.cancel-button), .ai-prompt button')) button.disabled = busy;
  }

  globalThis.showImport = showImport;
  globalThis.closeImport = closeImport;
  globalThis.loadState = loadState;
  globalThis.suggestQuote = (r, v) => suggested.set(r, v);
  globalThis.updateQuoteOption = r => {
    const owner = previewOwners.get(r) || r;
    active = owner;
    const line = owner.signature;
    const suggestion = suggested.get(owner);
    const ctrl = get('quote-control');
    if (ctrl) ctrl.hidden = !suggestion;
    const opt = get('quote-opt');
    if (opt) opt.checked = !!suggestion && line === suggestion;
    put('quote-sample', suggestion ? '候选原句「' + suggestion.phrase + '」，出现 ' + fmt(suggestion.count) + ' 次。确认适合分享后再勾选。' : '');
  };
  get('quote-opt')?.addEventListener('change', e => {
    if (!active || !suggested.has(active)) return;
    if (e.target.checked) active.signature = suggested.get(active);
    else delete active.signature;
    WrappedStory.quote(previewFor(active));
  });
  get('short-cut')?.addEventListener('change', e => {
    if (!active) return;
    active.short = e.target.checked;
    WrappedViewer.lengthChanged(active);
    document.dispatchEvent(new Event('wrapped-style'));
  });
  get('export-music')?.addEventListener('change', e => {
    const b = document.querySelector('.hero-actions [data-action="video"]');
    if (b) b.firstChild.textContent = e.target.checked ? '导出音乐视频 ' : '导出无声视频 ';
  });
  for (const id of ['share-projects', 'share-pricing', 'share-traces']) {
    get(id)?.addEventListener('change', applySharePrefs);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (button) {
      switch (button.dataset.action) {
        case 'import': showImport(); break;
        case 'close-import': callCW('cancel'); closeImport(); break;
        case 'files': callCW('files'); break;
        case 'folder': callCW('folder'); break;
        case 'cancel': callCW('cancel'); break;
        case 'reset': callCW('reset'); break;
        case 'html': callCW('html'); break;
        case 'stats': callCW('stats'); break;
        case 'video': callCW('video'); break;
        case 'poster': callCW('poster'); break;
        case 'copy': callCW('copy'); break;
      }
    }
  });
  get('year-select')?.addEventListener('change', event => callCW('year', Number(event.target.value)));
  get('import-dialog')?.addEventListener('cancel', () => callCW('cancel'));
})();
