# Pangolin Browser — 产品需求文档（PRD）

| 项 | 内容 |
| --- | --- |
| 状态 | 草案 v0.4 |
| 负责人 | JoeHe0x |
| 日期 | 2026-12-16 |
| 关联 | 旧项目 `zuri-agent`（UI、元素选取、页面工具的来源） |

## 1. 背景与目标

zuri-agent 自带完整的 Agent 运行时：模型网关、provider、会话持久化、工具执行、channels。
维护成本高，能力也不一定超过 Claude Code 这类本地 Agent。

Pangolin Browser 只做一层"皮"：把本地 Agent（首个目标是 Claude Code）放进浏览器侧边栏，
并让它能看到、操作当前页面。大脑、会话、skill、MCP 都留在本地 Agent，扩展不再重复实现。

### 目标

1. 在 Chrome 侧边栏里与本地 Claude Code 对话，流式显示。
2. 保留旧项目的 UI 观感、**选取页面元素**、**模型选择**。
3. 让 Agent 通过浏览器工具读取和操作用户当前标签页，且每个有副作用的操作可被用户确认。
4. 提供**本地 Agent 的 skill 与 MCP 手动配置**界面，并可查看、启停已安装插件。
5. 代码量保持小：扩展 UI + 一个本地 host，不自建 Agent loop。

### 非目标

- 不做 channels（Slack、飞书等消息通道）。
- 不做自有模型网关、provider 配置、API key 管理。
- 不做自有会话存储。会话由 Claude Code 持有，扩展只记录 session id。
- 不做云端服务和账号体系。
- 不上架 Chrome Web Store；只以源码或安装器形式分发，仅供个人本机使用。
- v1 不做 Firefox、Safari；Linux 不在支持范围。macOS 与 Windows 都可用发布包安装，也可源码方式注册 native host（`npm run host:install`）。

## 2. 用户与场景

目标用户：已经在本机使用 Claude Code 的开发者和高级用户。

| 场景 | 例子 |
| --- | --- |
| 针对当前页提问 | "总结这篇文章"、"这个报错页面是什么意思" |
| 针对选中元素提问 | 选中一个表格，问"把它整理成 CSV" |
| 让 Agent 操作页面 | "把这个表单填好，提交前让我确认" |
| 复用本地能力 | 让 Agent 用已装的 skill 或 MCP 处理页面内容 |

## 3. 用户故事

| ID | 作为 | 我想 | 以便 |
| --- | --- | --- | --- |
| U1 | 用户 | 点工具栏图标打开侧边栏并直接提问 | 不切换窗口 |
| U2 | 用户 | 看到回复逐字流出，并能随时停止 | 控制长任务 |
| U3 | 用户 | 点"选取元素"，在页面上点选，再把它附加到输入框 | 给 Agent 精确的上下文 |
| U4 | 用户 | 在界面里切换模型 | 按任务选速度或质量 |
| U5 | 用户 | Agent 要点击、输入、提交时先看到确认卡片 | 防止误操作和被网页诱导 |
| U6 | 用户 | 查看、启用、停用、手动添加 skill 与 MCP | 不用手改配置文件 |
| U7 | 用户 | 看到历史会话并继续 | 接着上次的任务 |
| U8 | 用户 | 出问题时看到明确原因和修复步骤 | 比如 host 未安装、未登录 Claude |

## 4. 功能范围

优先级：P0 = v1 必须，P1 = v1 之后尽快，P2 = 待定。

### 4.1 对话（P0）

- 输入框：Enter 发送，Shift+Enter 换行，输入法组合期间不发送。
- 流式渲染 Markdown 与代码块；中途可停止，停止后保留已输出内容。
- 每次请求有唯一 id，只接受当前请求的事件，丢弃过期事件。
- 出错时在对话中显示原因和下一步操作。
- 已实现：回合视图（折叠步骤与耗时）、thinking 展示、发送队列（运行中可排队或撤回）、失败重试、
  编辑较早提示后从该处分叉会话、对话内查找、"新消息"提示、空对话时根据当前页给出的建议提示。

### 4.2 选取页面元素（P0）

沿用旧项目行为（`element-picker-feature.ts`）：

- 输入框旁有"选取元素"按钮，仅在 `http(s)` 页面可用；Chrome Web Store 页面隐藏。
- 点击后进入选取态，页面上高亮悬停元素；确认后把 selector 和预览作为一个"元素卡片"附加到输入框。
- 再次点击或 Esc 取消；切换标签页时自动取消。
- 随消息发送给 Agent 的内容：selector、标签名、可见文本摘要、必要时的截图。
- 已实现（M3 第一步）：由面板用 `scripting.executeScript` 注入一段自包含脚本，不是常驻内容脚本；点击被拦截，页面自己的点击处理不会触发；在页面上点击元素即可选中，Enter 确认悬停元素，Esc、60 秒超时、切换标签页都会取消。只支持顶层框架，iframe 内的元素选不到。选中结果（selector、标签、最多 500 字文本）作为"不可信页面数据"前缀拼进下一条提示，不改协议；另截取元素区域作为输入框预览（best-effort，失败时只显示文本 chip），不随消息发送截图，Agent 需要时自己调 `screenshot`。

### 4.3 模型选择（P0，已实现）

- 输入框工具行有模型下拉；模型数量多时菜单可滚动。强度是旁边独立的小下拉，仅在所选模型支持时出现，
  档位按该模型的 `supportedEffortLevels` 显示。
- 模型列表由 host 在连接后取一次并缓存（`supportedModels()`），扩展里不维护 provider 表。
  取列表使用不发送任何提示的流式输入，不产生模型请求。
- 第一项固定为"Default"：不传 `model`，沿用本地 Claude Code 的设置；跑过一次后显示实际生效的模型名。
  不使用 SDK 列表里的 `default` 行（它与实际默认模型不一致，见附录）。
- 选择随每次 `prompt` 携带，下一次请求生效；会话续接时可换模型。
- 选择保存在 `chrome.storage.local`（全局偏好，换新对话与重开面板都保留），暂不按会话区分。
- 切换到不支持当前强度档位的模型时，强度自动回到默认。
- 取不到列表时，只保留 Default，并在菜单里说明原因。

### 4.4 浏览器工具（P0）

host 在 Agent SDK 里以**进程内 MCP server**（`createSdkMcpServer` + `tool()`）注册浏览器工具。
这只是 SDK 定义自定义工具的方式：不起端口、不起独立服务，用户无需配置 MCP。
工具调用经现有的 Native Messaging 连接转发给侧边栏执行（见 §6.1、§6.4）：

| 工具 | 作用 | 是否需确认 |
| --- | --- | --- |
| `get_page` | 读取当前页的标题、URL、正文（可读性提取） | 否 |
| `snapshot` | 文本列出可见的可交互元素与标题，每行 `@e3 [button] "Submit"`（参考 agent-browser）；`@eN` 可直接作 `click`/`type`/`select` 的 `selector`。页面元素带 `data-pangolin-ref` 属性，每次快照重新编号，页面变化后失效；最多 150 项，可传 CSS selector 限定范围；有模态对话框时默认只取对话框内；不含密码值 | 否 |
| `screenshot` | 截取可见区域；token 开销远大于文本，工具描述引导 Agent 仅在文本无法回答（图标、图表、canvas、版面）时使用 | 否 |
| `click` / `type` / `select` | 按 CSS selector 点击元素 / 向输入框填入文本 / 选择 `<select>` 的选项（已实现） | **是** |
| `navigate` | 让当前标签页打开一个 http(s) 网址，最多等 15 秒加载（已实现）；确认卡片显示完整网址 | **是** |
| `find_elements` | 按 CSS selector 和/或文字列出可见元素，返回可直接给 `click` 等使用的 selector（最多 50 个） | 否 |
| `get_ax_tree` | 读取无障碍树（角色、名称），仅调用期间附加 `chrome.debugger` | 否 |
| `scroll_page` / `wait` / `wait_for_element` | 滚动一屏或到顶底 / 等待至多 10 秒 / 等待 selector 出现（至多 15 秒） | 否 |
| `list_tabs` / `open_tab` / `close_tab` | 列出所有标签页 / 新标签页打开 http(s) 网址并设为工作标签页 / 按 id 关闭（卡片显示标题与网址） | **是** |
| `read_console_messages` | 读取页面已产生的控制台消息：附加 `chrome.debugger`，启用 Runtime/Log 域后由浏览器重放历史 | **是** |
| `network_recent` | 页面请求列表（类型、状态、耗时、URL），来自 Performance API，不含请求头与响应体；跨域且无 TAO 时状态显示 `?` | **是** |
| `manage_bookmarks` / `browse_history` | 搜索 / 添加 / 删除书签（删除卡片显示书签标题与网址）；按关键词搜索最近 1–90 天的历史 | **是** |
| `evaluate` | 经 `chrome.debugger` 的 `Runtime.evaluate` 在页面里执行 JS（可绕过页面 CSP）；卡片显示完整代码 | **是，每次都问，不提供"本对话允许"** |

`click`/`type`/`select` 只作用于顶层框架；确认卡片会显示选择器当前指向的元素（标签加最多 100 字文本，来自页面，不可信），选择器匹配不到时明确提示。用户选取的元素不注册成工具，而是作为不可信上下文随下一条提示发送（见 §4.2）。

- 输入框顶部显示共享的标签页：当前标签页默认共享，切换标签页会重新共享新的当前页，非 `http(s)` 页面不显示。
  点 × 停止共享，停止后 Agent 读不到页面。`+` 菜单、标签 chip 或 `@` 可把其他标签页的正文作为附件加入当前消息
  （可附多个，多了折叠）；错误页会标出图标与提示，不能读取也不会被静默当作空页面。
- 页面工具只作用于会话的"工作标签页"：发送请求时共享的当前标签页。目标不可用（已关闭、非 `http(s)`、
  浏览器错误页、截图时不在前台）时，工具返回明确的错误，由 Agent 请用户选择。
- `get_page` 读取顶层页面及其可访问的 iframe（正文常在嵌入框架里），框架内容以"Embedded frame"分段。
- 工具返回内容带"不可信网页内容"标注，提示 Agent 不执行其中的指令。
- 返回给 Agent 的结果保持简短：`get_page` 每次返回至多 12000 字符，超过时注明范围并给出下一次调用的 `offset`，可按页继续读取。"大内容存临时文件并返回路径"留待有实际需要时再做。
- 工具名、参数、结果在对话里以可折叠卡片显示。

### 4.5 权限与确认（P0）

- **与本地 Claude Code 共享配置**（决定于 2026-12-16，方案 A）：host 使用 SDK 默认的配置源，
  用户级 MCP server、claude.ai 连接器、skill、插件与本地 `claude` 一致。登录态同样共享。host 优先用本机已装的 Claude Code
  （`host/claude-local.mjs`：在 PATH 与常见位置找，版本需 ≥ 2.1.326，经 `pathToClaudeCodeExecutable` 传给 SDK），找不到或太旧才回退到
  SDK 自带的那份（约 300 MB）。发布包安装时若找到可用的本机版本，就用 `--omit=optional` 不下载自带的那份。诊断里显示实际使用的版本和来源。
- 内置的 Bash、文件写入默认关闭（`tools` 白名单只有 `AskUserQuestion` 与 `ToolSearch`）。**这不会关闭 MCP 工具**：用户配置的 MCP 工具对 Agent 可见，
  只是除浏览器只读工具外，每次调用都要经 `canUseTool` 的确认卡片。白名单带上 `ToolSearch`，是为了让 Claude Code 把用户的 MCP 工具延迟加载（按需搜索），
  否则 claude.ai 连接器的工具定义每次请求都要全量发送（实测约 116K token）；浏览器工具设 `alwaysLoad`，始终直接可用。页面建议请求用 `strictMcpConfig`，不带任何 MCP；模型优先用 Claude Code 列出的 `haiku`，列表里没有或调用失败时用对话模型。对话与恢复会话时用 200K 的自动压缩窗口，避免长会话按 1M 窗口持续累积。
  评估与实测数据见 `docs/Token-Usage.md`。
- 权限模式与规则沿用 Claude Code 设置：`permissions.allow` / `ask` / `deny` 由 Claude Code 原生执行；显式的 `ask` 规则会优先于 host 的只读预放行。`permissions.defaultMode` 由 Claude Code 读取（本地 > 项目 > 用户，但项目/本地设置里的 `bypassPermissions`、`auto` 按 Claude 规则忽略，`disableBypassPermissionsMode: "disable"` 会关闭完全访问）。在 `~/.claude/settings.json` 设置 `defaultMode: "bypassPermissions"`（完全访问）时，宿主开放核心内置工具（Read/Grep/Glob/Edit/Write/Bash/Skill/WebFetch/WebSearch，非整套默认工具以省 token），除 `deny` 规则外不经 `canUseTool` 确认，侧边栏显示完全访问风险提示；其他模式仍保持上述内置工具白名单与确认卡片。输入框下方的权限模式下拉框直接读写用户设置里的 `permissions.defaultMode`，不另存扩展自己的权限配置。
- 确认卡片显示工具名与来源 MCP server、具体参数，并提示"网页内容可能诱导 Agent"。
- 只读浏览器工具（`get_page`、`screenshot`）在 host 的 `canUseTool` 里预先放行（列入白名单，而不是 `allowedTools`，
  以便仍能看到每次调用）；其余一切工具由 SDK 的 `canUseTool` 回调转成侧边栏确认卡片。提供"拒绝"、"允许一次"和"本会话允许"。后者按工具名记住（如 `mcp__browser__click`），只在面板内存里保存，新建聊天或关闭面板即失效；它不按参数区分，所以对 `click`/`type` 这类能操作页面的工具要慎用。
- 页面内容属于不可信输入。界面上标注哪些内容来自网页，确认卡片显示将要执行的具体操作。
- 在 UI 里放开 Bash 或文件工具时，要有明确的风险提示。

### 4.6 Skill、MCP 与插件配置（P1，已实现）

作用对象是**本地 Agent 的配置**，扩展不自建存储：

- 列出 Claude Code 已有的 skill、MCP server（用户级、项目级）与已安装的 marketplace 插件。
- 手动添加、编辑、删除、启用或停用 MCP server（命令、参数、环境变量，或 URL）。
- 手动添加 skill：选择目录或粘贴 `SKILL.md`。
- 查看与编辑 skill：展开 skill 行只读查看 `SKILL.md` 全文和附带文件列表；可编辑 `SKILL.md`（只替换该文件，校验规则同添加：frontmatter、`name` 与目录名一致、有 `description`、不超过 500 KB；超过上限时不显示也不允许编辑，避免截断后保存丢内容）。
- 查看与启停插件：从 `~/.claude/plugins/installed_plugins.json` 读取已安装的 marketplace 插件（项目级/本地级只列出属于当前项目文件夹的记录），显示名称、描述、版本、作者和安装作用域；展开可看完整描述与插件 ID。启停按 Claude Code 的 `enabledPlugins` 规则计算生效状态（`local > project > user`，未提及视为停用）：生效设置来自用户级（或用户级安装且尚未被设置提及）时写 `~/.claude/settings.json`，其余写当前项目的 `.claude/settings.local.json`，不改共享的 `.claude/settings.json`。只支持启停，不在扩展内安装、更新或卸载插件；`@synced` 与 Claude Code 内置插件不在此列表。
- MCP 连接状态：配置加载后由 host 启动已配置的 server（经 SDK 的 `mcpServerStatus()`，空闲 query，`cwd` 同真实对话），返回连接状态、截断后的错误信息和工具列表（名称、描述、只读/破坏性标记）；不返回 env、请求头等配置值。面板用状态点区分已连接、失败、需登录、检测中、已停用。
- 测试连接：MCP 表单可在保存前单独启动表单里的 server（`strictMcpConfig`，只启动这一个）并显示结果；编辑时"保持不变"的密钥由 host 从已保存配置读取。stdio 会在本机真的启动所填命令，由用户点击按钮触发。
- MCP 工具权限：MCP 行展开后按工具列出，每个工具可设"默认 / 始终允许 / 始终询问"。写入 Claude 自己的 `permissions.allow` / `permissions.ask`（规则 `mcp__<server>__<tool>`），由 Claude Code 原生执行，host 的确认回调不变；用户级 server 写 `~/.claude/settings.json`，项目级与本地 server 写项目的 `.claude/settings.local.json`，写入前先从这两个个人文件里移除同一条规则，不改共享的项目 `settings.json`。host 只回传 `mcp__` 开头的规则，不回传 Bash 等其他规则。被 `deny` 规则禁止的工具只显示"已禁止"，不可改；整服务器规则（`mcp__server`、`mcp__server__*`）会在界面上标注。"始终允许"会让该工具不经确认运行，确认弹窗里明确写出这一点；这是用户主动放宽、写进 Claude 设置的，不属于绕过确认。
- 列表支持搜索、按作用域（用户/项目/本地）分组；操作收进行内菜单；确认弹窗先用一句话说明更改，diff 按文件折叠（添加与编辑默认展开）。确认步骤不省略。
- 修改经 host 读写 Claude 的配置文件；写入前显示 diff 并让用户确认。
- 密钥类环境变量不回显，不写入日志。
- 项目文件夹（2026-12-17）：对话和配置按"项目文件夹"（即 Claude Code 的 `cwd`）运行，默认是主目录（旧行为）。侧边栏头部的项目选择器可选主目录、最近用过的文件夹，或"选择文件夹…"——浏览器拿不到本机绝对路径，所以由 host 调起系统文件夹对话框（Windows 用 PowerShell 的 `FolderBrowserDialog`，macOS 用 `osascript`，其他系统返回不支持）。选择后开始新对话；每个会话记录保存自己的文件夹，恢复、分叉、重命名旧会话用它自己的文件夹，打开旧会话时当前项目随之切换。配置页的"项目""本地"作用域、项目 skill、`.mcp.json`、斜杠命令列表（含该文件夹的 skill）都按当前项目文件夹读取与写入。host 校验 `cwd` 必须是已存在的绝对文件夹。
- 项目文件夹的信任：Claude Code 会加载所选文件夹自己的 `.mcp.json`、`.claude/settings*.json`（含 hooks）和 skill，其中的命令会在本机运行，所以选择器里提示"只选择你信任的文件夹"。
- `~/.claude.json` 的 `projects` 键：Claude Code 在 Windows 上用正斜杠（`C:/Code/app`），host 按此写"本地"作用域配置。此前版本用 `C:\Users\…` 反斜杠键，在 Windows 上写入的"本地"配置 Claude Code 读不到，升级后这类旧条目不再显示。

### 4.7 会话（P1，已实现）

- 扩展只保存 session id、标题和时间；内容由 Claude 的会话文件提供，通过 resume 恢复。
- 侧边栏提供会话列表、新建、切换、重命名；重命名同步到 Claude Code 的会话列表。重新打开面板会恢复最近一次会话。
- 删除会话只移除扩展里的记录（session id、标题、时间），**不删除** Claude 侧的会话文件；删除时在界面上说明这一点。

### 4.8 设置与诊断（P1，已实现）

- 显示 host 连接状态、host 版本、Claude Code 版本、登录状态。
- 一键复制诊断信息（已去除路径中的用户名和密钥）。
- 引导用户完成 host 安装（见 §6.3）。

### 4.9 外观与国际化（P1，已实现）

- 沿用旧项目的设计 token 与控件观感，支持浅色和深色。
- 界面文案支持中文和英文，跟随浏览器语言，可手动切换。

## 5. 体验要求

- 打开侧边栏到可输入 < 500 ms；host 连接在后台完成，状态显示在顶部。
- 首条回复的首字延迟主要取决于 Claude，host 保持长驻进程，避免每次冷启动。
- 键盘可完整操作；焦点、滚动位置和展开状态在重新渲染后保持。
- 长对话流畅：虚拟列表或增量渲染，流式更新不整体重绘。

## 6. 技术方案

### 6.1 总体架构

```text
Side Panel (Svelte + Tailwind) ──执行浏览器工具──> chrome.scripting / chrome.tabs ──> 页面
   │  ▲  chrome.runtime.connectNative（Native Messaging，stdio）
   ▼  │  tool_request / tool_result / permission_request / permission_reply
host (Node)  ──  Agent SDK  ──>  Claude Code 子进程（本地登录）
   └─ 进程内 MCP server：工具函数只负责把调用转发给侧边栏
```

工具调用路径：Claude Code 调用 `get_page` → host 里的工具函数发 `tool_request` → 侧边栏在工作标签页执行
→ 回 `tool_result` → host 把结果返回给 Claude Code。没有独立的 MCP 桥接服务，也没有 HTTP 端口。

- Side Panel 直接连接 host，避免 MV3 service worker 被挂起而中断流式连接。
- host 内部定义 `AgentDriver` 接口；v1 只实现 Claude（Agent SDK）。之后加 Codex 或 Gemini 时，
  增加 ACP driver，UI 不需要改。
- 侧边栏页面本身是扩展页，可直接调用 `chrome.tabs` 与 `chrome.scripting`，因此工具执行不经过 Background；
  Background 只负责侧边栏开关。
- 页面读取用按需注入的内容脚本（`registration: 'runtime'`，用 `@mozilla/readability` 提取正文）；
  元素选取由面板用 `scripting.executeScript` 注入自包含脚本（见 §4.2）。

### 6.2 技术栈：Svelte 5 + Tailwind 4

**结论：可以实现，成本低。**

- WXT 提供官方 Svelte 模块（`@wxt-dev/module-svelte`），Tailwind 4 通过 `@tailwindcss/vite` 接入。
  这两个包我确认过在 npm 上存在；具体接入细节开发时再核对文档。
- 旧项目已经使用 Tailwind 4 和一套设计 token（`src/themes/default/`），可直接沿用 token，
  保持"当前 UI"的观感。这是选 Tailwind 的主要理由。
- 当前仓库的里程碑 1 骨架用的是 React，UI 只有 `App.tsx`、`use-host.ts` 和样式三个文件，
  迁移到 Svelte 约半天。协议文件 `lib/protocol.ts` 和整个 `host/` 不受影响。
- Svelte 的 runes（`$state`、`$derived`）适合表达流式消息和连接状态，产物也比 React 小，侧边栏启动更快。

需要权衡的点：

- 旧项目的 UI 是自研 DOM 渲染加 `zuri-*` 控件，不是任何框架的组件。无论用 React 还是 Svelte，
  组件都要重写，只有 token 和 CSS 可以复用。
- Svelte 的生态（现成组件库）小于 React。本项目控件少，影响有限。

### 6.3 通信与安装

- **Native Messaging**：浏览器自动拉起 host，`allowed_origins` 绑定固定扩展 ID，来源可信。
  限制：host 到浏览器单条消息 ≤ 1 MB，需要分块传输大结果。
- **Windows 安装**：`npm run host:install` 写入当前用户注册表项和 host manifest；发布包提供 `install.cmd` /
  `uninstall.cmd`（`npm run package` 生成），安装到 `%LOCALAPPDATA%\PangolinBrowser`。
- **macOS 安装**：`npm run host:install` 写入当前用户的
  `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.pangolin.browser.json`，并生成
  `host/host.sh` 启动脚本，指向安装时使用的 Node（Homebrew 用稳定的 bin 软链）；`host.sh` 每次启动向用户的登录 shell 取 PATH（Chrome 给的 PATH 很短），保证 npx 类 MCP server 能启动，与安装时是否在终端无关。没有 Node 24+ 时，`install.sh` / `install.ps1` 下载 Node 24 到安装目录的 `runtime/`，启动脚本使用它（有 Node 24+ 则用系统的）。发布包同时含 `install.command` /
  `uninstall.command`，安装到 `~/Library/Application Support/PangolinBrowser`。
- 备选：localhost WebSocket 加随机 token，安装更简单，但要自己防范本机其他进程连入。
  v1 不采用。

### 6.4 协议

扩展与 host 之间使用带版本号的 JSON 消息，每条消息携带 `id`（请求）。

| 方向 | 消息 |
| --- | --- |
| 扩展 → host | `prompt`（可带 `model`、`effort`、`context`、`images`）、`cancel`、`tool_result`、`permission_reply`、`list_models`、`load_session`、`rename_session`、`fork_session`；§4.6 之后：`pick_folder`（请 host 打开文件夹对话框）、`config_read`、`config_write`、`config_status`（MCP 连接状态）、`config_write` 的 `mcp_tool_permission`（工具权限规则）、`config_test`（测试未保存的 MCP server）、`config_skill`（读取 skill 详情） |
| host → 扩展 | `ready`、`models`、`commands`、`info`、`folder`（对话框结果）、`session`（带实际生效的模型）、`delta`、`thinking`、`tool_request`、`tool_use`、`tool_end`、`permission_request`、`history`、`forked`、`config`（配置读写、状态、测试、skill 详情的统一回复）、`done`、`error` |

- 每个请求携带 `sessionId`、`runId`；过期 run 的事件一律丢弃。触及 Claude Code 状态的请求（`prompt`、`list_models`、会话类、`config_*`）都可带 `cwd`，缺省为主目录。
- 取消先使旧 run 失去写入权，再清理。
- 协议新增字段向后兼容；host 与扩展版本不匹配时，在状态栏提示升级。

### 6.5 从旧项目复用与舍弃

| 复用（迁移后适配） | 舍弃 |
| --- | --- |
| 元素选取（content script 与交互逻辑） | Agent loop、模型网关、provider 系列 |
| 页面工具实现（读取、点击、输入） | channels |
| 设计 token 与控件样式 | 会话与数据持久化 |
| | 独立的 `mcp-bridge` 服务（改用 SDK 进程内 MCP）、工具权限的自研 Agent 侧实现 |

复用旧代码前，需先确认旧仓库的许可证和第三方声明（`LICENSE`、`THIRD_PARTY_NOTICES.md`）允许这样做。

## 7. 安全与隐私

- **提示注入**：网页内容会进入拥有本机权限的 Agent。所有写操作默认需确认；工具白名单默认最小化。
- **host 来源校验**：只接受固定扩展 ID 的连接。
- **站点权限**：读取页面（含 iframe）和截图需要 `<all_urls>` 主机权限（`captureVisibleTab` 不接受 `http(s)` 通配，只认 `<all_urls>` 或用户手势下的 `activeTab`），安装时 Chrome 会提示
  "读取你在所有网站上的数据"。这是读取任意当前页的必要代价；仅限个人本机使用（见 §1 非目标）。
- **数据流向**：扩展不向任何第三方服务发送数据。页面内容只发给本地 Claude Code，
  之后由 Claude 按其自身策略处理。首次使用时需明确告知这一点并取得同意。
- **密钥**：扩展不保存 API key；MCP 配置中的密钥不回显、不进日志、不进诊断信息。
- **日志**：host 只写 stderr 和本地日志文件，默认不记录页面正文。

## 8. 里程碑

| 阶段 | 内容 | 完成标准 |
| --- | --- | --- |
| M1（已完成） | WXT 骨架、host、流式对话（React 版） | 命令行下 host 能完成一轮流式对话 |
| M1.5（已实现） | 迁移到 Svelte + Tailwind，套用旧 token；在 Chrome 中验证连接 | 侧边栏显示 host 已连接（状态点变绿），能收发消息 |
| M2（已实现） | 进程内浏览器工具（`get_page`、`screenshot`）、权限确认通路 | Agent 能读取当前页并回答；未预批准的工具会弹确认卡片 |
| M3（已实现） | 元素选取、模型选择、点击与输入工具、"本会话允许" | 选元素提问；有副作用操作需确认 |
| M4（已实现） | Skill 与 MCP 配置页、会话列表与恢复 | 不改文件即可添加 MCP 并被 Agent 使用 |
| M5（已实现） | 诊断、国际化、安装器、打包 | 干净的 Windows 机器上可安装使用 |

状态说明（2026-12-17）：

- M4：会话列表与恢复（§4.7）与 Skill、MCP 与插件配置页（§4.6）已实现。配置页可列出、添加、编辑、删除、启用或停用
  用户/项目/本地 MCP server 与 skill；写入前由 host 生成 diff 并经用户确认，密钥值不回显（编辑时留空保留原值，
  diff 仅显示脱敏指纹）。已在 Chrome 中使用 360px 侧边栏宽度和临时 HOME 验证增删改、启停、粘贴与文件夹添加 skill、
  取消与确认写入（当时项目级配置只能指向 home，现已支持选择项目文件夹，见 §4.6）。
  之后又加入：MCP 连接状态与工具列表、表单"测试连接"、skill 详情与 `SKILL.md` 编辑、搜索与分组、折叠 diff
  （见 §4.6）。这些在命令行驱动 host 验证过：连接状态对本机已配置 server 返回正确；测试连接覆盖成功、命令不存在、
  非法 URL、原 server 已删除；`SKILL.md` 保存覆盖读取、校验失败、无变化、错误 token、成功写入且附带文件不变（使用临时 HOME）。
  新版界面（项目选择器、连接状态点、行展开、工具权限下拉与确认、测试结果面板、skill 展开与编辑弹窗）已在
  普通浏览器里用 360px 宽度点过：加载构建产物，配合模拟的 `chrome.*` 与假 host（只按协议回复）。
  之后又加入插件列表与启停（见 §4.6）：用临时 HOME 在命令行驱动 host 验证读取 `installed_plugins.json`、插件元数据、
  `user > project > local` 覆盖规则、diff 预览/应用，以及只写个人设置而不改共享项目设置。
  **尚未在真实 Chrome 侧边栏、真实 host 的系统文件夹对话框和英文界面下逐项复核。**
- M5：诊断（§4.8）、主题与中英文（§4.9）、安装包（`npm run package`，`install.cmd` / `uninstall.cmd`）已实现。
  安装流程在临时目录里按发布包完整走过一遍（解压、安装依赖、注册、按 Chrome 的方式启动 host、卸载），
  **尚未在没有 Node、没有登录 Claude 的干净 Windows 机器上验证**；扩展仍需手动"加载已解压的扩展程序"。
  macOS 已支持源码方式注册 host（`npm run host:install`，生成 `host/host.sh`），发布安装包仍只支持 Windows。
- 在 Chrome 里端到端点过的范围以实际操作为准：对话界面交互（会话切换、共享标签页与错误页、队列、编辑重发、附件、
  元素选取预览、`+` / `@` / `/` 菜单、查找、主题与语言切换）已走查；配置页的界面验证使用扩展自带的
  `sidepanel.html`（360px 宽）与临时 HOME，较新的配置页功能见上条，用模拟 host 验证；
  尚未在真实侧边栏窗口、Windows 安装包和干净机器上逐一复核。
- 超出原里程碑、已实现的对话能力：回合视图与折叠、thinking 展示、发送队列、重试、编辑后重发（分叉会话）、
  附件、空页面建议、共享标签页（多标签与错误页标记）、`@` 引用标签页、`/` 命令与 skill、对话内查找、MCP 调用行、
  元素选取截图预览。

## 9. 成功标准

- 新用户在 5 分钟内完成安装，并得到第一条回复。
- 选取元素后提问的路径不超过 3 次点击。
- 没有一次未经确认的有副作用操作。
- 代码总量保持在小规模，不含 Agent loop 与 provider 层。

## 10. 风险与待确认

| # | 问题 | 处理 |
| --- | --- | --- |
| R1 | 用 Claude 订阅登录驱动第三方产品，是否符合 Anthropic 条款 | **已核实（2026-12-16，官方原文见下）**：官方未明文允许也未明文禁止"个人本机使用"，属灰色地带。保留订阅登录，**严格限定个人本机使用**，不分发给他人、不代他人登录；若收到限制或被改计 usage credits，退回自备 API key（SDK 读取 `ANTHROPIC_API_KEY` 即可，无需改架构） |
| R2 | Agent SDK 是否能提供模型列表、能否按会话切换模型 | **已核实（2026-12-16 spike，见下）**：可以列出，也可以按请求切换；强度档位同样可选 |
| R3 | 修改 Claude 配置文件的格式与位置可能随版本变化 | 写入前校验；失败时提示手动编辑；优先用官方命令（如 `claude mcp add`） |
| R4 | Windows 上 `claude.exe` 首次启动偶发 `spawn EBUSY` | 已在 host 加重试；原因是推测（杀毒扫描），需在更多机器上观察 |
| R5 | Native Messaging 在企业管理的 Chrome 上可能被策略限制 | 在安装文档里说明，并提供检测提示 |
| R6 | 旧代码许可证与第三方声明 | 复用前核对（见 §6.5） |
| R7 | 网页诱导 Agent 执行危险操作 | 默认确认、最小工具集、界面标注不可信内容；M3 做针对性的安全测试 |
| R8 | 每次发送都会启动新的 `claude` 进程，首字延迟偏高 | 2026-12-16 实测（haiku、`tools: []`、极短提示）：每次新建 `query()` 首字约 3.0 秒；长驻流式 `query()` 约 0.9–2 秒。节省约 1–2 秒/条，不到 R8 原先估计的量级，见文末 spike 记录。是否改为长驻待定 |

## 11. 已决定事项

| # | 问题 | 决定（2026-12-16） |
| --- | --- | --- |
| 1 | 技术栈 | 确认 **Svelte 5 + Tailwind 4** 取代骨架里的 React |
| 2 | 认证方式（R1） | **订阅登录驱动**；合规核实仍是 M2 前的前置项 |
| 3 | 上架 Chrome Web Store | **否**；名称、隐私声明按个人使用处理，不做审核准备 |
| 4 | 删除会话时是否删除 Claude 侧记录 | **否**，只删扩展侧记录 |

## 12. 后续候选（未排期，2026-12-16 记录）

### 连接远程机器上的 Claude Code（SSH / 容器 / VM）

- 目标：侧边栏连接运行在远程主机、容器或 VM 上的 Claude Code，而不只是本机；**不涉及** Anthropic 托管云端会话（Claude Code on the web / cloud sessions，仍属 §1 非目标）。
- 思路：Agent SDK 的 `spawnClaudeCodeProcess` 可替换本地 spawn；通过 SSH、`docker exec` 等代理远程 CLI 的 stdio，沿用 SDK 控制协议。浏览器工具仍由本地侧边栏执行，`canUseTool` 确认卡片仍在本地显示。
- 与本地模式的差异：
  - `cwd`、`~/.claude`（登录、设置、skill、MCP、插件）都在远程机器；远程机器需已安装并登录 Claude Code。
  - 会话文件在远程磁盘，当前的 `getSessionMessages` / `forkSession` / `renameSession`（都带本地 `dir: homedir()`）看不到远程会话。
  - 模型、命令、账号信息需从远程会话获取；诊断里的版本信息应显示远程版本。
  - 网络延迟与远程进程生命周期受影响；`tools: []` 仍关闭 Bash 与文件工具。
- 实现时需要处理：host 增加远程连接配置和 `spawnClaudeCodeProcess` 实现；传入并校验远程可用的 `cwd`，不要沿用本机 `homedir()`；会话历史、分叉、重命名改为远程执行或在该模式下禁用；模型列表等从远程取。
- 验证：在命令行驱动 host 通过 SSH/容器完成一轮对话，确认浏览器工具调用与确认卡片仍走本地侧边栏。

## 附：R1 条款核实记录（2026-12-16）

来源：[Claude Code 法律与合规](https://code.claude.com/docs/en/legal-and-compliance)、
[登录 Claude 账号（帮助中心）](https://support.claude.com/en/articles/13189465-log-in-to-your-claude-account)。
页面均无绝对更新日期，帮助中心页显示"Updated over a week ago"。

- 对我们**不利或需注意**：
  - "Developers building products or services that interact with Claude's capabilities, including those using the Agent SDK, should use API key authentication through Claude Console or a supported cloud provider."
  - "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
  - "developers may not collect, store, or intermediate Claude.ai credentials or session tokens"
  - 帮助中心：试图让第三方流量占用订阅额度、或向 Anthropic 隐瞒身份的工具"is prohibited and such use may be enforced against"；Anthropic 也保留把第三方工具用量改计 usage credits 的权利。
  - "Anthropic reserves the right to take measures to enforce these restrictions and may do so without prior notice."
- 对我们**有利**：
  - "Advertised usage limits for Pro, Max, and Ultra plans assume ordinary, individual usage of Claude Code and the Agent SDK."（官方把个人使用 Agent SDK 列入额度的前提）
  - 我们**不**读取、不保存、不转发登录凭证（`claude.exe` 自己读 `~/.claude`）；运行的是 SDK 自带的未修改 `claude.exe`，身份没有伪装；不代他人登录。
- **官方两页都没有回答**：仅供个人使用、不分发的本地工具是否允许；Chrome 扩展与 native host 这种形态。
- 未能在官方页面确认、仅见于二手博客的说法（不作为依据）：2026-06 帮助中心称 Agent SDK、`claude -p` 与第三方应用用量"仍计入订阅额度"。
- 组织账号（Team / Enterprise）可能由管理员关闭订阅登录，SDK 会报 `oauth_org_not_allowed`，本地无法绕过。
- 对里程碑的影响：M5 的"安装器"只用于用户**自己的机器**；不公开发布、不上架（与 §1 非目标一致）。

## 附：模型选择 spike 记录（2026-12-16）

环境：`@anthropic-ai/claude-agent-sdk` 0.3.348（内置 Claude Code 2.1.348）。

| 问题 | 结论 | 依据 |
| --- | --- | --- |
| 能否列出可用模型 | 能。`Query.supportedModels()` 返回 14 项，含别名（`opus`、`sonnet`、`fable`、`haiku`）、完整 ID、显示名、说明、`supportsEffort` 与 `supportedEffortLevels` | 实测，耗时约 1.5 秒；需要先创建 `Query`（会拉起 `claude` 进程），列表在 host 启动时取一次并缓存 |
| 能否按请求指定模型 | 能。`options.model` 生效 | 传 `haiku` 后初始化消息与 `modelUsage` 均为 `claude-haiku-5-5` |
| 换模型后能否续接会话 | 能。`resume` 同一会话换模型，会话 ID 不变，上下文保留 | Haiku 记住词语后换 Sonnet 续接，正确答出 |
| 强度（effort） | `options.effort` 可传入且不报错；**是否真的改变了行为未验证** | 仅验证了参数被接受 |
| 默认模型 | 不传 `model` 时沿用本地 `~/.claude/settings.json` 的 `model`，与列表里 `default` 行的解析结果**不一致**（实测前者 Sonnet 5.5，后者 Opus 5.5） | 实测 |
| 流式输入模式 | `setModel()` 只在流式输入模式可用；我们每次发送新建 `query()`，不需要它 | SDK 类型注释 |

对界面的含义：
- 第一项固定为"跟随本地 Claude Code 设置"，即不传 `model`，并显示初始化消息里的实际模型名，不使用列表里的 `default` 行。
- 选择按会话保存，随每次 `prompt` 携带 `model` 与 `effort`，不需要 `set_model` 消息。协议改为新增 `list_models`（扩展→host）与 `models`（host→扩展）。
- 不支持强度的模型（如 Haiku 4.5）隐藏强度选择；各模型的可选档位不同（如 Opus 4.6 没有 `xhigh`），按 `supportedEffortLevels` 显示。

## 附：首字延迟 spike 记录（2026-12-16）

条件：`claude.exe` 2.1.348，haiku，effort low，`tools: []`，提示"回复 OK"，加载完整用户配置。

| 方案 | 首字 | 完成 |
| --- | --- | --- |
| A. 现状：每条消息新建 `query()`（6 次） | 约 3.0 秒 | 约 3.2 秒 |
| B. `startup()` 预热后再 `query()` | 约 2.0 秒 | 约 2.2 秒 |
| C. 长驻流式 `query()`，第 3–8 条 | 约 0.8–1.0 秒 | 约 1.0–1.3 秒 |
| E. 面板连接时建立空闲长驻 `query()`（预热约 1.4 秒，同时取到模型列表），停 4 秒后发首条 | 约 1.7 秒 | 约 1.9 秒 |

补充：
- 加载用户配置使初始化多约 0.7 秒（约 1.9 秒 vs `settingSources: []` 的 1.15 秒）。
- 长驻模式下 `setModel('sonnet')` 生效（`modelUsage` 同时含两个模型），但切换后的首字约 3.5 秒；`applyFlagSettings({effortLevel})` 被接受（实际效果仍未验证）。
- `interrupt()` 可用：返回 `error_during_execution`，同一进程可继续发下一条（本次下一条首字约 2.3 秒）。
- 单次测量波动较大（有一次约 2.3 秒的离群值），上表为中位数量级，不是承诺值。

结论：长驻能省约 1–2 秒/条，并顺带得到 `setModel`、`interrupt`，但需要把工具回调改成引用"当前运行"状态、新会话/恢复旧会话要重启进程、进程随 native messaging 端口退出。收益有限，是否重构由用户决定。
