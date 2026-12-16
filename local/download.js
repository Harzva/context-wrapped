// Export a passive, standalone reader. Do not serialize the live DOM, which can
// contain draft text, other years, file controls or an unconfirmed quote.
(() => {
  'use strict';
  const kit = window.WrappedViewerKit;
  if (kit) {
    kit['style.css'] = document.querySelector('style').textContent;
    for (const el of document.querySelectorAll('script[data-display]')) kit[el.dataset.display] = el.textContent;
    document.querySelector('[data-action="html"]').hidden = false;
  }
  window.saveYear = (report,format) => {
    const html = format === 'html';
    if (html && !kit) return;
    const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    const {notes,signature,byline,theme,short,...statistics} = report;
    const content = html ? WrappedShare.reader(kit,report,false,nonce()) :
      JSON.stringify(statistics,null,2)+'\n';
    const file = new Blob([content], {type:html ? 'text/html;charset=utf-8' : 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'context-wrapped-'+report.year+'.'+format;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    window.toast(html ? '已请求保存只读年报。分享前请检查文字和图表。' : '已请求保存统计，不含原句和解读。');
  };
})();
