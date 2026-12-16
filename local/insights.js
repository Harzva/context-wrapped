// A closed vocabulary, shared by the CLI and single-file edition.
// No prompt fragments, project names or arbitrary model names enter statistics.
(() => {
  'use strict';
  const intents = [
    ['查资料', /查一?下|查找|调研|搜[索寻]|搜一?下|研究|看看|分析|了解|对比|比较|参考|为什么|怎么(?:样|做|用)|\b(?:search|research|compare|why|explain|investigate)\b/i],
    ['做功能', /开发|实现|增加|新[建增]|添加|接入|集成|搭建|加一?个|加上|做一?[个下]|做出|创建|重构|改造|\b(?:add|build|implement|create|refactor|integrate)\b/i],
    ['改细节', /优化|升级|完善|改进|调整|精修|打磨|改[一下成好小大]|再改|修改|润色|\b(?:improve|refine|polish|optimi[zs]e|adjust|tweak)\b/i],
    ['排故障', /修复|解决|排查|报错|出错|失败|崩溃|卡[住死]|闪退|异常|无法|打不开|不工作|没反应|\b(?:fix|debug|error|bug|crash|broken|fails?)\b/i],
    ['做验证', /验证|检查|验收|实测|测试|核[查对实]|审[查阅核]|复核|复现|自查|跑一?遍|\b(?:test|verify|check|audit|validate|review)\b/i],
    ['做内容', /生成|写[份篇个一下出作]|撰写|制作|整理|总结|翻译|记录|归纳|提炼|文案|画一?[个张]|\b(?:write|draft|generate|translate|summari[sz]e|draw)\b/i],
    ['发布部署', /上线|发布|部署|推送|提交|合并|打包|上传|上架|开源|\b(?:deploy|publish|merge|commit|release|ship|push)\b/i]
  ];
  const topics = [
    ['界面设计', /界面|设计|交互|布局|配色|排版|页面|按钮|字体|颜色|图标|动效|\b(?:ui|ux|css|design|layout)\b/i],
    ['代码工程', /代码|编译|函数|脚本|前端|后端|数据库|仓库|接口|构建|依赖|源码|\b(?:code|api|sql|python|typescript|react|rust|git|github|cli)\b/i],
    ['模型与智能体', /模型|智能体|多代理|上下文|推理|提示词|\b(?:agents?|llms?|gpt|codex|claude|kimi|gemini|deepseek|tokens?|prompts?)\b/i],
    ['视频与图像', /视频|图像|图片|海报|镜头|插画|录屏|封面|剪辑|渲染|动画|音[乐频]|配音|\b(?:image|video|audio|animation|music|render)\b/i],
    ['自动化', /自动化|工作流|定时|批量|流水线|机器人|自动[运化执]|\b(?:automat\w+|bots?|workflow|cron|pipeline|rpa)\b/i],
    ['写作与研究', /论文|文献|实验|研究|学术|报告|文章|文档|投稿|数据集|\b(?:papers?|research|datasets?|experiment|documentation|article|report)\b/i],
    ['产品与运营', /产品|用户|体验|商业|营销|客户|需求|推广|运营|定价|\b(?:marketing|product|customer|pricing|onboarding)\b/i],
    ['环境与设备', /设备|手机|电脑|服务[器端]|桌面|机器|系统|网络|云端|安装|配置|真机|\b(?:macos|linux|ios|android|windows|server|docker|device)\b/i]
  ];
  const phrases = [
    '继续','看看','帮我','能不能','可不可以','可以吗','我觉得','我希望','我想','再来','试试','确认一下',
    '检查一下','看一下','优化一下','再改','为什么','怎么做','有没有','不要','注意','先把','直接','再就是',
    'please','can you','let’s','continue','could you','make sure','how do'
  ].map(s => [s, /[a-z]/.test(s) ? new RegExp('\\b' + s.replace('’', "['’]") + '\\b','i') : new RegExp(s)]);
  const tools = ['Codex','Claude Code','Kimi Code','ChatGPT','WorkBuddy','Bot Studio','ZCode','Pi','CodeBuddy',
    'OpenCode','Antigravity CLI','Antigravity IDE','Hermes','Grok','Cursor','Gemini CLI','Windsurf','Copilot'];
  const models = [
    ['GPT', /^(?:openai\/)?(?:gpt[-.]?\d|chatgpt|o[134](?:\b|$)|codex[-.])/i],
    ['Claude', /^(?:anthropic\/)?claude(?:-|$)/i], ['Kimi', /^(?:moonshot(?:ai)?\/)?(?:kimi|moonshot)(?:-|$)/i],
    ['Gemini', /^(?:google\/)?gemini(?:-|$)/i], ['DeepSeek', /^(?:deepseek\/)?deepseek(?:-|$)/i],
    ['Qwen', /^(?:qwen\/)?qwen(?:\d|-|$)/i], ['GLM', /^(?:zai\/)?glm(?:-|$)/i],
    ['Grok', /^(?:xai\/)?grok(?:-|$)/i], ['Llama', /^(?:meta\/)?llama(?:\d|-|$)/i]
  ];
  const mask = (list, text) => list.reduce((n, pair, i) => pair[1].test(text) ? n | (1 << i) : n, 0);
  function classify(text) {
    // Limit outlier logs. Ignore fenced code, attached files, links and common wrappers.
    const clean = text.slice(0,4096).replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g,' ')
      .replace(/(?:https?:\/\/|[~\/])\S+|<[^>\n]{1,150}>|^\s*>[^\n]*/gim,' ').trim();
    return { i:mask(intents,clean), t:mask(topics,clean), p:text.length <= 120 ? mask(phrases,clean) : 0,
      nudge:/^(?:继续|continue|继续吧|接着来|往下走|please continue)[。！.!]*$/i.test(clean), length:Math.min(1000000,text.length) };
  }
  const blank = list => list.map(() => 0);
  function update(counts, flags) {
    for (let i = 0; i < counts.length; i++) if (flags & (1 << i)) counts[i]++;
  }
  const rank = (list, counts, min = 1) => list.map(([name], i) => ({name, count:counts[i]}))
    .filter(x=> x.count >= min).sort((a,b)=>b.count-a.count);
  const median = counts => {
    const n = counts.length;
    if (!n) return 0;
    counts.sort((a,b) => a-b);
    return (counts[(n-1)>>1] + counts[n>>1]) / 2;
  };
  function summarize(r, events) {
    const task = blank(intents), opening = blank(intents), later = blank(intents);
    const subject = blank(topics), words = blank(phrases), families = blank(models);
    const byTool = new Map();
    const sessions = new Map(), projects = new Set(), agents = new Set(), lengths = [];
    const perMonth = r.months.map(()=>({tasks:blank(intents),tools:new Map()}));
    const templates = new Set();
    let short = 0, nudges = 0, tagged = 0, classified = 0, follow = 0, first = 0;
    const repeated = new Map();
    // Date order is significant for first requests, even for reverse-order archives.
    for (const e of events.slice().sort((a,b)=>a.ts-b.ts)) {
      if (!sessions.has(e.session)) sessions.set(e.session, { n:0, days:new Set(), models:0, tokens:0 });
      const s = sessions.get(e.session), data = e.signs;
      const date = new Date(e.ts), month = perMonth[date.getMonth()];
      month.tools.set(e.tool, (month.tools.get(e.tool) || 0) + 1);
      s.days.add(date.getMonth()*32+date.getDate());
      s.n++;
      if (data) {
        if (data.project) projects.add(data.project);
        if (data.agent) agents.add(data.agent);
        if (Number.isInteger(data.length) && data.length > 0) lengths.push(data.length);
      }
      // Repeated long templates count as activity but get one topical vote.
      if (data && !templates.has(data.template)) {
        if (data.template) templates.add(data.template);
        classified++;
        if (data.length <= 120) short++;
        if (data.nudge) nudges++;
        if (data.i) tagged++;
        if (tools.includes(e.tool)) {
          if (!byTool.has(e.tool)) byTool.set(e.tool,blank(intents));
          update(byTool.get(e.tool),data.i);
        }
        update(task,data.i);
        update(subject,data.t);
        update(words,data.p);
        update(month.tasks,data.i);
        if (s.n === 1) { first++; update(opening,data.i); }
        else { follow++; update(later,data.i); }
        if (data.repeat) repeated.set(data.repeat, 1 + (repeated.get(data.repeat) || 0));
      }
      s.models |= e.usage?.models || 0;
      if (Number.isSafeInteger(e.usage?.tokens) && e.usage.tokens > 0) s.tokens = Math.max(s.tokens, e.usage.tokens);
    }
    let deepInputs = 0, multiDay = 0, modelSessions = 0, tokenSessions = 0, tokens = 0, peakTokens = 0;
    const sizes = [];
    for (const s of sessions.values()) {
      if (s.n > 20) deepInputs += s.n;
      if (s.days.size > 1) multiDay++;
      if (s.models) { modelSessions++; update(families, s.models); }
      if (s.tokens) { tokenSessions++; tokens += s.tokens; peakTokens = Math.max(peakTokens,s.tokens); }
      sizes.push(s.n);
    }
    let repeat = 0;
    for (const n of repeated.values()) repeat = Math.max(repeat,n);
    const shift = intents.map(([name],i) => ({name, first:opening[i], follow:later[i]}))
      .filter(v=>first >= 5 && follow >= 5 && v.follow >= 3 && v.follow/follow - v.first/first >= .02)
      .sort((a,b) => (b.follow-a.follow)/follow - (b.first-a.first)/first)[0] || null;
    return {
      intents:rank(intents,task), topics:rank(topics,subject), phrases:rank(phrases,words,2).slice(0,6),
      classified, tagged, short, nudges, first, follow, shift, opening:rank(intents,opening)[0] || null, next:rank(intents,later)[0] || null,
      deepInputs, multiDay, median:median(sizes), medianLength:median(lengths), repeat:repeat >= 2 ? repeat : 0,
      night:r.hours[23] + r.hours.slice(0,5).reduce((a,b)=>a+b,0),
      peakDay:r.daily.indexOf(Math.max(...r.daily)), projects:projects.size, agents:agents.size,
      toolTasks:[...byTool].map(([tool,counts])=>({tool,task:rank(intents,counts,3)[0]?.name || null})),
      models:rank(models,families), modelSessions, tokenSessions, tokens, peakTokens,
      months:perMonth.map(m=>({
        intent:rank(intents,m.tasks)[0] || null,
        tool:[...m.tools].filter(([name])=>tools.includes(name)).sort((a,b)=>b[1]-a[1])[0]?.[0] || null
      }))
    };
  }
  globalThis.WrappedInsights = Object.freeze({ classify, summarize, tools:Object.freeze(tools),
    family:name => typeof name === 'string' ? mask(models, name.trim()) : 0 });
})();
