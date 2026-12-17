# Context Wrapped · 你和 AI 的一年

今年你最常让 AI 做什么？那几场聊了很久的对话，占了多少输入？把你选的记录交给本机工具，读一份可以离线打开的年报，再做一支配乐短片。

**[下载离线工具](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html)**　·　[交给自己的智能体](SKILL.md)　·　[看真实示例](https://harzva.online/context-wrapped/#report)　·　[Harzva 的个人分享](https://harzva.online/context-wrapped/share/harzva/)

[![Context Wrapped 的动态年轮与 Harzva 的真实年报](images/preview.png)](https://harzva.online/context-wrapped/)

## 先看几幕

[看心智词云](https://harzva.online/context-wrapped/share/harzva/?theme=dusk&scene=cloud)　·　[看八维画像](https://harzva.online/context-wrapped/share/harzva/?theme=celadon&scene=radar)　·　[看长对话占比](https://harzva.online/context-wrapped/share/harzva/?theme=paper&scene=depth)

[![极光年轮、暮色云海、瑞士撞色、东方青绿、纸艺 Bento，从同一份真实年报选取五幕](images/scenes.png)](https://harzva.online/context-wrapped/share/harzva/?theme=dusk&scene=cloud)

点「播放年报」进入竖屏阅读。打开「目录」跳到任意一幕，用方向键或左右滑动翻页。每幕里的标题、数字和词云固定在原位，年轮、星轨、唱片和图表随节奏变化。公开年报的「复制链接」能把朋友带到当前皮肤和章节。网页按需绘制，无需载入视频。

## 在哪里做什么

| 你想做的事 | 入口 | 数据去向 |
| --- | --- | --- |
| 把记录变成图表、年报或视频 | 下载离线 HTML，或用这个仓库的命令行 | 本机文件，无需访问产品网站 |
| 让智能体给出个人解读 | 将 [SKILL.md](SKILL.md) 交给你自己的智能体 | 由你选择模型，只给它所需的汇总数据 |
| 发给朋友看 | 导出只读 HTML，自己发送文件或托管到静态站点 | 只分享你选的年报 |
| 看作者公开的成品 | [harzva.online](https://harzva.online/context-wrapped/) | 网站仅提供静态阅读和使用指引，没有导入、智能体分析、上传或视频托管服务 |

## 本机使用

**直接使用浏览器**　下载 [context-wrapped.html](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html)，用新版桌面 Chrome 打开。可以先断网。点「生成我的年报」选择文件或目录，也可拖放。新导入成功后替换本次结果。切换到想看的年份，在年度概览下选择操作。

- **保存年报 HTML** 是只读单文件，包含当年的图表、配乐和已确认的文字。接收者无需安装程序。导出前可在「分享页公开项」自由开关「公开工程名称与产出明细」（个人导入默认关闭）、「公开模型与 LiteLLM 估值」与「公开词条穿透追踪」，预览即导出结果。**导出统计 JSON** 只保留汇总，不含候选原句、昵称、解读或未显式开启的工程明细。
- **一键导出视频** 生成 9∶16 竖屏短片。作者完整版有 13 幕，约 55 秒。勾选「精简版」可得到 6 幕、约 26 秒的短片，也包含词云。个人数据缺少相应记录时会自动跳过有关章节。默认带原创电子配乐《Afterglow》，可取消「配背景音乐」。支持时自动下载 MP4，也可预览后手动保存。系统支持文件分享时会显示「分享视频」。没有自动发布。
- **预览海报** 可保存 PNG。年轮外圈一天一条刻度，长度对应输入量。内圈随时间起伏。页面默认自动开启原创配乐《Afterglow》（受浏览器自动播放策略限制时，首次点击或按键后自动开始），动画和音乐可以分别控制，随时可关闭，也可通过 `?music=0` 默认静音。开启系统减少动态效果时，年轮默认暂停。

**使用自己的智能体**　把这段话交给能在本机运行命令的助手。

> 请按 https://github.com/Harzva/context-wrapped 的 SKILL.md 在本机生成我的 AI 协作年报。先确认年份和允许读取的目录。原始记录只交给本机统计程序，不读取或转发原文。依据汇总数据分析我的习惯、变化和能改进的地方，给出具体证据。交付 HTML 年报、汇总 JSON 和带音乐的竖屏 MP4。不要上传记录、年报或视频，也不要覆盖已有文件。

**直接运行命令**　需要 Node.js 22 或更新版本，无需安装 npm 依赖。制作视频另需本机已安装支持 H.264 和 AAC 编码的 Chrome 或兼容浏览器。下例以自己允许读取的 Codex 目录为例，按需替换。

```sh
git clone https://github.com/Harzva/context-wrapped.git
cd context-wrapped
mkdir -p reports
node bin/wrapped.mjs --year 2026 --out reports/year.html \
  --stats reports/summary.json --video reports/year.mp4 "$HOME/.codex/sessions"
```

文件和目录可以追加多个。默认选择最近有记录的年份。输出项可以单独使用。目标目录须已存在，已有文件不会被覆盖。只需要年报时可以省略 `--video`。只想看看效果时，用已公开的真实数据试跑。

```sh
node bin/wrapped.mjs --example --theme dusk --out reports/example.html --video reports/example.mp4
node bin/wrapped.mjs --example --theme paper --short --video reports/short.mp4
```

### 从汇总写出个人解读

先运行 `--stats`，让自己的智能体按 [SKILL.md](SKILL.md) 读取汇总。将有数据支撑的解读写成 `notes.json`，格式为 1 至 5 段纯文字组成的 JSON 数组，每段最多 240 字。确认后再次使用相同的输入范围，可以加上公开昵称和解读。

```sh
node bin/wrapped.mjs --year 2026 --stats reports/facts.json "$HOME/.codex/sessions"
# 自己或智能体写好 reports/notes.json 后
node bin/wrapped.mjs --year 2026 --name 小林 --notes reports/notes.json \
  --out reports/my-year.html --share reports/read-only.html \
  --video reports/my-year.mp4 "$HOME/.codex/sessions"
```

| 参数 | 结果 |
| --- | --- |
| `--out year.html` | 可离线打开、重新导入和导出视频的本机版，含所选年报 |
| `--stats summary.json` | 单年统计，供自己核查或分析 |
| `--name 昵称`、`--notes notes.json` | 选填。署名和解读显示在年报里。视频自动选取适合竖屏的统计片段 |
| `--share read-only.html` | 自包含只读分享页，不含导入逻辑、其他年份或视频。不会自行联网发布 |
| `--include-projects` | 选填（默认关闭）。显式开启时将脱敏后的工程目录短名写入工程版图与词条穿透，绝不写入完整本机路径 |
| `--hide-cost` | 选填（默认关闭）。在 `--share` 只读分享页中隐藏模型 LiteLLM 美元/人民币估值列 |
| `--video year.mp4`、`--silent` | 导出本机 MP4，加 `--silent` 制作无声版 |
| `--theme dusk` | 选择皮肤。默认极光年轮 `aurora`，另有暮色云海 `dusk`、瑞士撞色 `swiss`、东方青绿 `celadon`、纸艺 Bento `paper`。网页、海报与视频共用选择 |
| `--short` | 精简版，最多六幕。年报正文和汇总数据完整保留 |
| `--offline --out tool.html` | 从源码打包独立工具。只含作者的公开示例，不读本机对话 |
| `--example` | 用 Harzva 选择公开的汇总生成成品，不能和个人来源混用 |

默认优先导出 1080 × 1920、30 帧的 MP4，设备受限时可能降至 720 × 1280。浏览器的备用录制模式需保持页面在前台，少数环境仅能保存 WebM。命令行只写 MP4。可用 `CHROME_PATH` 指定已有浏览器的可执行文件。命令行会创建临时浏览器配置，阻止页面联网，结束后移除临时目录。若无法编码，已输出的报告仍保留，可换用兼容浏览器单独重试视频。

## 输入来源

| 工具 | 选择这些文件 |
| --- | --- |
| Codex | `~/.codex/sessions` 或 `~/.codex/archived_sessions` 内的 rollout JSONL |
| Claude Code | `~/.claude/projects` 内的会话 JSONL |
| Kimi Code | `~/.kimi-code/sessions` 下的 `agents/main/wire.jsonl` |
| ChatGPT | 解压导出包后选择 `conversations.json` 或其数字分片 |
| ContextStudio 个人档案 | `data/shards/month-YYYY-MM.js`，仅解析其中的 JSON 数组 |
| 通用记录 | 每行一个 JSON 对象，包含 `timestamp`、`sessionId`、`role` 为 `user` 和文本 `content` |

macOS 文件对话框可以按 ⌘⇧G 输入目录。浏览器逐行读取 JSONL，单个 JSON 文件上限为 128 MiB。大批量记录建议用命令行。不要同时导入一批记录的原始文件和二次归档。

## 示例与口径

[Harzva 的一页年报](https://harzva.online/context-wrapped/share/harzva/) 覆盖 2026 年 6 月 9 日到 12 月 6 日，按上海时间统计。2,190 场文字会话共 10,644 次输入。超过 20 轮的 102 场约占会话数的 4.7%，贡献了 52% 的输入。原档的模型与用量来自另一组有独立覆盖范围的记录，页面单独说明。示例中的一句原话经作者选择公开。

- 按设备当地时间分年。一条有时间的用户文字记录计一次输入，有输入的自然日计为活跃日。跨年会话按各年输入分别统计。没有记录的日期用零表示，不能据此推断停用。
- 过滤可识别的工具回执、任务通知与代理委派。ChatGPT 沿当前分支回溯。Codex 优先采用用户事件，合并同一轮或相邻 15 秒内的同文镜像。还会按同源会话、消息标识或时间与内容指纹去重。缺少会话标识时按文件分组。
- 会话深度分为 1、2–5、6–20、21 次及以上。开场与追问按时间排序。主题、动作和常用词来自固定词表，一条可命中多类。相同的长模板只投一次分类票。词表可能漏掉变体，也会误判。次数无法直接衡量效率、工作时长或成果。
- 词云按一条消息对同一词最多投一次票，固定词表优先匹配较长的词。剔除链接、行内代码和引用后，展示至少出现两次的前 60 个词，画面选取其中放得下的高频词，展开「查看全部高频词排行」可按分类筛选并与词云联动。少于三个词时跳过词云。
- **词条穿透追踪（Word X-Ray）**：点击常用词、口头禅原句、心智词云或高频词排行中的词条，可穿透查看该词主要流经哪些智能体工具、调用了哪些模型以及落在哪些工程或方向上（桌面端采用像素锁定流向图与 300px 恒宽原地检查器，移动端折叠为纵向脊柱）。
- **工程版图与产出（Projects & Deliverables）**：按领域与形态汇总活跃工程数、线上网站与 Web、桌面与移动软件以及 CLI/技能/仓库，支持按形态筛选与交互式星座图查看关联智能体与模型。本机分析默认不公开具体工程名称，仅展示匿名方向与形态分布，需由用户在界面勾选或通过 `--include-projects` 显式开启。
- 画像的八个轴表示消息提到了哪些领域。一条可涉及多个方向。最长轴对应提及最多的方向，其余轴按消息数等比缩放。该图不能代表能力评分。两个以上方向有记录时才显示。
- 统计全部可识别模型（按具体模型与家族归类）、总建会话数、输入字数体量与有据可查的 Token 构成（Codex 采用增量并区分缓存命中，Claude 按消息去重并区分缓存读写）。按公开 LiteLLM 参考单价给出透明的美元与人民币参考估值，并区分精确拆分口径、缓存折算与免费档模型。

## 分享和隐私

- **全部由本地智能体分析**：原始对话记录只在你的设备上由你自己的智能体和离线脚本解析，不经过本站服务器，不要求账号或 API 密钥。
- **公开页面仅为静态只读报告**：你在线上浏览的页面只是作者审查后决定公开的汇总成品（`connect-src 'none'`，无上传接口、无数据库、不含原始日志）。
- **即使你也托管同款网站，也只托管最终报告，本地数据绝不泄露**：把核对过的只读 HTML 或 `--out-dir` 静态目录部署到自己的域名时，线上仅保留汇总报告本身；你的本机对话日志、项目路径与私密上下文永远留在本地。

若你自行选用云端智能体协助撰写解读，它只接收你明确允许它读取的汇总 JSON。完全离线时可用本地模型或自己写解读。

日期分布可能暴露作息。原话与工程名称默认不导出，离线版可由本人按需勾选「分享页公开项」（工程名称与产出明细、模型与 LiteLLM 估值、词条穿透追踪），CLI 可通过 `--include-projects` / `--hide-cost` 精细控制。请在分享前核对授权、署名、解读、图片和数字。清空页面不会删除已经保存的文件。请勿提交日志、个人成品或凭据到仓库和 Issues。

想用自己的域名时，把检查过的 `--share` 文件作为静态页面的 `index.html` 发布即可；如果要镜像整套公开示例站点到多个域名或子路径，可运行 `node bin/reader.mjs --base-url https://your-domain.example/context-wrapped/ --out-dir dist` 生成对应 `canonical` 与社交卡片元数据的静态目录，分享链接会自动跟随当前访问域名和路径。也可以直接发送文件，无需经过 harzva.online。不要把任意第三方提交的 HTML 托管在自己的可信域名下。

## 开发

```sh
node --test test/*.test.mjs
node bin/reader.mjs
node bin/wrapped.mjs --offline --out context-wrapped.html
```

`local/` 是本机生成器源码，`bin/` 是命令行和打包入口。用最后一条命令测试完整离线版。`docs/` 仅包含公开阅读页和展示资产，运行第二条命令可重新生成两份公开页面。GitHub Pages 是静态镜像。代码采用 MIT 许可。

本机运行引导与统计口径说明参考了 [else human bench](https://elsewhere.news/zh/bench)。配色、年轮、配乐和视频渲染独立实现。

**English** · Build an AI year in review on your own device. [Download the offline tool](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html) or run the Node CLI. Export a standalone HTML report, aggregate JSON, PNG and a portrait movie with optional original music. Bring your own agent for analysis. The [website](https://harzva.online/context-wrapped/) only displays published reports. The interface is in Chinese.
