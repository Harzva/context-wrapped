import os from 'node:os';

const REDACTED_MARKER = '[REDACTED]';

const SECRET_RULES = [
  // PEM private key blocks
  {
    name: 'pem_private_key',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replace: () => '[REDACTED_PRIVATE_KEY]'
  },
  // JWT tokens (3 base64url segments starting with eyJ)
  {
    name: 'jwt',
    regex: /\beyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
    replace: () => '[REDACTED_JWT]'
  },
  // Known provider API keys & tokens
  {
    name: 'provider_key',
    regex: /\b(?:sk-(?:proj|ant|live|test|svcacct)?-?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9_-]{16,}|A[KS]IA[0-9A-Z]{16}|hf_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{20,}|pypi-[A-Za-z0-9_-]{20,}|ya29\.[0-9A-Za-z_-]{16,}|[rp]k_live_[A-Za-z0-9]{16,})\b/g,
    replace: () => '[REDACTED_KEY]'
  },
  // Bearer authorization headers
  {
    name: 'bearer_token',
    regex: /\b(Bearer)\s+([A-Za-z0-9._~+/=-]{12,})/gi,
    replace: (_m, scheme) => `${scheme} [REDACTED_TOKEN]`
  },
  // URL query secrets
  {
    name: 'url_query_secret',
    regex: /([?&](?:api_key|apikey|token|access_token|refresh_token|auth|secret|password|passwd|key|signature|sig|x-amz-credential|x-amz-signature)=)([^&#\s"'<>]+)/gi,
    replace: (_m, prefix, val) => (val.startsWith('[REDACTED') ? `${prefix}${val}` : `${prefix}${REDACTED_MARKER}`)
  },
  // Explicit key/token/password/secret assignments (env vars, JSON, YAML, headers)
  {
    name: 'kv_secret',
    regex: /((?:["'])?(?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|auth[_-]?token|bearer[_-]?token|client[_-]?secret|secret[_-]?key|private[_-]?key|password|passwd|pwd|token|secret|authorization)(?:["'])?\s*[:=]\s*)(['"]?)([^\s'",;}\]\\]{6,})\2/gi,
    replace: (full, prefix, quote, val) => {
      if (
        !val ||
        val.startsWith('[REDACTED') ||
        /^(?:true|false|null|undefined|none|empty|redacted|example|placeholder|changeme|your[-_])/i.test(val) ||
        /^<[^>]+>$/.test(val) ||
        /^\$\{[^}]+\}$/.test(val) ||
        /^\$[A-Z0-9_]+$/.test(val)
      ) {
        return full;
      }
      return `${prefix}${quote}${REDACTED_MARKER}${quote}`;
    }
  }
];

/**
 * Redacts API keys, Bearer tokens, JWTs, credential assignments, PEM private keys,
 * and URL query secrets from text.
 * @param {unknown} input
 * @returns {{ text: string, hits: number }}
 */
export function redactSecrets(input) {
  if (input == null) return { text: '', hits: 0 };
  let text = typeof input === 'string' ? input : String(input);
  if (!text) return { text: '', hits: 0 };

  let hits = 0;
  for (const rule of SECRET_RULES) {
    rule.regex.lastIndex = 0;
    text = text.replace(rule.regex, (...args) => {
      const match = args[0];
      const replacement = rule.replace(...args);
      if (replacement !== match) hits += 1;
      return replacement;
    });
  }
  return { text, hits };
}

function projectLabel(index) {
  let n = index;
  let suffix = '';
  do {
    suffix = String.fromCharCode(65 + (n % 26)) + suffix;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Project ${suffix}`;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isUnassignedProject(name) {
  return !name || name === '未归属工程' || name === 'Unassigned' || name === 'Unknown';
}

const PUBLIC_TOOL_AND_GENERIC_TERMS = new Set([
  'codex', 'claude', 'claude code', 'kimi', 'kimi code', 'antigravity', 'gemini',
  'workbuddy', 'codebuddy', 'opencode', 'zcode', 'pi', 'hermes', 'grok',
  'bot studio', 'botstudio', 'openbot', 'playwright', 'chrome', 'chromium',
  'safari', 'firefox', 'vscode', 'cursor', 'github', 'gitlab', 'docker',
  'sqlite', 'node', 'nodejs', 'python', 'typescript', 'javascript', 'react',
  'swift', 'ios', 'android', 'macos', 'linux', 'windows', 'xcode', 'ffmpeg',
  'remotion', 'capcut', 'mcp', 'cli', 'api', 'html', 'css', 'json', 'yaml',
  'markdown', 'git', 'test', 'tests', 'build', 'builds', 'app', 'src', 'tmp',
  'source', 'sources', 'default', 'workspace', 'worktree', 'release', 'preview'
]);

/**
 * Deep-clones and sanitizes analytics & profile data when full anonymization is requested.
 * Strips raw user utterances, local filesystem paths, real project names,
 * emails, phones, IPs, UUIDs, account identifiers, and session titles.
 */
export function sanitizeForShare(analytics, profile = null, options = {}) {
  const keepPublicTerms = new Set(
    Array.isArray(options?.keepPublicTerms)
      ? options.keepPublicTerms.map(t => String(t).trim()).filter(Boolean)
      : []
  );

  const audit = {
    secretsRedacted: 0,
    verbatimUtterancesRemoved: 0,
    sampleAndEvidenceIdsCleared: 0,
    pathsStripped: 0,
    projectsAnonymized: 0,
    agentsAnonymized: 0,
    sessionsAnonymized: 0,
    emailsMasked: 0,
    phonesMasked: 0,
    ipsMasked: 0
  };

  const projectMap = new Map();
  let projectSeq = 0;
  function mapProjectName(name) {
    if (isUnassignedProject(name)) return name || '未归属工程';
    const raw = String(name).trim();
    if (!raw) return '未归属工程';
    if (keepPublicTerms.has(raw)) return raw;
    if (!projectMap.has(raw)) {
      projectMap.set(raw, projectLabel(projectSeq++));
      audit.projectsAnonymized += 1;
    }
    return projectMap.get(raw);
  }

  const agentMap = new Map();
  let accountSeq = 0;
  let botSeq = 0;
  function mapAgentLabel(label) {
    if (!label) return label;
    const raw = String(label);
    if (agentMap.has(raw)) return agentMap.get(raw);
    let mapped = raw;
    // Codex (work) -> Codex (account-1)
    const parenMatch = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
    if (parenMatch) {
      const prefix = parenMatch[1].trim();
      const inner = parenMatch[2].trim();
      if (/^account-\d+$/i.test(inner)) {
        mapped = raw;
      } else {
        mapped = `${prefix} (account-${++accountSeq})`;
        audit.agentsAnonymized += 1;
      }
    } else if (/^Bot Studio\s*·\s*(.+)$/i.test(raw)) {
      mapped = `Bot Studio · Bot #${++botSeq}`;
      audit.agentsAnonymized += 1;
    }
    agentMap.set(raw, mapped);
    return mapped;
  }

  const clonedAnalytics = analytics ? structuredClone(analytics) : null;
  const clonedProfile = profile ? structuredClone(profile) : null;

  if (clonedAnalytics?.dimensions?.project) {
    for (const row of clonedAnalytics.dimensions.project) {
      if (row && typeof row.name === 'string') mapProjectName(row.name);
    }
  }
  if (clonedAnalytics?.dimensions?.topSessions) {
    for (const row of clonedAnalytics.dimensions.topSessions) {
      if (row && typeof row.project === 'string') mapProjectName(row.project);
    }
  }
  if (clonedAnalytics?.wrapped) {
    const w = clonedAnalytics.wrapped;
    if (w.tokenStats?.peakSession?.project) mapProjectName(w.tokenStats.peakSession.project);
    if (Array.isArray(w.tokenStats?.topSessions)) {
      for (const row of w.tokenStats.topSessions) {
        if (row && typeof row.project === 'string') mapProjectName(row.project);
      }
    }
    if (w.maxInteractionSession?.project) mapProjectName(w.maxInteractionSession.project);
    if (Array.isArray(w.maxInteractionSession?.topSessions)) {
      for (const row of w.maxInteractionSession.topSessions) {
        if (row && typeof row.project === 'string') mapProjectName(row.project);
      }
    }
  }
  if (Array.isArray(options?.knownProjects)) {
    for (const p of options.knownProjects) {
      if (typeof p === 'string') mapProjectName(p);
    }
  }

  const projectEntries = [...projectMap.entries()]
    .filter(([real]) => real.length >= 3 && !PUBLIC_TOOL_AND_GENERIC_TERMS.has(real.toLowerCase()))
    .sort((a, b) => b[0].length - a[0].length);

  let currentUser = '';
  try { currentUser = os.userInfo().username || ''; } catch {}
  const usernames = new Set(
    [currentUser, ...(Array.isArray(options?.extraUsernames) ? options.extraUsernames : [])]
      .filter(u => typeof u === 'string' && u.length >= 3)
  );

  function scrubText(value, { anonymizeProjects = true } = {}) {
    if (typeof value !== 'string' || !value) return value;
    let out = value;

    const sec = redactSecrets(out);
    if (sec.hits > 0) {
      audit.secretsRedacted += sec.hits;
      out = sec.text;
    }

    // Strip macOS / Linux / Windows user & volume paths
    out = out.replace(/(?:\/Users\/[^\s"'`<>()[\]{},;:]+|\/Volumes\/[^\s"'`<>()[\]{},;:]+|\/home\/[^\s"'`<>()[\]{},;:]+|[A-Za-z]:\\Users\\[^\s"'`<>()[\]{},;:]+)/g, () => {
      audit.pathsStripped += 1;
      return '[PATH]';
    });

    // Strip emails
    out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
      audit.emailsMasked += 1;
      return '[EMAIL]';
    });

    // Strip mobile / international phone numbers
    out = out.replace(/(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)/g, () => {
      audit.phonesMasked += 1;
      return '[PHONE]';
    });
    out = out.replace(/(?<!\w)\+\d{1,3}[-.\s]?\(?\d{1,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}(?!\d)/g, () => {
      audit.phonesMasked += 1;
      return '[PHONE]';
    });

    // Strip IPv4 addresses (avoid matching version strings like v1.2.3.4)
    out = out.replace(/(?<![vV\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?!\.\d)/g, () => {
      audit.ipsMasked += 1;
      return '[IP]';
    });

    // Strip IPv6 addresses
    out = out.replace(/\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\b/g, () => {
      audit.ipsMasked += 1;
      return '[IP]';
    });

    // Strip UUIDs / native session IDs
    out = out.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, () => {
      audit.sessionsAnonymized += 1;
      return '[SESSION_ID]';
    });

    if (anonymizeProjects) {
      for (const [real, alias] of projectEntries) {
        const re = new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(real)}(?![A-Za-z0-9_])`, 'g');
        out = out.replace(re, alias);
      }
    }

    // Replace explicit account markers like Codex (work) inside text
    for (const [realAgent, aliasAgent] of agentMap.entries()) {
      if (realAgent !== aliasAgent && out.includes(realAgent)) {
        out = out.split(realAgent).join(aliasAgent);
      }
    }

    for (const uname of usernames) {
      const re = new RegExp(`\\b${escapeRegExp(uname)}\\b`, 'g');
      out = out.replace(re, '[USER]');
    }

    return out;
  }

  function clearIdList(obj, key) {
    if (Array.isArray(obj?.[key]) && obj[key].length > 0) {
      audit.sampleAndEvidenceIdsCleared += obj[key].length;
      obj[key] = [];
    } else if (Array.isArray(obj?.[key])) {
      obj[key] = [];
    }
  }

  function sanitizeProfileItems(items) {
    if (!Array.isArray(items)) return [];
    const kept = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id === 'string' && (/^prof_(?:rule|wf)_/.test(item.id))) {
        clearIdList(item, 'evidenceIds');
        clearIdList(item, 'sampleIds');
        audit.verbatimUtterancesRemoved += 1;
        continue;
      }
      clearIdList(item, 'evidenceIds');
      clearIdList(item, 'sampleIds');
      if (typeof item.title === 'string') item.title = scrubText(item.title);
      if (typeof item.statement === 'string') item.statement = scrubText(item.statement);
      if (Array.isArray(item.tags)) {
        item.tags = item.tags.map(t => (typeof t === 'string' ? scrubText(t) : t));
      }
      kept.push(item);
    }
    return kept;
  }

  if (clonedAnalytics) {
    for (const rawKey of ['records', 'delegated', 'samples', 'evidenceIndex', 'rawInputs']) {
      if (rawKey in clonedAnalytics) {
        const val = clonedAnalytics[rawKey];
        if (Array.isArray(val)) audit.verbatimUtterancesRemoved += val.length;
        else if (val && typeof val === 'object') audit.verbatimUtterancesRemoved += Object.keys(val).length;
        delete clonedAnalytics[rawKey];
      }
    }

    if (clonedAnalytics.dimensions) {
      if (Array.isArray(clonedAnalytics.dimensions.software)) {
        for (const row of clonedAnalytics.dimensions.software) clearIdList(row, 'sampleIds');
      }
      if (Array.isArray(clonedAnalytics.dimensions.agent)) {
        for (const row of clonedAnalytics.dimensions.agent) {
          clearIdList(row, 'sampleIds');
          if (typeof row.name === 'string') row.name = mapAgentLabel(row.name);
        }
      }
      if (Array.isArray(clonedAnalytics.dimensions.project)) {
        for (const row of clonedAnalytics.dimensions.project) {
          clearIdList(row, 'sampleIds');
          if (typeof row.name === 'string') row.name = mapProjectName(row.name);
        }
      }
      if (Array.isArray(clonedAnalytics.dimensions.topSessions)) {
        clonedAnalytics.dimensions.topSessions.forEach((row, idx) => {
          clearIdList(row, 'sampleIds');
          row.sessionId = `session-${idx + 1}`;
          row.title = `Session #${idx + 1}`;
          if (typeof row.agent === 'string') row.agent = mapAgentLabel(row.agent);
          if (typeof row.project === 'string') row.project = mapProjectName(row.project);
          audit.sessionsAnonymized += 1;
        });
      }
    }

    if (clonedAnalytics.frequencies) {
      if (Array.isArray(clonedAnalytics.frequencies.topTerms)) {
        clonedAnalytics.frequencies.topTerms = clonedAnalytics.frequencies.topTerms
          .map(row => {
            clearIdList(row, 'sampleIds');
            const scrubbed = scrubText(String(row.term || ''));
            return { ...row, term: scrubbed };
          })
          .filter(row => row.term && row.term !== '[PATH]' && row.term !== '[EMAIL]' && row.term !== '[PHONE]');
      }
      if (Array.isArray(clonedAnalytics.frequencies.topPhrases)) {
        clonedAnalytics.frequencies.topPhrases = clonedAnalytics.frequencies.topPhrases
          .map(row => {
            clearIdList(row, 'sampleIds');
            const scrubbed = scrubText(String(row.phrase || ''));
            return { ...row, phrase: scrubbed };
          })
          .filter(row => row.phrase && row.phrase !== '[PATH]');
      }
      if (Array.isArray(clonedAnalytics.frequencies.intents)) {
        for (const row of clonedAnalytics.frequencies.intents) clearIdList(row, 'sampleIds');
      }
      if (Array.isArray(clonedAnalytics.frequencies.corrections)) {
        for (const row of clonedAnalytics.frequencies.corrections) {
          clearIdList(row, 'sampleIds');
          if (Array.isArray(row.examples)) {
            audit.verbatimUtterancesRemoved += row.examples.length;
            row.examples = [];
          }
        }
      }
      if (Array.isArray(clonedAnalytics.frequencies.repeatedPrompts)) {
        clonedAnalytics.frequencies.repeatedPrompts.forEach((row, idx) => {
          clearIdList(row, 'sampleIds');
          audit.verbatimUtterancesRemoved += 1;
          row.normalized = `redacted-prompt-${idx + 1}`;
          row.display = `[已脱敏高频指令 #${idx + 1}]`;
        });
      }
    }

    if (Array.isArray(clonedAnalytics.rulePreferences)) {
      clonedAnalytics.rulePreferences = sanitizeProfileItems(clonedAnalytics.rulePreferences);
    }

    if (clonedAnalytics.evidencePack) {
      audit.verbatimUtterancesRemoved +=
        (clonedAnalytics.evidencePack.samples?.length || 0) +
        (clonedAnalytics.evidencePack.corrections?.length || 0);
      clonedAnalytics.evidencePack = null;
    }

    clonedAnalytics.shareSanitized = true;
    clonedAnalytics.privacyAudit = { ...audit };
  }

  if (clonedProfile) {
    if (typeof clonedProfile.summary === 'string') {
      clonedProfile.summary = scrubText(clonedProfile.summary);
    }
    if (Array.isArray(clonedProfile.items)) {
      clonedProfile.items = sanitizeProfileItems(clonedProfile.items);
    }
    clonedProfile.shareSanitized = true;
  }

  return {
    analytics: clonedAnalytics,
    profile: clonedProfile,
    privacyAudit: audit
  };
}
