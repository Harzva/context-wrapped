import test from 'node:test';
import assert from 'node:assert/strict';
import '../docs/pricing.js';

const P = globalThis.WrappedPricing;
const close = (actual, expected, eps = 1e-9, msg) => {
  assert.ok(Number.isFinite(actual), `expected finite number, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= eps, msg || `expected ${actual} ≈ ${expected} (±${eps})`);
};

test('WrappedPricing exports frozen LiteLLM metadata and valid catalog rates', () => {
  assert.ok(P && Object.isFrozen(P));
  assert.equal(P.source, 'LiteLLM');
  assert.equal(P.FX_CNY, 7.25);
  assert.match(P.updated, /^20\d\d-\d\d/);

  const ratio = P.blendRatio;
  assert.ok(ratio && Object.isFrozen(ratio));
  close(ratio.input + ratio.output + ratio.cacheRead + ratio.cacheWrite, 1.0, 1e-9, 'blendRatio must sum to 1');
  for (const v of Object.values(ratio)) assert.ok(v >= 0 && v <= 1);

  const validFamilies = new Set(['GPT', 'Claude', 'Gemini', 'Kimi', 'DeepSeek', 'Qwen', 'GLM', 'Grok', 'Llama', 'Hunyuan', 'Other']);
  const keys = Object.keys(P.catalog);
  assert.ok(keys.length >= 40, 'catalog should cover mainstream LLM families');
  for (const [key, entry] of Object.entries(P.catalog)) {
    assert.equal(entry.key, key);
    assert.ok(validFamilies.has(entry.family), `invalid family ${entry.family} for ${key}`);
    assert.ok(typeof entry.label === 'string' && entry.label.length > 0);
    for (const rate of [entry.inputPerM, entry.outputPerM, entry.cacheReadPerM, entry.cacheWritePerM]) {
      assert.ok(typeof rate === 'number' && Number.isFinite(rate) && rate >= 0, `invalid rate for ${key}`);
    }
    assert.equal(typeof entry.free, 'boolean');
  }
});

test('cleanModel normalizes provider prefixes and strictly rejects paths, URLs, injections and secrets', () => {
  // Valid normalization
  assert.equal(P.cleanModel('  GPT-5.4  '), 'gpt-5.4');
  assert.equal(P.cleanModel('openai/gpt-5.3-codex'), 'gpt-5.3-codex');
  assert.equal(P.cleanModel('openrouter/anthropic/claude-sonnet-4-5'), 'claude-sonnet-4-5');
  assert.equal(P.cleanModel('bedrock/anthropic.claude-3-5-sonnet-20241022-v2:0'), 'claude-3-5-sonnet-20241022-v2:0');
  assert.equal(P.cleanModel('google/gemini-2.5-pro'), 'gemini-2.5-pro');
  assert.equal(P.cleanModel('moonshotai/kimi-k2.5'), 'kimi-k2.5');
  assert.equal(P.cleanModel('zai/glm-4.7'), 'glm-4.7');
  assert.equal(P.cleanModel('x-ai/grok-4'), 'grok-4');
  assert.equal(P.cleanModel('tencent/hy4-flash-free'), 'hy4-flash-free');
  assert.equal(P.cleanModel('magpie/codex/gpt-6.1-sol'), 'gpt-6.1-sol');
  assert.equal(P.cleanModel('google/models/gemini-4-neon'), 'gemini-4-neon');
  assert.equal(P.cleanModel('kimi-code/k3.1-pro'), 'k3.1-pro');
  assert.equal(P.cleanModel('qwen-vip/deepseek-v4.1-flash-1017'), 'deepseek-v4.1-flash-1017');
  assert.equal(P.cleanModel('stealth/space-bunny-alpha'), 'space-bunny-alpha');

  // Strict rejection of private paths, URLs, HTML/script injections, secrets, UUIDs, overlong strings
  const bad = [
    null, undefined, 123, {}, '', '   ',
    '/Users/alice/secret-model',
    '/Volumes/ExternalDrive/private/model',
    '~/local-model',
    '../etc/passwd',
    'openai/../secret',
    'private-corp/internal-gpt',
    'a/b/c/gpt-5',
    'https://evil.example/gpt-5',
    'http://127.0.0.1:8080/model',
    'gpt-5<script>alert(1)</script>',
    'gpt-5" onclick="evil()',
    "claude-sonnet' OR 1=1",
    'gpt-5 with spaces',
    'gpt-5\nnewline',
    'gpt-5?key=secret',
    'gpt-5#fragment',
    'user@host/gpt-5',
    'sk-1234567890abcdef1234',
    'openai/sk-proj1234567890abcdef',
    'ghp_1234567890abcdef1234',
    '550e8400-e29b-41d4-a716-446655440000',
    'model-1234567890',
    'deadbeef'.repeat(4),
    'a'.repeat(40),
    'gpt-' + '5-'.repeat(40)
  ];
  for (const input of bad) {
    assert.equal(P.cleanModel(input), null, `should reject ${JSON.stringify(input)}`);
  }
});

test('family and isKnown classify all supported model families and reject unknown private labels', () => {
  const cases = [
    ['gpt-5.4', 'GPT'],
    ['openai/o4-mini', 'GPT'],
    ['o3-pro', 'GPT'],
    ['codex-mini', 'GPT'],
    ['chatgpt-4o-latest', 'GPT'],
    ['claude-opus-4-6', 'Claude'],
    ['anthropic/claude-sonnet-4-5', 'Claude'],
    ['gemini-2.5-pro', 'Gemini'],
    ['google/gemini-3-flash', 'Gemini'],
    ['kimi-k2.5', 'Kimi'],
    ['moonshot-v1-128k', 'Kimi'],
    ['deepseek-chat', 'DeepSeek'],
    ['deepseek-r1', 'DeepSeek'],
    ['qwen3-coder-plus', 'Qwen'],
    ['qwq-32b', 'Qwen'],
    ['glm-5', 'GLM'],
    ['glm-4-flash', 'GLM'],
    ['grok-4', 'Grok'],
    ['grok-code-fast-1', 'Grok'],
    ['llama-4-maverick', 'Llama'],
    ['hy4-flash-free', 'Hunyuan'],
    ['hunyuan-turbos', 'Hunyuan']
  ];
  for (const [model, expected] of cases) {
    assert.equal(P.family(model), expected, `family(${model})`);
    assert.equal(P.isKnown(model), true, `isKnown(${model})`);
  }

  assert.equal(P.family('minimax-m2.5'), 'Other');
  assert.equal(P.isKnown('minimax-m2.5'), true);
  assert.equal(P.family('unknown-private-name'), 'Other');
  assert.equal(P.isKnown('unknown-private-name'), false);
  assert.equal(P.family('/Users/alice/model'), 'Other');
  assert.equal(P.isKnown('/Users/alice/model'), false);
});

test('lookup resolves exact, normalized/alias, prefix, family fallback, free-tier, and unpriced models', () => {
  // Exact matches across major families (including 2026 GPT-6/Claude 5.5/Gemini 4/DeepSeek V4/Kimi K3/GLM 5.4/Grok 4.7/Hunyuan)
  for (const [id, fam, free] of [
    ['gpt-6.3-astra', 'GPT', false],
    ['gpt-6.1-sol', 'GPT', false],
    ['gpt-5.4', 'GPT', false],
    ['gpt-5.3-codex', 'GPT', false],
    ['claude-opus-5-5', 'Claude', false],
    ['claude-opus-4-6', 'Claude', false],
    ['claude-sonnet-4-5', 'Claude', false],
    ['gemini-4-neon', 'Gemini', false],
    ['gemini-2.5-pro', 'Gemini', false],
    ['kimi-k3.1-pro', 'Kimi', false],
    ['kimi-k2.5', 'Kimi', false],
    ['deepseek-v4-pro', 'DeepSeek', false],
    ['deepseek-chat', 'DeepSeek', false],
    ['qwen4-max', 'Qwen', false],
    ['qwen3-coder-plus', 'Qwen', false],
    ['glm-5.4', 'GLM', false],
    ['glm-4.7', 'GLM', false],
    ['glm-4-flash', 'GLM', true],
    ['grok-4.7', 'Grok', false],
    ['grok-4', 'Grok', false],
    ['hy4-flash-free', 'Hunyuan', true],
    ['hy4-free', 'Hunyuan', true],
    ['hunyuan-lite', 'Hunyuan', true]
  ]) {
    const r = P.lookup(id);
    assert.equal(r.matched, true, id);
    assert.equal(r.basis, 'exact', id);
    assert.equal(r.key, id, id);
    assert.equal(r.family, fam, id);
    assert.equal(r.free, free, id);
  }

  // Normalized & alias matches (dated snapshots, previews, Bedrock IDs, dot/hyphen aliases, effort suffixes)
  const normalizedCases = [
    ['openai/gpt-5-2025-08-07', 'gpt-5'],
    ['claude-sonnet-4-5-20250929', 'claude-sonnet-4-5'],
    ['claude-4.6-opus', 'claude-opus-4-6'],
    ['claude-opus-4.5', 'claude-opus-4-5'],
    ['claude-opus-5.5', 'claude-opus-5-5'],
    ['gemini-2.5-pro-preview-05-06', 'gemini-2.5-pro'],
    ['bedrock/anthropic.claude-3-5-sonnet-20241022-v2:0', 'claude-3-5-sonnet'],
    ['kimi-code/k3.1-pro', 'kimi-k3.1-pro'],
    ['kimi-k2-5', 'kimi-k2.5'],
    ['qwen-vip/deepseek-v4.1-flash-1017', 'deepseek-v4.1-flash'],
    ['glm-4-7', 'glm-4.7'],
    ['gpt-5.2-high', 'gpt-5.2'],
    ['deepseek-r1-thinking', 'deepseek-r1']
  ];
  for (const [raw, expectedKey] of normalizedCases) {
    const r = P.lookup(raw);
    assert.equal(r.matched, true, raw);
    assert.equal(r.basis, 'normalized', raw);
    assert.equal(r.key, expectedKey, raw);
  }

  // Explicit free suffix marks free: true while retaining API-equivalent list rates
  const freePaid = P.lookup('openrouter/deepseek/deepseek-r1:free');
  assert.equal(freePaid.matched, true);
  assert.equal(freePaid.key, 'deepseek-r1');
  assert.equal(freePaid.free, true);
  assert.ok(freePaid.inputPerM > 0 && freePaid.outputPerM > 0);

  // Boundary-aware prefix match
  const prefixed = P.lookup('gpt-5.2-codex-experimental');
  assert.equal(prefixed.matched, true);
  assert.equal(prefixed.basis, 'prefix');
  assert.equal(prefixed.key, 'gpt-5.2-codex');

  // Non-boundary token must NOT prefix-match gpt-5; should fall back to family
  const nonBoundary = P.lookup('gpt-50-custom');
  assert.equal(nonBoundary.matched, true);
  assert.equal(nonBoundary.basis, 'family');
  assert.equal(nonBoundary.family, 'GPT');

  // Family fallback for future unseen versions
  for (const [raw, fam] of [
    ['claude-future-9', 'Claude'],
    ['gemini-9-ultra', 'Gemini'],
    ['kimi-k9', 'Kimi'],
    ['deepseek-v9', 'DeepSeek'],
    ['qwen9-mega', 'Qwen'],
    ['glm-9', 'GLM'],
    ['grok-9', 'Grok']
  ]) {
    const r = P.lookup(raw);
    assert.equal(r.matched, true, raw);
    assert.equal(r.basis, 'family', raw);
    assert.equal(r.family, fam, raw);
  }

  // Unknown / unpriced / rejected
  for (const raw of ['unknown-private-name', '/Users/alice/secret', '', null]) {
    const r = P.lookup(raw);
    assert.equal(r.matched, false);
    assert.equal(r.basis, 'unpriced');
    assert.equal(r.key, null);
    assert.equal(r.inputPerM, 0);
    assert.equal(r.outputPerM, 0);
  }
});

test('estimate computes exact split cost vs blended total-token estimation accurately', () => {
  // 1. Exact split math
  const model = 'claude-sonnet-4-5';
  const rate = P.lookup(model);
  const inputTokens = 2_000_000;
  const outputTokens = 500_000;
  const cacheReadTokens = 10_000_000;
  const cacheWriteTokens = 1_000_000;
  const exact = P.estimate({ model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });

  assert.equal(exact.matched, true);
  assert.equal(exact.basis, 'exact');
  assert.equal(exact.blendRatio, null);
  assert.equal(exact.tokens, inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens);

  const expIn = (inputTokens * rate.inputPerM) / 1e6;
  const expOut = (outputTokens * rate.outputPerM) / 1e6;
  const expCR = (cacheReadTokens * rate.cacheReadPerM) / 1e6;
  const expCW = (cacheWriteTokens * rate.cacheWritePerM) / 1e6;
  const expUsd = expIn + expOut + expCR + expCW;

  close(exact.inputUsd, expIn);
  close(exact.outputUsd, expOut);
  close(exact.cacheReadUsd, expCR);
  close(exact.cacheWriteUsd, expCW);
  close(exact.usd, expUsd);
  close(exact.actualUsd, expUsd);
  close(exact.listUsd, expUsd);
  close(exact.cny, expUsd * P.FX_CNY);
  close(exact.actualCny, expUsd * P.FX_CNY);
  close(exact.listCny, expUsd * P.FX_CNY);

  // 2. Blended estimation when only total tokens are provided
  const total = 10_000_000;
  const est = P.estimate({ model: 'gpt-5.4', tokens: total });
  const gptRate = P.lookup('gpt-5.4');
  const b = P.blendRatio;
  const expBlendUsd =
    ((total * b.input) * gptRate.inputPerM +
      (total * b.output) * gptRate.outputPerM +
      (total * b.cacheRead) * gptRate.cacheReadPerM +
      (total * b.cacheWrite) * gptRate.cacheWritePerM) / 1e6;

  assert.equal(est.matched, true);
  assert.equal(est.basis, 'estimated');
  assert.deepEqual(est.blendRatio, P.blendRatio);
  assert.equal(est.tokens, total);
  close(est.usd, expBlendUsd);
  close(est.cny, expBlendUsd * P.FX_CNY);

  // 3. Free-tier behavior: purely free ($0 list) vs promotional free with paid counterpart (listUsd > 0, actualUsd = 0)
  const pureFree = P.estimate({ model: 'glm-4-flash', tokens: 50_000_000 });
  assert.equal(pureFree.matched, true);
  assert.equal(pureFree.free, true);
  assert.equal(pureFree.usd, 0);
  assert.equal(pureFree.actualUsd, 0);
  assert.equal(pureFree.listUsd, 0);
  assert.equal(pureFree.cny, 0);

  for (const sb of ['space-bunny', 'stealth/space-bunny-alpha']) {
    const estSb = P.estimate({ model: sb, tokens: 144_099_888 });
    assert.equal(estSb.matched, true, sb);
    assert.equal(estSb.free, true, sb);
    assert.equal(estSb.usd, 0, sb);
    assert.equal(estSb.actualUsd, 0, sb);
    assert.equal(estSb.listUsd, 0, sb);
    assert.equal(estSb.cny, 0, sb);
  }

  const promoFree = P.estimate({ model: 'hy4-flash-free', tokens: 50_000_000 });
  assert.equal(promoFree.matched, true);
  assert.equal(promoFree.free, true);
  assert.equal(promoFree.usd, 0);
  assert.equal(promoFree.actualUsd, 0);
  assert.equal(promoFree.cny, 0);
  assert.ok(promoFree.listUsd > 0, 'hy4-flash-free should expose paid LiteLLM counterpart listUsd');
  close(promoFree.listCny, promoFree.listUsd * P.FX_CNY);

  const freeAlias = P.estimate({ model: 'gpt-5:free', tokens: 10_000_000 });
  assert.equal(freeAlias.matched, true);
  assert.equal(freeAlias.free, true);
  assert.equal(freeAlias.usd, 0);
  assert.equal(freeAlias.actualUsd, 0);
  assert.equal(freeAlias.actualCny, 0);
  assert.ok(freeAlias.listUsd > 0, 'API-equivalent listUsd should remain positive for :free tier of paid model');
  close(freeAlias.listCny, freeAlias.listUsd * P.FX_CNY);
});

test('estimate handles 0 tokens, 65B+ scale, negative/NaN/Infinity defense, and unknown/unsafe models', () => {
  // 0 tokens
  const zero = P.estimate({ model: 'gpt-5.4', tokens: 0 });
  assert.equal(zero.tokens, 0);
  assert.equal(zero.usd, 0);
  assert.equal(zero.cny, 0);
  assert.equal(zero.basis, 'exact');

  // Huge 65B+ token archive scale (no overflow / precision loss to NaN)
  const huge = P.estimate({ model: 'gpt-5.3-codex', tokens: 65_477_627_667 });
  assert.equal(huge.tokens, 65_477_627_667);
  assert.ok(Number.isFinite(huge.usd) && huge.usd > 10_000);
  assert.ok(Number.isFinite(huge.cny) && huge.cny > 70_000);
  close(huge.cny, huge.usd * P.FX_CNY, 1e-4);

  // Negative / NaN / Infinity / malformed defense
  const hostile = P.estimate({
    model: 'gpt-5.4',
    tokens: -1e9,
    inputTokens: NaN,
    outputTokens: Infinity,
    cacheReadTokens: -500,
    cacheWriteTokens: '999999'
  });
  assert.equal(hostile.tokens, 0);
  assert.equal(hostile.usd, 0);
  assert.equal(hostile.cny, 0);

  const emptyCall = P.estimate(null);
  assert.equal(emptyCall.matched, false);
  assert.equal(emptyCall.usd, 0);
  assert.equal(emptyCall.model, null);

  // Unknown model & injection/private-path model name
  const unknown = P.estimate({ model: 'unknown-private-name', tokens: 1_000_000 });
  assert.equal(unknown.matched, false);
  assert.equal(unknown.basis, 'unpriced');
  assert.equal(unknown.usd, 0);

  const leakedPath = P.estimate({ model: '/Users/alice/secrets/model', tokens: 1_000_000 });
  assert.equal(leakedPath.model, null);
  assert.equal(leakedPath.matched, false);
  assert.equal(leakedPath.usd, 0);
});

test('USD, CNY, token, and unit-price formatters handle boundaries cleanly', () => {
  // formatUsd
  assert.equal(P.formatUsd(0), '$0');
  assert.equal(P.formatUsd(-5), '$0');
  assert.equal(P.formatUsd(NaN), '$0');
  assert.equal(P.formatUsd(Infinity), '$0');
  assert.equal(P.formatUsd(0.004), '<$0.01');
  assert.equal(P.formatUsd(12.345), '$12.35');
  assert.equal(P.formatUsd(999.99), '$999.99');
  assert.equal(P.formatUsd(12345.6), '$12,346');

  // formatCny
  assert.equal(P.formatCny(0), '¥0');
  assert.equal(P.formatCny(-10), '¥0');
  assert.equal(P.formatCny(NaN), '¥0');
  assert.equal(P.formatCny(0.05), '<¥0.1');
  assert.equal(P.formatCny(42.5), '¥42.50');
  assert.equal(P.formatCny(1234.4), '¥1,234');
  assert.equal(P.formatCny(250_000), '¥25.00 万');

  // formatTokens
  assert.equal(P.formatTokens(0), '0');
  assert.equal(P.formatTokens(-100), '0');
  assert.equal(P.formatTokens(NaN), '0');
  assert.equal(P.formatTokens(850), '850');
  assert.equal(P.formatTokens(15_000), '1.5 万');
  assert.equal(P.formatTokens(65_477_627_667), '654.78 亿');

  // formatUnitPrice
  assert.equal(P.formatUnitPrice(P.lookup('gpt-5.4')), '$2.5 / $15');
  assert.equal(P.formatUnitPrice(P.lookup('hy4-flash-free')), '$0.07 / $0.281');
  assert.equal(P.formatUnitPrice(P.lookup('glm-4-flash')), '免费档');
  assert.equal(P.formatUnitPrice(P.lookup('hunyuan-lite')), '免费档');
  assert.equal(P.formatUnitPrice(P.lookup('space-bunny')), '免费档');
  assert.equal(P.formatUnitPrice(P.lookup('stealth/space-bunny-alpha')), '免费档');
  assert.equal(P.formatUnitPrice(P.lookup('unknown-private-name')), '未定价');
  assert.equal(P.formatUnitPrice(null), '未定价');
});

test('cacheHitRate computes industry-standard prompt cache hit rate and handles zero/invalid inputs', () => {
  assert.equal(typeof P.cacheHitRate, 'function');

  // Basic exact split: cacheRead / (cacheRead + uncachedInput + cacheWrite)
  close(P.cacheHitRate(850_000, 50_000, 0), 850_000 / 900_000);
  close(P.cacheHitRate(850_000, 50_000), 850_000 / 900_000);
  close(P.cacheHitRate(6000, 300, 1000), 6000 / 7300);

  // Empirical mix ratios
  close(P.cacheHitRate(P.blendRatio.cacheRead, P.blendRatio.input, P.blendRatio.cacheWrite), 0.9778 / (0.9778 + 0.0187));

  // Zero cacheRead with positive prompt input -> 0 (not null)
  assert.equal(P.cacheHitRate(0, 10_000, 0), 0);
  assert.equal(P.cacheHitRate(0, 0, 5_000), 0);
  assert.equal(P.cacheHitRate(10_000, 0, 0), 1);

  // No prompt tokens -> null
  assert.equal(P.cacheHitRate(0, 0, 0), null);
  assert.equal(P.cacheHitRate(null, undefined, NaN), null);
  assert.equal(P.cacheHitRate(-100, -200, -300), null);
  assert.equal(P.cacheHitRate(-50, 100, Infinity), 0);
});

test('cacheSavings computes exact split savings, blended estimated savings, free/unpriced zeroing, and write-surcharge clamping', () => {
  assert.equal(typeof P.cacheSavings, 'function');

  // 1. Exact split with cacheRead discount + cacheWrite surcharge (Claude Sonnet 4.5: in $3, out $15, cr $0.30, cw $3.75)
  const cl = P.cacheSavings({
    model: 'claude-sonnet-4-5',
    inputTokens: 1_000_000,
    outputTokens: 500_000,
    cacheReadTokens: 10_000_000,
    cacheWriteTokens: 1_000_000
  });
  assert.equal(cl.matched, true);
  assert.equal(cl.free, false);
  assert.equal(cl.basis, 'exact');
  close(cl.hitRate, 10_000_000 / 12_000_000);
  // noCache = (12M * 3 + 0.5M * 15) = $43.50; actual = (1*3 + 10*0.3 + 1*3.75 + 0.5*15) = $17.25; saved = $26.25
  close(cl.noCacheUsd, 43.5);
  close(cl.actualUsd, 17.25);
  close(cl.savedUsd, 26.25);
  close(cl.savedCny, 26.25 * P.FX_CNY);

  // 2. Exact split when cacheWrite surcharge exceeds cacheRead discount -> savedUsd clamped to 0 (never negative)
  const writeHeavy = P.cacheSavings({
    model: 'claude-sonnet-4-5',
    inputTokens: 100_000,
    outputTokens: 50_000,
    cacheReadTokens: 0,
    cacheWriteTokens: 2_000_000
  });
  assert.equal(writeHeavy.basis, 'exact');
  assert.equal(writeHeavy.hitRate, 0);
  assert.equal(writeHeavy.savedUsd, 0);
  assert.ok(writeHeavy.actualUsd > writeHeavy.noCacheUsd);

  // 3. Exact split for OpenAI Codex (gpt-5.3-codex: in $1.75, out $14, cr $0.175, cw $1.75)
  const cx = P.cacheSavings({
    model: 'gpt-5.3-codex',
    inputTokens: 50_000,
    outputTokens: 100_000,
    cacheReadTokens: 850_000,
    cacheWriteTokens: 0
  });
  assert.equal(cx.basis, 'exact');
  close(cx.hitRate, 850_000 / 900_000);
  close(cx.actualUsd, 1.63625);
  close(cx.noCacheUsd, (900_000 * 1.75 + 100_000 * 14) / 1e6);
  close(cx.savedUsd, (850_000 * (1.75 - 0.175)) / 1e6);

  // 4. Blended total-tokens estimation (default blendRatio)
  const est = P.cacheSavings({ model: 'gpt-5.4', tokens: 10_000_000 });
  const gptRate = P.lookup('gpt-5.4');
  const expCr = 10_000_000 * P.blendRatio.cacheRead;
  const expEstSaved = (expCr * (gptRate.inputPerM - gptRate.cacheReadPerM)) / 1e6;
  assert.equal(est.matched, true);
  assert.equal(est.basis, 'estimated');
  close(est.hitRate, P.blendRatio.cacheRead / (P.blendRatio.cacheRead + P.blendRatio.input));
  close(est.savedUsd, expEstSaved);
  close(est.noCacheUsd - est.actualUsd, est.savedUsd);
  close(est.savedCny, expEstSaved * P.FX_CNY);

  // 5. Blended total-tokens with custom empiricalMix
  const customMix = { input: 0.2, cacheRead: 0.7, cacheWrite: 0, output: 0.1 };
  const estCustom = P.cacheSavings({ model: 'gpt-5.4', tokens: 1_000_000, empiricalMix: customMix });
  assert.equal(estCustom.basis, 'estimated');
  close(estCustom.hitRate, 0.7 / 0.9);
  close(estCustom.savedUsd, (700_000 * (gptRate.inputPerM - gptRate.cacheReadPerM)) / 1e6);

  // 6. Free models -> savedUsd = 0 (both exact and estimated, including promo-free tiers)
  for (const m of ['glm-4-flash', 'hy4-flash-free', 'gpt-5:free', 'space-bunny']) {
    const fExact = P.cacheSavings({ model: m, inputTokens: 10_000, cacheReadTokens: 90_000, outputTokens: 5_000 });
    assert.equal(fExact.free, true, m);
    assert.equal(fExact.savedUsd, 0, m);
    assert.equal(fExact.actualUsd, 0, m);
    assert.equal(fExact.noCacheUsd, 0, m);
    close(fExact.hitRate, 0.9);

    const fEst = P.cacheSavings({ model: m, tokens: 10_000_000 });
    assert.equal(fEst.free, true, m);
    assert.equal(fEst.basis, 'estimated', m);
    assert.equal(fEst.savedUsd, 0, m);
  }

  // 7. Unpriced / unsafe / zero-token models -> savedUsd = 0
  const unpriced = P.cacheSavings({ model: 'unknown-private-name', inputTokens: 1000, cacheReadTokens: 9000, outputTokens: 500 });
  assert.equal(unpriced.matched, false);
  assert.equal(unpriced.basis, 'unpriced');
  assert.equal(unpriced.savedUsd, 0);
  close(unpriced.hitRate, 0.9);

  const zero = P.cacheSavings({ model: 'gpt-5.4', tokens: 0 });
  assert.equal(zero.savedUsd, 0);
  assert.equal(zero.hitRate, null);

  const hostile = P.cacheSavings({ model: '/Users/alice/secret', tokens: -100, inputTokens: NaN, cacheReadTokens: Infinity });
  assert.equal(hostile.model, null);
  assert.equal(hostile.savedUsd, 0);
  assert.equal(hostile.hitRate, null);
});
