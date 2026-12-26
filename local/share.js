// Same read-only page for the public site and local, single-file exports.
// The exporting tool passes only the display assets and one selected report.
(() => {
'use strict';
const home = 'https://harzva.online/context-wrapped/';
const repo = 'https://github.com/Harzva/context-wrapped';
const escape = value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cta = '<button class="button-primary" type="button" data-copy="agent">复制给我的智能体 <span aria-hidden="true">↗</span></button>';
const instruction = '请按 '+repo+' 的 SKILL.md 在本机生成我的 AI 协作年报。从 GitHub 下载源码后在仓库目录中使用 node bin/wrapped.mjs。先运行 --list-sources 列出本机检测到的 15+ 智能体会话并和我确认年份，再用 --scan-local 离线统计。原始记录只交给本机程序，不读取或转发原文。依据汇总数据分析我的习惯、变化和能改进的地方，给出具体证据。交付 HTML 年报、汇总 JSON、只读分享页和带音乐的竖屏 MP4。不要上传记录、年报或视频，也不要覆盖已有文件。';

function reader(assets, report, landing, nonce, baseUrl = home) {
  const {icon,brand,music,art,sections} = assets;
  const hosted = !report;
  const clean = typeof baseUrl === 'string' && /^https?:\/\/[^?#\s]+$/i.test(baseUrl.trim()) ? baseUrl.trim() : home;
  const origin = clean.replace(/\/+$/, '') + '/';
  const root = hosted ? (landing ? './' : '../../') : origin;
  const prefix = hosted ? root : '';
  const owner = hosted || report?.archive ? 'Harzva' : escape(report.byline || '我');
  const year = hosted ? 2026 : report.year;
  const title = landing ? '你和 AI 的一年 · Context Wrapped' : owner+' 和 AI 的 '+year+' · Context Wrapped';
  const desc = landing ? '交给自己的智能体，在本机生成 AI 协作年报和配乐短片。先读读 Harzva 的真实年报。' :
    hosted ? '「逮住一个细节，继续优化。」光是这句话，我就说了 54 次。' : '一份关于我和 AI 的年度记录。';
  const canonical = origin+(landing ? '' : 'share/harzva/');
  const heading = (hosted || report?.archive) && !landing ? '逮住一个细节，<br><span>继续优化。</span>' : landing ?
    '你和 AI<br><span>的一年。</span>' : '我和 AI 的<br><span>'+year+' 年。</span>';
  const deck = landing ? '让自己的智能体在本机分析对话，生成一份年报和一支配乐短片。这里可以先读 Harzva 的真实年报。' : (hosted || report?.archive) ?
    '光是这句话，我就说了 54 次。<br>今年我和 AI 聊了 2,190 场，最长那次聊了 206 轮。' :
    '在 '+report.days.toLocaleString('zh-CN')+' 个活跃日里，我和 AI 聊了 '+report.sessions.toLocaleString('zh-CN')+' 场，发出 '+report.total.toLocaleString('zh-CN')+' 条消息。';
  const asset = name => assets[name];
  // Older ContextStudio bridges pass a fixed kit without the language comparison.
  const scripts = ['pricing.js','persona.js','themes.js','badges.js','toybox-mascot.js','toybox-scenes.js','toybox-extra-scenes.js','language-race.js','chapters.js','xray.js','story.js','exhibit.js','score.js','player.js','viewer.js','reader.js']
    .filter(f => hosted || f !== 'language-race.js' || assets[f]);
  const inline = s=>'\x3cscript nonce="'+nonce+'">'+s.replace(/<\/script/gi,'<\\/script')+ '\x3c/script>';
  const scriptTags = hosted ? ['example.js',...scripts].map(f=>'\x3cscript src="'+prefix+f+'">\x3c/script>').join('\n  ') :
    inline('globalThis.WrappedExample = '+JSON.stringify(report).replaceAll('<','\\u003c')+';')+'\n'+scripts.map(f=>inline(asset(f))).join('\n');
  const pageCSS = hosted ? '\x3clink rel="stylesheet" href="'+prefix+'style.css">' : '<style>'+asset('style.css')+'</style>';
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '${hosted?'self':'nonce-'+nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${title}</title>
  <meta name="description" content="${desc}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${desc}">
  ${hosted ? '<link rel="canonical" href="'+canonical+'">\n  <meta property="og:url" content="'+canonical+'">\n  <meta property="og:image" content="'+origin+'share/harzva/preview.jpg">\n  <meta name="twitter:card" content="summary_large_image">' : ''}
  ${icon}
  ${pageCSS}
</head>
<body class="reader ${landing?'landing':'personal-view'}" data-wm-palette="codex">
  <a class="skip-link" href="#report">跳到年度报告</a>
  <header class="site-header" id="top">
    ${brand.replace('href="#top"','href="'+root+'"')}
    <nav class="top-nav" aria-label="主导航">
      <a href="#report">年报</a>
      <a href="${repo}" target="_blank" rel="noreferrer">GitHub ↗</a>
      ${music}
      ${hosted ? '<button type="button" class="text-button copy-link" data-copy="link">'+(landing?'分享示例':'复制链接')+'</button>' : ''}
    </nav>
  </header>
  <main>
    <section class="hero page-width" aria-labelledby="hero-title">
      <div class="hero-copy">
        <div class="hero-kicker">
          <span class="sample-mark"><i aria-hidden="true"></i>${landing?'Context Wrapped':owner+' 和 AI 的 '+year}</span>
          <span class="kicker-separator" aria-hidden="true">/</span><span>${landing?'AI 协作年报':'个人年报'}</span>
        </div>
        <h1 id="hero-title">${heading}</h1>
        <p class="hero-deck">${deck}</p>
        <p class="privacy-line"><span class="privacy-dot" aria-hidden="true"></span>${landing?'全部由本地智能体离线分析 · 本站仅为公开托管的只读报告，不接收原始对话。':'由本机智能体离线生成 · 本页仅为公开托管的只读报告，不含原始对话日志。'}</p>
        <div class="hero-actions">
          ${cta}
          <a class="text-button browse-link" href="#report">${landing?'看真实示例':'读完整年报'} <span aria-hidden="true">↓</span></a>
        </div>
        <div class="reader-links">
          <a href="#make">怎么生成？</a>
          ${hosted || report?.insights?.wordCloud?.length>=3?'<a href="#atlas">看词云 ↓</a>':''}
          ${hosted || report?.portfolio?.totalProjects || report?.insights?.portfolio?.totalProjects?'<a href="#portfolio-studio">工程版图 ↓</a>':''}
          ${hosted || report?.archive || report?.insights?.modelSessions || report?.insights?.tokenSessions?'<a href="#model-story">'+(report?.pricingHidden?'模型统计 ↓':'模型与估值 ↓')+'</a>':''}
          ${landing?'<a href="./share/harzva/">Harzva 的分享页 ↗</a>':'<a href="'+repo+'" target="_blank" rel="noreferrer">GitHub 源码 ↗</a>'}
        </div>
      </div>
      ${art}
    </section>
    ${sections}
    <section class="page-width make-panel" id="make" aria-labelledby="make-title">
      <p class="section-index">CONTEXT WRAPPED <span>／</span> LOCAL</p>
      <h2 id="make-title">你的年报，交给自己的智能体。</h2>
      <p>复制下面这段话，发给有本地文件权限的智能体。支持免克隆零依赖扫描本机 Codex、Claude Code、Kimi Code、WorkBuddy、Antigravity 等 15+ 智能体会话，全部解析只在你的电脑本机完成，不上传原始记录；即使你也部署同款网站分享给朋友，线上托管的也只有你核对过的只读报告，绝不泄露本地数据。</p>
      <blockquote id="agent-request">${instruction}</blockquote>
      <div class="hero-actions">
        ${cta}
        <a class="text-button" href="${repo}#本机使用" target="_blank" rel="noreferrer">查看本机命令 ↗</a>
      </div>
      <div class="hero-tools" aria-label="支持的来源">
        <span>Codex</span><span>Claude Code</span><span>Kimi Code</span><span>WorkBuddy</span><span>Antigravity</span><span>15+ 智能体</span>
      </div>
    </section>
  </main>
  <footer class="site-footer page-width">
    <a href="${root}">Context Wrapped</a>
    <div class="footer-links">
      <a href="${repo}" rel="noreferrer" target="_blank">GitHub ↗</a>
      <a href="${repo}/releases/latest/download/context-wrapped.html" rel="noreferrer">下载离线工具 ↗</a>
      <a href="#top">回到顶部 ↑</a>
    </div>
  </footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  ${scriptTags}
</body>
</html>
`;
}
globalThis.WrappedShare = Object.freeze({reader});
})();
