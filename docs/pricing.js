// Offline LiteLLM reference pricing table & estimator. Classic IIFE; zero I/O or storage.
(() => {
  'use strict';

  const FX_CNY = 7.25;
  const SOURCE = 'LiteLLM';
  const UPDATED = '2026-12';

  // Empirical agentic-coding token mix measured across 24.39B real archive tokens
  // (Codex, WorkBuddy, ZCode, Kimi Code, Pi, CodeBuddy, Hermes; sum = 1.0).
  const BLEND_RATIO = Object.freeze({
    input: 0.0187,
    cacheRead: 0.9778,
    cacheWrite: 0,
    output: 0.0035
  });

  const PROVIDERS = new Set([
    'openrouter', 'litellm', 'openai', 'anthropic', 'google', 'gemini', 'models',
    'vertex_ai', 'vertex', 'moonshot', 'moonshotai', 'kimi', 'kimi-code', 'deepseek',
    'deepseek-ai', 'qwen', 'qwen-vip', 'dashscope', 'alibaba', 'aliyun-token-plan',
    'zai', 'zai-org', 'zhipu', 'zhipuai', 'bigmodel', 'thudm', 'xai', 'x-ai',
    'meta', 'meta-llama', 'hunyuan', 'tencent', 'mistral', 'mistralai', 'minimax',
    'volcengine', 'doubao', 'bytedance', 'bedrock', 'azure', 'together', 'together_ai',
    'groq', 'fireworks', 'fireworks_ai', 'perplexity', 'cohere', 'cloudflare',
    'ollama', 'lmstudio', 'vllm', 'github', 'copilot', 'nvidia', 'microsoft',
    'amazon', 'stepfun', '01-ai', 'baichuan', 'baidu', 'iflytek', 'sensetime',
    'nousresearch', 'allenai', 'magpie', 'codex', 'zcode', 'opencode-go', 'opencode',
    'stealth', 'coding', 'custom', 'proxy'
  ]);

  const FAMILIES = [
    ['GPT', /^(?:gpt[-.]?\d|chatgpt|o[134](?:[-.]|$)|codex(?:[-.]|$)|text-embedding|davinci)/],
    ['Claude', /^claude(?:-|\.|\d|$)/],
    ['Gemini', /^gemini(?:-|\.|\d|$)/],
    ['Kimi', /^(?:kimi|moonshot|k3(?:\.\d)?)(?:-|\.|\d|$)/],
    ['DeepSeek', /^deepseek(?:-|\.|\d|$)/],
    ['Qwen', /^(?:qwen|qwq|qvq)(?:\d|-|\.|$)/],
    ['GLM', /^(?:glm|chatglm|codegeex)(?:-|\.|\d|$)/],
    ['Grok', /^grok(?:-|\.|\d|$)/],
    ['Llama', /^(?:llama|codellama)(?:\d|-|\.|$)/],
    ['Hunyuan', /^(?:hy\d|hunyuan)(?:-|\.|\d|$)/]
  ];

  // Verified LiteLLM reference rates (USD per 1M tokens, 2026-12 snapshot).
  // [family, label, inputPerM, outputPerM, cacheReadPerM, cacheWritePerM, free]
  // Note: when LiteLLM omits a cacheRead discount, cacheReadPerM falls back to inputPerM;
  // when LiteLLM omits a cacheWrite surcharge, cacheWritePerM falls back to inputPerM.
  const RAW_CATALOG = {
    // OpenAI GPT-6 / GPT-5 / GPT-4 / o-series
    'gpt-6.3-astra': ['GPT', 'GPT-6.3 Astra', 8.00, 40.00, 0.40, 10.00, false],
    'gpt-6.2-astra': ['GPT', 'GPT-6.2 Astra', 8.00, 40.00, 0.40, 10.00, false],
    'gpt-6-astra': ['GPT', 'GPT-6 Astra', 10.00, 50.00, 1.00, 12.50, false],
    'gpt-6.2-sol': ['GPT', 'GPT-6.2 Sol', 2.00, 10.00, 0.10, 2.50, false],
    'gpt-6.1-sol': ['GPT', 'GPT-6.1 Sol', 2.00, 10.00, 0.10, 2.50, false],
    'gpt-6-sol': ['GPT', 'GPT-6 Sol', 2.00, 10.00, 0.20, 2.50, false],
    'gpt-6.1-terra': ['GPT', 'GPT-6.1 Terra', 1.00, 5.00, 0.05, 1.25, false],
    'gpt-6-luna': ['GPT', 'GPT-6 Luna', 0.10, 0.50, 0.01, 0.125, false],
    'gpt-5.6': ['GPT', 'GPT-5.6', 5.00, 30.00, 0.50, 6.25, false],
    'gpt-5.6-sol': ['GPT', 'GPT-5.6 Sol', 5.00, 30.00, 0.50, 6.25, false],
    'gpt-5.6-terra': ['GPT', 'GPT-5.6 Terra', 2.00, 12.00, 0.20, 2.50, false],
    'gpt-5.6-luna': ['GPT', 'GPT-5.6 Luna', 0.20, 1.20, 0.02, 0.25, false],
    'gpt-5.5': ['GPT', 'GPT-5.5', 5.00, 30.00, 0.50, 5.00, false],
    'gpt-5.4': ['GPT', 'GPT-5.4', 2.50, 15.00, 0.25, 2.50, false],
    'gpt-5.4-pro': ['GPT', 'GPT-5.4 Pro', 30.00, 180.00, 3.00, 30.00, false],
    'gpt-5.4-mini': ['GPT', 'GPT-5.4 mini', 0.75, 4.50, 0.075, 0.75, false],
    'gpt-5.4-nano': ['GPT', 'GPT-5.4 nano', 0.20, 1.25, 0.02, 0.20, false],
    'gpt-5.3-codex': ['GPT', 'GPT-5.3 Codex', 1.75, 14.00, 0.175, 1.75, false],
    'gpt-5.2-codex': ['GPT', 'GPT-5.2 Codex', 1.75, 14.00, 0.175, 1.75, false],
    'gpt-5.2': ['GPT', 'GPT-5.2', 1.75, 14.00, 0.175, 1.75, false],
    'gpt-5.2-pro': ['GPT', 'GPT-5.2 Pro', 21.00, 168.00, 21.00, 21.00, false],
    'gpt-5.1-codex': ['GPT', 'GPT-5.1 Codex', 1.25, 10.00, 0.125, 1.25, false],
    'gpt-5.1-codex-mini': ['GPT', 'GPT-5.1 Codex mini', 0.25, 2.00, 0.025, 0.25, false],
    'gpt-5.1': ['GPT', 'GPT-5.1', 1.25, 10.00, 0.125, 1.25, false],
    'gpt-5-codex': ['GPT', 'GPT-5 Codex', 1.25, 10.00, 0.125, 1.25, false],
    'gpt-5': ['GPT', 'GPT-5', 1.25, 10.00, 0.125, 1.25, false],
    'gpt-5-pro': ['GPT', 'GPT-5 Pro', 15.00, 120.00, 15.00, 15.00, false],
    'gpt-5-mini': ['GPT', 'GPT-5 mini', 0.25, 2.00, 0.025, 0.25, false],
    'gpt-5-nano': ['GPT', 'GPT-5 nano', 0.05, 0.40, 0.005, 0.05, false],
    'gpt-4.1': ['GPT', 'GPT-4.1', 2.00, 8.00, 0.50, 2.00, false],
    'gpt-4.1-mini': ['GPT', 'GPT-4.1 mini', 0.40, 1.60, 0.10, 0.40, false],
    'gpt-4.1-nano': ['GPT', 'GPT-4.1 nano', 0.10, 0.40, 0.025, 0.10, false],
    'gpt-4o': ['GPT', 'GPT-4o', 2.50, 10.00, 1.25, 2.50, false],
    'gpt-4o-mini': ['GPT', 'GPT-4o mini', 0.15, 0.60, 0.075, 0.15, false],
    'o4-mini': ['GPT', 'o4-mini', 1.10, 4.40, 0.275, 1.10, false],
    'o3': ['GPT', 'o3', 2.00, 8.00, 0.50, 2.00, false],
    'o3-pro': ['GPT', 'o3-pro', 20.00, 80.00, 20.00, 20.00, false],
    'o3-mini': ['GPT', 'o3-mini', 1.10, 4.40, 0.55, 1.10, false],
    'o1': ['GPT', 'o1', 15.00, 60.00, 7.50, 15.00, false],
    'o1-mini': ['GPT', 'o1-mini', 1.10, 4.40, 0.55, 1.10, false],
    'codex-mini': ['GPT', 'Codex mini', 1.50, 6.00, 0.375, 1.50, false],
    'codex-auto-review': ['GPT', 'Codex Auto Review', 2.00, 10.00, 0.10, 2.50, false],

    // Anthropic Claude 5.5 / 4 / 3.7 / 3.5
    'claude-opus-5-5': ['Claude', 'Claude Opus 5.5', 4.00, 20.00, 0.20, 5.00, false],
    'claude-sonnet-5-5': ['Claude', 'Claude Sonnet 5.5', 2.00, 10.00, 0.10, 2.50, false],
    'claude-haiku-5-5': ['Claude', 'Claude Haiku 5.5', 0.10, 0.50, 0.01, 0.125, false],
    'claude-opus-4-7': ['Claude', 'Claude Opus 4.7', 5.00, 25.00, 0.50, 6.25, false],
    'claude-opus-4-6': ['Claude', 'Claude Opus 4.6', 5.00, 25.00, 0.50, 6.25, false],
    'claude-opus-4-5': ['Claude', 'Claude Opus 4.5', 5.00, 25.00, 0.50, 6.25, false],
    'claude-opus-4-1': ['Claude', 'Claude Opus 4.1', 15.00, 75.00, 1.50, 18.75, false],
    'claude-opus-4': ['Claude', 'Claude Opus 4', 15.00, 75.00, 1.50, 18.75, false],
    'claude-sonnet-4-6': ['Claude', 'Claude Sonnet 4.6', 3.00, 15.00, 0.30, 3.75, false],
    'claude-sonnet-4-5': ['Claude', 'Claude Sonnet 4.5', 3.00, 15.00, 0.30, 3.75, false],
    'claude-sonnet-4': ['Claude', 'Claude Sonnet 4', 3.00, 15.00, 0.30, 3.75, false],
    'claude-haiku-4-5': ['Claude', 'Claude Haiku 4.5', 1.00, 5.00, 0.10, 1.25, false],
    'claude-3-7-sonnet': ['Claude', 'Claude 3.7 Sonnet', 3.00, 15.00, 0.30, 3.75, false],
    'claude-3-5-sonnet': ['Claude', 'Claude 3.5 Sonnet', 3.00, 15.00, 0.30, 3.75, false],
    'claude-3-5-haiku': ['Claude', 'Claude 3.5 Haiku', 0.80, 4.00, 0.08, 1.00, false],

    // Google Gemini 4 / 3 / 2.5 / 2.0
    'gemini-4-argon': ['Gemini', 'Gemini 4 Argon', 4.00, 20.00, 0.20, 4.00, false],
    'gemini-4-carbon': ['Gemini', 'Gemini 4 Carbon', 4.00, 20.00, 0.20, 4.00, false],
    'gemini-4-neon': ['Gemini', 'Gemini 4 Neon', 3.00, 15.00, 0.15, 3.00, false],
    'gemini-4-hydrogen': ['Gemini', 'Gemini 4 Hydrogen', 1.50, 7.50, 0.075, 1.50, false],
    'gemini-3.1-pro': ['Gemini', 'Gemini 3.1 Pro', 2.00, 12.00, 0.20, 2.00, false],
    'gemini-3.1-pro-preview': ['Gemini', 'Gemini 3.1 Pro Preview', 2.00, 12.00, 0.20, 2.00, false],
    'gemini-3-pro': ['Gemini', 'Gemini 3 Pro', 2.00, 12.00, 0.20, 2.00, false],
    'gemini-3-pro-preview': ['Gemini', 'Gemini 3 Pro Preview', 2.00, 12.00, 0.20, 2.00, false],
    'gemini-3-flash': ['Gemini', 'Gemini 3 Flash', 0.50, 3.00, 0.05, 0.50, false],
    'gemini-3-flash-preview': ['Gemini', 'Gemini 3 Flash Preview', 0.50, 3.00, 0.05, 0.50, false],
    'gemini-3.1-flash-lite': ['Gemini', 'Gemini 3.1 Flash-Lite', 0.25, 1.50, 0.025, 0.25, false],
    'gemini-3.1-flash-lite-preview': ['Gemini', 'Gemini 3.1 Flash-Lite Preview', 0.25, 1.50, 0.025, 0.25, false],
    'gemini-2.5-pro': ['Gemini', 'Gemini 2.5 Pro', 1.25, 10.00, 0.125, 1.25, false],
    'gemini-2.5-flash': ['Gemini', 'Gemini 2.5 Flash', 0.30, 2.50, 0.03, 0.30, false],
    'gemini-2.5-flash-lite': ['Gemini', 'Gemini 2.5 Flash-Lite', 0.10, 0.40, 0.01, 0.10, false],
    'gemini-2.0-flash': ['Gemini', 'Gemini 2.0 Flash', 0.10, 0.40, 0.025, 0.10, false],

    // Moonshot Kimi
    'kimi-k3': ['Kimi', 'Kimi K3', 3.00, 15.00, 0.30, 3.00, false],
    'kimi-k3.1-pro': ['Kimi', 'Kimi K3.1 Pro', 2.00, 10.00, 0.20, 2.00, false],
    'kimi-k3.1-pro-highspeed': ['Kimi', 'Kimi K3.1 Pro Highspeed', 4.00, 20.00, 0.20, 4.00, false],
    'kimi-k2.5': ['Kimi', 'Kimi K2.5', 0.60, 3.00, 0.10, 0.60, false],
    'kimi-k2-thinking': ['Kimi', 'Kimi K2 Thinking', 0.60, 2.50, 0.60, 0.60, false],
    'kimi-k2': ['Kimi', 'Kimi K2', 0.60, 2.50, 0.15, 0.60, false],
    'kimi-for-coding': ['Kimi', 'Kimi for Coding', 0.60, 3.00, 0.10, 0.60, false],
    'moonshot-v1-128k': ['Kimi', 'Moonshot v1 128K', 0.85, 0.85, 0.85, 0.85, false],

    // DeepSeek
    'deepseek-v4-pro': ['DeepSeek', 'DeepSeek V4 Pro', 1.32, 3.96, 0.044, 0.00, false],
    'deepseek-v4-flash': ['DeepSeek', 'DeepSeek V4 Flash', 0.30, 1.20, 0.006, 0.00, false],
    'deepseek-v4.1-flash': ['DeepSeek', 'DeepSeek V4.1 Flash', 0.30, 1.20, 0.006, 0.00, false],
    'deepseek-flash': ['DeepSeek', 'DeepSeek Flash', 0.30, 1.20, 0.006, 0.00, false],
    'deepseek-chat': ['DeepSeek', 'DeepSeek Chat', 0.28, 0.42, 0.028, 0.00, false],
    'deepseek-reasoner': ['DeepSeek', 'DeepSeek Reasoner', 0.28, 0.42, 0.028, 0.00, false],
    'deepseek-r1': ['DeepSeek', 'DeepSeek R1', 0.55, 2.19, 0.14, 0.55, false],
    'deepseek-v3.2': ['DeepSeek', 'DeepSeek V3.2', 0.28, 0.40, 0.028, 0.28, false],
    'deepseek-v3': ['DeepSeek', 'DeepSeek V3', 0.27, 1.10, 0.07, 0.00, false],

    // Qwen (Alibaba / DashScope)
    'qwen4-max': ['Qwen', 'Qwen4 Max', 1.50, 4.50, 0.075, 1.875, false],
    'qwen3.8-max': ['Qwen', 'Qwen3.8 Max', 2.00, 6.00, 0.25, 2.00, false],
    'qwen3.7-plus': ['Qwen', 'Qwen3.7 Plus', 0.40, 1.60, 0.04, 0.50, false],
    'qwen3.5-flash': ['Qwen', 'Qwen3.5 Flash', 0.10, 0.40, 0.10, 0.125, false],
    'qwen3-coder-plus': ['Qwen', 'Qwen3 Coder Plus', 1.00, 5.00, 0.20, 1.00, false],
    'qwen3-coder': ['Qwen', 'Qwen3 Coder', 0.30, 1.50, 0.06, 0.30, false],
    'qwen3-max': ['Qwen', 'Qwen3 Max', 1.20, 6.00, 0.24, 1.20, false],
    'qwen3-plus': ['Qwen', 'Qwen3 Plus', 0.40, 1.20, 0.08, 0.40, false],
    'qwen-coder': ['Qwen', 'Qwen Coder', 0.30, 1.50, 0.30, 0.30, false],
    'qwen-max': ['Qwen', 'Qwen Max', 1.60, 6.40, 0.32, 1.60, false],
    'qwen-plus': ['Qwen', 'Qwen Plus', 0.40, 1.20, 0.08, 0.40, false],
    'qwen-turbo': ['Qwen', 'Qwen Turbo', 0.05, 0.20, 0.05, 0.05, false],
    'qwq-32b': ['Qwen', 'QwQ 32B', 0.20, 0.60, 0.05, 0.20, false],

    // Zhipu GLM
    'glm-5.4': ['GLM', 'GLM-5.4', 1.40, 4.40, 0.26, 0.00, false],
    'glm-5.3': ['GLM', 'GLM-5.3', 1.40, 4.40, 0.26, 0.00, false],
    'glm-5.3-flashx': ['GLM', 'GLM-5.3 FlashX', 0.37, 1.25, 0.075, 0.00, false],
    'glm-5.3-flash': ['GLM', 'GLM-5.3 Flash', 0.15, 0.50, 0.03, 0.00, false],
    'glm-5': ['GLM', 'GLM-5', 1.00, 3.20, 0.20, 0.00, false],
    'glm-4.7': ['GLM', 'GLM-4.7', 0.60, 2.20, 0.11, 0.00, false],
    'glm-4.6': ['GLM', 'GLM-4.6', 0.60, 2.20, 0.11, 0.00, false],
    'glm-4.5': ['GLM', 'GLM-4.5', 0.60, 2.20, 0.60, 0.60, false],
    'glm-4.5-air': ['GLM', 'GLM-4.5 Air', 0.20, 1.10, 0.20, 0.20, false],
    'glm-4.5-flash': ['GLM', 'GLM-4.5 Flash', 0.00, 0.00, 0.00, 0.00, true],
    'glm-4-plus': ['GLM', 'GLM-4 Plus', 0.70, 0.70, 0.14, 0.70, false],
    'glm-4-flash': ['GLM', 'GLM-4 Flash', 0.00, 0.00, 0.00, 0.00, true],

    // xAI Grok
    'grok-4.7': ['Grok', 'Grok 4.7', 2.00, 6.00, 0.50, 2.00, false],
    'grok-4.6': ['Grok', 'Grok 4.6', 2.00, 6.00, 0.50, 2.00, false],
    'grok-4.5': ['Grok', 'Grok 4.5', 2.00, 6.00, 0.30, 2.00, false],
    'grok-4.3': ['Grok', 'Grok 4.3', 1.25, 2.50, 0.20, 1.25, false],
    'grok-4.20': ['Grok', 'Grok 4.20', 1.25, 2.50, 0.20, 1.25, false],
    'grok-4': ['Grok', 'Grok 4', 3.00, 15.00, 3.00, 3.00, false],
    'grok-4-fast-reasoning': ['Grok', 'Grok 4 Fast Reasoning', 0.20, 0.50, 0.20, 0.20, false],
    'grok-4-fast': ['Grok', 'Grok 4 Fast', 0.20, 0.50, 0.05, 0.20, false],
    'grok-code-fast-1': ['Grok', 'Grok Code Fast 1', 1.00, 2.00, 0.20, 1.00, false],
    'grok-3': ['Grok', 'Grok 3', 3.00, 15.00, 3.00, 3.00, false],
    'grok-3-mini': ['Grok', 'Grok 3 mini', 0.30, 0.50, 0.30, 0.30, false],

    // Meta Llama
    'llama-4-maverick': ['Llama', 'Llama 4 Maverick', 0.20, 0.60, 0.05, 0.20, false],
    'llama-4-scout': ['Llama', 'Llama 4 Scout', 0.11, 0.34, 0.03, 0.11, false],
    'llama-3.3-70b': ['Llama', 'Llama 3.3 70B', 0.23, 0.40, 0.06, 0.23, false],
    'llama-3.1-405b': ['Llama', 'Llama 3.1 405B', 0.80, 0.80, 0.20, 0.80, false],

    // Tencent Hunyuan (free tiers carry official paid LiteLLM counterpart rates for listUsd)
    'hy4-flash-free': ['Hunyuan', 'Hunyuan 4 Flash (Free)', 0.07, 0.281, 0.003, 0.07, true],
    'hy4-free': ['Hunyuan', 'Hunyuan 4 (Free)', 0.417, 1.2505, 0.021, 0.417, true],
    'hy4-flash': ['Hunyuan', 'Hunyuan 4 Flash', 0.07, 0.281, 0.003, 0.07, false],
    'hy4': ['Hunyuan', 'Hunyuan 4', 0.417, 1.2505, 0.021, 0.417, false],
    'hy4-preview': ['Hunyuan', 'Hunyuan 4 Preview', 0.417, 1.2505, 0.021, 0.417, false],
    'hunyuan-turbos': ['Hunyuan', 'Hunyuan TurboS', 0.11, 0.28, 0.03, 0.11, false],
    'hunyuan-lite': ['Hunyuan', 'Hunyuan Lite', 0.00, 0.00, 0.00, 0.00, true],

    // MiniMax, Mistral, Doubao & other LiteLLM coding models
    'minimax-m4': ['Other', 'MiniMax M4', 0.80, 3.10, 0.05, 0.00, false],
    'minimax-m3': ['Other', 'MiniMax M3', 0.30, 1.20, 0.06, 0.00, false],
    'minimax-m3.1-flash': ['Other', 'MiniMax M3.1 Flash', 0.15, 0.60, 0.015, 0.00, false],
    'minimax-m2.5': ['Other', 'MiniMax M2.5', 0.30, 1.20, 0.03, 0.375, false],
    'mistral-large-4': ['Other', 'Mistral Large 4', 0.70, 2.10, 0.07, 0.70, false],
    'mistral-large': ['Other', 'Mistral Large', 2.00, 6.00, 0.50, 2.00, false],
    'codestral': ['Other', 'Codestral', 0.30, 0.90, 0.075, 0.30, false],
    'devstral-medium': ['Other', 'Devstral Medium', 0.40, 2.00, 0.10, 0.40, false],
    'doubao-seed-code': ['Other', 'Doubao Seed Code', 0.17, 1.10, 0.034, 0.17, false],
    'doubao-seed-1.6': ['Other', 'Doubao Seed 1.6', 0.11, 0.28, 0.022, 0.11, false],
    'space-bunny': ['Other', 'Space Bunny', 0.00, 0.00, 0.00, 0.00, true]
  };

  const ALIASES = {
    'codex': 'gpt-6.1-sol',
    'chatgpt-4o-latest': 'gpt-4o',
    'gpt-4o-latest': 'gpt-4o',
    'gpt-6-3-astra': 'gpt-6.3-astra',
    'gpt-6-2-astra': 'gpt-6.2-astra',
    'gpt-6-2-sol': 'gpt-6.2-sol',
    'gpt-6-1-sol': 'gpt-6.1-sol',
    'gpt-6-1-terra': 'gpt-6.1-terra',
    'gpt-5-6': 'gpt-5.6',
    'gpt-5-6-sol': 'gpt-5.6-sol',
    'gpt-5-6-terra': 'gpt-5.6-terra',
    'gpt-5-6-luna': 'gpt-5.6-luna',
    'gpt-5-5': 'gpt-5.5',
    'gpt-5-4': 'gpt-5.4',
    'gpt-5-3-codex': 'gpt-5.3-codex',
    'gpt-5-2-codex': 'gpt-5.2-codex',
    'gpt-5-2': 'gpt-5.2',
    'gpt-5-1-codex': 'gpt-5.1-codex',
    'gpt-5-1': 'gpt-5.1',
    'gpt-4-1': 'gpt-4.1',
    'gpt-4-1-mini': 'gpt-4.1-mini',
    'gpt-4-1-nano': 'gpt-4.1-nano',
    'claude-opus-5.5': 'claude-opus-5-5',
    'claude-sonnet-5.5': 'claude-sonnet-5-5',
    'claude-haiku-5.5': 'claude-haiku-5-5',
    'claude-5.5-opus': 'claude-opus-5-5',
    'claude-5.5-sonnet': 'claude-sonnet-5-5',
    'claude-5.5-haiku': 'claude-haiku-5-5',
    'claude-4.7-opus': 'claude-opus-4-7',
    'claude-4.6-opus': 'claude-opus-4-6',
    'claude-4.5-opus': 'claude-opus-4-5',
    'claude-4.1-opus': 'claude-opus-4-1',
    'claude-4-opus': 'claude-opus-4',
    'claude-4.6-sonnet': 'claude-sonnet-4-6',
    'claude-4.5-sonnet': 'claude-sonnet-4-5',
    'claude-4-sonnet': 'claude-sonnet-4',
    'claude-4.5-haiku': 'claude-haiku-4-5',
    'claude-opus-4.7': 'claude-opus-4-7',
    'claude-opus-4.6': 'claude-opus-4-6',
    'claude-opus-4.5': 'claude-opus-4-5',
    'claude-opus-4.1': 'claude-opus-4-1',
    'claude-sonnet-4.6': 'claude-sonnet-4-6',
    'claude-sonnet-4.5': 'claude-sonnet-4-5',
    'claude-haiku-4.5': 'claude-haiku-4-5',
    'claude-3.7-sonnet': 'claude-3-7-sonnet',
    'claude-3.5-sonnet': 'claude-3-5-sonnet',
    'claude-3.5-haiku': 'claude-3-5-haiku',
    'k3.1-pro': 'kimi-k3.1-pro',
    'k3-1-pro': 'kimi-k3.1-pro',
    'kimi-k3-1-pro': 'kimi-k3.1-pro',
    'kimi-k2-5': 'kimi-k2.5',
    'kimi-k2-0905': 'kimi-k2',
    'kimi-k2-0711': 'kimi-k2',
    'kimi-k2-turbo': 'kimi-k2',
    'deepseek-v4-1-flash': 'deepseek-v4.1-flash',
    'deepseek-v3-0324': 'deepseek-v3',
    'deepseek-r1-0528': 'deepseek-r1',
    'glm-5-4': 'glm-5.4',
    'glm-5-3': 'glm-5.3',
    'glm-5-3-flashx': 'glm-5.3-flashx',
    'glm-5-3-flash': 'glm-5.3-flash',
    'glm-4-7': 'glm-4.7',
    'glm-4-6': 'glm-4.6',
    'glm-4-5': 'glm-4.5',
    'glm-4-5-air': 'glm-4.5-air',
    'glm-4-5-flash': 'glm-4.5-flash',
    'gemini-3-1-pro': 'gemini-3.1-pro',
    'gemini-3-1-pro-preview': 'gemini-3.1-pro-preview',
    'gemini-3-1-flash-lite': 'gemini-3.1-flash-lite',
    'gemini-2-5-pro': 'gemini-2.5-pro',
    'gemini-2-5-flash': 'gemini-2.5-flash',
    'gemini-2-5-flash-lite': 'gemini-2.5-flash-lite',
    'gemini-2-0-flash': 'gemini-2.0-flash',
    'qwen-4-max': 'qwen4-max',
    'qwen-3-8-max': 'qwen3.8-max',
    'qwen-3-7-plus': 'qwen3.7-plus',
    'qwen-3-5-flash': 'qwen3.5-flash',
    'qwen-3-coder-plus': 'qwen3-coder-plus',
    'qwen-3-coder': 'qwen3-coder',
    'qwen-3-max': 'qwen3-max',
    'qwen-3-plus': 'qwen3-plus',
    'hunyuan-4-flash-free': 'hy4-flash-free',
    'hunyuan-4-free': 'hy4-free',
    'hunyuan-4-flash': 'hy4-flash',
    'hunyuan-4': 'hy4'
  };

  const FAMILY_FALLBACK = {
    GPT: 'gpt-6.1-sol',
    Claude: 'claude-sonnet-4-5',
    Gemini: 'gemini-2.5-pro',
    Kimi: 'kimi-k2.5',
    DeepSeek: 'deepseek-chat',
    Qwen: 'qwen3.7-plus',
    GLM: 'glm-5.3',
    Grok: 'grok-4.5',
    Llama: 'llama-3.3-70b',
    Hunyuan: 'hy4'
  };

  const CATALOG = Object.freeze(Object.fromEntries(
    Object.entries(RAW_CATALOG).map(([key, row]) => [key, Object.freeze({
      key,
      family: row[0],
      label: row[1],
      inputPerM: row[2],
      outputPerM: row[3],
      cacheReadPerM: row[4],
      cacheWritePerM: row[5],
      free: Boolean(row[6])
    })])
  ));

  const SORTED_KEYS = Object.keys(CATALOG).sort((a, b) => b.length - a.length);

  const SECRET_RE = /(?:^|[_:/-])(?:sk|pk|gh[pousr]|glpat|xox[baprs]|aiza|bearer)[_-]?[a-z0-9]{8,}/i;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function cleanModel(raw) {
    if (typeof raw !== 'string') return null;
    let s = raw.trim();
    if (!s || s.length > 128) return null;
    if (/[\s\u0000-\u001f\u007f<>'"\\@?#&=]/.test(s)) return null;
    if (s.includes('://') || s.includes('..') || /^[/.~]/.test(s)) return null;
    if (SECRET_RE.test(s) || UUID_RE.test(s) || /\d{10,}/.test(s) || /[a-f0-9]{32,}/i.test(s) || /[a-z0-9]{40,}/i.test(s)) return null;

    // Strip up to 2 known provider prefixes (e.g. magpie/codex/gpt-6.1-sol, google/models/gemini-4-neon).
    for (let i = 0; i < 2; i++) {
      const idx = s.indexOf('/');
      if (idx <= 0) break;
      const head = s.slice(0, idx).toLowerCase();
      if (!PROVIDERS.has(head)) return null;
      s = s.slice(idx + 1);
    }
    if (!s || s.includes('/')) return null;

    // Strip AWS Bedrock vendor dot prefix (e.g. anthropic.claude-3-5-sonnet-...).
    s = s.toLowerCase().replace(/^(?:anthropic|meta|amazon|mistral|cohere|deepseek|ai21)\.(?=[a-z0-9])/, '');

    if (!/^[a-z0-9][a-z0-9._:/-]{0,63}$/i.test(s)) return null;
    if (SECRET_RE.test(s) || UUID_RE.test(s) || /\d{10,}/.test(s)) return null;
    return s;
  }

  function family(model) {
    const clean = cleanModel(model);
    if (!clean) return 'Other';
    if (Object.hasOwn(CATALOG, clean)) return CATALOG[clean].family;
    if (Object.hasOwn(ALIASES, clean) && Object.hasOwn(CATALOG, ALIASES[clean])) {
      return CATALOG[ALIASES[clean]].family;
    }
    for (const [name, re] of FAMILIES) {
      if (re.test(clean)) return name;
    }
    return 'Other';
  }

  function resolveCatalog(s) {
    if (!s) return null;
    if (Object.hasOwn(CATALOG, s)) return CATALOG[s];
    if (Object.hasOwn(ALIASES, s) && Object.hasOwn(CATALOG, ALIASES[s])) return CATALOG[ALIASES[s]];
    return null;
  }

  function buildNormalizedCandidates(clean) {
    const out = [];
    const seen = new Set([clean]);
    const push = v => {
      if (v && !seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    };
    const steps = [
      s => s.replace(/(?:[-_:])free$/i, ''),
      s => s.replace(/-v\d+:\d+$/i, ''),
      s => s.replace(/-(?:preview|exp)-\d{2}-\d{2}$/i, ''),
      s => s.replace(/-(?:20\d{2}-?\d{2}-?\d{2}|\d{4})$/, ''),
      s => s.replace(/(?:[-_:])(?:latest|preview|exp|beta|high|medium|low|xhigh|instruct|chat-latest)$/i, ''),
      s => s.replace(/(?:[-_:])thinking$/i, '')
    ];
    let cur = clean;
    for (let round = 0; round < 3; round++) {
      let changed = false;
      for (const fn of steps) {
        const next = fn(cur);
        if (next && next !== cur) {
          push(next);
          cur = next;
          changed = true;
        }
      }
      if (!changed) break;
    }
    return out;
  }

  function makeLookupResult(entry, matched, basis, freeOverride, famOverride) {
    if (!entry) {
      return {
        matched: false,
        key: null,
        family: famOverride || 'Other',
        label: null,
        inputPerM: 0,
        outputPerM: 0,
        cacheReadPerM: 0,
        cacheWritePerM: 0,
        free: Boolean(freeOverride),
        basis: 'unpriced'
      };
    }
    return {
      matched: Boolean(matched),
      key: entry.key,
      family: famOverride || entry.family,
      label: entry.label,
      inputPerM: entry.inputPerM,
      outputPerM: entry.outputPerM,
      cacheReadPerM: entry.cacheReadPerM,
      cacheWritePerM: entry.cacheWritePerM,
      free: Boolean(entry.free || freeOverride),
      basis
    };
  }

  function lookup(model) {
    const clean = cleanModel(model);
    if (!clean) return makeLookupResult(null, false, 'unpriced', false, 'Other');

    const explicitFree = /(?:^|[-_:])free(?:$|[-_:])/.test(clean);
    const fam = family(clean);

    // 1. Exact catalog match
    if (Object.hasOwn(CATALOG, clean)) {
      return makeLookupResult(CATALOG[clean], true, 'exact', explicitFree);
    }

    // 2. Direct alias or step-wise normalized match
    if (Object.hasOwn(ALIASES, clean) && Object.hasOwn(CATALOG, ALIASES[clean])) {
      return makeLookupResult(CATALOG[ALIASES[clean]], true, 'normalized', explicitFree);
    }
    const normalized = buildNormalizedCandidates(clean);
    for (const cand of normalized) {
      const hit = resolveCatalog(cand);
      if (hit) return makeLookupResult(hit, true, 'normalized', explicitFree);
    }

    // 3. Longest boundary-aware prefix match
    for (const cand of [clean, ...normalized]) {
      for (const key of SORTED_KEYS) {
        if (cand.startsWith(key)) {
          const next = cand[key.length];
          if (next === undefined || next === '-' || next === ':' || next === '_' || next === '.') {
            return makeLookupResult(CATALOG[key], true, 'prefix', explicitFree);
          }
        }
      }
    }

    // 4. Family fallback
    if (fam !== 'Other' && Object.hasOwn(FAMILY_FALLBACK, fam)) {
      return makeLookupResult(CATALOG[FAMILY_FALLBACK[fam]], true, 'family', explicitFree, fam);
    }

    return makeLookupResult(null, false, 'unpriced', explicitFree, fam);
  }

  function isKnown(model) {
    const clean = cleanModel(model);
    if (!clean) return false;
    if (family(clean) !== 'Other') return true;
    return lookup(clean).matched;
  }

  const safePos = v => (typeof v === 'number' && Number.isFinite(v) && v > 0) ? v : 0;

  function estimate(entry) {
    const e = entry && typeof entry === 'object' ? entry : {};
    const rawModel = e.model ?? e.name ?? '';
    const clean = cleanModel(rawModel);
    const rate = lookup(rawModel);

    const rawIn = safePos(e.inputTokens);
    const rawOut = safePos(e.outputTokens);
    const rawCR = safePos(e.cacheReadTokens);
    const rawCW = safePos(e.cacheWriteTokens);
    const splitSum = rawIn + rawOut + rawCR + rawCW;
    const rawTotal = safePos(e.tokens);
    const effectiveTotal = splitSum > 0 ? Math.max(rawTotal, splitSum) : rawTotal;

    let inT = 0, outT = 0, crT = 0, cwT = 0;
    let basis = 'unpriced';

    if (effectiveTotal === 0) {
      basis = rate.matched ? 'exact' : 'unpriced';
    } else if (splitSum > 0) {
      inT = rawIn;
      outT = rawOut;
      crT = rawCR;
      cwT = rawCW;
      basis = rate.matched ? 'exact' : 'unpriced';
    } else {
      inT = effectiveTotal * BLEND_RATIO.input;
      outT = effectiveTotal * BLEND_RATIO.output;
      crT = effectiveTotal * BLEND_RATIO.cacheRead;
      cwT = effectiveTotal * BLEND_RATIO.cacheWrite;
      basis = rate.matched ? 'estimated' : 'unpriced';
    }

    const inputUsd = (inT * rate.inputPerM) / 1e6;
    const outputUsd = (outT * rate.outputPerM) / 1e6;
    const cacheReadUsd = (crT * rate.cacheReadPerM) / 1e6;
    const cacheWriteUsd = (cwT * rate.cacheWritePerM) / 1e6;
    const listUsd = inputUsd + outputUsd + cacheReadUsd + cacheWriteUsd;
    const actualUsd = rate.free ? 0 : listUsd;
    const usd = actualUsd;
    const listCny = listUsd * FX_CNY;
    const actualCny = actualUsd * FX_CNY;
    const cny = usd * FX_CNY;

    return {
      model: clean,
      key: rate.key,
      family: rate.family,
      label: rate.label,
      matched: rate.matched,
      free: rate.free,
      basis,
      priceBasis: rate.basis,
      tokens: effectiveTotal,
      inputPerM: rate.inputPerM,
      outputPerM: rate.outputPerM,
      cacheReadPerM: rate.cacheReadPerM,
      cacheWritePerM: rate.cacheWritePerM,
      inputUsd,
      outputUsd,
      cacheReadUsd,
      cacheWriteUsd,
      usd,
      actualUsd,
      listUsd,
      cny,
      actualCny,
      listCny,
      blendRatio: basis === 'estimated' ? BLEND_RATIO : null
    };
  }

  function cacheHitRate(cacheRead, uncachedInput, cacheWrite) {
    const cr = safePos(cacheRead);
    const inp = safePos(uncachedInput);
    const cw = safePos(cacheWrite);
    const promptTotal = cr + inp + cw;
    return promptTotal > 0 ? cr / promptTotal : null;
  }

  function resolveMix(mix) {
    if (mix && typeof mix === 'object') {
      const i = safePos(mix.input);
      const cr = safePos(mix.cacheRead);
      const cw = safePos(mix.cacheWrite);
      const o = safePos(mix.output);
      const sum = i + cr + cw + o;
      if (sum > 0) {
        return { input: i / sum, cacheRead: cr / sum, cacheWrite: cw / sum, output: o / sum };
      }
    }
    return BLEND_RATIO;
  }

  function cacheSavings(entry) {
    const e = entry && typeof entry === 'object' ? entry : {};
    const rawModel = e.model ?? e.name ?? '';
    const clean = cleanModel(rawModel);
    const rate = lookup(rawModel);

    const rawIn = safePos(e.inputTokens);
    const rawOut = safePos(e.outputTokens);
    const rawCR = safePos(e.cacheReadTokens);
    const rawCW = safePos(e.cacheWriteTokens);
    const splitSum = rawIn + rawOut + rawCR + rawCW;
    const rawTotal = safePos(e.tokens);

    if (splitSum > 0) {
      const hitRate = cacheHitRate(rawCR, rawIn, rawCW);
      if (!rate.matched) {
        return {
          model: clean,
          key: rate.key,
          family: rate.family,
          matched: false,
          free: rate.free,
          basis: 'unpriced',
          hitRate,
          noCacheUsd: 0,
          actualUsd: 0,
          savedUsd: 0,
          savedCny: 0
        };
      }
      if (rate.free) {
        return {
          model: clean,
          key: rate.key,
          family: rate.family,
          matched: true,
          free: true,
          basis: 'exact',
          hitRate,
          noCacheUsd: 0,
          actualUsd: 0,
          savedUsd: 0,
          savedCny: 0
        };
      }
      const noCacheUsd = ((rawIn + rawCR + rawCW) * rate.inputPerM + rawOut * rate.outputPerM) / 1e6;
      const actualUsd = (
        rawIn * rate.inputPerM +
        rawOut * rate.outputPerM +
        rawCR * rate.cacheReadPerM +
        rawCW * rate.cacheWritePerM
      ) / 1e6;
      const savedUsd = Math.max(0, noCacheUsd - actualUsd);
      return {
        model: clean,
        key: rate.key,
        family: rate.family,
        matched: true,
        free: false,
        basis: 'exact',
        hitRate,
        noCacheUsd,
        actualUsd,
        savedUsd,
        savedCny: savedUsd * FX_CNY
      };
    }

    if (rawTotal > 0) {
      const mix = resolveMix(e.empiricalMix);
      const inT = rawTotal * mix.input;
      const crT = rawTotal * mix.cacheRead;
      const cwT = rawTotal * mix.cacheWrite;
      const outT = rawTotal * mix.output;
      const hitRate = cacheHitRate(crT, inT, cwT);
      if (!rate.matched) {
        return {
          model: clean,
          key: rate.key,
          family: rate.family,
          matched: false,
          free: rate.free,
          basis: 'unpriced',
          hitRate,
          noCacheUsd: 0,
          actualUsd: 0,
          savedUsd: 0,
          savedCny: 0
        };
      }
      if (rate.free) {
        return {
          model: clean,
          key: rate.key,
          family: rate.family,
          matched: true,
          free: true,
          basis: 'estimated',
          hitRate,
          noCacheUsd: 0,
          actualUsd: 0,
          savedUsd: 0,
          savedCny: 0
        };
      }
      const actualUsd = (
        inT * rate.inputPerM +
        outT * rate.outputPerM +
        crT * rate.cacheReadPerM +
        cwT * rate.cacheWritePerM
      ) / 1e6;
      const savedUsd = (crT * Math.max(0, rate.inputPerM - rate.cacheReadPerM)) / 1e6;
      const noCacheUsd = actualUsd + savedUsd;
      return {
        model: clean,
        key: rate.key,
        family: rate.family,
        matched: true,
        free: false,
        basis: 'estimated',
        hitRate,
        noCacheUsd,
        actualUsd,
        savedUsd,
        savedCny: savedUsd * FX_CNY
      };
    }

    return {
      model: clean,
      key: rate.key,
      family: rate.family,
      matched: rate.matched,
      free: rate.free,
      basis: rate.matched ? 'exact' : 'unpriced',
      hitRate: null,
      noCacheUsd: 0,
      actualUsd: 0,
      savedUsd: 0,
      savedCny: 0
    };
  }

  function formatUsd(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '$0';
    if (n < 0.01) return '<$0.01';
    if (n < 1000) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function formatCny(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '¥0';
    if (n < 0.1) return '<¥0.1';
    if (n < 100) return '¥' + n.toFixed(2);
    if (n < 10000) return '¥' + Math.round(n).toLocaleString('zh-CN');
    return '¥' + (n / 1e4).toFixed(2) + ' 万';
  }

  function formatTokens(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return Math.round(n).toLocaleString('zh-CN');
  }

  function trimRate(v) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return '0';
    if (v >= 10) return Number(v.toFixed(1)).toString();
    if (v >= 1) return Number(v.toFixed(2)).toString();
    return Number(v.toFixed(3)).toString();
  }

  function formatUnitPrice(rate) {
    if (!rate || !rate.matched) return '未定价';
    if (rate.free && !rate.inputPerM && !rate.outputPerM) return '免费档';
    return '$' + trimRate(rate.inputPerM) + ' / $' + trimRate(rate.outputPerM);
  }

  globalThis.WrappedPricing = Object.freeze({
    FX_CNY,
    source: SOURCE,
    updated: UPDATED,
    blendRatio: BLEND_RATIO,
    catalog: CATALOG,
    cleanModel,
    family,
    isKnown,
    lookup,
    estimate,
    cacheHitRate,
    cacheSavings,
    formatUsd,
    formatCny,
    formatTokens,
    formatUnitPrice
  });
})();
