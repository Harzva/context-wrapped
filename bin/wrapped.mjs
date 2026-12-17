#!/usr/bin/env node
// The CLI only reads files explicitly selected by its caller.
import { constants, createReadStream, readFileSync } from 'node:fs';
import { lstat, readdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import { reader, viewerKit } from './reader.mjs';
import { movie } from './video.mjs';
import '../docs/themes.js';
import '../docs/chapters.js';
import '../local/download.js';

const usage = [
  '用法  node bin/wrapped.mjs --out <新文件.html> [--year YYYY] <文件或目录> ...',
  '      node bin/wrapped.mjs --year YYYY --stats summary.json --out year.html --video year.mp4 <目录>',
  '      node bin/wrapped.mjs --offline --out <新文件.html>',
  '--stats 写汇总 JSON，--notes 读自己的智能体撰写的解读 JSON，--name 指定公开昵称。',
  '--video 在本机用 Chrome 导出 MP4，可追加 --silent 关闭配乐。--share 写只读 HTML，不上传。',
  '--theme 选择 aurora、dusk、swiss、celadon 或 paper。--short 选择精简版。',
  '--include-projects 在输出中包含脱敏后的工程名（默认隐藏）。--hide-cost 隐藏模型估值金额。',
  '--example 使用已公开的 Harzva 年报，不能和会话目录混用。',
  '--offline 只打包离线工具与作者年报，不读取会话记录。',
  '仅处理指定的本机记录。目录内递归查找 JSONL、NDJSON、conversations.json 及数字分片、month-YYYY-MM.js。',
  '可单独指定其他 JSON 文件。默认导出最近有记录的一年。目标目录须已存在，不覆盖文件。'
].join('\n');

class UserError extends Error {}

function options(args) {
  const config = {inputs:[]};
  const extensions = {out:'html',notes:'json',stats:'json',video:'mp4',share:'html'};
  while (args.length) {
    const arg = args.shift();
    if (arg === '--') { config.inputs.push(...args); break; }
    if (arg === '--help' || arg === '-h') return null;
    if (!arg.startsWith('-')) { config.inputs.push(arg); continue; }
    const key = arg.slice(2);
    if (!arg.startsWith('--') || Object.hasOwn(config,key)) throw new UserError(usage);
    if (['offline','example','silent','short','include-projects','hide-cost'].includes(key)) { config[key]=true; continue; }
    const value = args.shift();
    if (!value || value.startsWith('-')) throw new UserError(usage);
    if (key==='year' && /^20\d\d$/.test(value)) config.year=Number(value);
    else if (key==='theme' && WrappedThemes.find(value)) config.theme=WrappedThemes.find(value).id;
    else if (key==='name' && /^[\p{L}\p{N}_-]{1,18}$/u.test(value) && !unsafe.test(value)) config.name=value;
    else if (Object.hasOwn(extensions,key) && value.toLowerCase().endsWith('.'+extensions[key])) config[key]=value;
    else throw new UserError(usage);
  }
  const {offline,example,year,inputs,silent,video} = config;
  if (offline && (!config.out || Object.keys(config).length!==3 || inputs.length)) throw new UserError(usage);
  if (example && (inputs.length || year || config.name || config.notes)) throw new UserError(usage);
  if ((!example && !offline && !inputs.length) || inputs.includes('') || (silent && !video)) throw new UserError(usage);
  config.outputs = ['out','stats','share','video'].filter(key=>config[key]);
  if (!config.outputs.length || new Set(config.outputs.map(k=>resolve(config[k]))).size!==config.outputs.length) throw new UserError(usage);
  return config;
}

// Treat the agent's optional editorial text as data, never markup or commands.
const unsafe = /[<>\u0000-\u001f]|https?:|[/~\\]|@|\b(?:sk-|gh[pousr]_|github[_]pat_|bearer\s|api[_-]?key|authorization\b)|[A-Za-z0-9+_=-]{25,}|\d{10,}|(?:密钥|密码|令牌)\s*[:：=]/i;
async function readNotes(path) {
  const msg = '解读文件应为 1–5 段纯文字的 JSON 数组。每段最多 240 字，请移除凭据、链接、路径与标记。';
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.size>8192) throw new Error();
    const data = JSON.parse(readFileSync(path,{encoding:'utf8',flag:readFlags}));
    if (!Array.isArray(data) || !data.length || data.length>5 ||
      data.some(v=>typeof v!=='string'||!v.trim()||v.length>240||unsafe.test(v))) throw new Error();
    return data.map(v=>v.trim());
  } catch { throw new UserError(msg); }
}

const ignored = new Set(['node_modules', '.git', '.hg', '.svn', '.cache', '.venv', '__pycache__', 'subagent', 'subagents']);
const logName = /\.(?:jsonl|ndjson)$|^conversations(?:[-_.]?\d+)?\.json$|^month-\d{4}-\d{2}\.js$/i;
const readFlags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

async function collect(inputs, { includeProjects = false } = {}) {
  const parser = globalThis.WrappedParser.create();
  const seen = new Set();
  let count = 0, failed = 0;
  async function visit(path, explicit = false) {
    if (seen.has(path)) return;
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink()) return;
      if (info.isDirectory()) {
        seen.add(path);
        const entries = await readdir(path, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() ? !ignored.has(entry.name.toLowerCase()) :
              entry.isFile() && logName.test(entry.name)) {
            await visit(join(path, entry.name));
          }
        }
        return;
      }
      if (!info.isFile() || !(logName.test(basename(path)) || (explicit && /\.json$/i.test(path)))) return;
      seen.add(path);
      // Preserve source markers such as <session>/agents/main/wire.jsonl.
      parser.startFile(++count + '/' + path.split(sep).slice(-5).join('/'));
      if (/\.json$/i.test(path)) {
        const raw = readFileSync(path, { flag: readFlags, encoding: 'utf8' });
        parser.json(JSON.parse(raw.replace(/^\uFEFF/, '')));
      } else {
        const input = createReadStream(path, { flags: readFlags, encoding: 'utf8' });
        const lines = createInterface({ input, crlfDelay: Infinity });
        for await (const line of lines) parser.line(line);
      }
    } catch (error) {
      if (!(error instanceof SyntaxError) && !error.code) throw error;
      failed++;
    }
  }
  for (const path of inputs) await visit(resolve(path), true);
  const { events, skipped, duplicates } = parser.finish();
  if (failed || skipped || duplicates) {
    console.error('无法读取的文件或目录 ' + failed + '，跳过的异常记录 ' + skipped + '，重复记录 ' + duplicates + '。');
  }
  if (!count) throw new UserError('没有可读取的会话文件。请检查路径、读取权限和文件类型，符号链接会跳过。');
  if (!events.length) throw new UserError('没有找到带时间的用户输入。请检查文件格式和记录范围。');
  return includeProjects
    ? globalThis.WrappedStats.build(events, { includeProjects: true })
    : globalThis.WrappedStats.build(events);
}

// Use only assets local to the distributed web app, never paths from the input.
function asset(path, extension) {
  const shared = path.startsWith('../docs/');
  const name = (shared ? path.slice(8) : path).replace(/^\.\//, '').split(/[?#]/)[0];
  if (!/^[a-zA-Z0-9_.-]+$/.test(name) || !name.endsWith(extension)) throw new Error('Invalid asset');
  return readFileSync(new URL((shared ? '../docs/' : '../local/') + name, import.meta.url), { encoding: 'utf8', flag: readFlags });
}

function standalone(report) {
  const nonce = randomBytes(18).toString('base64');
  const tag = (code, id='') => '<script nonce="' + nonce + '"' + (id ? ' data-display="'+id+'"' : '') + '>' + code.replace(/<\/script/gi, '<\\/script') + '</script>';
  const scripts = [tag('window.WrappedViewerKit='+JSON.stringify(viewerKit()).replaceAll('<','\\u003c')+';')];
  if (report) {
    const data = JSON.stringify([report]).replaceAll('<', '\\u003c');
    scripts.push(tag('window.CW_REPORTS=' + data + ';'));
  }
  const page = asset('index.html', '.html')
    .replace(/script-src\s+[^;"]+/, "script-src 'nonce-" + nonce + "'")
    .replace(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/gi,
      (_, path) => '<style>' + asset(path, '.css') + '</style>')
    .replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (_, path) => {
      scripts.push(tag(asset(path, '.js'), path.startsWith('../docs/') && !path.endsWith('example.js') ? path.slice(8) : ''));
      return '';
    });
  if (scripts.length < 2 || !page.includes("script-src 'nonce-" + nonce + "'") || !page.includes('</body>')) {
    throw new Error('Incomplete template');
  }
  // Deferring head scripts no longer works after inlining. Run after the markup instead.
  return page.replace('</body>', () => scripts.join('\n') + '\n</body>');
}

async function main() {
  const args = options(process.argv.slice(2));
  if (!args) { console.log(usage); return; }
  for (const key of args.outputs) {
    try { await lstat(args[key]); throw new UserError('输出文件已存在。请换一个新文件名。'); }
    catch(e) { if (e.code!=='ENOENT') throw e; }
  }
  let report;
  if (args.example) {
    await import('../docs/example.js');
    report = structuredClone(globalThis.WrappedExample);
  } else if (!args.offline) {
    await import('../local/insights.js');
    await import('../local/usage.js');
    await import('../local/parser.js');
    await import('../local/stats.js');
    const reports = await collect(args.inputs, { includeProjects: Boolean(args['include-projects']) });
    report = args.year ? reports.find(r => r.year === args.year) : reports[0];
    if (!report) throw new UserError('指定年份没有可用数据。可选年份为 ' + reports.map(r => r.year).join('、') + '。');
  }
  const keepProjects = Boolean(args.example || args['include-projects']);
  if (report && args['hide-cost']) {
    report = globalThis.redactForShare(report, { projects: keepProjects, pricing: false, traces: true });
  }
  const stats = args.stats ? JSON.stringify(report,(key,v)=>['notes','signature','byline','sharePrefs'].includes(key)?undefined:v,2)+'\n' : null;
  if (args.theme) report.theme = args.theme;
  if (args.short) report.short = true;
  if (args.name) report.byline = args.name;
  if (args.notes) report.notes = await readNotes(args.notes);
  const html = args.out || args.video ? standalone(report) : null;
  async function save(path, data) {
    try { await writeFile(path, data, {flag:'wx',mode:0o600}); }
    catch (error) {
      if (error.code === 'EEXIST') throw new UserError('输出文件已存在。请换一个新文件名。');
      throw new UserError('写入失败。请检查目标目录是否存在、可写，并有足够空间。');
    }
  }
  if (args.out) await save(args.out,html);
  if (args.offline) {
    console.log('已打包离线工具，包含作者的公开年报。用浏览器打开即可导入本机记录。');
    return;
  }
  if (args.stats) await save(args.stats,stats);
  if (args.share) {
    const shareReport = globalThis.redactForShare(report, {
      projects: keepProjects,
      pricing: !args['hide-cost'],
      traces: true
    });
    await save(args.share,reader(shareReport));
  }
  console.log(report.year+' 年统计完成，共 '+report.days+' 个活跃日，'+report.sessions+' 场会话，'+report.total+' 次输入。');
  if (args.video) {
    console.log('正在用本机浏览器制作竖屏 MP4…');
    let video;
    try { video = await movie(html,!args.silent,!!args.example); }
    catch(e) {
      const reason = e.message === 'browser' ? '找不到本机 Chrome，请用 CHROME_PATH 指向已安装的浏览器。' :
        '本机浏览器没能完成 MP4 编码。请使用支持 H.264 和 AAC 的新版 Chrome，或打开本地 HTML 手动导出。';
      throw new UserError(reason + ' 已写出的其他文件仍保留，可单独用 --video 重试。');
    }
    await save(args.video,video);
    const {scenes,duration} = WrappedChapters.plan(report);
    console.log('已在本机生成 '+(args.silent?'无声':'配乐')+' MP4，'+scenes.length+' 幕，约 '+Math.round(duration)+' 秒。');
  }
  console.log('完成。输出只保存在本机，分享前请检查统计和解读文字。');
}

main().catch(error => {
  console.error(error instanceof UserError ? error.message : '生成失败。请检查文件大小、Node.js 版本及程序目录是否完整。');
  process.exitCode = 1;
});
