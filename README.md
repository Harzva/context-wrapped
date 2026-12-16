# Context Wrapped · 你和 AI 的一年

把自己选择的会话记录做成一份 AI 协作年报。翻看一年中最忙的月份、常用工具、最活跃的时段和对话深度，保存一张由每天的输入量绘成的海报。

**[打开网站](https://harzva.github.io/context-wrapped/)**　·　[下载单文件离线版](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html)　·　[查看发布记录](https://github.com/Harzva/context-wrapped/releases)

[![Context Wrapped 合成数据示例](images/preview.png)](https://harzva.github.io/context-wrapped/)

## 年轮和音乐

外圈从一月开始顺时针排列，每天一条刻度。内圈随时间缓慢起伏。图下的「暂停动画」能停在当前画面。系统开启减少动态效果时，页面会保持静止，直到你选择播放。

点右上角的「开启音乐」可以听到浏览器合成的原创电子配乐，年轮随节拍轻微起伏。再次点击即可关闭。初次打开没有声音，切换到后台会暂停。导出的 PNG 是静态图片。

## 第一次使用

1. 在网站上先看合成示例。也可以下载离线版，断网后用浏览器打开。
2. 选择「生成我的年报」，选取会话文件或整个记录目录。多个来源可一次多选，也可以使用下方命令合并目录。每次新导入都会替换本页的上次结果。
3. 切换年份，在月份图上查看细节。预览海报后再保存 PNG。

| 工具 | 选择这些文件 |
| --- | --- |
| Codex | `~/.codex/sessions` 或 `~/.codex/archived_sessions` 下的 rollout JSONL |
| Claude Code | `~/.claude/projects` 下的会话 JSONL |
| Kimi Code | `~/.kimi-code/sessions` 下的 `agents/main/wire.jsonl` |
| ChatGPT | 解压导出包后选择 `conversations.json` 或对应的数字分片 |
| ContextStudio 个人档案 | `data/shards/month-YYYY-MM.js`，只读取其中的 JSON 数组 |
| 通用记录 | 每行一个 JSON 对象，含 `timestamp`、`sessionId`、`role: "user"` 和文本 `content` |

macOS 的文件对话框中可用 ⌘⇧G 输入目录。Windows 的用户目录可从 `%USERPROFILE%` 进入。只选择打算分析的目录。浏览器会逐行读取 JSONL，单个 JSON 文件上限为 128 MiB，超大导出建议用命令行。

## 让本机的 AI 助手来做

复制下面这段，交给能在本机运行命令的助手。无需把日志粘贴进对话。

> 请按 https://github.com/Harzva/context-wrapped 的 README 在本地生成我的 AI 协作年报。先让我确认会话文件或目录和年份，然后在本机运行 CLI。不要把日志内容发给模型，不要上传报告或覆盖文件。

## 命令行生成个人报告

需要 Node.js 22 或更新版本，无需安装依赖。先确认范围，再把下例的目录换成自己要分析的目录。

```sh
git clone https://github.com/Harzva/context-wrapped.git
cd context-wrapped
node bin/wrapped.mjs --out ./my-year.html --year 2026 "$HOME/.codex/sessions"
```

可在末尾再加一个或多个文件或目录。省略 `--year` 会选择最近有记录的一年。输出文件可离线双击打开，包含该年的聚合统计。输出目录要预先存在，程序会拒绝覆盖同名文件。若只想打包工具供他人使用，运行以下命令，它不会读取个人记录。

```sh
node bin/wrapped.mjs --offline --out ./context-wrapped.html
```

## 统计方法

- 使用当前设备时区按自然年分组。一条可识别的用户文字消息计一次输入，有输入的自然日计一天。会话跨年时，各年分别统计当年的输入。最长连续天数在每年 1 月 1 日重新计算。
- 会话深度按每场的输入次数分成 1 次、2–5 次、6–20 次、21 次以上四组。图表反映所选记录的使用情况，不能据此判定协作能力、产出或工作时长。
- 忽略能识别的工具回执、代理委派和纯图片记录。ChatGPT 只沿当前分支回溯。Codex 优先取用户事件，同一轮或相邻 15 秒内同文的镜像消息会去重。
- 相同来源下用会话标识和消息标识或时间与内容指纹去重。缺失会话标识时按文件归组。同一毫秒的相同文本可能合并。不同版本的记录格式、时区和缺失时间会影响统计。请避免把同一批原始日志与归档重复导入。

## 数据边界

静态页面首次加载会向网站请求页面与脚本。导入后在浏览器内计算，不向服务端或模型发送会话，不使用第三方分析、Cookie 或本地存储保存报告。点击 GitHub 或下载链接会访问相应网站。对敏感记录可先下载离线版并断网使用。

解析时需要在内存中读取文字、时间和会话标识。生成的报告只保留固定工具分类与统计数值，无原话、路径、原始标识或项目名称。每日活动仍可能反映个人作息。分享前请检查海报或报告，关闭浏览器不会删除你已保存的文件。请勿将真实日志、个人年报或含隐私的截图提交到仓库或 Issues。

## 开发

直接打开 `docs/index.html`，或用静态服务器托管 `docs/`。执行 `node --test test/*.test.mjs` 运行合成样本测试。浏览器和命令行共用解析与统计代码。MIT 许可。

灵感来自 [else human bench](https://elsewhere.news/zh/bench) 的本机运行引导与公开统计口径。项目独立实现，未接入该评测或它的数据服务。

---

**English** · A local-first year in review for AI conversations. Open the [demo](https://harzva.github.io/context-wrapped/) or [download the offline HTML](https://github.com/Harzva/context-wrapped/releases/latest/download/context-wrapped.html). Select local Codex, Claude Code, Kimi Code or ChatGPT exports. The charts and PNG are generated on your device. The interface is in Chinese. No dependencies or model API required.
