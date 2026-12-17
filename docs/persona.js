// Pure offline persona critique, Web craft advisor and privacy manifesto.
// Read-only aggregate analysis only: zero network calls, zero storage, zero raw logs.
(() => {
  'use strict';

  const FX_CNY = 7.25;
  const INT_FMT = new Intl.NumberFormat('zh-CN');
  const ONE_DEC = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });

  const RADAR_LABELS = new Set([
    '智能体', '桌面系统', '交互设计', '后端云端', '移动设备', '模型评测', '影音创作', '自动化'
  ]);
  const INTENT_LABELS = new Set([
    '查资料', '做功能', '改细节', '排故障', '做验证', '做内容', '发上线', '发布部署'
  ]);
  const TOPIC_LABELS = new Set([
    '界面设计', '代码工程', '模型与智能体', '视频与图像', '自动化', '写作与研究', '产品与运营', '环境与设备'
  ]);
  const PHRASE_LABELS = new Set([
    '继续', '看看', '帮我', '能不能', '可不可以', '可以吗', '我觉得', '我希望', '我想', '再来',
    '试试', '确认一下', '检查一下', '看一下', '优化一下', '再改', '为什么', '怎么做', '有没有',
    '不要', '注意', '先把', '直接', '再就是',
    'please', 'can you', 'let’s', "let's", 'continue', 'could you', 'make sure', 'how do'
  ]);

  const num = value => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const int = value => Math.trunc(num(value));
  const fmt = value => INT_FMT.format(Math.round(num(value)));
  const fmtDec = value => ONE_DEC.format(num(value));
  const pct = (part, whole) => {
    if (!(whole > 0) || !(part > 0)) return '0%';
    const ratio = part / whole;
    if (ratio < 0.005) return '不到 1%';
    return Math.round(ratio * 100) + '%';
  };
  const pctPrecise = (part, whole) => {
    if (!(whole > 0) || !(part > 0)) return '0%';
    const p = (part / whole) * 100;
    if (p < 0.1) return '不到 0.1%';
    return (p < 10 ? p.toFixed(1) : Math.round(p).toString()) + '%';
  };
  const fmtTokens = value => {
    const n = num(value);
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return fmt(n);
  };
  const fmtChars = value => {
    const n = num(value);
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万字';
    return fmt(n) + ' 字';
  };
  const fmtUsd = value => {
    const n = num(value);
    if (n >= 1000) return '$' + INT_FMT.format(Math.round(n));
    if (n >= 10) return '$' + n.toFixed(1);
    return '$' + n.toFixed(2);
  };
  const fmtCny = usd => {
    const cny = num(usd) * FX_CNY;
    if (cny >= 1e4) return '¥' + (cny / 1e4).toFixed(1) + ' 万';
    return '¥' + INT_FMT.format(Math.round(cny));
  };

  function safePhrase(raw) {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.trim().replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ');
    if (!cleaned || [...cleaned].length > 36) return '';
    if (/[~/\\<>`]|https?:|javascript:|file:|(?:^|\s)(?:Users|Volumes|home|etc|var)(?:\s|$)/i.test(cleaned)) {
      return '';
    }
    return cleaned;
  }

  function safeList(raw, allowed, limit = 8) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const item of raw.slice(0, 40)) {
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      const count = int(item?.count);
      if (!name || !count) continue;
      if (allowed && !allowed.has(name)) continue;
      out.push({ name, count });
      if (out.length >= limit) break;
    }
    return out;
  }

  const REF_MAP = Object.freeze({
    mdn: Object.freeze({
      id: 'mdn',
      group: '设计系统与 UI 工艺',
      name: 'MDN Web Docs',
      url: 'https://developer.mozilla.org/',
      why: 'Web 平台原生语义化 HTML、CSS 布局与浏览器标准权威参考'
    }),
    webdev: Object.freeze({
      id: 'webdev',
      group: '设计系统与 UI 工艺',
      name: 'web.dev',
      url: 'https://web.dev/',
      why: 'Google 现代 Web 工程、渲染架构、响应速度与渐进增强实践指南'
    }),
    ariaApg: Object.freeze({
      id: 'ariaApg',
      group: '设计系统与 UI 工艺',
      name: 'WAI-ARIA APG',
      url: 'https://www.w3.org/WAI/ARIA/apg/',
      why: 'W3C 交互组件键盘导航、焦点管理与 ARIA 状态机官方范式'
    }),
    refactoringUi: Object.freeze({
      id: 'refactoringUi',
      group: '设计系统与 UI 工艺',
      name: 'Refactoring UI',
      url: 'https://www.refactoringui.com/',
      why: '用排版层级、留白与克制配色替代冗余边框和卡片堆砌的界面实战法则'
    }),
    everyLayout: Object.freeze({
      id: 'everyLayout',
      group: '设计系统与 UI 工艺',
      name: 'Every Layout',
      url: 'https://every-layout.dev/',
      why: '基于内在尺寸与布局原语构建零脆弱断点的响应式排版系统'
    }),
    playwright: Object.freeze({
      id: 'playwright',
      group: '前端测试、性能与无障碍',
      name: 'Playwright Docs',
      url: 'https://playwright.dev/',
      why: '跨浏览器真实交互闭环、多视口截图与回归断言自动化标准'
    }),
    wcag: Object.freeze({
      id: 'wcag',
      group: '前端测试、性能与无障碍',
      name: 'WCAG 2.2',
      url: 'https://www.w3.org/TR/WCAG22/',
      why: '对比度、焦点可见性与 44px 触控目标尺寸的国际无障碍基线'
    }),
    cwv: Object.freeze({
      id: 'cwv',
      group: '前端测试、性能与无障碍',
      name: 'Core Web Vitals',
      url: 'https://web.dev/articles/vitals',
      why: 'LCP / INP / CLS 核心体验指标与真实首屏交互流畅度优化手册'
    }),
    anthropicAgents: Object.freeze({
      id: 'anthropicAgents',
      group: '智能体与上下文工程',
      name: 'Anthropic — Building Effective Agents',
      url: 'https://www.anthropic.com/research/building-effective-agents',
      why: '简洁工作流编排、阶段验证闭环与上下文边界控制的实战架构指南'
    }),
    openaiPrompt: Object.freeze({
      id: 'openaiPrompt',
      group: '智能体与上下文工程',
      name: 'OpenAI Prompt Engineering',
      url: 'https://platform.openai.com/docs/guides/prompt-engineering',
      why: '结构化规格拆解、显式验收条件与减少无效多轮拉扯的提示工程指南'
    })
  });

  const references = Object.freeze(Object.values(REF_MAP));

  const modes = Object.freeze([
    Object.freeze({
      id: 'roast',
      label: '口喷锐评',
      shortLabel: '口喷锐评',
      badge: 'xQc 连珠炮 × 土豆姐毒舌',
      subtitle: '高能量直球吐槽 + 精准死穴拆穿，句句带你的真实统计数字'
    }),
    Object.freeze({
      id: 'editorial',
      label: '冷静复盘',
      shortLabel: '冷静复盘',
      badge: '理性工程诊断',
      subtitle: '克制、可落地的行为结构分析与协作节奏复盘'
    })
  ]);

  const privacy = Object.freeze({
    eyebrow: 'PRIVACY & STATIC HOSTING GUARANTEE',
    title: '本地智能体离线分析，线上只托管只读汇总报告。',
    summary: '你的原始对话记录永远不离开本机。在线页面只是一份经本人核对的静态成品，即便你也部署同款展示页，托管的依然只有最终报告，本地数据绝不泄露。',
    cspBadge: "CSP connect-src 'none' · 零上传接口 · 零后端数据库 · 零原始对话日志",
    pillars: Object.freeze([
      Object.freeze({
        index: '01',
        id: 'local-agent',
        title: '全部由本地智能体分析',
        badge: '100% 本机离线解析',
        body: '原始对话记录只在本机由你自己的智能体和离线脚本解析统计，不经过本站服务器，不要求账号，也不索取任何 API 密钥。'
      }),
      Object.freeze({
        index: '02',
        id: 'readonly-static',
        title: '当前页面仅是「公开托管的只读报告」',
        badge: "CSP connect-src 'none'",
        body: '你看到的网页只是作者本人审查后决定公开的一份静态汇总成品：页面强制 connect-src \'none\'，无上传接口、无数据库，也不包含任何原始对话日志。'
      }),
      Object.freeze({
        index: '03',
        id: 'safe-self-host',
        title: '即使你也托管同款网站，也只托管最终报告，本地数据绝不泄露',
        badge: '只传成品 · 原档留本机',
        body: '如果你想部署自己的线上分享页，放上去的仅仅是你本人核对过的只读 HTML 汇总报告；你的本机聊天记录、项目路径与私密上下文永远留在本地，不会被上传或泄露。'
      })
    ])
  });

  function pickRef(ref) {
    return Object.freeze({ name: ref.name, url: ref.url, why: ref.why });
  }

  function extract(report) {
    const r = report && typeof report === 'object' ? report : {};
    const ins = r.insights && typeof r.insights === 'object' ? r.insights : {};
    const arc = r.archive && typeof r.archive === 'object' ? r.archive : {};

    const year = int(r.year) || 2026;
    const total = int(r.total);
    const days = int(r.days);
    const sessions = int(r.sessions);
    const createdSessions = Math.max(
      sessions,
      int(arc.totalSessions) || int(arc.sessions) || int(ins.createdSessions) || int(r.createdSessions) || sessions
    );
    const longest = int(r.longest);
    const streak = int(r.streak);

    const depth = Array.from({ length: 4 }, (_, i) => int(r.depth?.[i]));
    const oneShot = depth[0];
    const deepSessions = depth[3];
    const deepInputs = int(ins.deepInputs);
    const oneShotRate = sessions > 0 ? oneShot / sessions : 0;
    const deepSessionRate = sessions > 0 ? deepSessions / sessions : 0;
    const deepInputRate = total > 0 ? deepInputs / total : 0;

    const hours = Array.from({ length: 24 }, (_, i) => int(r.hours?.[i]));
    const computedNight = hours[23] + hours[0] + hours[1] + hours[2] + hours[3] + hours[4];
    const night = int(ins.night) || computedNight;
    const nightRate = total > 0 ? night / total : 0;
    const peakHour = hours.reduce((best, value, i, arr) => (value > arr[best] ? i : best), 0);

    const multiDay = int(ins.multiDay);
    const medianTurns = num(ins.median);
    const medianLength = num(ins.medianLength);
    const totalChars = int(ins.totalChars) || int(arc.totalChars) || int(r.totalChars);
    const totalWords = int(ins.totalWords) || int(arc.totalWords) || int(r.totalWords);
    const avgLength = num(ins.avgLength) || (totalChars > 0 && total > 0 ? Math.round(totalChars / total) : 0);

    const nudges = int(ins.nudges);
    const repeat = int(ins.repeat);
    const phrases = safeList(ins.phrases, PHRASE_LABELS, 6);
    const zhContinue = phrases.find(p => p.name === '继续')?.count || 0;
    const enContinue = phrases.find(p => p.name.toLowerCase() === 'continue')?.count || 0;
    const topPhrase = phrases[0] || null;

    const rawSig = r.signature || ins.signature;
    const sigText = safePhrase(rawSig?.phrase);
    const signature = sigText && int(rawSig?.count) > 0
      ? Object.freeze({
        phrase: sigText,
        count: int(rawSig.count),
        sessions: Math.max(1, int(rawSig.sessions))
      })
      : null;

    const radar = safeList(ins.radar, RADAR_LABELS, 8);
    const radarSorted = radar.slice().sort((a, b) => b.count - a.count);
    const radarTotal = radar.reduce((sum, item) => sum + item.count, 0);
    const axis = name => radar.find(item => item.name === name)?.count || 0;

    const intents = safeList(ins.intents, INTENT_LABELS, 7);
    const intent = name => intents.find(item => item.name === name)?.count || 0;
    const topics = safeList(ins.topics, TOPIC_LABELS, 8);
    const topic = name => topics.find(item => item.name === name)?.count || 0;

    const tools = (Array.isArray(r.tools) ? r.tools : [])
      .map(item => ({ name: safePhrase(item?.name), count: int(item?.count) }))
      .filter(item => item.name && item.count > 0);
    const toolCount = tools.length;
    const topTool = tools[0] || null;

    const tokens = num(arc.tokens) || num(ins.tokens) || num(r.tokens);
    const peakTokens = num(arc.peak) || num(arc.peakTokens) || num(ins.peakTokens) || num(r.peakTokens);
    const tokenSessions = int(arc.withTokens) || int(ins.tokenSessions);
    const modelList = Array.isArray(arc.models) && arc.models.length
      ? arc.models
      : (Array.isArray(ins.models) ? ins.models : []);
    const modelCount = modelList.filter(item => item && (num(item.count) > 0 || num(item.tokens) > 0)).length;
    let totalCostUsd = num(arc.totalCostUsd) || num(ins.totalCostUsd) || num(r.totalCostUsd);
    if (!totalCostUsd && modelList.length) {
      const summed = modelList.reduce((acc, item) => acc + num(item?.costUsd ?? item?.usd), 0);
      if (summed > 0) totalCostUsd = summed;
    }

    const months = Array.from({ length: 12 }, (_, i) => int(r.months?.[i]));
    const activeMonths = months.filter(Boolean).length;
    const orderedMonths = months.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n);
    const topTwoMonthShare = total > 0 && orderedMonths.length >= 2
      ? (orderedMonths[0].n + orderedMonths[1].n) / total
      : 0;

    return {
      year, total, days, sessions, createdSessions, longest, streak,
      depth, oneShot, oneShotRate, deepSessions, deepSessionRate, deepInputs, deepInputRate,
      hours, night, nightRate, peakHour, multiDay, medianTurns, medianLength,
      totalChars, totalWords, avgLength, nudges, repeat, phrases, zhContinue, enContinue,
      topPhrase, signature, radar, radarSorted, radarTotal, axis,
      intents, intent, topics, topic, tools, toolCount, topTool,
      tokens, peakTokens, tokenSessions, modelCount, totalCostUsd,
      projects: int(ins.projects), agents: int(ins.agents),
      activeMonths, topTwoMonthShare
    };
  }

  function buildArchetype(m) {
    const topAxis = m.radarSorted[0]?.name || '';
    const secondAxis = m.radarSorted[1]?.name || '';
    const topAxesNames = m.radarSorted.slice(0, 3).map(item => item.name);
    const topIntent = m.intents[0]?.name || '';
    const detailCount = m.intent('改细节');
    const verifyCount = m.intent('做验证');
    const buildCount = m.intent('做功能');
    const uiCount = m.axis('交互设计') + m.topic('界面设计');
    const agentCount = m.axis('智能体');
    const autoCount = m.axis('自动化');
    const backendCount = m.axis('后端云端') + m.axis('桌面系统') + m.axis('移动设备');
    const contentCount = m.axis('影音创作') + m.axis('模型评测') + m.topic('写作与研究');
    const isNightOwl = m.night >= 15 && m.nightRate >= 0.18;
    const isDeepIterator = (
      (m.longest >= 60 || m.deepInputRate >= 0.35) &&
      (agentCount > 0 || autoCount > 0 || detailCount >= 30 || verifyCount >= 30) &&
      (m.zhContinue >= 50 || m.nudges >= 20 || Boolean(m.signature) || detailCount >= 80)
    );
    const isWebCraft = (
      topAxis === '交互设计' ||
      (secondAxis === '交互设计' && m.radarTotal > 0 && m.axis('交互设计') / m.radarTotal >= 0.16) ||
      (m.topics[0]?.name === '界面设计' && uiCount >= 10)
    );
    const isQuickShot = m.sessions >= 5 && m.oneShotRate >= 0.72 && m.longest <= 20;
    const isInfra = ['后端云端', '桌面系统', '移动设备', '自动化'].includes(topAxis);
    const isResearchCreator = (
      ['影音创作', '模型评测'].includes(topAxis) ||
      ['做内容', '查资料'].includes(topIntent) && contentCount >= uiCount && contentCount >= backendCount
    );

    let id = 'steady-builder';
    let kicker = 'AI COLLABORATION ARCHETYPE';
    let title = '克制务实的 AI 协作探索者';
    let subtitle = '';

    if (isDeepIterator) {
      id = 'detail-architect';
      kicker = 'ARCHETYPE · DEEP ITERATOR';
      title = isNightOwl ? '死磕细节的深夜架构指挥官' : '死磕细节的多智能体架构指挥官';
      const parts = [];
      if (m.longest >= 20) parts.push('单场拉满 ' + fmt(m.longest) + ' 轮');
      if (m.tokens >= 1e6) parts.push('累计吞吐 ' + fmtTokens(m.tokens) + ' Token');
      else if (m.totalChars >= 1e4) parts.push('累计输入 ' + fmtChars(m.totalChars));
      else if (m.total > 0) parts.push('全年发出 ' + fmt(m.total) + ' 条指令');
      const focus = [detailCount && '改细节', verifyCount && '做验证', uiCount && '交互打磨'].filter(Boolean).slice(0, 2);
      const toolPart = m.toolCount >= 3 ? '横跨 ' + fmt(m.toolCount) + ' 款工具' : '高频多轮迭代';
      subtitle = parts.join('、') + '，' + toolPart + '，把' + (focus.length ? '「' + focus.join('」与「') + '」' : '工程验证') + '焊成日常流水线。';
    } else if (isWebCraft) {
      id = 'web-craftsperson';
      kicker = 'ARCHETYPE · WEB CRAFTSPERSON';
      title = isNightOwl ? '深夜像素洁癖型 Web 工匠' : '死磕手感的 Web 交互工匠';
      subtitle = '交互与界面方向命中 ' + fmt(m.axis('交互设计') || m.topic('界面设计')) + ' 条' +
        (m.longest >= 10 ? '，单场最深打磨 ' + fmt(m.longest) + ' 轮' : '') +
        '，对排版层级、交互反馈与视觉完成度自带显微镜。';
    } else if (isQuickShot) {
      id = 'quickshot-explorer';
      kicker = 'ARCHETYPE · QUICK-SHOT SNIPER';
      title = '即问即走的闪电狙击手';
      subtitle = pct(m.oneShot, m.sessions) + ' 的会话在一轮内收兵，累计 ' + fmt(m.total) + ' 次输入，擅长把 AI 当高响应外脑，拿完答案立刻切回实战。';
    } else if (isInfra) {
      id = 'infra-commander';
      kicker = 'ARCHETYPE · SYSTEMS COMMANDER';
      title = topAxis === '自动化' || topAxis === '桌面系统' ? '命令行常驻的系统自动化指挥官' : '全栈排障与架构拆弹手';
      subtitle = '重心落在「' + topAxesNames.slice(0, 2).join(' × ') + '」，共推进 ' + fmt(m.sessions) + ' 场对话' +
        (buildCount + verifyCount > 0 ? '，构建与验证并重。' : '，偏好用清晰脚本和确定性流程解决问题。');
    } else if (isResearchCreator) {
      id = 'research-creator';
      kicker = 'ARCHETYPE · RESEARCH CURATOR';
      title = topAxis === '模型评测' ? '模型实测型研究策展人' : '高产内容与研究策展人';
      subtitle = '围绕「' + (topAxesNames[0] || topIntent || '研究与创作') + '」持续产出，累计 ' + fmt(m.total) + ' 条对话' +
        (m.totalChars >= 5000 ? '（约 ' + fmtChars(m.totalChars) + '）' : '') +
        '，把 AI 变成资料提炼与创意放大器。';
    } else if (agentCount > 0 || m.toolCount >= 4 || m.total >= 200) {
      id = 'agent-orchestrator';
      kicker = 'ARCHETYPE · AGENT ORCHESTRATOR';
      title = isNightOwl ? '夜行多线程 AI 编排师' : '多线程 AI 协作编排师';
      subtitle = '在 ' + Math.max(1, m.toolCount) + ' 款工具与 ' + fmt(m.sessions) + ' 场会话间并行推进，最长单场 ' + fmt(m.longest) + ' 轮，习惯把复杂工程拆给智能体协同交付。';
    } else {
      subtitle = m.total > 0
        ? '在 ' + Math.max(1, m.days) + ' 个活跃日里完成 ' + fmt(m.total) + ' 次输入、' + fmt(m.sessions) + ' 场对话，节奏克制清晰，正逐步沉淀自己的协作工作流。'
        : '导入本地对话记录后，将依据你的真实聚合指标实时生成专属协作人格画像。';
    }

    const traits = [];

    // Trait 1: Session depth & concentration
    if (m.deepSessions > 0 && m.deepInputRate >= 0.25) {
      traits.push({
        label: '攻坚集中度',
        value: pctPrecise(m.deepSessions, m.sessions) + ' 会话占 ' + pct(m.deepInputs, m.total) + ' 输入',
        detail: '共 ' + fmt(m.deepSessions) + ' 场 21+ 轮深聊，单场最长 ' + fmt(m.longest) + ' 轮' +
          (m.totalChars >= 1e4 ? ' · 累计输入 ' + fmtChars(m.totalChars) : '')
      });
    } else if (m.sessions > 0) {
      traits.push({
        label: '会话节奏',
        value: m.longest >= 10 ? '最长 ' + fmt(m.longest) + ' 轮' : '中位 ' + fmtDec(Math.max(1, m.medianTurns)) + ' 轮/场',
        detail: '共 ' + fmt(m.createdSessions) + ' 场总会话（' + fmt(m.sessions) + ' 场含文字输入）'
      });
    } else {
      traits.push({
        label: '会话节奏',
        value: '待导入数据',
        detail: '所有行为特征均在本机根据聚合指标实时计算'
      });
    }

    // Trait 2: Primary battleground & intent
    if (topAxesNames.length >= 2) {
      traits.push({
        label: '核心主战场',
        value: topAxesNames.slice(0, 3).join(' · '),
        detail: m.intents.length >= 2
          ? '高频动作「' + m.intents[0].name + '」(' + fmt(m.intents[0].count) + ') 与「' + m.intents[1].name + '」(' + fmt(m.intents[1].count) + ')'
          : '横跨多领域协作，消息覆盖 ' + fmt(m.radarSorted.length) + ' 个方向'
      });
    } else if (m.intents.length > 0) {
      traits.push({
        label: '高频意图',
        value: m.intents.slice(0, 2).map(x => x.name).join(' · '),
        detail: '「' + m.intents[0].name + '」命中 ' + fmt(m.intents[0].count) + ' 次'
      });
    } else {
      traits.push({
        label: '工具与规模',
        value: m.toolCount > 0 ? fmt(m.toolCount) + ' 款协作工具' : '离线分析模式',
        detail: m.topTool ? '主力工具为 ' + m.topTool.name + '（' + fmt(m.topTool.count) + ' 条）' : '支持多工具本地日志汇总'
      });
    }

    // Trait 3: Signature habit / scale / night rhythm
    if (m.zhContinue >= 50 || m.signature) {
      const val = m.zhContinue >= 50 && m.signature
        ? fmt(m.zhContinue) + '×「继续」· ' + fmt(m.signature.count) + '× 招牌句'
        : m.signature
          ? fmt(m.signature.count) + '×「' + m.signature.phrase + '」'
          : fmt(m.zhContinue) + '×「继续」';
      traits.push({
        label: '标志性口癖',
        value: val,
        detail: m.tokens >= 1e7
          ? '累计 ' + fmtTokens(m.tokens) + ' Token' + (isNightOwl ? ' · 深夜占比 ' + pct(m.night, m.total) : '')
          : (isNightOwl ? '23:00–05:00 深夜发出 ' + fmt(m.night) + ' 条（' + pct(m.night, m.total) + '）' : '短促推进与精细打磨并存')
      });
    } else if (m.tokens >= 1e6) {
      traits.push({
        label: '算力吞吐',
        value: fmtTokens(m.tokens) + ' Token',
        detail: (m.totalCostUsd > 0 ? '按 LiteLLM 估值约 ' + fmtUsd(m.totalCostUsd) + ' · ' : '') + '覆盖 ' + fmt(m.tokenSessions) + ' 场用量会话'
      });
    } else if (isNightOwl) {
      traits.push({
        label: '作息节拍',
        value: pct(m.night, m.total) + ' 深夜活跃',
        detail: '23:00–05:00 累计发出 ' + fmt(m.night) + ' 条输入，峰值在 ' + String(m.peakHour).padStart(2, '0') + ':00'
      });
    } else {
      traits.push({
        label: '表达密度',
        value: m.totalChars > 0 ? fmtChars(m.totalChars) : (m.medianLength > 0 ? '中位 ' + fmt(m.medianLength) + ' 字/条' : '轻量起步'),
        detail: m.streak >= 3 ? '最长连续活跃 ' + fmt(m.streak) + ' 天' : '以简洁直接的指令风格为主'
      });
    }

    return Object.freeze({
      id,
      kicker,
      title,
      subtitle,
      traits: Object.freeze(traits.map(Object.freeze))
    });
  }

  function buildCritiques(m) {
    const candidates = [];

    // 1. Rapid-fire "继续" / nudge / top phrase (xQc style)
    if (m.zhContinue >= 10 || m.enContinue >= 10 || m.nudges >= 5) {
      const continueTotal = m.zhContinue + m.enContinue;
      const metricParts = [];
      if (m.zhContinue > 0) metricParts.push(fmt(m.zhContinue) + '×「继续」');
      if (m.enContinue > 0) metricParts.push(fmt(m.enContinue) + '× continue');
      if (m.nudges > 0) metricParts.push(fmt(m.nudges) + ' 次纯催更');
      const metric = metricParts.slice(0, 2).join(' · ');

      const phraseDetail = [
        m.zhContinue > 0 ? fmt(m.zhContinue) + ' 次「继续」' : '',
        m.enContinue > 0 ? fmt(m.enContinue) + ' 次「continue」' : '',
        m.nudges > 0 ? '还有 ' + fmt(m.nudges) + ' 次整条消息就甩一个催进度短词' : ''
      ].filter(Boolean).join('、');

      candidates.push({
        id: 'nudge-machine',
        score: 100 + Math.min(40, continueTotal / 20),
        roast: {
          id: 'nudge-machine',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 催更成瘾',
          metric,
          headline: '兄弟，你键盘上是不是只剩「继续」和回车两个键了？',
          body: '等一下等一下——' + phraseDetail + '？！聊天框在你手里根本不是对话框，是加特林式电报发报机。AI 刚把上一句标点打完喘半口气，你反手就是一个「继续继续继续」，连标点符号都舍不得多给半个，模型看了都想连夜申请工伤鉴定——我怀疑你是在白嫖他的 Flash 免费额度。',
          highlights: Object.freeze(['白嫖'])
        },
        editorial: {
          id: 'nudge-machine',
          voice: '冷静复盘',
          tag: '交互节奏 · ' + metric,
          kicker: '交互节奏 · 短促续聊',
          metric,
          headline: '高频率单步推进，把过程控制权牢牢留在人工手里',
          body: '短消息中高频出现推进口令（' + metricParts.join('，') + '），说明你偏好小步快跑、随时介入纠偏。这种方式能降低大步跑偏的风险，但会增加往返轮次与上下文重复开销；给指令补一句明确的“做到什么验收标准再停”，能省掉一大半机械续聊。'
        }
      });
    } else if (m.topPhrase && m.topPhrase.count >= 3) {
      const metric = fmt(m.topPhrase.count) + '×「' + m.topPhrase.name + '」';
      candidates.push({
        id: 'top-phrase',
        score: 72,
        roast: {
          id: 'top-phrase',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 高频口癖',
          metric,
          headline: '「' + m.topPhrase.name + '」刷了 ' + fmt(m.topPhrase.count) + ' 次，AI 都听出条件反射了',
          body: '等一下——你短消息里出现最勤的居然是「' + m.topPhrase.name + '」，一共 ' + fmt(m.topPhrase.count) + ' 次！每次发完都自带固定开场白，AI 一看到这几个字不用读后文，GPU 风扇就已经提前进入战备转速。'
        },
        editorial: {
          id: 'top-phrase',
          voice: '冷静复盘',
          tag: '表达习惯 · ' + metric,
          kicker: '表达习惯 · 高频起手式',
          metric,
          headline: '固定起手式体现了稳定、直接的指令风格',
          body: '在不超过 120 字的短消息中，「' + m.topPhrase.name + '」累计出现 ' + fmt(m.topPhrase.count) + ' 次。固定口令说明你的工作流很紧凑，将高频请求进一步沉淀成带输入槽位的短模板，可以减少重复表述。'
        }
      });
    }

    // 2. Signature detail obsession / "改细节" surgical callout (土豆姐 deadpan style)
    const detailCount = m.intent('改细节');
    const verifyCount = m.intent('做验证');
    if (m.signature) {
      const metric = fmt(m.signature.count) + '× 招牌口令' + (detailCount ? ' · ' + fmt(detailCount) + ' 次改细节' : '');
      const isOptimizeSig = /细节|优化/.test(m.signature.phrase);
      candidates.push({
        id: 'detail-perfectionist',
        score: 98,
        roast: {
          id: 'detail-perfectionist',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · ' + fmt(m.signature.count) + '× 招牌句',
          kicker: '毒舌补刀 · 显微镜成精',
          metric,
          headline: isOptimizeSig
            ? '「' + m.signature.phrase + '」连刷 ' + fmt(m.signature.count) + ' 次——细节优化完了，上下文窗口也快原地飞升了'
            : '「' + m.signature.phrase + '」一字不改复读 ' + fmt(m.signature.count) + ' 次，AI 都快背诵全文了',
          body: '我就问一句：一句话原封不动在 ' + fmt(m.signature.sessions) + ' 场对话里敲了 ' + fmt(m.signature.count) + ' 次' +
            (detailCount > 0 ? '，全年光「改细节」就干掉 ' + fmt(detailCount) + ' 轮' : '') +
            (verifyCount > 0 ? '、顺手再插 ' + fmt(verifyCount) + ' 轮「做验证」' : '') +
            '。别人用 AI 是交差，你是在给像素和边界条件做微创精雕——AI 但凡漏改 1px，下一秒就得被你拎回重考。'
        },
        editorial: {
          id: 'detail-perfectionist',
          voice: '冷静复盘',
          tag: '打磨惯性 · ' + fmt(m.signature.count) + '× 招牌句',
          kicker: '质量倾向 · 精细打磨',
          metric,
          headline: '高强度的微调与复核拉高了交付上限，也提高了边际成本',
          body: '「' + m.signature.phrase + '」在 ' + fmt(m.signature.sessions) + ' 场对话中完整重复 ' + fmt(m.signature.count) + ' 次' +
            (detailCount > 0 ? '，与 ' + fmt(detailCount) + ' 次「改细节」意图高度呼应' : '') +
            '。这种严谨度适合关键模块与对外页面，但建议在进入微调前先锁定 3 条硬验收线，避免在低收益细节上反复拉扯。'
        }
      });
    } else if (detailCount >= 15) {
      const metric = fmt(detailCount) + ' 次改细节' + (verifyCount >= 10 ? ' · ' + fmt(verifyCount) + ' 次做验证' : '');
      candidates.push({
        id: 'detail-loop',
        score: 88,
        roast: {
          id: 'detail-loop',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · ' + fmt(detailCount) + ' 次改细节',
          kicker: '毒舌补刀 · 精雕细琢',
          metric,
          headline: fmt(detailCount) + ' 次「改细节」，AI 交的每一版初稿在你眼里都是毛坯房',
          body: '统计很诚实：你全年把 ' + fmt(detailCount) + ' 条消息砸在「改细节」上' +
            (verifyCount >= 10 ? '，外加 ' + fmt(verifyCount) + ' 次「做验证」盯梢验收' : '') +
            '。对大多数人来说跑通就叫完工，对你来说跑通只是第一轮质检的入场券。'
        },
        editorial: {
          id: 'detail-loop',
          voice: '冷静复盘',
          tag: '质量闭环 · ' + fmt(detailCount) + ' 次改细节',
          kicker: '质量闭环 · 迭代打磨',
          metric,
          headline: '「改细节」居于核心意图，体现明显的成品导向',
          body: '共有 ' + fmt(detailCount) + ' 条输入聚焦于微调与完善' +
            (verifyCount >= 10 ? '，并配合 ' + fmt(verifyCount) + ' 次核查验收' : '') +
            '。如果把视觉规范、组件约束与自动化校验前置到第一轮提示，就能把重复修补转化为一次到位。'
        }
      });
    }

    // 3. Deep session marathon & bimodal pull (土豆姐 deadpan style)
    if (m.deepSessions >= 1 && m.deepInputRate >= 0.25 && m.sessions >= 5) {
      const sessionPct = pctPrecise(m.deepSessions, m.sessions);
      const inputPct = pct(m.deepInputs, m.total);
      const forgetTurn = Math.max(12, Math.min(m.longest - 1, Math.round(m.longest * 0.7)));
      const metric = sessionPct + ' 会话吃掉 ' + inputPct + ' 输入 · 最长 ' + fmt(m.longest) + ' 轮';
      candidates.push({
        id: 'marathon-pull',
        score: 96,
        roast: {
          id: 'marathon-pull',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · 最长 ' + fmt(m.longest) + ' 轮',
          kicker: '毒舌补刀 · 超长拉扯',
          metric,
          headline: inputPct + ' 的输入砸在 ' + sessionPct + ' 的超长会话里，跟 AI 谈恋爱都没这么能拉扯',
          body: '一边有 ' + fmt(m.oneShot) + ' 场（' + pct(m.oneShot, m.sessions) + '）问完一句就提桶跑路，另一边仅仅 ' + fmt(m.deepSessions) + ' 场 21 轮以上的马拉松就吃掉 ' + inputPct + ' 的对话量，最长单场干到 ' + fmt(m.longest) + ' 轮' +
            (m.multiDay >= 5 ? '，还有 ' + fmt(m.multiDay) + ' 场直接跨天续命' : '') +
            '。上下文窗口被你拉成清明上河图，模型第 ' + fmt(forgetTurn) + ' 轮早忘了开场白，你第 ' + fmt(m.longest) + ' 轮还在深情追问。'
        },
        editorial: {
          id: 'marathon-pull',
          voice: '冷静复盘',
          tag: '会话结构 · 最长 ' + fmt(m.longest) + ' 轮',
          kicker: '会话结构 · 极端双峰',
          metric,
          headline: '单轮速查与超长攻坚并存，长对话的上下文衰减值得重点治理',
          body: '1 轮短对话占 ' + pct(m.oneShot, m.sessions) + '（' + fmt(m.oneShot) + ' 场），而 ' + fmt(m.deepSessions) + ' 场超过 20 轮的深聊（占 ' + sessionPct + '）承载了 ' + inputPct + ' 的输入，单场最长 ' + fmt(m.longest) + ' 轮' +
            (m.multiDay >= 2 ? '，跨日会话 ' + fmt(m.multiDay) + ' 场' : '') +
            '。复杂任务建议每完成一个里程碑输出摘要快照并切开新会话，以控制上下文噪音与 Token 膨胀。'
        }
      });
    } else if (m.longest >= 15) {
      const metric = '单场最长 ' + fmt(m.longest) + ' 轮';
      candidates.push({
        id: 'long-thread',
        score: 76,
        roast: {
          id: 'long-thread',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · ' + metric,
          kicker: '毒舌补刀 · 单场长跑',
          metric,
          headline: '单场连聊 ' + fmt(m.longest) + ' 轮，真把一个窗口当成一辈子的工位了',
          body: '别人都习惯问题一多就另起新对话，你偏要在同一个线程里连打 ' + fmt(m.longest) + ' 轮硬仗。上下文越滚越厚，模型一边翻老黄历一边干活，居然还能被你压榨出结果，多少有点毅力在身上。'
        },
        editorial: {
          id: 'long-thread',
          voice: '冷静复盘',
          tag: '会话深度 · ' + metric,
          kicker: '会话深度 · 连续推进',
          metric,
          headline: '具备深度多轮攻坚习惯，适合引入阶段性检查点',
          body: '单场最长达到 ' + fmt(m.longest) + ' 轮，说明你在复杂任务上习惯连续推进而非碎片切换。每 15–20 轮整理一次阶段结论与剩余待办，能显著降低长文遗忘。'
        }
      });
    }

    // 4. Token scale / valuation / multi-tool / night owl (xQc rapid-fire disbelief style)
    if (m.tokens >= 1e7) {
      const costRoast = m.totalCostUsd > 0
        ? '（按 LiteLLM 公开单价折算约 ' + fmtUsd(m.totalCostUsd) + ' / ' + fmtCny(m.totalCostUsd) + '）'
        : '';
      const toolClause = m.toolCount >= 3 ? '前后轮换 ' + fmt(m.toolCount) + ' 个 AI 工具' : '全程高负载输出';
      const nightClause = m.night >= 15 && m.nightRate >= 0.15
        ? '，外加 ' + pct(m.night, m.total) + '（' + fmt(m.night) + ' 条）的消息发在 23:00 到凌晨 5 点'
        : '';
      const createdNote = m.createdSessions > m.sessions
        ? '，后台连委派带文字一共攒了 ' + fmt(m.createdSessions) + ' 场会话'
        : '';
      const metric = fmtTokens(m.tokens) + ' Token' + (m.toolCount >= 3 ? ' · ' + fmt(m.toolCount) + ' 款工具' : '');

      candidates.push({
        id: 'token-furnace',
        score: 94,
        roast: {
          id: 'token-furnace',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + fmtTokens(m.tokens) + ' Token',
          kicker: '连珠炮 · 算力黑洞',
          metric,
          headline: fmtTokens(m.tokens) + ' Token 配 ' + Math.max(1, m.toolCount) + ' 个工具，你是把机房当自家地暖烧吗？',
          body: '等等谁来算算这笔账——累计干掉 ' + fmtTokens(m.tokens) + ' Token' +
            (m.peakTokens > 0 ? '，单场峰值直接干到 ' + fmtTokens(m.peakTokens) : '') +
            costRoast + '，' + toolClause + createdNote + nightClause +
            '！别人是在用 AI 写需求，你这是在给全网大模型做极限压测顺便熬穿地球自转。'
        },
        editorial: {
          id: 'token-furnace',
          voice: '冷静复盘',
          tag: '算力规模 · ' + fmtTokens(m.tokens) + ' Token',
          kicker: '算力规模 · 吞吐与成本',
          metric,
          headline: '已进入重度吞吐区间，缓存命中与任务切分是降本增效核心',
          body: '已记录用量累计 ' + fmtTokens(m.tokens) + ' Token' +
            (m.peakTokens > 0 ? '（单场峰值 ' + fmtTokens(m.peakTokens) + '）' : '') +
            (m.totalCostUsd > 0 ? '，按 LiteLLM 参考单价估值约 ' + fmtUsd(m.totalCostUsd) + '（' + fmtCny(m.totalCostUsd) + '）' : '') +
            '，跨越 ' + Math.max(1, m.toolCount) + ' 款工具' +
            (m.createdSessions > m.sessions ? '与 ' + fmt(m.createdSessions) + ' 场原始会话' : '') +
            '。在该体量下，稳定前文缓存结构与减少冗余重试，比单纯更换模型更有收益。'
        }
      });
    } else if (m.night >= 15 && m.nightRate >= 0.18) {
      const metric = pct(m.night, m.total) + ' 深夜输入 · ' + fmt(m.night) + ' 条';
      candidates.push({
        id: 'night-owl',
        score: 86,
        roast: {
          id: 'night-owl',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · 深夜 ' + pct(m.night, m.total),
          kicker: '连珠炮 · 熬夜战神',
          metric,
          headline: '23 点到凌晨 5 点发了 ' + fmt(m.night) + ' 条，太阳下山才是你的开机键？',
          body: '等一下——全天 ' + pct(m.night, m.total) + ' 的对话都发生在大家睡觉的深夜，最猛的时段排在 ' + String(m.peakHour).padStart(2, '0') + ':00！AI 确实不用睡觉，但你这作息表拿去给咖啡因厂家看都要给你颁终身荣誉股东。'
        },
        editorial: {
          id: 'night-owl',
          voice: '冷静复盘',
          tag: '作息分布 · 深夜 ' + pct(m.night, m.total),
          kicker: '作息分布 · 夜间高频',
          metric,
          headline: '夜间集中产出明显，高风险改动建议留到次日清醒验收',
          body: '23:00 至 05:00 共发出 ' + fmt(m.night) + ' 条输入，占总量 ' + pct(m.night, m.total) + '。深夜免打扰环境适合深度构思，但临近收尾容易疲劳漏测；睡前让 AI 生成次日三项必查清单，比熬夜硬扛更稳妥。'
        }
      });
    } else if (m.totalChars >= 15000 || m.medianLength >= 100) {
      const metric = m.totalChars > 0 ? fmtChars(m.totalChars) : '中位 ' + fmt(m.medianLength) + ' 字/条';
      const novels = m.totalChars >= 50000 ? '，快赶上连写 ' + fmtDec(m.totalChars / 100000) + ' 本十万字长篇了' : '';
      candidates.push({
        id: 'prompt-novelist',
        score: 82,
        roast: {
          id: 'prompt-novelist',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 输入狂魔',
          metric,
          headline: '你往输入框里敲了 ' + metric + '，这是写提示词还是连载长篇小说？',
          body: '等等你先停手——累计输入 ' + metric + novels + '！别人在对话框里惜字如金，你直接把上下文背景、需求文档和吐槽全塞进回车键里，机械键盘轴体寿命有一半都是在这贡献的。'
        },
        editorial: {
          id: 'prompt-novelist',
          voice: '冷静复盘',
          tag: '表达体量 · ' + metric,
          kicker: '表达体量 · 详尽规格',
          metric,
          headline: '详尽上下文提升了单轮信息密度，可进一步模块化复用',
          body: '输入体量达到 ' + metric + '，说明你习惯把完整背景和约束直接交代给模型。把常反复粘贴的项目约定抽成独立规则文件或模板，能同时节省输入时间和上下文配额。'
        }
      });
    } else if (m.toolCount >= 4) {
      const metric = fmt(m.toolCount) + ' 款 AI 工具';
      candidates.push({
        id: 'tool-hopper',
        score: 80,
        roast: {
          id: 'tool-hopper',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 工具收藏家',
          metric,
          headline: '一年轮换 ' + fmt(m.toolCount) + ' 个 AI 工具，你桌面 Dock 比客机驾驶舱还满',
          body: '等一下——' + fmt(m.toolCount) + ' 款 AI 工具轮着上阵，主力 ' + (m.topTool?.name || '工具') + ' 扛下 ' + fmt(m.topTool?.count || 0) + ' 条，其余各个工具雨露均沾！新工具只要一发布你就立刻开测，生怕错过哪怕 1% 的生产力红利。'
        },
        editorial: {
          id: 'tool-hopper',
          voice: '冷静复盘',
          tag: '工具生态 · ' + metric,
          kicker: '工具生态 · 多入口协作',
          metric,
          headline: '跨多款 AI 工具作业，统一项目规范文件可降低切换损耗',
          body: '记录覆盖 ' + fmt(m.toolCount) + ' 款协作工具（主力为 ' + (m.topTool?.name || '本地工具') + '）。多入口并用能发挥各自长板，将核心规则和验收脚本沉淀在仓库内，能让不同工具保持一致输出标准。'
        }
      });
    }

    // 5. Fallback / supplementary cards so even sparse reports always get 3 crisp items!
    if (candidates.length < 3 && m.sessions > 0) {
      const metric = pct(m.oneShot, m.sessions) + ' 单轮会话';
      candidates.push({
        id: 'oneshot-tempo',
        score: 64,
        roast: {
          id: 'oneshot-tempo',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · ' + metric,
          kicker: '毒舌补刀 · 一击脱离',
          metric,
          headline: pct(m.oneShot, m.sessions) + ' 的对话一轮结束，主打一个“问完就撤，绝不留恋”',
          body: '一共 ' + fmt(m.sessions) + ' 场对话里，有 ' + fmt(m.oneShot) + ' 场发完第一句就原地结案。干脆是够干脆了，就是有时候刚热身完你就把窗口关了，AI 连一句“还有什么需要”都没来得及发挥。'
        },
        editorial: {
          id: 'oneshot-tempo',
          voice: '冷静复盘',
          tag: '会话形态 · ' + metric,
          kicker: '会话形态 · 短程交互',
          metric,
          headline: '高比例单轮问答，首句规格清晰度决定命中率',
          body: fmt(m.sessions) + ' 场会话中有 ' + fmt(m.oneShot) + ' 场（' + pct(m.oneShot, m.sessions) + '）为单轮结束。对这类即问即走的任务，在第一句话就写明输出格式与边界条件，最能减少反复追问。'
        }
      });
    }

    if (candidates.length < 3) {
      const metric = m.total > 0 ? fmt(m.total) + ' 条输入 · ' + Math.max(1, m.days) + ' 天' : '零数据预览';
      candidates.push({
        id: 'baseline-rhythm',
        score: 52,
        roast: {
          id: 'baseline-rhythm',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 起步热身',
          metric,
          headline: m.total > 0 ? '先热身了 ' + fmt(m.total) + ' 条，真上强度的时候键盘怕是要冒烟' : '记录还没喂饱，毒舌嘴炮暂时处于省电待机状态',
          body: m.total > 0
            ? '目前这份记录里统计到 ' + fmt(m.days) + ' 个活跃日、' + fmt(m.total) + ' 条输入，已经能看出清晰的使用习惯。等把更多真实项目会话导进来，嘴炮火力还能再翻三倍。'
            : '一旦导入你的本地会话记录，所有锐评和复盘都会完全基于你的真实数字即时生成，绝不靠瞎编凑数。'
        },
        editorial: {
          id: 'baseline-rhythm',
          voice: '冷静复盘',
          tag: '样本概览 · ' + metric,
          kicker: '样本概览 · 统计口径',
          metric,
          headline: '随着连续记录累积，行为画像与改进建议会更贴合真实习惯',
          body: m.total > 0
            ? '当前样本包含 ' + fmt(m.days) + ' 个活跃日与 ' + fmt(m.total) + ' 条有效用户输入。保留完整的多轮协作记录后，可以更准确观察你的意图迁移与深聊节奏。'
            : '所有画像与建议均在本机按聚合指标动态计算，未包含任何原文上传或外部请求。'
        }
      });
    }

    if (candidates.length < 3) {
      const metric = m.streak >= 2 ? '连续 ' + fmt(m.streak) + ' 天' : '本地即时计算';
      candidates.push({
        id: 'streak-check',
        score: 45,
        roast: {
          id: 'streak-check',
          voice: '土豆姐精准毒舌',
          tag: '土豆姐毒舌 · ' + metric,
          kicker: '毒舌补刀 · 打卡节奏',
          metric,
          headline: m.streak >= 5 ? '连续打卡 ' + fmt(m.streak) + ' 天，健身房年卡都没这么勤快' : '出手克制，只在该上场的时候才叫 AI 出来干活',
          body: m.streak >= 5
            ? '最长连续 ' + fmt(m.streak) + ' 天天天找 AI 报到，说明它早就不是偶尔尝鲜的玩具，而是嵌进你日常工作流里的固定搭档。'
            : '没有无效水字数，也没有动辄几百轮的漫长拉锯，保持这种“带明确目标再开聊”的克制习惯其实很难得。'
        },
        editorial: {
          id: 'streak-check',
          voice: '冷静复盘',
          tag: '活跃连续性 · ' + metric,
          kicker: '活跃连续性 · 习惯沉淀',
          metric,
          headline: m.streak >= 5 ? '连续使用习惯已经形成，适合沉淀个人 SOP' : '保持按需调用的克制节奏，逐步建立标准工作流',
          body: m.streak >= 5
            ? '最长连续活跃达到 ' + fmt(m.streak) + ' 天。进入日常化使用阶段后，把高频任务沉淀成固定清单与校验脚本，能带来最稳定的复利。'
            : '在低频高质量交互中，记录下每次最顺手的提示结构和验收步骤，后续项目可直接复用。'
        }
      });
    }

    if (candidates.length < 3) {
      const metric = '100% 本地离线';
      candidates.push({
        id: 'local-standby',
        score: 40,
        roast: {
          id: 'local-standby',
          voice: 'xQc 机关枪连珠炮',
          tag: 'xQc 连珠炮 · ' + metric,
          kicker: '连珠炮 · 离线待命',
          metric,
          headline: '零上传、零服务器，连吐槽都是在你浏览器里就地现磨的',
          body: '别担心隐私——这里不联网、不存库、不看你的原始聊天记录，所有毒舌评语都是离线脚本盯着聚合数字当场现算出来的。等你导入完整年份记录，火力会自动拉满。'
        },
        editorial: {
          id: 'local-standby',
          voice: '冷静复盘',
          tag: '隐私边界 · ' + metric,
          kicker: '隐私边界 · 静态只读',
          metric,
          headline: '仅消费脱敏聚合指标，确保原始上下文永不离开本机',
          body: '诊断引擎在本地浏览器或离线脚本内直接运行，只读取计数与分布等聚合结果，不依赖任何远端接口，导入真实记录后即刻切换为你的专属洞察。'
        }
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen = candidates.slice(0, 4);
    return Object.freeze({
      roast: Object.freeze(chosen.map(item => Object.freeze(item.roast))),
      editorial: Object.freeze(chosen.map(item => Object.freeze(item.editorial)))
    });
  }

  function buildAdvice(m) {
    const uiScore = m.axis('交互设计') + m.topic('界面设计');
    const agentScore = m.axis('智能体');
    const autoScore = m.axis('自动化');
    const backendScore = m.axis('后端云端') + m.axis('桌面系统') + m.axis('移动设备');
    const detailCount = m.intent('改细节');
    const verifyCount = m.intent('做验证');
    const buildCount = m.intent('做功能');
    const deployCount = m.intent('发布部署') + m.intent('发上线');
    const debugCount = m.intent('排故障');

    const pool = [];

    // Advice 1: Web UI Craft & Layout Architecture (high priority whenever UI/Web/detail is present)
    const uiEvidenceParts = [];
    if (m.axis('交互设计') > 0) uiEvidenceParts.push('交互设计 ' + fmt(m.axis('交互设计')) + ' 条');
    else if (m.topic('界面设计') > 0) uiEvidenceParts.push('界面设计 ' + fmt(m.topic('界面设计')) + ' 条');
    if (detailCount > 0) uiEvidenceParts.push('改细节 ' + fmt(detailCount) + ' 次');
    if (m.signature) uiEvidenceParts.push(fmt(m.signature.count) + '× 招牌打磨句');
    const uiEvidence = uiEvidenceParts.slice(0, 2).join(' · ') || 'Web 界面与前端工程建议';
    const uiStat = detailCount > 0 ? fmt(detailCount) + ' 次' : (m.axis('交互设计') > 0 ? fmt(m.axis('交互设计')) + ' 条' : '布局原语');
    const uiStatSub = detailCount > 0
      ? (m.axis('交互设计') > 0 ? '改细节 · 交互 ' + fmt(m.axis('交互设计')) + ' 条' : '改细节累计')
      : 'Web 结构与排版';
    const uiRoast = m.signature
      ? '与其连发 ' + fmt(m.signature.count) + ' 次「' + m.signature.phrase + '」，不如直接把排版标尺和布局原语甩 AI 脸上。'
      : (detailCount >= 20
        ? '与其拿 ' + fmt(detailCount) + ' 轮「改细节」逐像素拉扯，不如开局就把间距和原语定死。'
        : '少用堆边框冒充设计感，用字重、留白与布局原语一次做干净。');

    pool.push({
      score: 90 + (uiScore > 0 ? 30 : 0) + (detailCount >= 20 ? 15 : 0),
      item: {
        id: 'web-ui-craft',
        diagram: 'layout-primitives',
        tag: 'Web 界面与布局',
        stat: uiStat,
        statSub: uiStatSub,
        title: '用布局原语定结构，终结逐像素微调',
        evidence: uiEvidence,
        takeaway: '先定 Stack / Grid 间距标尺与字重层级，再用纯色面和留白分区，开局把结构锁死，前端改稿轮次直接减半。',
        roastLine: uiRoast,
        refs: Object.freeze([pickRef(REF_MAP.mdn), pickRef(REF_MAP.refactoringUi), pickRef(REF_MAP.everyLayout)])
      }
    });

    // Advice 2: Playwright Multi-Viewport Verification, ARIA & WCAG Accessibility
    const qaEvidenceParts = [];
    if (verifyCount > 0) qaEvidenceParts.push('做验证 ' + fmt(verifyCount) + ' 次');
    if (autoScore > 0) qaEvidenceParts.push('自动化 ' + fmt(autoScore) + ' 条');
    if (m.axis('移动设备') > 0) qaEvidenceParts.push('移动设备 ' + fmt(m.axis('移动设备')) + ' 条');
    const qaEvidence = qaEvidenceParts.slice(0, 2).join(' · ') || '多视口与无障碍验收建议';
    const qaStat = verifyCount > 0 ? fmt(verifyCount) + ' 次' : (autoScore > 0 ? fmt(autoScore) + ' 条' : '4 视口');
    const qaStatSub = verifyCount > 0
      ? (autoScore > 0 ? '做验证 · 自动化 ' + fmt(autoScore) + ' 条' : '高频手动验证')
      : '多视口无障碍门禁';
    const qaRoast = verifyCount >= 30
      ? '全年 ' + fmt(verifyCount) + ' 次「做验证」——再不让 Playwright 替你加班，眼睛先比显卡报废。'
      : '别只扫一眼桌面端就发布，320px 窄屏和键盘 Tab 键专治“本地看着挺好”。';

    pool.push({
      score: 86 + (verifyCount >= 20 ? 26 : 0) + (autoScore > 0 ? 18 : 0) + (uiScore > 0 ? 10 : 0),
      item: {
        id: 'frontend-qa-a11y',
        diagram: 'viewport-gate',
        tag: '前端验收与无障碍',
        stat: qaStat,
        statSub: qaStatSub,
        title: '用 Playwright 四视口脚本接管肉眼验收',
        evidence: qaEvidence,
        takeaway: '把点击流、ARIA 焦点与 44px 触控断言固化成脚本，1440 / 768 / 390 / 320 一键跑完，比人工追问稳十倍。',
        roastLine: qaRoast,
        refs: Object.freeze([pickRef(REF_MAP.playwright), pickRef(REF_MAP.ariaApg), pickRef(REF_MAP.wcag)])
      }
    });

    // Advice 3: Agentic Context Window Engineering & Explicit Stop Criteria
    const ctxEvidenceParts = [];
    if (m.longest >= 20) ctxEvidenceParts.push('单场最长 ' + fmt(m.longest) + ' 轮');
    if (m.nudges >= 5) ctxEvidenceParts.push(fmt(m.nudges) + ' 次纯续聊');
    else if (m.zhContinue >= 20) ctxEvidenceParts.push(fmt(m.zhContinue) + '×「继续」');
    if (m.tokens >= 1e7) ctxEvidenceParts.push(fmtTokens(m.tokens) + ' Token');
    if (agentScore > 0 && ctxEvidenceParts.length < 2) ctxEvidenceParts.push('智能体 ' + fmt(agentScore) + ' 条');
    const ctxEvidence = ctxEvidenceParts.slice(0, 3).join(' · ') || '智能体与上下文工程建议';
    const ctxStat = m.longest >= 20 ? fmt(m.longest) + ' 轮' : (m.nudges >= 5 ? fmt(m.nudges) + ' 次' : '30 轮/段');
    const ctxStatSub = m.longest >= 20
      ? (m.nudges >= 5 ? '单场峰值 · ' + fmt(m.nudges) + ' 次纯续聊' : '单场最长深度')
      : '分阶段上下文切片';
    const ctxRoast = m.longest >= 50
      ? fmt(m.longest) + ' 轮不换上下文像三年不重启电脑——每一步都在替前 ' + fmt(Math.max(10, m.longest - 20)) + ' 轮还债。'
      : (m.zhContinue >= 20
        ? '给「继续」补一句“测过哪条再停”，回车键寿命直接延长三年。'
        : '别把三个不相关需求塞进同一对话，干净上下文比长提示词管用。');

    pool.push({
      score: 88 + (agentScore > 0 ? 28 : 0) + (m.longest >= 30 ? 20 : 0) + (m.tokens >= 1e7 ? 12 : 0),
      item: {
        id: 'agent-context-engineering',
        diagram: 'checkpoint',
        tag: '智能体与上下文工程',
        stat: ctxStat,
        statSub: ctxStatSub,
        title: '30 轮切片留检查点，给「继续」写停止条件',
        evidence: ctxEvidence,
        takeaway: '单场超 30 轮后旧尝试会稀释核心约束。先写明验收停止条件，每阶段沉淀 10 行决策快照另起干净会话。',
        roastLine: ctxRoast,
        refs: Object.freeze([pickRef(REF_MAP.anthropicAgents), pickRef(REF_MAP.openaiPrompt)])
      }
    });

    // Advice 4: Modern Web Performance, Static-First Architecture & Core Web Vitals
    const perfEvidenceParts = [];
    if (m.axis('后端云端') > 0) perfEvidenceParts.push('后端云端 ' + fmt(m.axis('后端云端')) + ' 条');
    if (deployCount > 0) perfEvidenceParts.push('发布部署 ' + fmt(deployCount) + ' 次');
    if (buildCount > 0 && perfEvidenceParts.length < 2) perfEvidenceParts.push('做功能 ' + fmt(buildCount) + ' 次');
    if (m.totalChars >= 10000 && perfEvidenceParts.length < 2) perfEvidenceParts.push('输入 ' + fmtChars(m.totalChars));
    const perfEvidence = perfEvidenceParts.slice(0, 2).join(' · ') || '现代 Web 架构与性能基线';
    const perfStat = deployCount > 0 ? fmt(deployCount) + ' 次' : (m.axis('后端云端') > 0 ? fmt(m.axis('后端云端')) + ' 条' : 'CWV 基线');
    const perfStatSub = deployCount > 0
      ? (m.axis('后端云端') > 0 ? '发布部署 · 后端 ' + fmt(m.axis('后端云端')) + ' 条' : '累计上线发布')
      : 'LCP / INP / CLS';
    const perfRoast = deployCount >= 20
      ? '发布跑了 ' + fmt(deployCount) + ' 次，顺手盯一眼 INP 和 CLS——点一下卡半秒，再炫的架构也像 PPT。'
      : '静态 HTML 能解决的事，别塞进 2MB 框架再回来修首屏白屏。';

    pool.push({
      score: 80 + (backendScore > 0 ? 18 : 0) + (deployCount >= 10 ? 16 : 0) + (uiScore > 0 ? 12 : 0) + (buildCount >= 20 ? 10 : 0),
      item: {
        id: 'web-perf-vitals',
        diagram: 'web-vitals',
        tag: '现代 Web 性能与交付',
        stat: perfStat,
        statSub: perfStatSub,
        title: '把 Core Web Vitals 静态优先写进上线基线',
        evidence: perfEvidence,
        takeaway: '零多余请求、控脚本体积，并用 web.dev 渲染清单守住 LCP / INP / CLS，让桌面与手机端都秒开不跳动。',
        roastLine: perfRoast,
        refs: Object.freeze([pickRef(REF_MAP.webdev), pickRef(REF_MAP.cwv), pickRef(REF_MAP.mdn)])
      }
    });

    // Advice 5: Reproducible Debugging Contract (for backend/debug-heavy users)
    if (debugCount >= 20 || (backendScore > uiScore && uiScore < 50)) {
      pool.push({
        score: 82 + (debugCount >= 40 ? 22 : 0) + (backendScore > uiScore ? 15 : 0),
        item: {
          id: 'repro-debug-contract',
          diagram: 'debug-loop',
          tag: '系统排障与契约验证',
          stat: debugCount > 0 ? fmt(debugCount) + ' 次' : '3 轮闭环',
          statSub: debugCount > 0 ? '排故障 · 复现优先' : '最小复现闭环',
          title: '用最小复现命令把多轮排障压进三轮',
          evidence: (debugCount > 0 ? '排故障 ' + fmt(debugCount) + ' 次' : '系统与工程排障') +
            (m.axis('后端云端') > 0 ? ' · 后端云端 ' + fmt(m.axis('后端云端')) + ' 条' : ''),
          takeaway: '开场直接给最小复现命令、实测报错与预期断言，先只读定位根因再有界修改并原命令复验。',
          roastLine: '与其跟 AI 玩十轮“猜我哪报错了”，不如开场把最小复现命令拍在桌上。',
          refs: Object.freeze([pickRef(REF_MAP.anthropicAgents), pickRef(REF_MAP.playwright), pickRef(REF_MAP.openaiPrompt)])
        }
      });
    }

    // Advice 6: Structured Spec Templates for Quick-Shot / Light / Writing Users
    if (m.oneShotRate >= 0.68 || m.total < 150 || m.topic('写作与研究') > uiScore) {
      pool.push({
        score: 85 + (m.oneShotRate >= 0.72 ? 24 : 0) + (m.total < 120 ? 15 : 0),
        item: {
          id: 'structured-spec-template',
          diagram: 'spec-template',
          tag: '结构化提示与交付标准',
          stat: m.sessions > 0 ? pct(m.oneShot, m.sessions) : '3 段模板',
          statSub: m.sessions > 0 ? '单轮会话占比' : '首轮命中规范',
          title: '三段式起手模板，首轮直出可用成品',
          evidence: m.sessions > 0
            ? pct(m.oneShot, m.sessions) + ' 单轮会话 · 共 ' + fmt(m.total) + ' 条输入'
            : '高效首轮提示规范',
          takeaway: '固定「目标场景 + 硬约束禁区 + 合格样例」三段模板，顺带写明语义标签与窄屏底线，首轮即用。',
          roastLine: '只丢一句「做个好看页面」，AI 只能凭记忆端上一盘默认蓝紫渐变卡片。',
          refs: Object.freeze([pickRef(REF_MAP.openaiPrompt), pickRef(REF_MAP.mdn), pickRef(REF_MAP.webdev)])
        }
      });
    }

    pool.sort((a, b) => b.score - a.score);
    return Object.freeze(pool.slice(0, 4).map(entry => Object.freeze(entry.item)));
  }

  function build(report) {
    const m = extract(report);
    const archetype = buildArchetype(m);
    const roasts = buildCritiques(m);
    const advice = buildAdvice(m);

    return Object.freeze({
      archetype,
      defaultMode: 'roast',
      modes,
      roasts,
      advice,
      references,
      privacy,
      metrics: Object.freeze({
        year: m.year,
        total: m.total,
        days: m.days,
        sessions: m.sessions,
        createdSessions: m.createdSessions,
        longest: m.longest,
        streak: m.streak,
        oneShot: m.oneShot,
        oneShotRate: m.oneShotRate,
        deepSessions: m.deepSessions,
        deepSessionRate: m.deepSessionRate,
        deepInputs: m.deepInputs,
        deepInputRate: m.deepInputRate,
        multiDay: m.multiDay,
        medianTurns: m.medianTurns,
        medianLength: m.medianLength,
        totalChars: m.totalChars,
        totalWords: m.totalWords,
        avgLength: m.avgLength,
        nudges: m.nudges,
        repeat: m.repeat,
        night: m.night,
        nightRate: m.nightRate,
        tokens: m.tokens,
        peakTokens: m.peakTokens,
        totalCostUsd: m.totalCostUsd,
        toolCount: m.toolCount,
        modelCount: m.modelCount,
        topAxes: Object.freeze(m.radarSorted.slice(0, 3).map(Object.freeze)),
        topIntents: Object.freeze(m.intents.slice(0, 3).map(Object.freeze)),
        topPhrase: m.topPhrase ? Object.freeze({ ...m.topPhrase }) : null,
        signature: m.signature
      })
    });
  }

  globalThis.WrappedPersona = Object.freeze({
    build,
    modes,
    references,
    privacy
  });
})();
