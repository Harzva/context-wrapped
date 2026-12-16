(() => {
  'use strict';
  function saveBlob(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png'));
  }
  async function poster(report, demo) {
    const canvas = document.createElement('canvas');
    canvas.width = 1440;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    const theme = WrappedThemes.get(report.theme);
    WrappedThemes.paint(ctx,theme,1440,1920);
    const write = (text, x, y, size, strong, max=1272, align='left') => {
      ctx.fillStyle = size === 216 ? theme.orchid : size === 91 ? theme.aqua : theme.ink;
      ctx.textAlign = align;
      ctx.font = (strong ? '700 ' : '400 ') + size + 'px "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(text, x, y, max);
    };
    const fmt = n => n.toLocaleString('zh-CN');
    write('Context Wrapped', 84, 116, 51, true);
    write((demo ? '作者年报   /   ' : 'AI 协作年报   /   ') + report.year, 1356, 112, 38, false, 640, 'right');
    const svg = window.artSVG(report,true);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await image.decode();
    ctx.drawImage(image, 54, 156, 1332, 1006);
    write('这一年，我和 AI 聊了', 84, 1264, 58, true);
    write(fmt(report.days) + ' 天', 75, 1476, 216, true);
    const metrics = [
      [fmt(report.total), '次输入'],
      [fmt(report.sessions), '场会话'],
      [fmt(report.streak), '天连续协作']
    ];
    metrics.forEach(([n, label], i) => {
      const x = 84 + i * 438;
      write(n, x, 1648, 91, true, 390);
      write(label, x, 1716, 40, false, 390);
    });
    write(report.byline || (report.archive ? 'Harzva' : 'Context Wrapped'),84,1836,35,false,715);
    write('按所选会话统计', 1356, 1836, 33, false, 490, 'right');
    return saveBlob(canvas);
  }

  window.previewPoster = async function (report, demo) {
    if (document.getElementById('poster-preview')) return;
    const panel = document.createElement('dialog');
    panel.id = 'poster-preview';
    panel.setAttribute('aria-labelledby', 'poster-title');
    panel.style.cssText = 'color-scheme:light dark;background:Canvas;color:CanvasText;width:min(92vw,480px);max-height:94dvh;max-width:94vw;box-sizing:border-box;border:0;border-radius:8px;padding:18px;margin:auto;overflow:auto';
    panel.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<strong id="poster-title" style="font-size:18px">海报预览</strong>' +
      '<button type="button" autofocus aria-label="关闭海报预览" style="background:transparent;border:0;color:inherit;min-width:44px;min-height:44px;font-size:23px;cursor:pointer">×</button></div>' +
      '<p role="status" style="font-size:14px;line-height:1.6;margin:6px 0 12px">正在生成海报…</p>';
    const status = panel.querySelector('p');
    let url;
    panel.querySelector('button').onclick = () => panel.close();
    panel.onclose = () => { if (url) URL.revokeObjectURL(url); panel.remove(); };
    document.body.append(panel);
    panel.showModal();
    try {
      const png = await poster(report, demo);
      if (!panel.open) return;
      url = URL.createObjectURL(png);
      const preview = new Image();
      preview.src = url;
      preview.alt = report.year + ' 年 AI 协作年报，活跃 ' + report.days + ' 天，输入 ' + report.total + ' 次';
      preview.style.cssText = 'display:block;width:100%;height:auto;max-height:55dvh;object-fit:contain;margin:auto';
      const download = document.createElement('a');
      download.download = 'context-wrapped-' + report.year + '-' + WrappedThemes.get(report.theme).id + (demo ? '-demo' : '') + '.png';
      download.href = url;
      download.textContent = '保存 PNG 海报';
      download.style.cssText = 'display:block;margin-top:14px;padding:13px;text-align:center;color:Canvas;background:CanvasText;text-decoration:none;border-radius:5px;font-size:16px;font-weight:600';
      status.textContent = demo ? '这张海报来自作者的真实汇总数据。导入会话后可生成你的版本。' : '包含使用量和活动节奏，不含对话原文、项目名或路径。请确认后再分享。';
      panel.append(preview, download);
    } catch {
      if (panel.open) status.textContent = '浏览器未能生成图片，请使用新版浏览器重试。';
    }
  };
})();
