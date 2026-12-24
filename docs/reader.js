// A published year is read-only. The only outbound actions are regular links.
(() => {
  'use strict';
  const report = globalThis.WrappedExample;
  const params = new URLSearchParams(location.search);
  const hashRaw = (location.hash || '').slice(1);
  const hashParams = hashRaw.includes('=') ? new URLSearchParams(hashRaw) : null;
  const requested = globalThis.WrappedViewer?.requestedTheme?.() ||
    WrappedThemes.find(params.get('theme') || hashParams?.get('theme'));
  if (requested) report.theme = requested.id;
  window.renderReport(report,!!report.archive,[report.year]);
  const start = params.get('scene') || hashParams?.get('scene');
  if (start && WrappedChapters.plan(report).scenes.includes(start)) WrappedViewer.open(start);
  const link = (() => {
    if (!document.querySelector('[data-copy=link]')) return '';
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const url = new URL(document.body.classList.contains('landing') ? './share/harzva/' : './', location.href);
      url.search = '';
      url.hash = '';
      return url.href;
    }
    return 'https://harzva.online/context-wrapped/share/harzva/';
  })();
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click',async()=>{
      const agent = button.dataset.copy === 'agent';
      const message = agent ? document.getElementById('agent-request').textContent :
        link+(report.theme && report.theme!=='aurora'?'?theme='+report.theme:'');
      try {
        await navigator.clipboard.writeText(message);
        window.toast(agent ? '已复制，请粘贴给自己的智能体。' : '已复制 Harzva 的个人年报链接。');
      } catch {
        window.prompt(agent ? '复制给你的智能体' : '复制年报链接',message);
      }
    });
  }
})();
