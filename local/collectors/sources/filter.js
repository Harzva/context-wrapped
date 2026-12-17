import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CANONICAL_RUNTIMES = Object.freeze([
  'codex',
  'claude',
  'kimi',
  'gemini',
  'workbuddy',
  'codebuddy',
  'pi',
  'grok',
  'agy',
  'opencode',
  'zcode',
  'hermes',
  'botstudio'
]);

export const CANONICAL_SOURCE_IDS = Object.freeze([
  'codex-default',
  'claude',
  'kimi',
  'gemini',
  'workbuddy',
  'codebuddy',
  'pi',
  'grok',
  'agy-ide',
  'agy-cli',
  'opencode',
  'zcode',
  'hermes',
  'bot-studio'
]);

const RUNTIME_SET = new Set(CANONICAL_RUNTIMES);
const SOURCE_ID_SET = new Set(CANONICAL_SOURCE_IDS);

const SOURCE_ALIASES = new Map([
  ['claude-code', 'claude'],
  ['kimi-code', 'kimi'],
  ['gemini-cli', 'gemini'],
  ['antigravity', 'agy'],
  ['antigravity-ide', 'agy-ide'],
  ['antigravity-cli', 'agy-cli'],
  ['openbot', 'botstudio']
]);

function normalizeToken(raw) {
  const lowered = String(raw || '').trim().toLowerCase();
  return SOURCE_ALIASES.get(lowered) || lowered;
}

/**
 * Parses and validates `--sources <csv>` or programmatic `options.sources` / `options.runtimes`.
 * Returns a deduplicated array of normalized tokens, or `null` when unfiltered.
 */
export function parseSourceFilter(raw) {
  if (raw == null) return null;
  const parts = Array.isArray(raw)
    ? raw.map(v => String(v ?? ''))
    : typeof raw === 'string'
      ? raw.split(',')
      : null;
  if (!parts || parts.length === 0) {
    const err = new Error('来源过滤列表不能为空。');
    err.code = 'INVALID_SOURCE_FILTER';
    throw err;
  }

  const out = [];
  const seen = new Set();
  const invalid = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) {
      invalid.push('(empty)');
      continue;
    }
    const norm = normalizeToken(trimmed);
    const valid =
      RUNTIME_SET.has(norm) ||
      SOURCE_ID_SET.has(norm) ||
      /^codex-[a-z0-9._-]+$/i.test(norm);
    if (!valid) {
      invalid.push(trimmed);
      continue;
    }
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }

  if (invalid.length > 0 || out.length === 0) {
    const err = new Error(
      `未识别的来源过滤项：${invalid.join(', ')}。可选值：${CANONICAL_RUNTIMES.join(', ')}（或具体来源 ID 如 codex-default、agy-ide、agy-cli、bot-studio）。`
    );
    err.code = 'INVALID_SOURCE_FILTER';
    throw err;
  }

  return out;
}

/**
 * Extracts an active normalized filter set from `options.sources` or `options.runtimes`.
 */
export function resolveFilterSet(options = {}) {
  const combined = [];
  if (options.sources != null) {
    const parsed = parseSourceFilter(options.sources);
    if (parsed) combined.push(...parsed);
  }
  if (Array.isArray(options.runtimes) && options.runtimes.length > 0) {
    for (const rt of options.runtimes) {
      const norm = normalizeToken(rt);
      if (norm) combined.push(norm);
    }
  }
  return combined.length > 0 ? new Set(combined) : null;
}

export function matchesSourceSpec(spec, filterSet) {
  if (!filterSet || filterSet.size === 0) return true;
  if (!spec) return false;
  const id = typeof spec.id === 'string' ? spec.id.toLowerCase() : '';
  const runtime = typeof spec.runtime === 'string' ? spec.runtime.toLowerCase() : '';
  return filterSet.has(id) || filterSet.has(runtime);
}

/**
 * Follows symlinks safely while returning false on broken symlinks or symlink loops (ELOOP).
 */
export function safePathExists(targetPath) {
  if (!targetPath) return false;
  try {
    fs.statSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

export function safeIsDirectory(targetPath) {
  if (!targetPath) return false;
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

export function isSymlinkPath(targetPath) {
  if (!targetPath) return false;
  try {
    return fs.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export function safeRealpath(targetPath) {
  if (!targetPath) return targetPath;
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

/**
 * Converts a local discovery path into a sanitized `~/` relative path
 * without revealing usernames, volume mount names, or temp directory prefixes.
 */
export function sanitizeSourcePath(rawPath, homeDir = os.homedir()) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return '';
  const normRaw = path.resolve(rawPath).replaceAll('\\', '/');
  const candidates = [];
  if (homeDir) {
    candidates.push(path.resolve(homeDir).replaceAll('\\', '/').replace(/\/+$/, ''));
    try {
      const realHome = fs.realpathSync(homeDir).replaceAll('\\', '/').replace(/\/+$/, '');
      if (!candidates.includes(realHome)) candidates.push(realHome);
    } catch {}
  }

  for (const h of candidates) {
    if (!h) continue;
    if (normRaw === h) return '~';
    if (normRaw.startsWith(h + '/')) {
      return '~/' + normRaw.slice(h.length + 1);
    }
  }

  return normRaw
    .replace(/^(?:[A-Za-z]:)?\/(?:Users|home)\/[^/]+/i, '~')
    .replace(/^\/Volumes\/[^/]+/i, '<volume>');
}
