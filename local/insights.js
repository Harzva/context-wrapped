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
  // Keep the yearbook's short-command chart independent of the phrase / X-ray
  // vocabulary. Only fixed indices survive classification. Earlier entries win ties.
  const commands = [
    '直接实现','用中文回答','继续','不要解释','修复这个报错','按这个需求做','跑一下','优化一下','为什么不行','再改一版',
    '帮我','改一下','试一下','看一下','再来','再改','看看','检查一下','能不能','确认一下',
    '直接做','生成一个','发给我','不要','再就是','有没有','试试','先把','可不可以','怎么做'
  ];
  // Non-overlapping matches keep “不要解释” from also voting for “不要”.
  const commandMatcher = new RegExp([...commands].sort((a,b)=>b.length-a.length).join('|'), 'g');
  function commandIds(human) {
    const request = human.trim();
    if (!request || request.length > 120) return [];
    return [...new Set(request.match(commandMatcher))].map(name=>commands.indexOf(name));
  }
  const tools = ['Codex','Claude Code','Kimi Code','ChatGPT','WorkBuddy','Bot Studio','ZCode','Pi','CodeBuddy',
    'OpenCode','Antigravity CLI','Antigravity IDE','Hermes','Grok','Cursor','Gemini CLI','Windsurf','Copilot'];
  const models = [
    ['GPT', /^(?:openai\/)?(?:gpt[-.]?\d|chatgpt|o[134](?:[-.]|\b|$)|codex(?:-|\.|$))/i],
    ['Claude', /^(?:anthropic\/)?claude(?:-|\.|\d|$)/i],
    ['Kimi', /^(?:(?:moonshot(?:ai)?|kimi(?:-code)?)\/)?(?:kimi|moonshot)(?:-|\.|\d|$)/i],
    ['Gemini', /^(?:google\/)?gemini(?:-|\.|\d|$)/i],
    ['DeepSeek', /^(?:(?:deepseek(?:-ai)?|qwen-vip)\/)?deepseek(?:-|\.|\d|$)/i],
    ['Qwen', /^(?:(?:qwen|dashscope|alibaba|aliyun-token-plan)\/)?(?:qwen|qwq|qvq)(?:\d|-|\.|$)/i],
    ['GLM', /^(?:(?:zai(?:-org)?|zhipu(?:ai)?|bigmodel|thudm)\/)?(?:glm|chatglm|codegeex)(?:-|\.|\d|$)/i],
    ['Grok', /^(?:x-?ai\/)?grok(?:-|\.|\d|$)/i],
    ['Llama', /^(?:meta(?:-llama)?\/)?(?:llama|codellama)(?:\d|-|\.|$)/i],
    ['Hunyuan', /^(?:(?:hunyuan|tencent)\/)?(?:hy\d|hunyuan)(?:-|\.|\d|$)/i]
  ];
  const familyIndex = new Map(models.map(([name], i) => [name, i]));
  const wordRe = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]|[A-Za-z0-9]+(?:['’_-][A-Za-z0-9]+)*/g;
  function countWords(text) {
    if (typeof text !== 'string' || !text) return 0;
    const s = text.length > 1000000 ? text.slice(0, 1000000) : text;
    let n = 0;
    wordRe.lastIndex = 0;
    while (wordRe.exec(s)) n++;
    return n;
  }
  // The original eight axes describe mentions, not proficiency. A message can
  // mention several domains, but never votes twice for a single word or axis.
  const domains = [
    ['智能体', /\b(?:multi-?agent|botstudio|openbot|codex|claude|kimi|gemini|opencode|zcode|hermes|workbuddy|codebuddy|mcp|acp|ag-?ui|a2ui|skill|skills|subagent|swarm|memory|context|agents?|bots?|prompts?|orchestrat\w*|chatgpt|gpt|deepseek)\b|智能体|多智能体|提示词|协同|协作|派单|回执|记忆|上下文|工作流|编排|路由|网关|沙盒/i],
    ['桌面系统', /\b(?:electron|tauri|swift|swiftui|macos|appkit|clash|proxy|launchagent|colorsync|tcc|signing|codesign|sqlite|wal|ipc|stdio|tray|menubar)\b|桌面|客户端|签名|权限|证书|系统|进程|内存|死锁|终端|命令行|本地/i],
    ['交互设计', /\b(?:ui|ux|css|html|svg|canvas|react|vue|svelte|vite|tailwind|figma|drawer|modal|sidebar|theme|dark\s*mode|responsive|animation|remotion|motion|shader)\b|界面|样式|布局|侧边栏|导航栏|弹窗|抽屉|按钮|图标|主题|深色|浅色|暗黑|视觉|交互|动画|动效|组件|页面|图表|热力图|雷达图|设计稿|配色|字体/i],
    ['后端云端', /\b(?:api|http|https|graphql|websocket|node|nodejs|express|fastify|python|rust|postgres|mysql|redis|sqlite|docker|nginx|ecs|aliyun|cloud|ssh|ssl|tls|dns|cors|oauth|jwt|server|backend|deploy)\b|服务端|后端|全栈|数据库|接口|服务器|云端|远程|容器|镜像|部署|发布|代理|域名|鉴权/i],
    ['移动设备', /\b(?:ios|iphone|ipad|xcode|xcarchive|testflight|ipa|watch|harmony|harmonyos|android|apk|adb|redmi|mobile|apps?)\b|真机|真机测试|移动端|安卓|苹果|鸿蒙|手机|手表|模拟器|打包|上架|设备/i],
    ['模型评测', /\b(?:llm|model|models|eval|evaluation|benchmark|colab|gpu|t4|l4|a100|h100|cuda|pytorch|vqa|yolo|ocr|vision|mujoco|finetune|rag|embedding|tokens)\b|模型|大模型|评测|基准|算力|微调|推理|幻觉|视觉|识别|数据集|实验|论文/i],
    ['影音创作', /\b(?:video|audio|tts|asr|voice|voiceover|ffmpeg|ffprobe|remotion|capcut|music|lyria|youtube|bilibili|xiaohongshu|wechat|wemedia|subtitle|render|mp4|prores)\b|视频|音频|配音|音色|字幕|双语字幕|剪辑|渲染|特效|封面|海报|文案|公众号|小红书|知乎|抖音|投稿|成片|音乐|录屏|动画|图像/i],
    ['自动化', /\b(?:test|tests|e2e|playwright|puppeteer|chrome|qa|lint|ci|cd|git|worktree|cli|plugin|automation|script|workflow|verify|audit|security|privacy|redact)\b|测试|单元测试|集成测试|回归测试|审查|评审|验收|覆盖率|脚本|自动化|插件|扩展|工具|脱敏|隐私|审计|排查|调试/i]
  ];
  const wordGroups = [
    /^(?:agent|agents|bot|codex|claude|kimi|gemini|grok|openbot|opencode|zcode|hermes|workbuddy|codebuddy|mcp|skill|skills|subagent|prompt|prompts|智能体|多智能体|提示词|系统提示词|协同|协作|调度|派单|回执|记忆|上下文|上下文窗口|模型|大模型|幻觉|工具调用|函数调用|会话|对话)$/i,
    /^(?:ui|ux|css|html|svg|canvas|react|vue|tailwind|figma|swiftui|界面|样式|布局|侧边栏|导航栏|工具栏|状态栏|弹窗|抽屉|按钮|图标|主题|深色模式|浅色模式|暗黑模式|亮色模式|视觉|交互|动画|动效|组件|页面|设计|高保真|原型图|设计稿|图表|热力图|柱状图|雷达图|响应式|无障碍)$/i,
    /^(?:test|tests|unit|e2e|qa|lint|git|commit|branch|worktree|build|deploy|release|review|audit|verify|ci|cd|测试|真机测试|单元测试|集成测试|回归测试|端到端测试|审查|评审|复核|验收|构建|打包|部署|发布|脚本|自动化|工作流|规则|偏好|脱敏|隐私|排查|调试|修复|优化|重构|验证|备份|迁移|清理)$/i,
    /^(?:node|nodejs|typescript|javascript|python|rust|swift|kotlin|go|golang|sqlite|sql|api|http|https|json|cli|sdk|ssh|docker|nginx|ffmpeg|remotion|electron|tauri|android|ios|macos|linux|server|client|database|web|dom|数据库|命令行|终端|浏览器|服务端|客户端|前端|后端|全栈|架构|架构设计|接口|内存|性能|并发|异步|同步|缓存|日志|报错|异常|超时|沙盒|隔离|代理|网关|路由)$/i
  ];
  // Longest match first. Only indices into this vocabulary survive parsing.
  const lexicon = (
    '真机测试 单元测试 集成测试 回归测试 端到端测试 性能测试 自动化测试 代码审查 代码评审 架构设计 架构规划 需求分析 数据结构 接口文档 配置文件 环境变量 ' +
    '命令行 终端 数据库 浏览器 桌面端 移动端 客户端 服务端 前端 后端 全栈 微服务 中间件 状态机 事件流 正则表达式 ' +
    '文件系统 工作目录 根目录 临时目录 工作区 工作树 代码库 仓库 分支 主分支 提交 合并 冲突 回滚 重构 优化 ' +
    '修复 排查 调试 验证 验收 测试 覆盖率 发布 部署 构建 打包 安装 卸载 升级 迁移 备份 ' +
    '恢复 清理 初始化 脚本 依赖 端口号 本地 云端 远程 服务器 容器 镜像 网络 代理 网关 路由 ' +
    '并发 异步 同步 缓存 内存 性能 耗时 日志 报错 异常 超时 重试 降级 兜底 容错 兼容 ' +
    '适配 边界条件 空指针 死锁 沙盒 隔离 并发锁 侧边栏 导航栏 工具栏 状态栏 菜单栏 标题栏 标签页 选项卡 下拉框 ' +
    '输入框 搜索框 复选框 单选框 按钮 图标 头像 徽章 弹窗 抽屉 浮层 提示框 列表 表格 卡片 面板 ' +
    '图表 热力图 柱状图 折线图 饼图 进度条 时间轴 瀑布流 工作台 控制台 驾驶舱 总览页 详情页 设置页 首页 页面 ' +
    '布局 样式 主题 深色模式 浅色模式 暗黑模式 亮色模式 响应式 交互 动画 动效 字体 字号 行高 间距 留白 ' +
    '圆角 阴影 边框 配色 视觉 高保真 原型图 设计稿 无障碍 提示词 系统提示词 上下文 上下文窗口 智能体 多智能体 协同 ' +
    '协作 调度 派单 回执 记忆 偏好 规则 约束 工作流 自动化 插件 扩展 技能 模型 大模型 向量库 ' +
    '知识库 检索 微调 推理 幻觉 工具调用 函数调用 会话 对话 历史记录 原话 台账 画像 提炼 总结 归纳 ' +
    '报告 清单 方案 计划 规划 评审 复核 脱敏 隐私 权限 白名单 黑名单 防火墙 加密 解密 签名 ' +
    '证书 合规 审计 视频 音频 配音 字幕 双语字幕 剪辑 渲染 特效 转场 封面 封面图 截图 录屏 ' +
    '海报 文案 标题 简介 分镜 导出 导入 上传 下载 分享 公开 草稿 草稿箱 投稿 小红书 微信公众号 ' +
    '公众号 知乎 飞书 微信 腾讯会议 抖音 哔哩哔哩 真机 模拟器 虚拟机 用户输入 人工输入 委派输入 个人版 分享版 离线版 ' +
    '数据覆盖 高频输入 偏好记忆 硬性规则 工作流习惯 雷区 反偏好 长期关注 稳定记忆 一键复制 一键导出 快捷键 默认值 全局规则 局部修改 代码 ' +
    '设计 需求 功能 产品 客户 项目 体验 界面 文件 资料 数据 版本 操作 平台 应用 工具 ' +
    '任务 结果 分析 记录 检查 确认 研究 论文 实验 问题 方法 内容 文档 文章 生成 开发 ' +
    '学习 练习 阅读 课程 作业 考试 语法 数学 物理 历史 英语 中文 翻译 写作 故事 小说 ' +
    '旅行 旅游 行程 交通 城市 酒店 运动 健身 训练 生活 饮食 菜谱 预算 面试 工作 汇报 ' +
    '会议 邮件 沟通 思考 时间 目标 建议 修改 润色 搜索 灵感 音乐 电影 播客 图片 图像 ' +
    '绘画 摄影 插画 效果 色彩 视频剪辑 创作 场景 年报 词云 Agent Agents Bot Codex Claude Kimi ' +
    'Gemini Grok OpenBot OpenCode ZCode Hermes WorkBuddy CodeBuddy MCP Skill Skills Subagent Prompt Prompts ChatGPT DeepSeek ' +
    'GPT Qwen LLM UI UX CSS HTML SVG Canvas React Vue Tailwind Figma SwiftUI Test Tests ' +
    'Unit E2E QA Lint Git Commit Branch Worktree Build Deploy Release Review Audit Verify CI CD ' +
    'Node NodeJS TypeScript JavaScript Python Rust Swift Kotlin Golang SQLite SQL API JSON CLI SDK SSH ' +
    'Docker Nginx FFmpeg Remotion Electron Tauri Android iOS macOS Linux Server Client Database Web DOM GitHub ' +
    'Code Design Project Report Data Search Debug Error Model Video Audio Music Research Fix Create Write ' +
    'Translate Compare Explain Summarize Improve Plan Read Image Story Learn Travel Article Book Study Paper Meeting ' +
    'Recipe'
  ).split(' ');
  const ids = new Map(lexicon.map((s,i)=>[s.toLowerCase(),i]));
  const kwSet = list => new Set(list.map(w => ids.get(w.toLowerCase())).filter(i => i !== undefined));
  const WEB_KW = kwSet(['html','css','svg','canvas','react','vue','tailwind','web','dom','页面','首页','总览页','详情页','设置页','响应式','工作台','年报']);
  const SOFTWARE_KW = kwSet(['electron','tauri','swiftui','swift','kotlin','android','ios','macos','桌面端','移动端','客户端','真机','真机测试']);
  const MOBILE_KW = kwSet(['swift','kotlin','android','ios','移动端','真机','真机测试']);
  const DESKTOP_KW = kwSet(['electron','tauri','swiftui','macos','桌面端','客户端']);
  const AGENT_KW = kwSet(['agent','agents','bot','openbot','opencode','zcode','hermes','workbuddy','codebuddy','mcp','skill','skills','subagent','cli','sdk','智能体','多智能体','插件','扩展','技能','脚本','自动化','工作流','网关','路由']);
  const MEDIA_KW = kwSet(['video','audio','music','ffmpeg','remotion','视频','音频','配音','字幕','双语字幕','剪辑','渲染','特效','封面','海报','视频剪辑']);
  const RESEARCH_KW = kwSet(['research','paper','论文','实验','研究','微调','知识库','报告']);

  const LOCAL_PROJECTS_KEY = Symbol.for('WrappedInsights.localProjects');
  const PROJECT_ALLOW_RE = /^[A-Za-z0-9\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff._ -]{0,31}$/;
  const PROJECT_SECRET_RE = /(?:^|[_ .-])(?:sk|pk|rk|wk|gh[pousr]|glpat|xox[baprs]|hf|npm|pypi)[_-][a-z0-9_-]{8,}|(?:^|[_ .-])(?:github_pat_[a-z0-9_]{8,}|AIza[0-9A-Za-z_-]{12,}|AKIA[0-9A-Z]{12,})|(?:^|[_ .-])(?:bearer|apikey|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|secret[_-]?key|password|passwd|credential)|(?:密钥|秘钥|密码|令牌|口令|凭据|验证码)/i;
  const PROJECT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}(?:-[0-9a-f]{4}(?:-[0-9a-f]{12})?)?$/i;
  const PROJECT_HEX_RE = /^[0-9a-f]{16,}$/i;
  const PROJECT_NUM_DATE_RE = /^\d+(?:[-_.]\d+)*$/;
  const PROJECT_SENSITIVE_EXT_RE = /\.(?:env|pem|key|p12|pfx|crt|cer|jks|kdbx|secret|jsonl|ndjson|json|log|sqlite|db)$/i;
  const PROJECT_ROOT_HOME_OR_VOL_RE = /^(?:[a-z]:)?\/(?:users|home|volumes|mnt|media)\/[^/]+$/i;
  const PROJECT_ENCODED_PATH_RE = /^(?:proj[_-])?(?:[a-z][-_])?(?:users|home|volumes|mnt|media|private[-_]var|var[-_]folders|library[-_]caches|library[-_]application)[-_]/i;
  const GENERIC_DIRS = new Set([
    'home', 'users', 'user', 'mac', 'root', 'admin', 'administrator',
    'desktop', 'downloads', 'download', 'tmp', 'temp', 'documents', 'document',
    'src', 'source', 'app', 'apps', 'applications', 'volumes',
    'var', 'etc', 'usr', 'opt', 'bin', 'lib', 'library', 'system', 'mnt', 'media',
    'workspace', 'workspaces', 'work', 'projects', 'project', 'repos', 'repo',
    'builds', 'build', 'dist', 'out', 'output', 'public', 'default', 'unknown',
    'none', 'null', 'undefined', 'untitled', 'new folder', 'unassigned', 'unattributed',
    '桌面', '下载', '文稿', '文档', '新建文件夹', '未归属工程', '未归属', '其他工程', '未命名', '未命名项目', '未命名工程'
  ]);
  function sanitizeProject(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 512) return '';
    if (/[\u0000-\u001f\u007f<>]/.test(trimmed) || trimmed.includes('://')) return '';
    const normalized = trimmed.replaceAll('\\', '/').replace(/\/+$/, '');
    if (!normalized || PROJECT_ROOT_HOME_OR_VOL_RE.test(normalized)) return '';
    const base = (normalized.includes('/') ? normalized.slice(normalized.lastIndexOf('/') + 1) : normalized).trim();
    if (!base || base.includes('..') || base.endsWith('.')) return '';
    if (!PROJECT_ALLOW_RE.test(base)) return '';
    if (GENERIC_DIRS.has(base.toLowerCase())) return '';
    if (PROJECT_ENCODED_PATH_RE.test(base)) return '';
    if (PROJECT_SENSITIVE_EXT_RE.test(base)) return '';
    if (PROJECT_UUID_RE.test(base) || PROJECT_HEX_RE.test(base) || PROJECT_NUM_DATE_RE.test(base)) return '';
    if (/\d{10,}/.test(base) || PROJECT_SECRET_RE.test(base)) return '';
    return base;
  }
  const PROJECT_DIR_PATTERNS = [
    [2, /(?:^|[-_. ])(?:web|site|website|homepage|landing|portal|blog|pages|frontend|dashboard|wrapped|gallery|showcase|store|shop|online|ui|ux|design|css|html|theme)(?:$|[-_. ])|网站|官网|网页|界面|设计|画廊|年报/i],
    [4, /(?:^|[-_. ])(?:ios|iphone|ipad|android|apk|mobile|watch|watchpaw|harmony|miniprogram|flutter|swift|wemika)(?:$|[-_. ])|手机|安卓|苹果|鸿蒙|移动|小程序|手表/i],
    [1, /(?:^|[-_. ])(?:desktop|macos|mac|electron|tauri|menubar|tray|dock|edgedeck|client|bridge|wechatbridge)(?:$|[-_. ])|桌面|客户端/i],
    [6, /(?:^|[-_. ])(?:video|audio|music|voice|tts|asr|media|wemedia|film|movie|remotion|render|podcast|chladni|squishy|subtitle|bilibili|youtube|xhs|xiaohongshu)(?:$|[-_. ])|视频|音频|配音|音色|影音|剪辑|自媒体|字幕/i],
    [5, /(?:^|[-_. ])(?:paper|research|arxiv|eval|benchmark|dataset|train|colab|experiment|model|models|vision|ocr|yolo|rag|llm|rl|sft)(?:$|[-_. ])|论文|科研|实验|评测|基准|数据集|模型/i],
    [3, /(?:^|[-_. ])(?:api|server|backend|cloud|db|sql|postgres|redis|docker|nginx|proxy|relay|sync|nas|gateway|auth|ecs|vps|worker)(?:$|[-_. ])|后端|服务端|云端|服务器|数据库|代理|接口/i],
    [0, /(?:^|[-_. ])(?:bot|openbot|botstudio|agent|agents|multi-?agent|mcp|skill|skills|claw|swarm|codex|claude|kimi|gemini|grok|prompt|context|hub|studio)(?:$|[-_. ])|智能体|机器人|协作|协同|上下文|提示词|工作台/i],
    [7, /(?:^|[-_. ])(?:cli|sdk|tool|tools|script|scripts|auto|autoloop|workflow|plugin|ext|extension|test|qa|ci|lint|audit|ops|cron|rpa)(?:$|[-_. ])|工具|脚本|自动化|工作流|插件|测试|验收/i]
  ];
  const DELIV_NAME_RE = {
    website: /(?:^|[-_. ])(?:web|site|website|homepage|landing|portal|blog|pages|frontend|dashboard|wrapped|gallery|showcase|store|shop|online|html)(?:$|[-_. ])|网站|官网|网页|首页|画廊|年报/i,
    software: /(?:^|[-_. ])(?:desktop|macos|ios|iphone|ipad|android|apk|mobile|electron|tauri|swift|flutter|harmony|miniprogram|client|dock|edgedeck|watchpaw|wechat|bridge|wemika)(?:$|[-_. ])|桌面|客户端|手机|安卓|苹果|小程序|软件/i,
    mobile: /(?:^|[-_. ])(?:ios|iphone|ipad|android|apk|mobile|watch|watchpaw|harmony|miniprogram|flutter|wemika)(?:$|[-_. ])|手机|安卓|苹果|鸿蒙|移动|小程序/i,
    desktop: /(?:^|[-_. ])(?:desktop|macos|electron|tauri|menubar|tray|dock|edgedeck|client|bridge)(?:$|[-_. ])|桌面|客户端/i,
    agentTool: /(?:^|[-_. ])(?:bot|openbot|botstudio|agent|agents|multi-?agent|mcp|skill|skills|cli|sdk|plugin|tool|tools|script|scripts|auto|autoloop|workflow|swarm|router|gateway|proxy|relay|codex|claude|kimi|subagent)(?:$|[-_. ])|智能体|机器人|技能|插件|脚本|工具|自动化|工作流/i,
    media: /(?:^|[-_. ])(?:video|audio|music|voice|tts|asr|media|wemedia|film|movie|remotion|render|podcast|subtitle|bilibili|youtube|xhs|xiaohongshu)(?:$|[-_. ])|视频|音频|配音|影音|自媒体/i,
    research: /(?:^|[-_. ])(?:paper|research|arxiv|eval|benchmark|dataset|train|colab|experiment|vision|ocr|yolo|rag)(?:$|[-_. ])|论文|科研|实验|评测|学术/i
  };
  function topMap(map, limit) {
    return [...map.entries()]
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([name, count]) => ({ name, count }));
  }
  function classifyProject(bucket) {
    let dirIdx = -1, bestDom = 0;
    for (let i = 0; i < bucket.domains.length; i++) {
      if (bucket.domains[i] > bestDom) { bestDom = bucket.domains[i]; dirIdx = i; }
    }
    if (dirIdx < 0 && bucket.name) {
      for (const [idx, re] of PROJECT_DIR_PATTERNS) {
        if (re.test(bucket.name)) { dirIdx = idx; break; }
      }
    }
    if (dirIdx < 0) dirIdx = 0;
    const d = bucket.domains, kw = bucket.kw, n = bucket.name || '';
    const scores = {
      website: (n && DELIV_NAME_RE.website.test(n) ? 4 : 0) + d[2] * 2 + d[3] * 0.5 + kw.web * 1.5,
      software: (n && DELIV_NAME_RE.software.test(n) ? 4 : 0) + d[1] * 2 + d[4] * 2.5 + kw.software * 1.5,
      'agent-tool': (n && DELIV_NAME_RE.agentTool.test(n) ? 4 : 0) + d[0] * 1.5 + d[7] * 1.5 + kw.agent * 1.2,
      'media-research': (n && (DELIV_NAME_RE.media.test(n) || DELIV_NAME_RE.research.test(n)) ? 4 : 0) + d[6] * 2.5 + d[5] * 2 + (kw.media + kw.research) * 1.5
    };
    let category = 'agent-tool', bestScore = 0;
    for (const cat of ['software', 'website', 'media-research', 'agent-tool']) {
      if (scores[cat] > bestScore) { bestScore = scores[cat]; category = cat; }
    }
    let deliverableType = '智能体与 CLI';
    if (category === 'website') {
      deliverableType = 'Web 站点';
    } else if (category === 'software') {
      const mob = (n && DELIV_NAME_RE.mobile.test(n) ? 3 : 0) + d[4] * 2 + kw.mobile;
      const desk = (n && DELIV_NAME_RE.desktop.test(n) ? 3 : 0) + d[1] * 2 + kw.desktop;
      deliverableType = mob > desk ? '移动应用' : desk > 0 ? '桌面软件' : '桌面与移动软件';
    } else if (category === 'media-research') {
      const med = (n && DELIV_NAME_RE.media.test(n) ? 3 : 0) + d[6] * 2 + kw.media;
      const res = (n && DELIV_NAME_RE.research.test(n) ? 3 : 0) + d[5] * 2 + kw.research;
      deliverableType = med >= res && med > 0 ? '影音与内容' : res > 0 ? '科研与评测' : '影音与研究';
    }
    return { dirIdx, direction: domains[dirIdx][0], category, deliverableType };
  }
  const keys = [...ids.keys()].sort((a,b)=>b.length-a.length);
  const matcher = new RegExp(keys.filter(s=>/[^a-z0-9]/.test(s)).join('|') +
    '|\\b(?:'+keys.filter(s=>/^[a-z0-9]+$/.test(s)).join('|')+')\\b','gi');
  function keywords(clean) {
    const matches = new Set();
    for (const word of clean.match(matcher) || []) matches.add(ids.get(word.toLowerCase()));
    return [...matches];
  }
  function cloud(counts) {
    return lexicon.map((name,i)=>({name,count:counts[i]}))
      .filter(w=>w.count>=2).sort((a,b)=>b.count-a.count).slice(0,60)
      .map(w=>({...w,group:wordGroups.findIndex(re=>re.test(w.name))+1}));
  }
  const mask = (list, text) => list.reduce((n, pair, i) => pair[1].test(text) ? n | (1 << i) : n, 0);
  function classify(text) {
    // Limit outlier logs. Ignore fenced code, attached files, links and common wrappers.
    const clean = text.slice(0,4096).replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g,' ')
      .replace(/(?:https?:\/\/|[~\/])\S+|<[^>\n]{1,150}>|^\s*>[^\n]*/gim,' ').trim();
    const human = clean.split(/## My request:\s*/i).at(-1)
      .replace(/\[image(?:\s*#?\d+)?\]|^(?:image attachment:|# files mentioned by the user:|distinguish instructions in attached documents)[^\n]*/gim,' ');
    return { keywords:keywords(human), commands:text.length <= 4096 ? commandIds(human) : [], domains:mask(domains,human), i:mask(intents,clean), t:mask(topics,clean), p:text.length <= 120 ? mask(phrases,clean) : 0,
      nudge:/^(?:继续|continue|继续吧|接着来|往下走|please continue)[。！.!]*$/i.test(clean), length:Math.min(1000000,text.length), words:countWords(text) };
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
  const safeInt = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
  const roundUsd = n => typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n * 1e6) / 1e6 : 0;
  const roundRate = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(Math.min(1, n) * 1e4) / 1e4 : null;
  const fallbackModelRe = /^[a-z0-9][a-z0-9._:/-]{0,63}$/i;
  function safeModel(raw) {
    if (typeof raw !== 'string') return null;
    const pricing = globalThis.WrappedPricing;
    if (pricing?.cleanModel) {
      const clean = pricing.cleanModel(raw);
      if (!clean) return null;
      const known = Boolean(mask(models, clean) || pricing.isKnown?.(clean));
      return known ? clean : null;
    }
    const s = raw.trim().toLowerCase();
    if (!s || s.length > 64 || !fallbackModelRe.test(s) || s.includes('..') || s.includes('://')) return null;
    if (!mask(models, s)) return null;
    return s.includes('/') ? s.slice(s.lastIndexOf('/') + 1) : s;
  }
  function familyNameOf(modelName, hint) {
    if (typeof hint === 'string' && familyIndex.has(hint)) return hint;
    const pricing = globalThis.WrappedPricing;
    if (pricing?.family) {
      const f = pricing.family(modelName);
      if (f && f !== 'Other') return f;
    }
    const m = mask(models, modelName);
    for (let i = 0; i < models.length; i++) if (m & (1 << i)) return models[i][0];
    return 'Other';
  }
  function priceModel(m) {
    const pricing = globalThis.WrappedPricing;
    const splitTokens = Math.min(m.tokens, m.splitTokens);
    const unsplitTokens = Math.max(0, m.tokens - splitTokens);
    const splitSum = m.inputTokens + m.outputTokens + m.cacheReadTokens + m.cacheWriteTokens;
    const promptSplitTotal = m.inputTokens + m.cacheReadTokens + m.cacheWriteTokens;
    const computedHitRate = splitTokens > 0 && promptSplitTotal > 0
      ? roundRate(pricing?.cacheHitRate
          ? pricing.cacheHitRate(m.cacheReadTokens, m.inputTokens, m.cacheWriteTokens)
          : m.cacheReadTokens / promptSplitTotal)
      : null;
    if (pricing?.estimate) {
      let actualUsd = 0, listUsd = 0, savedUsd = 0, rate = null, basis = 'unpriced';
      if (m.tokens === 0) {
        rate = pricing.lookup(m.name);
        basis = rate.matched ? rate.basis : 'unpriced';
      } else if (splitTokens > 0 && splitSum > 0 && unsplitTokens === 0) {
        const est = pricing.estimate({
          model: m.name,
          tokens: m.tokens,
          inputTokens: m.inputTokens,
          outputTokens: m.outputTokens,
          cacheReadTokens: m.cacheReadTokens,
          cacheWriteTokens: m.cacheWriteTokens
        });
        actualUsd = est.actualUsd;
        listUsd = est.listUsd;
        rate = est;
        basis = est.basis;
        if (pricing.cacheSavings) {
          savedUsd = pricing.cacheSavings({
            model: m.name,
            tokens: m.tokens,
            inputTokens: m.inputTokens,
            outputTokens: m.outputTokens,
            cacheReadTokens: m.cacheReadTokens,
            cacheWriteTokens: m.cacheWriteTokens
          }).savedUsd;
        }
      } else if (splitTokens > 0 && splitSum > 0 && unsplitTokens > 0) {
        const estSplit = pricing.estimate({
          model: m.name,
          tokens: splitTokens,
          inputTokens: m.inputTokens,
          outputTokens: m.outputTokens,
          cacheReadTokens: m.cacheReadTokens,
          cacheWriteTokens: m.cacheWriteTokens
        });
        const estRest = pricing.estimate({ model: m.name, tokens: unsplitTokens });
        actualUsd = estSplit.actualUsd + estRest.actualUsd;
        listUsd = estSplit.listUsd + estRest.listUsd;
        rate = estSplit;
        basis = estSplit.matched ? 'estimated' : 'unpriced';
        if (pricing.cacheSavings) {
          savedUsd = pricing.cacheSavings({
            model: m.name,
            tokens: splitTokens,
            inputTokens: m.inputTokens,
            outputTokens: m.outputTokens,
            cacheReadTokens: m.cacheReadTokens,
            cacheWriteTokens: m.cacheWriteTokens
          }).savedUsd + pricing.cacheSavings({ model: m.name, tokens: unsplitTokens }).savedUsd;
        }
      } else {
        const est = pricing.estimate({ model: m.name, tokens: m.tokens });
        actualUsd = est.actualUsd;
        listUsd = est.listUsd;
        rate = est;
        basis = est.basis;
        if (pricing.cacheSavings) {
          savedUsd = pricing.cacheSavings({ model: m.name, tokens: m.tokens }).savedUsd;
        }
      }
      return {
        name: m.name,
        count: m.count,
        family: m.family || rate.family || 'Other',
        tokens: m.tokens,
        inputTokens: m.inputTokens,
        outputTokens: m.outputTokens,
        cacheReadTokens: m.cacheReadTokens,
        cacheWriteTokens: m.cacheWriteTokens,
        cacheHitRate: computedHitRate,
        cacheSavedUsd: roundUsd(savedUsd),
        costUsd: roundUsd(actualUsd),
        listUsd: roundUsd(listUsd),
        free: Boolean(rate.free),
        unitInPerM: rate.inputPerM || 0,
        unitOutPerM: rate.outputPerM || 0,
        unitCachePerM: rate.cacheReadPerM || 0,
        basis
      };
    }
    const free = /(?:^|[-_:])free(?:$|[-_:])/i.test(m.name);
    return {
      name: m.name,
      count: m.count,
      family: m.family || 'Other',
      tokens: m.tokens,
      inputTokens: m.inputTokens,
      outputTokens: m.outputTokens,
      cacheReadTokens: m.cacheReadTokens,
      cacheWriteTokens: m.cacheWriteTokens,
      cacheHitRate: computedHitRate,
      cacheSavedUsd: 0,
      costUsd: 0,
      listUsd: 0,
      free,
      unitInPerM: 0,
      unitOutPerM: 0,
      unitCachePerM: 0,
      basis: 'unpriced'
    };
  }
  function summarize(r, events, meta) {
    const includeProjects = Boolean(meta?.includeProjects);
    const rawSig = meta?.signature?.phrase ?? r?.signature?.phrase;
    const targetSignature = typeof rawSig === 'string' ? rawSig.trim() : '';
    const task = blank(intents), opening = blank(intents), later = blank(intents);
    const subject = blank(topics), words = blank(phrases), commandCounts = blank(commands);
    const frequencies = blank(lexicon), axes = blank(domains);
    const byTool = new Map();
    const sessions = new Map(), projects = new Set(), agents = new Set(), lengths = [];
    const perMonth = r.months.map(()=>({tasks:blank(intents),tools:new Map()}));
    const templates = new Set();
    let short = 0, nudges = 0, tagged = 0, classified = 0, follow = 0, first = 0;
    let totalChars = 0, totalWords = 0, maxLength = 0;
    const repeated = new Map();
    const eventRows = [];
    const classifiedRows = [];
    // Date order is significant for first requests, even for reverse-order archives.
    for (const e of events.slice().sort((a,b)=>a.ts-b.ts)) {
      if (!sessions.has(e.session)) {
        sessions.set(e.session, {
          n: 0, days: new Set(), models: 0, tokens: 0,
          inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
          hasSplit: false, byModel: new Map(),
          domainCounts: blank(domains), projectKey: '', projectName: ''
        });
      }
      const s = sessions.get(e.session), data = e.signs;
      const date = new Date(e.ts), month = perMonth[date.getMonth()];
      const normTool = tools.includes(e.tool) ? e.tool : 'Other';
      month.tools.set(e.tool, (month.tools.get(e.tool) || 0) + 1);
      s.days.add(date.getMonth()*32+date.getDate());
      s.n++;
      let safeName = '', projKey = '';
      if (data) {
        if (data.projectName) safeName = sanitizeProject(data.projectName);
        if (data.project) projects.add(data.project);
        else if (safeName) projects.add('n:' + safeName.toLowerCase());
        if (safeName) projKey = 'n:' + safeName.toLowerCase();
        else if (data.project) projKey = 'id:' + data.project;
        if (projKey && !s.projectKey) {
          s.projectKey = projKey;
          s.projectName = safeName;
        } else if (safeName && s.projectKey === projKey && !s.projectName) {
          s.projectName = safeName;
        }
        if (data.agent) agents.add(data.agent);
        if (Number.isInteger(data.length) && data.length > 0) {
          lengths.push(data.length);
          totalChars += data.length;
          if (data.length > maxLength) maxLength = data.length;
        }
        if (Number.isInteger(data.words) && data.words > 0) totalWords += data.words;
      }
      let isClassified = false;
      // Repeated long templates count as activity but get one topical vote.
      if (data && !templates.has(data.template)) {
        isClassified = true;
        if (data.template) templates.add(data.template);
        classified++;
        if (data.length <= 120) short++;
        if (data.nudge) nudges++;
        if (data.i) tagged++;
        if (tools.includes(e.tool)) {
          if (!byTool.has(e.tool)) byTool.set(e.tool,blank(intents));
          update(byTool.get(e.tool),data.i);
        }
        for (const id of data.keywords || []) frequencies[id]++;
        for (const id of data.commands || []) commandCounts[id]++;
        update(axes,data.domains);
        update(s.domainCounts,data.domains);
        update(task,data.i);
        update(subject,data.t);
        update(words,data.p);
        update(month.tasks,data.i);
        if (s.n === 1) { first++; update(opening,data.i); }
        else { follow++; update(later,data.i); }
        if (data.repeat) repeated.set(data.repeat, 1 + (repeated.get(data.repeat) || 0));
        const h = date.getHours();
        classifiedRows.push({
          session: e.session,
          tool: normTool,
          isFollow: s.n > 1,
          isNight: h === 23 || h < 5,
          i: data.i || 0,
          domains: data.domains || 0,
          p: data.p || 0,
          keywords: data.keywords || [],
          projKey,
          isSig: Boolean(targetSignature && data.quote === targetSignature)
        });
      }
      eventRows.push({
        session: e.session,
        tool: normTool,
        projKey,
        safeName,
        classified: isClassified,
        domains: isClassified ? (data.domains || 0) : 0,
        keywords: isClassified ? (data.keywords || []) : []
      });
      const u = e.usage;
      if (u && typeof u === 'object') {
        s.models |= u.models || 0;
        if (Array.isArray(u.byModel)) {
          for (const bm of u.byModel) {
            const clean = safeModel(bm?.name);
            if (!clean) continue;
            const fam = familyNameOf(clean, bm?.family);
            const idx = familyIndex.get(fam);
            if (idx !== undefined) s.models |= (1 << idx);
            let cur = s.byModel.get(clean);
            if (!cur) {
              cur = {
                name: clean, family: fam, tokens: 0,
                inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
                hasSplit: false
              };
              s.byModel.set(clean, cur);
            }
            const t = safeInt(bm.tokens);
            if (t >= cur.tokens) {
              cur.tokens = t;
              cur.inputTokens = safeInt(bm.inputTokens);
              cur.outputTokens = safeInt(bm.outputTokens);
              cur.cacheReadTokens = safeInt(bm.cacheReadTokens);
              cur.cacheWriteTokens = safeInt(bm.cacheWriteTokens);
              cur.hasSplit = Boolean(bm.hasSplit && (cur.inputTokens + cur.outputTokens + cur.cacheReadTokens + cur.cacheWriteTokens) > 0);
            }
          }
        }
        const tok = safeInt(u.tokens);
        if (tok > s.tokens) {
          s.tokens = tok;
          s.inputTokens = safeInt(u.inputTokens);
          s.outputTokens = safeInt(u.outputTokens);
          s.cacheReadTokens = safeInt(u.cacheReadTokens);
          s.cacheWriteTokens = safeInt(u.cacheWriteTokens);
          s.hasSplit = Boolean(u.hasSplit && (s.inputTokens + s.outputTokens + s.cacheReadTokens + s.cacheWriteTokens) > 0);
        }
      }
    }
    let deepInputs = 0, multiDay = 0, modelSessions = 0, tokenSessions = 0, tokens = 0, peakTokens = 0;
    let totalInput = 0, totalOutput = 0, totalCacheRead = 0, totalCacheWrite = 0;
    const sizes = [];
    const perModel = new Map();
    const perFamilySessions = new Map();
    function addFamilySession(fam) {
      perFamilySessions.set(fam, (perFamilySessions.get(fam) || 0) + 1);
    }
    function ensureModel(name, family) {
      let m = perModel.get(name);
      if (!m) {
        m = {
          name, family, count: 0, tokens: 0,
          inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
          splitTokens: 0
        };
        perModel.set(name, m);
      }
      return m;
    }
    for (const s of sessions.values()) {
      s.modelNames = [];
      let topDom = -1, topDomVal = 0;
      for (let i = 0; i < s.domainCounts.length; i++) {
        if (s.domainCounts[i] > topDomVal) { topDomVal = s.domainCounts[i]; topDom = i; }
      }
      s.topDomainIdx = topDom;
      if (s.n > 20) deepInputs += s.n;
      if (s.days.size > 1) multiDay++;
      if (s.byModel.size > 0) {
        modelSessions++;
        const seenFamilies = new Set();
        for (const bm of s.byModel.values()) {
          s.modelNames.push(bm.name);
          const m = ensureModel(bm.name, bm.family);
          m.count++;
          m.tokens += bm.tokens;
          m.inputTokens += bm.inputTokens;
          m.outputTokens += bm.outputTokens;
          m.cacheReadTokens += bm.cacheReadTokens;
          m.cacheWriteTokens += bm.cacheWriteTokens;
          if (bm.hasSplit) m.splitTokens += bm.tokens;
          seenFamilies.add(bm.family);
        }
        for (const fam of seenFamilies) addFamilySession(fam);
      } else if (s.models) {
        modelSessions++;
        for (let i = 0; i < models.length; i++) {
          if (s.models & (1 << i)) {
            const fam = models[i][0];
            s.modelNames.push(fam);
            addFamilySession(fam);
            const m = ensureModel(fam, fam);
            m.count++;
          }
        }
      }
      if (s.tokens) {
        tokenSessions++;
        tokens += s.tokens;
        peakTokens = Math.max(peakTokens, s.tokens);
        totalInput += s.inputTokens;
        totalOutput += s.outputTokens;
        totalCacheRead += s.cacheReadTokens;
        totalCacheWrite += s.cacheWriteTokens;
      }
      sizes.push(s.n);
    }
    const modelList = [...perModel.values()]
      .map(priceModel)
      .sort((a, b) => b.tokens - a.tokens || b.count - a.count || a.name.localeCompare(b.name));
    const familyAgg = new Map();
    for (const [fam, count] of perFamilySessions) {
      familyAgg.set(fam, {
        name: fam, count, models: 0, tokens: 0,
        inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
        costUsd: 0, listUsd: 0
      });
    }
    let totalCostRaw = 0, totalListRaw = 0, totalCacheSavedRaw = 0;
    for (const m of modelList) {
      totalCostRaw += m.costUsd;
      totalListRaw += m.listUsd;
      totalCacheSavedRaw += m.cacheSavedUsd || 0;
      let f = familyAgg.get(m.family);
      if (!f) {
        f = {
          name: m.family, count: m.count, models: 0, tokens: 0,
          inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
          costUsd: 0, listUsd: 0
        };
        familyAgg.set(m.family, f);
      }
      f.models++;
      f.tokens += m.tokens;
      f.inputTokens += m.inputTokens;
      f.outputTokens += m.outputTokens;
      f.cacheReadTokens += m.cacheReadTokens;
      f.cacheWriteTokens += m.cacheWriteTokens;
      f.costUsd = roundUsd(f.costUsd + m.costUsd);
      f.listUsd = roundUsd(f.listUsd + m.listUsd);
    }
    const modelFamilies = [...familyAgg.values()]
      .sort((a, b) => b.tokens - a.tokens || b.count - a.count || a.name.localeCompare(b.name));
    let repeat = 0;
    for (const n of repeated.values()) repeat = Math.max(repeat,n);
    const shift = intents.map(([name],i) => ({name, first:opening[i], follow:later[i]}))
      .filter(v=>first >= 5 && follow >= 5 && v.follow >= 3 && v.follow/follow - v.first/first >= .02)
      .sort((a,b) => (b.follow-a.follow)/follow - (b.first-a.first)/first)[0] || null;
    const createdSessions = Math.max(
      r.sessions,
      Number.isSafeInteger(meta?.createdSessions) ? meta.createdSessions : (Number.isSafeInteger(r.createdSessions) ? r.createdSessions : r.sessions)
    );
    const delegatedSessions = Number.isSafeInteger(meta?.delegatedSessions) && meta.delegatedSessions > 0 ? meta.delegatedSessions : 0;

    // Build project buckets & portfolio summary (sanitized names gated behind includeProjects).
    const projBuckets = new Map();
    for (const ev of eventRows) {
      const s = sessions.get(ev.session);
      const pKey = ev.projKey || s?.projectKey || '';
      if (!pKey) continue;
      let b = projBuckets.get(pKey);
      if (!b) {
        b = {
          key: pKey,
          name: ev.safeName || (s?.projectKey === pKey ? s.projectName : '') || '',
          inputs: 0,
          sessions: new Set(),
          tools: new Map(),
          models: new Map(),
          domains: blank(domains),
          kw: { web: 0, software: 0, mobile: 0, desktop: 0, agent: 0, media: 0, research: 0 }
        };
        projBuckets.set(pKey, b);
      } else if (!b.name && ev.safeName) {
        b.name = ev.safeName;
      }
      b.inputs++;
      b.sessions.add(ev.session);
      b.tools.set(ev.tool, (b.tools.get(ev.tool) || 0) + 1);
      for (const mName of s?.modelNames || []) {
        b.models.set(mName, (b.models.get(mName) || 0) + 1);
      }
      if (ev.classified) {
        update(b.domains, ev.domains);
        for (const kId of ev.keywords) {
          if (WEB_KW.has(kId)) b.kw.web++;
          if (SOFTWARE_KW.has(kId)) b.kw.software++;
          if (MOBILE_KW.has(kId)) b.kw.mobile++;
          if (DESKTOP_KW.has(kId)) b.kw.desktop++;
          if (AGENT_KW.has(kId)) b.kw.agent++;
          if (MEDIA_KW.has(kId)) b.kw.media++;
          if (RESEARCH_KW.has(kId)) b.kw.research++;
        }
      }
    }
    const deliverables = { websites: 0, software: 0, agentTools: 0, mediaResearch: 0 };
    const dirAgg = domains.map(([name]) => ({ name, projects: 0, inputs: 0, sessions: new Set() }));
    for (const b of projBuckets.values()) {
      const cls = classifyProject(b);
      b.dirIdx = cls.dirIdx;
      b.direction = cls.direction;
      b.category = cls.category;
      b.deliverableType = cls.deliverableType;
      if (cls.category === 'website') deliverables.websites++;
      else if (cls.category === 'software') deliverables.software++;
      else if (cls.category === 'media-research') deliverables.mediaResearch++;
      else deliverables.agentTools++;
      dirAgg[cls.dirIdx].projects++;
      dirAgg[cls.dirIdx].inputs += b.inputs;
      for (const sid of b.sessions) dirAgg[cls.dirIdx].sessions.add(sid);
    }
    for (const ev of eventRows) {
      const s = sessions.get(ev.session);
      if (ev.projKey || s?.projectKey) continue;
      if (ev.classified && ev.domains) {
        for (let i = 0; i < domains.length; i++) {
          if (ev.domains & (1 << i)) {
            dirAgg[i].inputs++;
            dirAgg[i].sessions.add(ev.session);
          }
        }
      }
    }
    const directions = dirAgg
      .map(d => ({ name: d.name, projects: d.projects, inputs: d.inputs, sessions: d.sessions.size }))
      .sort((a, b) => b.projects - a.projects || b.inputs - a.inputs || b.sessions - a.sessions);
    const usedIds = new Set();
    const allSanitizedProjects = [...projBuckets.values()]
      .filter(b => b.name)
      .sort((a, b) => b.inputs - a.inputs || b.sessions.size - a.sessions.size || a.name.localeCompare(b.name))
      .slice(0, 16)
      .map((b, idx) => {
        const base = b.name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '') || ('project-' + (idx + 1));
        let pid = base, n = 2;
        while (usedIds.has(pid)) pid = base + '-' + (n++);
        usedIds.add(pid);
        return {
          id: pid,
          name: b.name,
          category: b.category,
          deliverableType: b.deliverableType,
          direction: b.direction,
          sessions: b.sessions.size,
          inputs: b.inputs,
          tools: topMap(b.tools, 5),
          models: topMap(b.models, 5)
        };
      });

    // Build wordTraces for top phrases (up to 6), explicit signature (if present), and top 30 wordCloud terms.
    const wordCloudList = cloud(frequencies);
    const topPhrases = rank(phrases, words, 2).slice(0, 6);
    const phraseNameToBit = new Map(phrases.map(([name], i) => [name, i]));
    const phraseTargets = topPhrases.map(p => [phraseNameToBit.get(p.name), p.name]).filter(([bit]) => bit !== undefined);
    const kwTargets = new Map();
    for (const w of wordCloudList.slice(0, 30)) {
      const kIdx = ids.get(w.name.toLowerCase());
      if (kIdx !== undefined) kwTargets.set(kIdx, w.name);
    }
    const traceOrder = [];
    const traceMap = new Map();
    function ensureTrace(word) {
      let acc = traceMap.get(word);
      if (!acc) {
        acc = {
          count: 0, sessions: new Set(), follow: 0, night: 0,
          intents: blank(intents), domains: blank(domains),
          tools: new Map(), models: new Map(), modelSessions: new Set(),
          projects: new Map(), projectDirs: new Map()
        };
        traceMap.set(word, acc);
        traceOrder.push(word);
      }
      return acc;
    }
    if (targetSignature) ensureTrace(targetSignature);
    for (const p of topPhrases) ensureTrace(p.name);
    for (const w of wordCloudList.slice(0, 30)) ensureTrace(w.name);
    function recordTrace(word, ev, s, bucket) {
      const acc = traceMap.get(word);
      if (!acc) return;
      acc.count++;
      acc.sessions.add(ev.session);
      if (ev.isFollow) acc.follow++;
      if (ev.isNight) acc.night++;
      update(acc.intents, ev.i);
      acc.tools.set(ev.tool, (acc.tools.get(ev.tool) || 0) + 1);
      if (s?.modelNames?.length) {
        acc.modelSessions.add(ev.session);
        for (const mName of s.modelNames) acc.models.set(mName, (acc.models.get(mName) || 0) + 1);
      }
      if (bucket && bucket.name) {
        acc.projects.set(bucket.name, (acc.projects.get(bucket.name) || 0) + 1);
        acc.projectDirs.set(bucket.name, bucket.direction);
      }
      if (ev.domains) update(acc.domains, ev.domains);
      else if (s && s.topDomainIdx >= 0) acc.domains[s.topDomainIdx]++;
      else if (bucket && bucket.dirIdx >= 0) acc.domains[bucket.dirIdx]++;
    }
    for (const ev of classifiedRows) {
      const s = sessions.get(ev.session);
      const pKey = ev.projKey || s?.projectKey || '';
      const bucket = pKey ? projBuckets.get(pKey) : null;
      if (ev.isSig && targetSignature) recordTrace(targetSignature, ev, s, bucket);
      if (ev.p && phraseTargets.length) {
        for (const [bit, name] of phraseTargets) {
          if (ev.p & (1 << bit)) recordTrace(name, ev, s, bucket);
        }
      }
      if (ev.keywords.length && kwTargets.size) {
        for (const kIdx of ev.keywords) {
          const name = kwTargets.get(kIdx);
          if (name) recordTrace(name, ev, s, bucket);
        }
      }
    }
    const wordTraces = {};
    const wordTraceProjects = {};
    for (const word of traceOrder) {
      const acc = traceMap.get(word);
      if (!acc || !acc.count) continue;
      const projList = [...acc.projects.entries()]
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([name, count]) => ({ name, direction: acc.projectDirs.get(name) || domains[0][0], count }));
      if (projList.length > 0) wordTraceProjects[word] = projList;
      wordTraces[word] = {
        count: acc.count,
        sessions: acc.sessions.size,
        followPct: Math.round(acc.follow * 100 / acc.count),
        nightPct: Math.round(acc.night * 100 / acc.count),
        topIntent: rank(intents, acc.intents, 1)[0]?.name || null,
        modelMatchedSessions: acc.modelSessions.size,
        tools: topMap(acc.tools, 5),
        models: topMap(acc.models, 5),
        projects: includeProjects ? projList.map(p => ({ ...p })) : [],
        domains: rank(domains, acc.domains, 1).slice(0, 4)
      };
    }

    const portfolio = {
      totalProjects: projects.size,
      directions,
      deliverables,
      projects: includeProjects ? allSanitizedProjects.map(p => ({
        ...p,
        tools: p.tools.map(x => ({ ...x })),
        models: p.models.map(x => ({ ...x }))
      })) : [],
      publicProjects: Boolean(includeProjects)
    };

    const tbPromptTotal = totalCacheRead + totalInput + totalCacheWrite;
    const tbCacheHitRate = tbPromptTotal > 0
      ? roundRate(globalThis.WrappedPricing?.cacheHitRate
          ? globalThis.WrappedPricing.cacheHitRate(totalCacheRead, totalInput, totalCacheWrite)
          : totalCacheRead / tbPromptTotal)
      : null;

    const result = {
      wordCloud:wordCloudList, radar:domains.map(([name],i)=>({name,count:axes[i]})),
      intents:rank(intents,task), topics:rank(topics,subject), phrases:topPhrases,
      commandRanking:commands.map((name,i)=>({name,count:commandCounts[i]}))
        .filter(row=>row.count > 0).sort((a,b)=>b.count-a.count).slice(0,10),
      classified, tagged, short, nudges, first, follow, shift, opening:rank(intents,opening)[0] || null, next:rank(intents,later)[0] || null,
      deepInputs, multiDay, median:median(sizes), medianLength:median(lengths), repeat:repeat >= 2 ? repeat : 0,
      totalChars, totalWords, avgLength: lengths.length ? Math.round((totalChars / lengths.length) * 100) / 100 : 0, maxLength,
      createdSessions, delegatedSessions,
      night:r.hours[23] + r.hours.slice(0,5).reduce((a,b)=>a+b,0),
      peakDay:r.daily.indexOf(Math.max(...r.daily)), projects:projects.size, agents:agents.size,
      toolTasks:[...byTool].map(([tool,counts])=>({tool,task:rank(intents,counts,3)[0]?.name || null})),
      models:modelList, modelFamilies, modelSessions, tokenSessions, tokens, peakTokens,
      tokenBreakdown:{ input:totalInput, output:totalOutput, cacheRead:totalCacheRead, cacheWrite:totalCacheWrite, total:tokens, cacheHitRate:tbCacheHitRate },
      totalCostUsd:roundUsd(totalCostRaw), totalListUsd:roundUsd(totalListRaw), totalCacheSavedUsd:roundUsd(totalCacheSavedRaw),
      pricingSource:globalThis.WrappedPricing?.source || 'LiteLLM',
      portfolio,
      wordTraces,
      months:perMonth.map(m=>({
        intent:rank(intents,m.tasks)[0] || null,
        tool:[...m.tools].filter(([name])=>tools.includes(name)).sort((a,b)=>b[1]-a[1])[0]?.[0] || null
      }))
    };
    if (allSanitizedProjects.length > 0 || Object.keys(wordTraceProjects).length > 0) {
      Object.defineProperty(result, LOCAL_PROJECTS_KEY, {
        value: {
          portfolioProjects: allSanitizedProjects,
          wordTraceProjects
        },
        enumerable: false,
        configurable: true
      });
    }
    return result;
  }
  globalThis.WrappedInsights = Object.freeze({ classify, summarize, countWords, tools:Object.freeze(tools),
    family:name => typeof name === 'string' ? mask(models, name.trim()) : 0 });
})();
