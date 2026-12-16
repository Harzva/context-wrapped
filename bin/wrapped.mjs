#!/usr/bin/env node
// The CLI only reads files explicitly selected by its caller.
import { constants, createReadStream, readFileSync } from 'node:fs';
import { lstat, readdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';

const usage = [
  '用法  node bin/wrapped.mjs --out <新文件.html> [--year YYYY] <文件或目录> ...',
  '      node bin/wrapped.mjs --offline --out <新文件.html>',
  '--offline 只打包离线工具与合成示例，不读取会话记录。',
  '仅处理指定的本机记录。目录内递归查找 JSONL、NDJSON、conversations.json 及数字分片、month-YYYY-MM.js。',
  '可单独指定其他 JSON 文件。默认导出最近有记录的一年。目标目录须已存在，不覆盖文件。'
].join('\n');

class UserError extends Error {}

function options(args) {
  const inputs = [];
  let out, year, offline = false;
  while (args.length) {
    const arg = args.shift();
    if (arg === '--') { inputs.push(...args); break; }
    if (arg === '--help' || arg === '-h') return null;
    if (arg === '--offline' && !offline) offline = true;
    else if (arg === '--out' && !out) {
      out = args.shift();
      if (!out || out.startsWith('-') || !/\.html$/i.test(out)) throw new UserError(usage);
    } else if (arg === '--year' && !year) {
      const value = args.shift();
      if (!/^20\d{2}$/.test(value)) throw new UserError('请使用四位年份，例如 --year 2026。');
      year = Number(value);
    } else if (arg.startsWith('-')) throw new UserError(usage);
    else inputs.push(arg);
  }
  if (offline && (inputs.length || year)) throw new UserError('--offline 不接受输入文件、目录或年份。');
  if ((!offline && !inputs.length) || inputs.includes('') || !out) throw new UserError(usage);
  return { out, year, inputs, offline };
}

const ignored = new Set(['node_modules', '.git', '.hg', '.svn', '.cache', '.venv', '__pycache__', 'subagent', 'subagents']);
const logName = /\.(?:jsonl|ndjson)$|^conversations(?:[-_.]?\d+)?\.json$|^month-\d{4}-\d{2}\.js$/i;
const readFlags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

async function collect(inputs) {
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
  return globalThis.WrappedStats.build(events);
}

// Use only assets local to the distributed web app, never paths from the input.
function asset(path, extension) {
  const name = path.replace(/^\.\//, '').split(/[?#]/)[0];
  if (!/^[a-zA-Z0-9_.-]+$/.test(name) || !name.endsWith(extension)) throw new Error('Invalid asset');
  return readFileSync(new URL('../docs/' + name, import.meta.url), { encoding: 'utf8', flag: readFlags });
}

function standalone(report) {
  const nonce = randomBytes(18).toString('base64');
  const tag = code => '<script nonce="' + nonce + '">' + code.replace(/<\/script/gi, '<\\/script') + '</script>';
  const scripts = [];
  if (report) {
    const data = JSON.stringify([report]).replaceAll('<', '\\u003c');
    scripts.push(tag('window.CW_REPORTS=' + data + ';'));
  }
  const page = asset('index.html', '.html')
    .replace(/script-src\s+[^;"]+/, "script-src 'nonce-" + nonce + "'")
    .replace(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/gi,
      (_, path) => '<style>' + asset(path, '.css') + '</style>')
    .replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (_, path) => {
      scripts.push(tag(asset(path, '.js')));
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
  let report;
  if (!args.offline) {
    await import('../docs/parser.js');
    await import('../docs/stats.js');
    const reports = await collect(args.inputs);
    report = args.year ? reports.find(r => r.year === args.year) : reports[0];
    if (!report) throw new UserError('指定年份没有可用数据。可选年份为 ' + reports.map(r => r.year).join('、') + '。');
  }
  const html = standalone(report);
  try {
    await writeFile(args.out, html, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new UserError('输出文件已存在。请换一个新文件名。');
    throw new UserError('写入失败。请检查目标目录是否存在、可写，并有足够空间。');
  }
  if (args.offline) {
    console.log('已打包离线工具，仅含合成示例。用浏览器打开即可导入本机记录。');
    return;
  }
  console.log('已生成 ' + report.year + ' 年离线报告，共 ' + report.days + ' 个活跃日，' + report.sessions + ' 场会话，' + report.total + ' 次输入。');
  console.log('报告含每日活动等统计，分享前请检查。');
}

main().catch(error => {
  console.error(error instanceof UserError ? error.message : '生成失败。请检查文件大小、Node.js 版本及程序目录是否完整。');
  process.exitCode = 1;
});
