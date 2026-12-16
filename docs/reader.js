// A published year is read-only. The only outbound actions are regular links.
(() => {
  'use strict';
  const report = globalThis.WrappedExample;
  window.renderReport(report,!!report.archive,[report.year]);
  const link = document.querySelector('[data-copy=link]') ? 'https://harzva.online/context-wrapped/share/harzva/' : '';
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click',async()=>{
      const agent = button.dataset.copy === 'agent';
      const message = agent ? document.getElementById('agent-request').textContent : link;
      try {
        await navigator.clipboard.writeText(message);
        window.toast(agent ? '已复制，请粘贴给自己的智能体。' : '已复制 Harzva 的个人年报链接。');
      } catch {
        window.prompt(agent ? '复制给你的智能体' : '复制年报链接',message);
      }
    });
  }
})();
