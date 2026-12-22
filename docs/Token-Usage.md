# Token 消耗评估

2026-12-21 · 基于 `@anthropic-ai/claude-agent-sdk` 0.3.348 实测。P0 已实施，结果见 §7。

## 结论

当前最大的消耗不是对话内容，而是**每次 API 调用都附带约 12 万 token 的工具定义**。

- **原因**：受限模式（默认）的 `tools` 白名单（`host/host.mjs:614`）没有 `ToolSearch`，Claude Code 因此关闭 tool search（`getContextUsage` 报告 `reason: "mcp_search_unavailable"`），用户 claude.ai 账号里的连接器工具被全量内联：实测 10 个连接器共约 116K（Atlassian 34K、Gmail 29K、Drive 12K、Calendar 11K……）。浏览器自己的 20 个工具只占 3.1K。
- **页面建议同样中招**：每打开一个新页面调用一次，也带约 11.9 万 token。`settingSources: []`（`host/host.mjs:809`）挡不住 claude.ai 连接器。
- **修复只需打开现成开关**（改 3 行左右）：实测对话前缀 122.6K → 10.9K（−91%），建议请求 118.7K → 只剩页面摘录。

## 1. 测量方法

- **固定前缀**：用与 host 相同的参数启动空闲 query（不发 prompt、不计费），读取 `getContextUsage({ detail: 'full' })`。
- **实际账单**：读取 `~/.claude/projects/<home 目录>/` 下 `entrypoint: "sdk-ts"` 的会话 jsonl：27 个会话、74 轮用户消息、428 次 API 调用，基本为 Sonnet 5.5。
- **适用范围**：数据来自一台开启了 claude.ai 连接器的开发机。没开连接器、也没配 MCP 的用户，前缀会小得多；开了连接器的 Pro/Max 用户，或在 `~/.claude.json` / 项目 `.mcp.json` 里配了 MCP 的用户，都会遇到同样的问题。

## 2. 每次请求的固定前缀（实测）

| 场景 | 总量 | 构成 |
|---|---|---|
| **受限模式（默认）** | **122.6K** | MCP 工具 119.3K（browser 3.1K + 连接器 116K）、MCP instructions 2.9K |
| 完全访问 | 36.2K | 内置工具 17.4K、skills 10.0K；连接器已延迟加载，但 **browser 工具也被延迟**，模型要先调一次 ToolSearch 才能用 |
| **页面建议** | **118.7K** | 连接器 115.8K；它自己的 system prompt 只有 18 token |
| 受限 + `ToolSearch` + `alwaysLoad`（修复后） | **10.9K** | browser 3.8K，连接器按需搜索加载 |
| 建议 + `strictMcpConfig`（修复后） | 约 0.02K + 页面摘录 | — |

## 3. 实际账单结构（按 Sonnet 5.5 API 价折算）

价格假设：输入 $2/M、输出 $10/M、缓存读 $0.10/M、1 小时缓存写 $4/M（2 倍）。

| 项 | token | 金额 | 占比 |
|---|---|---|---|
| 缓存写入（全是 1 小时 TTL） | 3.31M | $13.23 | **66%** |
| 缓存读取 | 49.85M | $4.98 | 25% |
| 输出 | 0.17M | $1.71 | 8.5% |
| 未缓存输入 | 0.08M | $0.16 | <1% |
| **合计** | | **$20.08** | |

约每轮 $0.27；平均每次调用上下文 124K；输入与输出之比约 310:1。订阅账号消耗的是额度而非现金，比例相同。

日志中观察到的现象：

- **简单问题也要 13–14 万**：单轮会话的第一次调用就写入约 124K 缓存。
- **MCP 启动竞态导致整段缓存重写**：连接器非阻塞启动。有的会话第一次调用时连接器还没连上（只有 6.8K），第二次调用工具列表变了，126K 整段重新写入。日志中共 9 次会话中途 ≥111K 的重写。
- **长会话成本来自历史**：一个 119 次调用的会话上下文涨到 366K，另一个 125 次调用的涨到 272K。旧的 `get_page` / `snapshot` 结果一直留在历史里，之后每次调用都要重读。
- **输出只占 8.5%**，调 effort / thinking 是次要手段。

**修复前后对比（保守估算）**：只扣掉能明确认出的大前缀（111.7K），同一批会话从 $20.08 降到约 **$11.26（−44%）**。剩余部分主要是两个长会话的历史。

## 4. 与业界做法对比

| 维度 | Pangolin 现状 | 主流做法 | 结论 |
|---|---|---|---|
| 工具定义 | MCP 工具全部内联 | Anthropic tool search / `defer_loading`；Claude Code 在 MCP 工具占比过高时默认自动启用 | **被白名单意外关掉** |
| 页面表示 | `@eN` ref 快照，最多 150 个元素 | agent-browser、Claude in Chrome 用带 ref 的无障碍快照；browser-use 用编号的可交互元素列表 | 已接近主流 |
| 动作反馈 | click / type 不自动回传快照 | Playwright MCP 每个动作回传完整快照，常被批评费 token | **比 Playwright MCP 省** |
| 截图 | JPEG q70，工具描述劝模型少用 | 文本优先、视觉兜底 | OK |
| 历史管理 | 无；1M 窗口下约 967K 才自动压缩 | browser-use 截断历史、只留最新页面状态；Anthropic context editing 清理旧工具结果 | **长会话有缺口** |
| 辅助任务 | 建议请求用主对话模型（可能是 Opus） | 用小模型或复用主缓存；browser-use 有单独的提取模型，Stagehand 缓存动作 | 有缺口 |
| 页面正文 | `get_page` 上限 30K 字符 | — | 中文页可能到 2–3 万 token，偏大 |

业界列为按公开资料的定性概括，未逐条核实具体数字。

## 5. 建议（按收益排序）

### P0：改动小、收益最大，全是现成开关

1. **对话**：`host/host.mjs:614` 白名单加 `'ToolSearch'`；`host/host.mjs:251` 的 `createSdkMcpServer` 加 `alwaysLoad: true`。
   - 实测前缀 122.6K → 10.9K。
   - 不扩大权限面：连接器工具现在本来就直接暴露给模型，改后只是按需加载，调用照样经过 `canUseTool` 确认。
   - `alwaysLoad` 顺带修好完全访问模式下 browser 工具被延迟加载的问题，以及 browser 部分因启动竞态导致的前缀变化。
2. **页面建议**：`host/host.mjs:809` 附近加 `strictMcpConfig: true`（已验证只保留传入的 server，claude.ai 连接器被排除）。

### P1

3. **建议请求改用小模型**（如 haiku 别名）。走第三方 provider 时可能没有该别名，需回退到对话模型。SDK 的 `promptSuggestions` 复用主缓存、几乎免费，但只预测对话中的下一句，替代不了"新页面建议"。
4. **长会话提前压缩**：通过 SDK `settings: { autoCompactWindow: 200000 }` 让浏览器 agent 更早压缩。代价是多一次摘要调用并丢失细节。（已实施，见 §9）

### P2

5. `get_page` 降低 30K 字符上限并加 offset 分页，中文页尤其受益。（已实施，见 §10）
6. 用户插件的 SessionStart hook 输出（实测一个插件约 930 token）也会注入浏览器 agent。量小且已缓存，可不动。

## 6. 未覆盖与验证方式

- 建议请求的 118.7K 来自 `getContextUsage` 计算，未发计费请求核对；建议请求不落盘（`persistSession: false`），日志里查不到。
- 修复后验证：`npm run build`，跑一轮对话，看新会话 jsonl 第一次调用的 `cache_creation_input_tokens` 是否降到约 11K；或在 host 里对新 query 调 `getContextUsage({ detail: 'full' })` 查看 `toolSearch.enabled` 与 `mcp_tools_deferred`。

## 7. P0 实施结果（2026-12-21）

改动全在 `host/host.mjs`：

- 受限模式白名单加 `'ToolSearch'`。
- browser server 加 `alwaysLoad: true`。
- 页面建议请求加 `strictMcpConfig: true`。
- 面板显示 ToolSearch 结果时，把 `tool_reference` 块显示为工具名（之前显示成 `[image]`）。

命令行驱动真实 host 实测（Sonnet 5.5；第一次 API 调用 = 未缓存输入 + 缓存写入 + 缓存读取）：

| 路径 | 修复前第一次调用 | 修复后第一次调用 | 修复后第一轮结束时的上下文 |
|---|---|---|---|
| 受限模式（默认） | 约 124–141K | **7.5K** | 14.8K |
| 完全访问 | 约 33K（browser 工具被延迟） | 37K（browser 工具直接可用） | 44.4K |
| 页面建议 | 约 118.7K（`getContextUsage` 计算） | 约 0.02K + 页面摘录（计算） | — |

行为验证：

- 受限模式下 `ToolSearch` 不弹确认卡。
- 搜到的连接器工具（如 Google Calendar `list_events`）调用前仍弹确认卡，拒绝后 agent 正常收尾。
- 页面建议正常返回 3 条。

## 8. 页面建议改用小模型（P1-3，2026-12-21）

- **做法**：页面建议优先用 `haiku` 别名。前提是 Claude Code 的可选模型列表（`supportedModels`，已按 cwd 缓存）里有它；没有，或调用没拿到结果时，用对话模型重试一次。走第三方 provider 时可能没有小模型，此时行为与改动前相同。
- **实测**：对话模型设为 opus 时，建议请求实际用的是 `claude-haiku-5-5`，约 5 秒返回，质量与 opus 相当。模拟"列表里没有小模型"和"小模型调用失败"两种情况，都回退到 opus 并正常返回。
- **收益**：建议请求只有几百到一两千 token 输入，Haiku 5.5 单价为 Opus 5.5 的 1/40、Sonnet 5.5 的 1/20。P0 之后它已经很小，这一步主要是让每次打开新页面的开销接近于零，并减少订阅额度占用。

## 9. 长会话提前压缩（P1-4，2026-12-22）

- **做法**：主对话 query 与恢复会话时的上下文用量 query 都传入 `settings: { autoCompactWindow: 200000 }`。两者保持一致，恢复后的上下文环也按 200K 计算。设置只包含压缩窗口，用 `settingsDelivery: 'argv'` 避开 SDK 的弃用警告，同时保留对本机 Claude Code 2.1.326 的兼容。
- **验证**：空闲 query 的 `getContextUsage` 默认窗口为 1,000,000、设置后为 200,000；在临时目录通过真实 host 发送本地 `/context` 命令，返回 `contextUsage: { tokens: 35170, limit: 200000, percent: 18 }`；再用 `load_session` 恢复该临时会话，`context_usage` 同样返回 `limit: 200000`。没有发起计费的模型请求。
- **边界**：在 1M 窗口模型上，压缩窗口设为 200K 后仍保留约 33K 自动压缩 buffer，因此预计在约 167K 触发；本次确认了窗口上限已生效，但没有人为制造超长会话来验证摘要质量与丢失细节的代价。

## 10. `get_page` 分页（P2-5，2026-12-22）

- **做法**：`get_page` 每次最多返回 12,000 字符，新增可选 `offset`。分页作用于"主页面正文 + Embedded frame 正文"拼成的同一正文流；每次仍带标题、URL 与不可信内容标注，并在正文前标明当前字符范围，未到末尾时直接给出下一次 `offset`。`snapshot` 与无障碍树仍沿用原 30,000 字符上限。
- **验证**：用模拟 Chrome API 直接驱动 `runBrowserTool('get_page')`，覆盖 30,000 字符正文的首页、中间页、末页、越界 offset、短页面不分页，以及带 Embedded frame 的跨段读取，共 6 项检查通过。

目前仅 P2-6（插件 SessionStart hook 输出）按建议保留现状。

## 11. 完全访问改用核心工具白名单（2026-12-22）

- **做法**：完全访问不再放开 Claude Code 整套默认工具，改为 `Read/Grep/Glob/Edit/Write/Bash/Skill/AskUserQuestion/ToolSearch`（`FULL_ACCESS_TOOLS`）。更多内置工具无法"先看描述再按需加载"：延迟哪些内置工具由 Claude Code 内部决定，`ENABLE_TOOL_SEARCH` 的 `true` / `auto:1` 对前缀无影响（均 32,046）。
- **实测**（空闲 query 的 `getContextUsage`，开发机 88 个 skill）：默认工具集 32.0K → 白名单 **19.1K**（系统工具 6.1K、skill 描述 10.0K、记忆 2.5K）；加 browser 工具约 3.8K，完全访问首包约 37K → 约 23K。去掉 `Skill` 约 8.5K，但 skill 不可用。
- **代价**：Agent 子代理、NotebookEdit 等默认工具在完全访问里不再可用；需要时往 `FULL_ACCESS_TOOLS` 里加。WebFetch、WebSearch 已加回：它们被 Claude Code 延迟加载，实测前缀仅 19.1K → 19.3K（+0.2K）。
- **验证**：
  - 命令行驱动真实 host（完全访问、Sonnet 5.5）：Bash 无确认直接执行；首次调用缓存写入 23,931（改前约 37K）；第二次调用缓存读取 23,931。
  - 在 Chromium 140（Playwright 自带；Chrome 159 已不支持命令行加载扩展）里加载 `.output/chrome-mv3`，侧边栏页面显示"完全访问"，发送消息后 Bash 卡片与回复正常。
  - `Skill` 调用：临时目录放项目 skill `pg-probe`（正文含暗号），模型凭描述匹配调用 `Skill`，回复暗号，正文按需加载生效。
- **未验证**：侧边栏面板（`chrome.sidePanel`）本身没有实际打开，页面是以普通标签页打开的；用户目录和插件里的 skill 没逐个调用；回车提交在模拟按键下未触发（用发送按钮提交），未确认是否为界面问题。
