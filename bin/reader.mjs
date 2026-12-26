// Build a *viewer*, never the local importer or movie maker. A hosted report
// and a standalone share page use exactly the same presentation components.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import '../docs/pricing.js';
import '../local/share.js';

const asset = name => readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
const source = readFileSync(new URL('../local/index.html',import.meta.url),'utf8');
const icon = source.match(/<link rel="icon".*?>/)[0];
const brand = source.match(/<a class="wordmark".*?<\/a>/s)[0];
const music = source.match(/<button [^>]*id="music-toggle".*?<\/button>/s)[0];
const art = source.match(/<figure class="art-figure".*?<\/figure>/s)[0]
  .replace('以便在本机生成年报','以便查看这份年报');
const sections = source.slice(source.indexOf('<section class="report page-width"'),source.indexOf('</main>'))
  .replace(/<div class="(?:report-tools|export-row|share-prefs|closing-actions)".*?<\/div>/gs,'')
  .replace(/<div id="quote-control".*?<\/div>/s,'')
  .replace('导入本地记录后，数字与图形会换成你的年度轨迹。','按记录覆盖的日期统计。')
  .replace('作者真实年报，仅展示汇总统计。','仅统计作者选择公开的范围。')
  .replace(/[ \t]+$/gm,'').trimEnd();

const markup = {icon,brand,music,art,sections};
const common = ['pricing.js','persona.js','themes.js','badges.js','toybox-mascot.js','toybox-scenes.js','toybox-extra-scenes.js','language-race.js','chapters.js','xray.js','story.js','exhibit.js','score.js','player.js','viewer.js','style.css'];
const staticFiles = ['.nojekyll','example.js',...common,'reader.js'];

export function reader(report=null, landing=false, baseUrl) {
  const kit = report ? {...markup, ...Object.fromEntries([...common,'reader.js'].map(f=>[f,asset(f)]))} : markup;
  return WrappedShare.reader(kit,report,landing,randomBytes(18).toString('base64'),baseUrl);
}

export function buildSite({ baseUrl, outDir } = {}) {
  if (baseUrl !== undefined && !/^https?:\/\/[^?#\s]+$/i.test(String(baseUrl).trim())) {
    throw new Error('Invalid --base-url (expected http:// or https:// URL)');
  }
  const dest = outDir ? resolve(outDir) : fileURLToPath(new URL('../docs', import.meta.url));
  const shareDir = join(dest, 'share', 'harzva');
  mkdirSync(shareDir, { recursive: true });
  if (outDir) {
    const docsDir = fileURLToPath(new URL('../docs', import.meta.url));
    for (const file of staticFiles) copyFileSync(join(docsDir, file), join(dest, file));
    copyFileSync(join(docsDir, 'share', 'harzva', 'preview.jpg'), join(shareDir, 'preview.jpg'));
  }
  writeFileSync(join(dest, 'index.html'), reader(null, true, baseUrl));
  writeFileSync(join(shareDir, 'index.html'), reader(null, false, baseUrl));
}

// The single-file tool already contains the charts and stylesheet. Reuse those
// inline sources to avoid shipping two copies. No fetch or eval is needed.
export function viewerKit() {
  return {...markup, 'reader.js':asset('reader.js')};
}
if (process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  let baseUrl, outDir;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--base-url' && args[i+1]) baseUrl = args[++i];
    else if (args[i] === '--out-dir' && args[i+1]) outDir = args[++i];
    else throw new Error('Usage: node bin/reader.mjs [--base-url <https://...>] [--out-dir <dir>]');
  }
  buildSite({ baseUrl, outDir });
}
