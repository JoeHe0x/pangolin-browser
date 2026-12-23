# 多开方案：多个聊天同时运行

状态：方案，未实现。

## 1. 目标与非目标

**目标**
- 在聊天 A 还在跑时，可以切到聊天 B（或 `/new`）继续提问，A 在后台继续运行，不被取消。
- 切回 A 能看到它的实时进度或最终结果；A 需要权限确认或回答问题时有明确提示。
- 历史列表能看出哪些聊天正在运行、哪些在等用户确认。

**非目标**
- 不做同一个聊天的并行运行（同一 `sessionId` 同时只允许一个 run）。
- 不改 Claude 会话存储（仍由 Claude Code 的 session 文件负责，见 PRD §1 非目标）。
- 不做跨浏览器重启的后台任务恢复；扩展页面关闭时的中断恢复沿用现有 `interrupted` 机制。

## 2. 现状

### 2.1 Host 已具备多 run 能力

`host/host.mjs` 里 `runs` 是 `Map<id, AbortController>`，`waiting` 按 `callId / requestId` 记录，
`prompt` / `cancel` / `permission_reply` / `tool_result` 等消息都带 id。所有 host → 面板事件
（`delta`、`tool_request`、`permission_request`、`done`…）都带 run `id`。

所以协议基本不用改，host 改动很小（见 §5）。

### 2.2 瓶颈在客户端：`HostConnection` 是单会话单例

`lib/host.svelte.ts` 的一个实例只表示"当前显示的那个聊天"，下列状态都是单份：

| 类别 | 字段 |
| --- | --- |
| 运行槽 | `#activeId`、`#runSessionId`、`#cancelled`、`busy` |
| 对话内容 | `messages`、`#lastUuid`、`contextUsage`、`#firstPrompt` |
| 待办交互 | `permission`、`question`、`queue`、`#pendingEdit`、`#allowedTools` |
| 中断恢复 | `interrupted`（单槽）、`IN_FLIGHT_TURN_KEY`（单个 key） |
| 浏览器目标 | `#workingTabId`、`#lastActiveTabId` |

事件入口 `if (msg.id !== this.#activeId) return;`（`host.svelte.ts` 约 525 行）把所有非当前 run 的事件丢掉；
`#newChat()` 会 `cancel()` 并清空 `messages`，所以切换聊天必然终止当前 run。

另外，多个页面（各标签的浮窗）通过 leader/follower 同步：leader 持有 host 连接，
follower 镜像 `HostState`（`#snapshot()`，整份状态广播）。多开后同步内容要跟着变。

## 3. 方案：把"聊天"抽成独立对象

### 3.1 结构

新增 `lib/chat.svelte.ts`，一个 `Chat` 类表示一个聊天会话，承载上表里的"运行槽 / 对话内容 / 待办交互 / 中断恢复 / 浏览器目标"全部字段，以及对应的事件处理（`delta`、`tool_*`、`permission_request`、`done`、`error`）。

`HostConnection` 瘦身为：
- host 连接、leader 选举与同步、models / commands / config / projects 等**全局**状态；
- `chats = new Map<runId, Chat>()` 路由表和 `chats: Chat[]`；
- `current: Chat`，UI 读到的 `host.messages`、`host.busy` 等改为代理到 `current`（保持组件改动最小）。

事件路由：`msg.id` → 对应 `Chat`（原来是与 `#activeId` 比较，现在是查表）。
没找到的 id 仍然丢弃（已清理的旧 run）。

### 3.2 切换与新建

- `/new`：创建新的 `Chat` 并设为 `current`，**不再** cancel 旧的。
- 打开历史会话：如果该 `sessionId` 已有活动的 `Chat`，直接切过去；否则新建 `Chat` 并 `load_session`。
- 旧 `#newChat()` 的"取消 + 清空"语义只留给显式"停止"和"删除会话"。
- 保留上一轮提交的修复（`51519cf`）的思路：被中断（用户点停止之外）的 run，仍记录为 interrupted。

### 3.3 后台聊天的确认与提醒

后台 `Chat` 收到 `permission_request` / `question_request` 时不能弹出遮住当前聊天，改为：
- 在该 `Chat` 上挂起（`permission` / `question` 保留，host 继续等待，已有 `IDLE_MS` 在 `waiting.size` 时顺延）；
- 历史列表与标题栏用徽标提示"等待确认"；切过去后沿用现有 `PermissionCard` / `QuestionCard`。

安全规则不变：有副作用的工具必须经侧边栏确认，不因为在后台就放行（AGENTS.md 安全规则）。

### 3.4 并发运行的冲突点（必须处理）

1. **同一会话不并发**：`send` 时若该 `sessionId` 已有活动 run，进入该聊天自己的 `queue`（现有逻辑，按 `Chat` 隔离即可）。
2. **浏览器工具抢同一个标签页**：两个 run 都想操作当前活动标签会互相干扰。
   - 每个 `Chat` 各自记录 `#workingTabId`，`open_tab` 打开的标签归属该 `Chat`；
   - 两个 run 作用于同一标签时给出提示（首期只提示，不加锁）。
3. **`closeStaleAgentTabs()`**：现在在每轮开始时关闭"早前轮次"打开的标签，`agent-tabs.ts` 的记录按 tabId 全局存放，会误关另一个后台 run 正在用的标签。
   - 记录里增加所属 runId/chatId；清理只关"不属于任何活动 run"的标签。
4. **`IN_FLIGHT_TURN_KEY` / `INTERRUPTED_TURN_KEY`** 是单 key：改成按 `sessionId` 存的 map（`ui-mode.ts`、`background.ts` 里的读写同步改）。这也顺带解决上次提交遗留的"单槽只保留最近一次中断"的限制。
5. **资源上限**：同时运行数上限（建议 3），超过时新消息排队或提示，避免同时拉起过多 Claude Code 子进程。

### 3.5 Leader / follower 同步

`HostState` 不再是一份扁平状态，而是 `{ global, chats: ChatState[], currentId }`。
- 为避免每个 delta 都广播所有聊天的完整快照：只对 `current` 聊天发完整快照；后台聊天只同步摘要
  （`sessionId`、标题、`busy`、是否等确认、`updatedAt`），follower 切到某聊天时再向 leader 要它的完整状态（沿用 `rpc`）。
- 新增 RPC：`switchChat`、`newChat`（已有）、`cancel(chatId)`。现有 RPC 里隐含"当前聊天"的方法加上 chatId 或默认 current。

### 3.6 UI

- 历史列表（`SessionList.svelte`）：运行中的聊天显示 `Spinner`，等确认显示强调色徽标。
- 标题栏：有其他聊天在跑或等确认时，在历史按钮上显示小圆点。
- 输入区、`TurnStatus` 等保持只展示当前聊天，不需要大改。
- 全部用现有 shadcn 组件和 token，不新增样式系统。

## 4. 备选方案与取舍

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A（推荐）单连接多 `Chat` | 上文方案；仍是一个 native host 连接，host 里本就能并发 | 改动集中在客户端状态拆分；协议几乎不变 |
| B 每个聊天一个 native host 连接 | 每个 `Chat` 自己 `connectNative` | 隔离最简单，但进程数翻倍、models / config 缓存重复、leader 同步更复杂，不选 |
| C 只做"后台运行但不能交互" | 切走后 run 继续，但遇到权限请求就暂停/拒绝 | 改动最小，但长任务经常卡在确认上，体验差；可作为 A 的第一步 |

## 5. 改动清单

**客户端**
- `lib/chat.svelte.ts`（新）：`Chat` 类，迁入单会话状态和事件处理。
- `lib/host.svelte.ts`：连接 / 选举 / 全局状态保留；事件按 `msg.id` 路由到 `Chat`；`current` 代理；`HostState` 改版；`#newChat` 语义调整。
- `lib/agent-tabs.ts`：标签记录带所属 chat；清理按活动 run 过滤。
- `lib/ui-mode.ts`、`entrypoints/background.ts`：in-flight / interrupted 改为按 `sessionId` 的 map。
- `lib/components/SessionList.svelte`、`entrypoints/sidepanel/App.svelte`：运行中 / 等确认徽标。
- `lib/locales/*`：新增文案。

**Host**（`host/host.mjs`）
- 基本不改。需确认：`IDLE_MS` 的 `waiting.size` 判断是全局的，A 等确认会让 B 的空闲超时检测一并顺延；改成按 run 计数（`waiting` 的 key 记录所属 run id）。
- `modelCache` / `mcpProbes` 等按 cwd 的缓存本来就可共享。

**协议**（`lib/protocol.ts`）
- 不需要新增消息；`prompt` 本就带 `id` 和 `sessionId`。

## 6. 分阶段实施

1. **拆 `Chat`，行为不变**：只做重构，仍只有一个 `Chat`，保证现有功能无回归（`npm run typecheck`、手动跑一轮对话、中断恢复、编辑、队列、权限确认）。
2. **后台继续运行**：`/new`、切换历史不再 cancel；后台聊天的事件进入自己的 `Chat`；历史列表显示运行状态。
3. **后台确认与提醒**：权限 / 问题挂起、徽标提示、切回处理。
4. **并发冲突**：标签归属与清理、按 `sessionId` 的 in-flight / interrupted、并发上限、host 的空闲计时。
5. **follower 同步**：摘要同步 + 按需拉取完整状态。

每一步单独可提交、可验证；做到第 2 步已能解决"切走就被打断"的主要痛点。

## 7. 验证

- `npm run typecheck`、`npm run build`。
- 在 Chrome 加载 `.output/chrome-mv3` 实际操作：
  1. A 跑长任务 → `/new` 开 B → A 不中断，历史列表显示 A 运行中；A 完成后切回，结果完整。
  2. A 触发权限请求时处于后台 → 列表出现"等待确认"；切回批准后继续。
  3. A、B 同时用浏览器工具，且各自 `open_tab`：互不关闭对方的标签。
  4. 两个标签页的浮窗：在页面 1 启动 A，页面 2 能看到 A 运行中，并能切换查看。
  5. 关闭 leader 页面：所有运行中的聊天都被标记为中断，重新打开各自能"继续"。
  6. 同一会话重复发送：进入该聊天的队列，不并发。
- host：用命令行同时驱动两个 `prompt`（不同 id），确认事件按 id 正确交错、`cancel` 只停一个。

## 8. 风险

- `HostConnection` 约 1700 行且与 leader/follower 同步耦合，拆分时最容易出现同步遗漏；所以第 1 步坚持"只重构、不改行为"。
- 同时多个 Claude Code 子进程会占用更多内存和 API 额度，需要并发上限和界面提示。
- 两个 run 操作同一标签页的冲突首期只做提示，不能保证避免。

## 9. 待决定

- 并发上限取值（建议 3）。
- 后台聊天等确认时，是否需要浏览器通知（`chrome.notifications` 需新增权限，首期不做）。
- 浮窗模式下，各标签页是否各自记住"当前聊天"，还是全局共用一个（现状是全局，建议保持）。
