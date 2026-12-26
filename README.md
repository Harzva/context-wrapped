# Context Wrapped · 你和 AI 的一年

今年你最常让 AI 做什么？那几场聊了很久的对话，占了多少输入？用零依赖本机命令自动汇总 15+ 种本地 AI 智能体会话，生成可以离线打开的互动年报、只读分享页与配乐竖屏短片——现支持 **6 套年报皮肤**，包含全新 **最多 16 幕的插画年报「漫游手账（toybox）」**、**12 姿态原创太空猫「Harzva」** 与 **100% 本机实算可核验称号**。

**[看在线示例（主站）](https://harzva.online/context-wrapped/)**　·　**[镜像站](https://watchpaw.store/context-wrapped/)**　·　[Harzva 的个人分享](https://harzva.online/context-wrapped/share/harzva/)　·　[交给自己的智能体](SKILL.md)　·　[下载离线工具](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html)

[![Context Wrapped 的动态年轮与 Harzva 的真实年报](images/preview.png)](https://harzva.online/context-wrapped/)

## 你最常用的编程语言

梗图里的 2018 年，榜首是 Python。到了你的对话框，会不会变成「继续」？

[下载最新版离线工具](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html)，用浏览器打开，导入记录，点首页的「编程语言榜」。左侧沿用 2018 年网络梗图的示意热度，右侧按所选年份的短指令命中条数排序。两边单位不同，刻度独立。

- 生成器、只读分享页和六套皮肤的完整版都支持双榜。点「重播对比」再看一次，或点「看这一幕」进入竖屏模式。系统开启减少动态效果时，直接显示结果。
- 命令行可用 `--name 小林` 设置署名，不填则使用「你」。统计只保留固定词表和计数。每条输入的同一个词最多计一次，重叠词优先匹配长词。例如「不要解释」只算一项。
- 按年去重后，统计清理代码、链接和引用后不超过 120 个字符的短请求。最多显示 10 项，不足时按实际数量显示。旧版汇总可沿用已收录的常用短语。没有命中时，页面说明原因并跳过竖屏章节。
- 最新离线版与源码以 GitHub Release 为准，独立演示站点可能仍为旧版。

## 先看几幕

[看在线演示](https://harzva.online/context-wrapped/share/harzva/?theme=toybox)　·　[看心智词云](https://harzva.online/context-wrapped/share/harzva/?theme=dusk&scene=cloud)　·　[看八维画像](https://harzva.online/context-wrapped/share/harzva/?theme=celadon&scene=radar)　·　[看长对话占比](https://harzva.online/context-wrapped/share/harzva/?theme=paper&scene=depth)

[![极光年轮、暮色云海、瑞士撞色、东方青绿、纸艺 Bento、漫游手账，同一份真实年报的六套皮肤代表幕](images/scenes.png)](https://harzva.online/context-wrapped/share/harzva/?theme=toybox)

点「播放年报」进入竖屏阅读。打开「目录」跳到任意一幕，用方向键或左右滑动翻页。每幕里的标题、数字和词云固定在原位，年轮、星轨、唱片、外圈 365 天频谱和手账插画随节奏变化。公开年报的「复制链接」能把朋友带到当前皮肤和章节。网页按需绘制，无需载入视频。

## 漫游手账（`toybox`）· 16 幕插画年报与太空猫「Harzva」

`v2.4.0` 在六套皮肤中加入编程语言榜。第六套皮肤 **`漫游手账`（`--theme toybox`，快捷别名 `o`）**用米白点阵手账纸与钴蓝星夜交替编排一整年的 AI 协作足迹：

- **16 幕手账插画叙事**：涵盖封面月度柱与方印、花海山坡工程版图、毛绒圆顶星期节奏、像素高楼单日峰值、12 个月圆角热力图、心智词云与流向穿透、八维协作雷达、24 小时昼夜作息钟、对话深度积木塔与累计字数、编程语言双榜、纸胶带招牌口头禅、意图与主题双轨分布、多智能体星际舰队、锯齿算力账本（Token 用量与 Prompt Cache 命中率）、写给明年的便签小纸条，以及像素大字专属年份封底（完整版最多 16 幕约 68 秒，`--short` 精简版 6 幕约 26 秒；缺少记录的章节自动略过）。
- **12 姿态原创太空猫「Harzva」**：纯 Canvas 2D 本地矢量绘制的光泽盲盒质感吉祥物（站桩、浇花、托云、楼顶看星、探头、欢呼、放大镜寻词、画板创作、困倦夜航、捧书深读、扩音喊话、工具箱就位），零外部图片请求，开启系统减少动态效果时保持安静清晰的静态构图。
- **可核验本机实算称号（零虚构全站排名）**：`连击之王`、`深夜常客`、`周末最勤`、`项目种植户`、`长谈拍档`、`火力全开` 等徽章与 `独一档`、`连击王`、`种树王`、`夜航员`、`周末派`、`常驻派`、`起步中` 方印全部由本机记录确定性算出，每枚称号均附上精确计算依据（如 `最长连续 52 天`、`23–05 点占 22%`、`单日峰值 419 次，为日均 4.3 倍`），绝不编造“超过 99% 用户”等虚构全站百分比排行。

![漫游手账（toybox）核心与扩展插画幕一览](images/toybox-showcase.png)

![原创太空猫「Harzva」12 种手账姿态一览](images/mascot-poses.png)

## 在哪里做什么

| 你想做的事 | 入口 | 数据去向 |
| --- | --- | --- |
| 自动扫描 15+ 种本机智能体生成年报与视频 | `node bin/wrapped.mjs`（在源码目录运行） | 纯本机运行，原始记录不离开设备 |
| 拖拽文件离线生成 | 下载独立 [context-wrapped.html](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html) | 浏览器本机解析，可完全断网 |
| 让智能体给出个人解读 | 将 [SKILL.md](SKILL.md) 交给你自己的智能体 | 由你选择模型，只向它提供汇总 JSON |
| 看公开成品 | [harzva.online](https://harzva.online/context-wrapped/) / [watchpaw.store](https://watchpaw.store/context-wrapped/) | 仅静态只读报告，无上传接口、无数据库、无视频托管 |

## 本机使用

### 1. 零依赖命令行（推荐，v2.4.0）

需要 **Node.js 22 或更新版本**（使用内置 `node:sqlite`，零第三方 npm 依赖）。导出视频另需本机已安装支持 H.264 与 AAC 的 Chrome、Chromium 或 Microsoft Edge。

```sh
git clone https://github.com/Harzva/context-wrapped.git
cd context-wrapped

# 第 0 步：先探测本机已安装的 15+ 智能体会话来源（不读取聊天正文）
node bin/wrapped.mjs --list-sources

# 第 1 步：自动扫描全部已发现来源，用「漫游手账」皮肤生成汇总 JSON、互动年报、只读分享页与竖屏 MP4
mkdir -p reports
node bin/wrapped.mjs --scan-local --year 2026 --theme toybox \
  --stats reports/summary.json --out reports/year.html \
  --share reports/read-only.html --video reports/year.mp4
```

也可以按需追加手动导出的路径（如 ChatGPT `conversations.json`），或用 `--sources` 只统计指定智能体：

```sh
node bin/wrapped.mjs --scan-local --sources codex,claude,kimi \
  --year 2026 --theme aurora --out reports/year.html "./chatgpt-export/conversations.json"
```

也可以直接下载仓库 ZIP，解压并进入仓库目录。所有命令均无需执行 `npm install`。

只想用公开示例试跑效果：

```sh
node bin/wrapped.mjs --example --theme toybox --out reports/toybox.html --video reports/toybox.mp4
node bin/wrapped.mjs --example --theme toybox --short --video reports/short.mp4
```

### 2. 交给自己的智能体

把下面这段话直接发给能在本机运行命令的智能体（完整步骤见 [SKILL.md](SKILL.md)）：

> 请按 https://github.com/Harzva/context-wrapped 的 SKILL.md 在本机生成我的 AI 协作年报。从 GitHub 下载源码后在仓库目录中使用 node bin/wrapped.mjs。先运行 --list-sources 列出本机检测到的 15+ 智能体会话并和我确认年份，再用 --scan-local 离线统计。原始记录只交给本机程序，不读取或转发原文。依据汇总数据分析我的习惯、变化和能改进的地方，给出具体证据。交付 HTML 年报、汇总 JSON、只读分享页和带音乐的竖屏 MP4。不要上传记录、年报或视频，也不要覆盖已有文件。

先运行 `--stats` 输出汇总 JSON，让智能体只读汇总写 1 至 5 段纯文字解读到 `notes.json`（JSON 字符串数组，每段最多 240 字，避免 `/`、链接、路径、凭据与标记），再带 `--notes` 渲染成品：

```sh
node bin/wrapped.mjs --scan-local --year 2026 --stats reports/summary.json
# 智能体根据 summary.json 写好 reports/notes.json 后
node bin/wrapped.mjs --scan-local --year 2026 --theme toybox --name 小林 \
  --notes reports/notes.json --out reports/my-year.html \
  --share reports/read-only.html --video reports/my-year.mp4
```

### 3. 直接使用离线浏览器版

下载 [context-wrapped.html](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html) 用桌面 Chrome 打开（可先断网），点击「生成我的年报」或拖放日志目录即可生成。

- **保存年报 HTML**：生成自包含只读单文件，接收者无需安装程序。工具默认仅自动脱敏密钥与凭据，保留脱敏后的工程短名与 LiteLLM 估值以便完整查看词条穿透与工程版图；导出前可在页面内「分享页公开项」随时取消勾选「公开工程名称与产出明细」、「公开模型与 LiteLLM 估值」或「公开词条穿透追踪」，预览即导出结果。
- **一键导出视频**：生成 9∶16 竖屏短片（`漫游手账` 完整版最多 16 幕约 68 秒，其余五套皮肤最多 14 幕约 60 秒；勾选「精简版」最多 6 幕约 26 秒），默认附带原创电子配乐《Afterglow》，可取消「配背景音乐」。
- **预览海报与音频**：支持任意皮肤与章节保存 PNG 海报；年轮、外圈 365 天频谱与音乐均可独立开关，可通过 `?music=0` 默认静音；开启系统减少动态效果时动态背景默认暂停。

### CLI 参数一览

| 参数 | 说明 |
| --- | --- |
| `--list-sources` | 探测并列出本机 15+ 智能体会话来源（状态与脱敏 `~/` 路径），不读取正文；可搭配 `--json` 输出结构化 JSON |
| `--scan-local` | 自动扫描本机已发现的全部智能体会话，可与位置参数（如 ChatGPT `conversations.json`）组合使用 |
| `--sources <csv>` | 搭配 `--scan-local` 或 `--list-sources` 按逗号过滤来源（支持 13 类 runtime ID、具体 source ID 及常见别名） |
| `--home <dir>` | 覆盖本机探测的家目录根路径（搭配 `--scan-local` / `--list-sources`） |
| `--year <YYYY>` | 指定统计年份；省略时默认取最近有记录的一年 |
| `--out <file.html>` | 输出可离线打开、切换 6 套皮肤、调节公开项与导出视频的本机互动年报 |
| `--stats <file.json>` | 输出单年汇总统计 JSON，供人工核对或交给智能体分析 |
| `--share <file.html>` | 输出自包含只读分享页，不含导入器、其他年份或视频，不会自动联网发布 |
| `--name <昵称>`、`--notes <file.json>` | 选填。公开署名与 1–5 段纯文字解读 |
| `--hide-projects` | 选填。显式隐藏具体工程名（默认已包含脱敏后的工程短名；`--include-projects` 作为向后兼容空操作保留，与本项互斥） |
| `--hide-cost` | 选填。隐藏模型 LiteLLM 美元/人民币参考估值列 |
| `--video <file.mp4>`、`--silent` | 用本机浏览器导出竖屏 MP4；追加 `--silent` 制作无声版 |
| `--theme <id>` | 选择皮肤：`aurora`（极光年轮，默认）、`dusk`（暮色云海）、`swiss`（瑞士撞色）、`celadon`（东方青绿）、`paper`（纸艺 Bento）、`toybox`（漫游手账，16 幕插画年报与太空猫「Harzva」） |
| `--short` | 精简短片模式（最多 6 幕），年报正文与统计数据完整保留 |
| `--offline --out <tool.html>` | 从源码打包独立离线 HTML 工具（仅含公开示例，不读取个人对话） |
| `--example` | 用 Harzva 公开的汇总数据试跑，不能与个人来源混用 |

**实机提示**：命令行导出 `--video` 优先生成 `1080 × 1920`、30fps 的 H.264 + AAC MP4，且会创建隔离的临时浏览器配置并禁止联网。若系统盘剩余空间紧张，可提前设置 `TMPDIR` 指向空间充足的外置磁盘目录；若浏览器未安装在默认路径，可通过 `CHROME_PATH` 指定可执行文件。目标目录须已存在，已有文件不会被覆盖。

## 输入来源（15+ 本机智能体 + 手动导入）

`--scan-local` 自动发现以下本机来源（`--sources` 括号内为规范 runtime ID 与别名）：

| 智能体 / 来源 | `--sources` 标识 | 自动发现 / 手动导入说明 |
| --- | --- | --- |
| Codex（含多账号与归档） | `codex`（`codex-default`、`codex-<account>`） | 默认会话、托管多账号目录与 `archived_sessions`（支持顶层符号链接） |
| Claude Code | `claude`（别名 `claude-code`） | `~/.claude/projects` 会话 JSONL |
| Kimi Code | `kimi`（别名 `kimi-code`） | `~/.kimi-code/sessions` 下的 `wire.jsonl` |
| Gemini CLI | `gemini`（别名 `gemini-cli`） | 本机 Gemini CLI 会话日志 |
| WorkBuddy / CodeBuddy | `workbuddy`、`codebuddy` | 本机 WorkBuddy 与 CodeBuddy 会话目录 |
| Antigravity IDE / CLI | `agy`（`agy-ide`、`agy-cli`，别名 `antigravity`） | 本机 Antigravity IDE 与 CLI 历史记录 |
| OpenCode / ZCode / Hermes | `opencode`、`zcode`、`hermes` | 通过 Node 22 内置 `node:sqlite` 直接只读解析本地数据库 |
| Bot Studio / OpenBot | `botstudio`（`bot-studio`，别名 `openbot`） | 本机 Bot Studio / OpenBot 会话与任务记录 |
| Pi / Grok | `pi`、`grok` | 本机 Pi 与 Grok 客户端会话日志 |
| ChatGPT / ContextStudio / 通用 JSONL | 位置参数或浏览器拖放 | `conversations.json`（及数字分片）、`month-YYYY-MM.js` 或通用 `{ timestamp, sessionId, role: "user", content }` JSONL |

浏览器单 JSON 文件上限为 128 MiB，大批量记录建议直接使用 `node bin/wrapped.mjs --scan-local`。不要把同一批记录的原始日志与二次月度归档混在一起重复导入。

## 示例与口径

[Harzva 的一页年报](https://harzva.online/context-wrapped/share/harzva/) 覆盖 2026 年 6 月 9 日到 12 月 6 日，按上海时间统计。2,190 场文字会话共 10,644 次输入；超过 20 轮的 102 场约占会话数的 4.7%，贡献了 52% 的输入。模型与用量统计来自带独立覆盖范围的记录，页面已单独注明。

- **时间与去重**：按设备当地时间分年；过滤可识别的工具回执、任务通知与代理委派，按同源会话、消息标识与短窗指纹去重。无记录的日期记为零，不代表停用。
- **深度与词云**：会话深度分为 `1`、`2–5`、`6–20`、`21+` 轮；词云剔除链接、行内代码与引用，单条消息对同一词最多投一次票，重复长模板只计一次。频次不代表能力评分。
- **本机实算称号与方印**：星期节奏按自然日（周一至周日）聚合；所有徽章与年度方印均直接对应本机连续天数、深夜占比、周末占比、工程数、单场最长轮数或单日峰值倍数，写明真实计算依据，不含任何虚构全站百分比排名。
- **词条穿透追踪（Word X-Ray）**：点击常用词、口头禅、词云或排行词条，穿透查看该词主要流经哪些智能体、调用了哪些模型、落在哪些工程或方向上。
- **工程版图与产出（Projects & Deliverables）**：汇总活跃工程数、线上网站、桌面/移动应用与 CLI/仓库，支持按形态筛选和交互式 Bento/星座视图。默认仅脱敏密钥与凭据，保留脱敏后的工程短名；如需隐藏，可在界面取消勾选或传 `--hide-projects`。
- **模型、缓存命中率与 LiteLLM 估值**：归类可识别模型与家族，统计 Prompt Cache 命中率与缓存节省额度，按公开 LiteLLM 参考单价给出透明的美元/人民币估值（缺失单价的模型留白不虚构）；可用 `--hide-cost` 或界面复选框关闭。

## 分享与隐私保证

- **100% 本地解析**：原始聊天记录只由你本机的离线脚本或浏览器处理，不上传、不经过任何第三方服务器，无需登录账号或 API Key。
- **仅脱敏密钥，可控分享**：密钥、Token、Bearer、密码等凭据与含密钥特征的名称在收集阶段自动脱敏；脱敏后的工程短名与估值默认展示以便完整复盘，导出只读分享页前可在界面或 CLI（`--hide-projects`、`--hide-cost`）一键关闭。
- **公开站点纯静态只读**：[harzva.online](https://harzva.online/context-wrapped/) 与 [watchpaw.store](https://watchpaw.store/context-wrapped/) 仅托管作者审查后公开的静态只读报告（CSP `connect-src 'none'`，无后端上传、无数据库、不含原始日志）。自建站点同样只托管你核对过的静态文件，本地日志绝不外泄。
- 如使用云端智能体协助撰写 `notes.json`，它只接收你显式提供的 `summary.json`；完全离线时可用本地模型或手动编写。请勿向仓库或 Issues 提交日志、个人成品或凭据。

如需托管到自己的域名，可将核对过的 `--share` 文件作为 `index.html` 发布；若要镜像整套公开示例站，可运行：

```sh
node bin/reader.mjs --base-url https://your-domain.example/context-wrapped/ --out-dir dist
```

## 开发

```sh
npm test
npm run build:site
node bin/wrapped.mjs --offline --out context-wrapped.html
```

`local/` 为本机生成器与 `local/collectors/` 多智能体收集器源码，`bin/` 为命令行与站点打包入口，`docs/` 仅包含公开静态展示页与 6 套皮肤渲染引擎（含 `badges.js`、`toybox-mascot.js`、`toybox-scenes.js`、`toybox-extra-scenes.js`）。代码采用 MIT 许可。

本机运行引导与统计口径说明参考了 [else human bench](https://elsewhere.news/zh/bench)。配色、年轮、漫游手账插画、太空猫「Harzva」、配乐和视频渲染独立实现。

**English** · Local-first AI year in review (`v2.4.0`) across 15+ coding agents and chat tools with zero npm dependencies (`Node.js >= 22`). Run `node bin/wrapped.mjs --list-sources` then `--scan-local --theme toybox` to generate a standalone interactive HTML report (6 themes including the 16-scene illustrated **Toybox** journal, 12-pose Canvas2D space-cat mascot **Harzva**, and verifiable local-only badges with zero fake percentiles), aggregate JSON, read-only share page, and a 9:16 portrait MP4 with optional original music — completely on your own device. Live static demos: [harzva.online](https://harzva.online/context-wrapped/) · [watchpaw.store](https://watchpaw.store/context-wrapped/). The interface is in Chinese.
