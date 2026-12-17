import test from 'node:test';
import assert from 'node:assert/strict';
import '../docs/pricing.js';
import '../local/insights.js';
import '../local/usage.js';
import '../local/parser.js';
import '../local/stats.js';
import '../local/download.js';

const P = globalThis.WrappedPricing;
const instant = n => new Date(2026, 4, 15, 10, 0, n).getTime();

test('usage.direct preserves bridge-emitted exclusive cache_read_input_tokens without subtracting from input_tokens', () => {
  const u = globalThis.WrappedUsage.create();

  // Bridge exact split (exclusive: input_tokens is already uncached)
  const bridgeSplit = u.direct({
    input_tokens: 50_000,
    cache_read_input_tokens: 850_000,
    cache_creation_input_tokens: 20_000,
    output_tokens: 80_000,
    total_tokens: 1_000_000
  });
  assert.deepEqual(bridgeSplit, {
    kind: 'direct',
    total: 1_000_000,
    input: 50_000,
    output: 80_000,
    cacheRead: 850_000,
    cacheWrite: 20_000,
    reasoning: 0,
    hasSplit: true
  });

  // Exclusive Anthropic usage where input_tokens > cache_read_input_tokens (still MUST NOT subtract!)
  const exclusiveLargerInput = u.direct({
    input_tokens: 500_000,
    cache_read_input_tokens: 200_000,
    cache_creation_input_tokens: 50_000,
    output_tokens: 100_000,
    total_tokens: 850_000
  });
  assert.equal(exclusiveLargerInput.input, 500_000);
  assert.equal(exclusiveLargerInput.cacheRead, 200_000);
  assert.equal(exclusiveLargerInput.cacheWrite, 50_000);
  assert.equal(exclusiveLargerInput.output, 100_000);
  assert.equal(exclusiveLargerInput.total, 850_000);
  assert.equal(exclusiveLargerInput.hasSplit, true);

  // Exclusive Anthropic usage without total_tokens
  const noTotal = u.direct({
    input_tokens: 40_000,
    cache_read_input_tokens: 30_000,
    cache_creation_input_tokens: 10_000,
    output_tokens: 5_000
  });
  assert.equal(noTotal.input, 40_000);
  assert.equal(noTotal.cacheRead, 30_000);
  assert.equal(noTotal.cacheWrite, 10_000);
  assert.equal(noTotal.output, 5_000);
  assert.equal(noTotal.total, 85_000);
  assert.equal(noTotal.hasSplit, true);
});

test('usage.direct subtracts OpenAI/Codex inclusive cached_input_tokens and clamps malformed overflows', () => {
  const u = globalThis.WrappedUsage.create();

  // OpenAI Responses / Codex style
  const codex = u.direct({
    input_tokens: 900_000,
    cached_input_tokens: 850_000,
    output_tokens: 100_000,
    reasoning_output_tokens: 40_000,
    total_tokens: 1_000_000
  });
  assert.deepEqual(codex, {
    kind: 'direct',
    total: 1_000_000,
    input: 50_000,
    output: 100_000,
    cacheRead: 850_000,
    cacheWrite: 0,
    reasoning: 40_000,
    hasSplit: true
  });

  // OpenAI Chat Completions prompt_tokens_details.cached_tokens
  const chat = u.direct({
    prompt_tokens: 10_000,
    completion_tokens: 2_000,
    prompt_tokens_details: { cached_tokens: 8_000 },
    total_tokens: 12_000
  });
  assert.equal(chat.input, 2_000);
  assert.equal(chat.cacheRead, 8_000);
  assert.equal(chat.output, 2_000);
  assert.equal(chat.total, 12_000);

  // WorkBuddy / ZCode inclusive style where input + output === total
  const wb = u.direct({
    input_tokens: 34_774,
    output_tokens: 316,
    cache_read_input_tokens: 8_028,
    total_tokens: 35_090
  });
  assert.equal(wb.input, 26_746);
  assert.equal(wb.cacheRead, 8_028);
  assert.equal(wb.output, 316);
  assert.equal(wb.total, 35_090);

  // Malformed cached_input_tokens > input_tokens: clamped cleanly, zero negative values
  const clamped = u.direct({
    input_tokens: 1_000,
    cached_input_tokens: 1_500,
    output_tokens: 200,
    total_tokens: 1_200
  });
  assert.equal(clamped.input, 0);
  assert.equal(clamped.cacheRead, 1_000);
  assert.equal(clamped.output, 200);
  assert.equal(clamped.total, 1_200);

  // Total-only fallback (no split) -> hasSplit: false
  const totalOnly = u.direct({ total_tokens: 250_000 });
  assert.equal(totalOnly.total, 250_000);
  assert.equal(totalOnly.input, 0);
  assert.equal(totalOnly.cacheRead, 0);
  assert.equal(totalOnly.hasSplit, false);

  // Zero split with positive total -> stays hasSplit: false
  const zeroSplit = u.direct({ input_tokens: 0, output_tokens: 0, total_tokens: 50_000 });
  assert.equal(zeroSplit.total, 50_000);
  assert.equal(zeroSplit.hasSplit, false);

  // Buggy small total_tokens on exclusive split -> total never smaller than parts sum
  const smallTotal = u.direct({
    input_tokens: 100,
    output_tokens: 50,
    cache_read_input_tokens: 400,
    total_tokens: 150
  });
  assert.equal(smallTotal.input, 100);
  assert.equal(smallTotal.cacheRead, 400);
  assert.equal(smallTotal.total, 550);
});

test('insights enriches tokenBreakdown & per-model rows with cacheHitRate and cacheSavedUsd, and redactForShare strips USD only', () => {
  const parser = globalThis.WrappedParser.create();
  parser.startFile('local-collector/auto');
  const shards = [
    // Exact split Codex session
    { id: 'h1', classification: 'human', software: 'Codex', runtime: 'codex', sessionId: 's-cx', timestamp: new Date(instant(0)).toISOString(), text: '优化页面缓存统计' },
    {
      id: 'metric:codex:s-cx', classification: 'metric', software: 'Codex', runtime: 'codex', sessionId: 's-cx',
      timestamp: new Date(instant(5)).toISOString(), model: 'gpt-5.3-codex',
      usage: { input_tokens: 50_000, cache_read_input_tokens: 850_000, cache_creation_input_tokens: 0, output_tokens: 100_000, total_tokens: 1_000_000 }
    },
    // Exact split Claude session (with cacheWrite)
    { id: 'h2', classification: 'human', software: 'Claude Code', runtime: 'claude', sessionId: 's-cl', timestamp: new Date(instant(10)).toISOString(), text: '核对缓存命中率公式' },
    {
      id: 'metric:claude:s-cl', classification: 'metric', software: 'Claude Code', runtime: 'claude', sessionId: 's-cl',
      timestamp: new Date(instant(15)).toISOString(), model: 'claude-sonnet-4-5',
      usage: { input_tokens: 100_000, cache_read_input_tokens: 800_000, cache_creation_input_tokens: 100_000, output_tokens: 50_000, total_tokens: 1_050_000 }
    },
    // Total-only OpenCode session (no split)
    { id: 'h3', classification: 'human', software: 'OpenCode', runtime: 'opencode', sessionId: 's-oc', timestamp: new Date(instant(20)).toISOString(), text: '检查服务端日志' },
    {
      id: 'metric:opencode:s-oc', classification: 'metric', software: 'OpenCode', runtime: 'opencode', sessionId: 's-oc',
      timestamp: new Date(instant(25)).toISOString(), model: 'qwen3-coder',
      usage: { total_tokens: 200_000 }
    },
    // Free model with exact split -> cacheHitRate present, cacheSavedUsd = 0
    { id: 'h4', classification: 'human', software: 'CodeBuddy', runtime: 'codebuddy', sessionId: 's-free', timestamp: new Date(instant(30)).toISOString(), text: '测试免费模型统计' },
    {
      id: 'metric:codebuddy:s-free', classification: 'metric', software: 'CodeBuddy', runtime: 'codebuddy', sessionId: 's-free',
      timestamp: new Date(instant(35)).toISOString(), model: 'hy4-flash-free',
      usage: { input_tokens: 10_000, cache_read_input_tokens: 90_000, cache_creation_input_tokens: 0, output_tokens: 5_000, total_tokens: 105_000 }
    }
  ];
  parser.line('window.__UIA_SHARDS__["unknown"] = ' + JSON.stringify(shards) + ';');
  const { events } = parser.finish();
  const [report] = globalThis.WrappedStats.build(events);
  const ins = report.insights;
  const byName = new Map(ins.models.map(m => [m.name, m]));

  // Exact Codex row
  const mCx = byName.get('gpt-5.3-codex');
  assert.equal(mCx.basis, 'exact');
  assert.equal(mCx.inputTokens, 50_000);
  assert.equal(mCx.cacheReadTokens, 850_000);
  assert.equal(mCx.outputTokens, 100_000);
  assert.equal(mCx.cacheHitRate, 0.9444);
  assert.ok(Math.abs(mCx.cacheSavedUsd - P.cacheSavings({
    model: 'gpt-5.3-codex', inputTokens: 50_000, cacheReadTokens: 850_000, cacheWriteTokens: 0, outputTokens: 100_000
  }).savedUsd) < 1e-6);

  // Exact Claude row
  const mCl = byName.get('claude-sonnet-4-5');
  assert.equal(mCl.basis, 'exact');
  assert.equal(mCl.cacheHitRate, 0.8);
  assert.ok(Math.abs(mCl.cacheSavedUsd - P.cacheSavings({
    model: 'claude-sonnet-4-5', inputTokens: 100_000, cacheReadTokens: 800_000, cacheWriteTokens: 100_000, outputTokens: 50_000
  }).savedUsd) < 1e-6);

  // Total-only OpenCode row: cacheHitRate is null, cacheSavedUsd is blended estimate
  const mOc = byName.get('qwen3-coder');
  assert.equal(mOc.basis, 'estimated');
  assert.equal(mOc.cacheHitRate, null);
  assert.ok(Math.abs(mOc.cacheSavedUsd - P.cacheSavings({ model: 'qwen3-coder', tokens: 200_000 }).savedUsd) < 1e-6);

  // Free model row: cacheHitRate preserved (0.9), cacheSavedUsd strictly 0
  const mFree = byName.get('hy4-flash-free');
  assert.equal(mFree.free, true);
  assert.equal(mFree.cacheHitRate, 0.9);
  assert.equal(mFree.cacheSavedUsd, 0);

  // Aggregate tokenBreakdown & totalCacheSavedUsd
  const expHit = Math.round(((850_000 + 800_000 + 90_000) / (850_000 + 800_000 + 90_000 + 50_000 + 100_000 + 10_000 + 100_000)) * 1e4) / 1e4;
  assert.equal(ins.tokenBreakdown.cacheHitRate, expHit);
  const sumSaved = Math.round((mCx.cacheSavedUsd + mCl.cacheSavedUsd + mOc.cacheSavedUsd + mFree.cacheSavedUsd) * 1e6) / 1e6;
  assert.equal(ins.totalCacheSavedUsd, sumSaved);
  assert.ok(ins.totalCacheSavedUsd > 0);

  // redactForShare({ pricing: false }) strips USD savings while preserving cacheHitRate!
  const redacted = globalThis.redactForShare(report, { projects: false, pricing: false, traces: true });
  assert.equal(redacted.pricingHidden, true);
  assert.equal(redacted.insights.totalCostUsd, undefined);
  assert.equal(redacted.insights.totalCacheSavedUsd, undefined);
  assert.equal(redacted.insights.tokenBreakdown.cacheHitRate, expHit);
  for (const m of redacted.insights.models) {
    assert.equal(m.costUsd, undefined);
    assert.equal(m.cacheSavedUsd, undefined);
  }
  assert.equal(redacted.insights.models.find(m => m.name === 'gpt-5.3-codex').cacheHitRate, 0.9444);
  assert.equal(redacted.insights.models.find(m => m.name === 'qwen3-coder').cacheHitRate, null);
});
