// A published year is read-only. The only outbound actions are regular links.
(() => {
  'use strict';
  const report = globalThis.WrappedExample;
  const requested = WrappedThemes.find(new URLSearchParams(location.search).get('theme'));
  if (requested) report.theme = requested.id;
  window.renderReport(report,!!report.archive,[report.year]);
  const start=new URLSearchParams(location.search).get('scene');
  if (start && WrappedChapters.plan(report).scenes.includes(start)) WrappedViewer.open(start);
  const link = document.querySelector('[data-copy=link]') ? 'https://harzva.online/context-wrapped/share/harzva/' : '';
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
