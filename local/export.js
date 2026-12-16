// One click starts encoding and requests a download. The same file remains
// available for review, manual save on mobile, and a separate OS share action.
(() => {
  'use strict';
  const get = id=>document.getElementById('film-'+id);
  const panel = get('dialog'), close = get('close'), status = get('status'), title = get('title');
  const progress = get('progress'), preview = get('preview'), still = get('still');
  const save = get('save'), share = get('share'), retry = get('retry');
  let current, url, file;
  function dispose() {
    current?.abort();
    current = null;
    retry.onclick = null;
    preview.pause();
    preview.removeAttribute('src');
    preview.load();
    save.removeAttribute('href');
    if (url) URL.revokeObjectURL(url);
    url = file = null;
    still.width = still.width;
  }
  function stop() {
    dispose();
    if (panel.open) panel.close();
  }
  close.addEventListener('click',stop);
  panel.addEventListener('cancel',dispose);
  panel.addEventListener('close',()=>{ if (!panel.open) dispose(); });
  window.addEventListener('pagehide',stop);
  share.addEventListener('click',async()=>{
    if (!file || !navigator.share) return;
    try { await navigator.share({files:[file]}); }
    catch (err) { if (err.name !== 'AbortError') status.textContent = '系统未能分享，请先保存视频。'; }
  });
  async function exportYear(report,author) {
    dispose();
    window.RingPlayer?.silence();
    const sound = document.getElementById('export-music').checked;
    const job = current = new AbortController();
    const {signal} = job;
    save.hidden = share.hidden = preview.hidden = retry.hidden = true;
    still.hidden = progress.hidden = false;
    progress.value = 0;
    title.textContent = sound ? '生成音乐短片' : '生成无声短片';
    close.firstChild.textContent = '取消 ';
    status.textContent = sound ? '正在本机准备配乐…' : '正在本机准备画面…';
    if (!panel.open) panel.showModal();
    try {
      WrappedChapters.create(still,report,author)(0);
      let last = -1, width;
      const update = (value,size,type)=>{
        if (signal.aborted || size === undefined) return;
        width = size;
        const n = Math.floor(value*100);
        if (last === n) return;
        last = n;
        progress.value = n;
        const format = type?.includes('webm') ? 'WebM' : 'MP4';
        status.textContent = '正在生成 '+format+' · '+n+'%'+(type ? '，请保持此页在前台。' : '，请勿关闭本页。');
      };
      const blob = await WrappedEncoder.exportFilm(report,author,sound,signal,update);
      signal.throwIfAborted();
      const mp4 = blob.type === 'video/mp4', ext = mp4 ? 'mp4':'webm';
      const name = (author?'Harzva':'context-wrapped')+'-'+report.year+'-'+WrappedThemes.get(report.theme).id+(report.short?'-short':'')+(sound?'':'-silent')+'.'+ext;
      url = URL.createObjectURL(blob);
      preview.src = url;
      preview.hidden = false;
      progress.hidden = still.hidden = true;
      title.textContent = '年度短片已生成';
      close.firstChild.textContent = '关闭 ';
      save.href = url;
      save.download = name;
      save.textContent = '保存 '+ext.toUpperCase();
      save.hidden = false;
      status.textContent = width+' × '+(width*16/9)+' · '+(blob.size/1e6).toFixed(1)+' MB · '+(sound?'配乐 Afterglow':'无声版')+
        (mp4 ? '。若未自动下载，请点保存。' : '。此浏览器只能导出 WebM，建议用新版 Chrome 导出 MP4。');
      if (navigator.canShare && navigator.share && globalThis.File) {
        file = new File([blob],name,{type:blob.type});
        try { share.hidden = !navigator.canShare({files:[file]}); } catch { share.hidden = true; }
      }
      save.click();
    } catch (e) {
      if (signal.aborted || current !== job) return;
      progress.hidden = true;
      close.firstChild.textContent = '关闭 ';
      title.textContent = '暂时没能生成视频';
      const suggestions = {
        hidden:'实时导出需要保持页面可见。回到前台后请再试一次。',
        unsupported:'当前浏览器不支持视频导出。请用新版 Chrome 或 Safari 打开，或改用海报。',
        audio:'无法启动配乐。请允许声音，或取消勾选「配背景音乐」后重新导出。'
      };
      status.textContent = suggestions[e.message] || '请关闭其他占用内存的页面，或换用新版 Chrome 重试。当前年报已保留。';
      retry.hidden = false;
      retry.onclick = ()=>exportYear(report,author);
    }
  }
  globalThis.exportYear = exportYear;
})();
