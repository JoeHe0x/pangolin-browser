# 项目代理指南

本文件是本仓库的代理约束，目标是减少误判、避免过度工程，并让改动可追溯、可验证。
产品背景与范围见 `docs/PRD.md`。

## 四个核心原则

### 1. 编码前思考

- 不假设需求中未明确的内容；有歧义时先说明可行解释和取舍。
- 存在更简单、更贴合现有体系的做法时，主动指出。
- 无法确认时先查仓库现状和官方文档，不靠猜。

### 2. 简洁优先

- 用最少的代码满足当前需求；不为一次性场景提前抽象。
- 不添加未被请求的配置、扩展点、兼容层或基础设施。
- 不生成占位逻辑、虚构工具函数或多余的 demo 数据。
- 优先使用 Web 平台能力、WXT 约定和现有依赖，而不是自造轮子。
- 本项目的定位是"薄皮"：不自建 Agent loop、模型网关、会话存储（见 PRD §1 非目标）。

### 3. 精准修改

- 只改完成当前任务所必需的文件和代码；不顺手重构、清理、统一风格。
- 发现无关问题可以记录，但不要一并修改。
- 每一处 diff 都应能对应到用户请求。

### 4. 目标驱动执行

- 先定义完成标准，再动手。
- 非琐碎任务要带验证步骤；修 bug 优先构造可复现路径；重构要确保行为不变。

## 技术栈

WXT（Chrome MV3）· Svelte 5（runes）· Tailwind 4 · TypeScript 6 · Node 24 host · Claude Agent SDK。

- 目录：`entrypoints/` 扩展入口，`lib/` 共享逻辑与协议，`host/` 本地 native host。
- `*.svelte.ts` 才能在组件外使用 runes（`$state`、`$derived`）；普通 `.ts` 不行。
- 新代码一律使用 runes，不用 `export let` 与 store 作为组件入参。选型见 `docs/Svelte-5-Runes.md`；
  Svelte 官方文档镜像在 `docs/external/svelte/svelte-llms.txt`（来源 `https://svelte.dev/docs/svelte/llms.txt`，2026-12-16 拉取，对应 svelte 5.61；体积大，按需 grep，不要整份读取；升级 svelte 后重新下载覆盖）。

### 组件文件约定

- 业务组件在 `lib/components/` 根目录平铺，文件名用 PascalCase，单文件直接 import，不加 `index.ts` barrel。`lib/components/ui/` 保留 shadcn-svelte 生成时的 kebab-case + 按模块分目录，不改风格。
- 达到以下任一条件时再按模块分目录，文件名仍用 PascalCase：
  - `lib/components/` 业务组件达到 30 个以上；
  - 出现第二个入口（如 options / popup）复用了其中一部分组件；
  - 某个模块自成一个子系统（超过 5 个文件且有自己的状态）。
- 分目录时按使用方划为 `chat/`（对话渲染）、`composer/`（输入与附件）、`shell/`（侧边栏外壳、会话、诊断）三组，不用 barrel 导出。

## 实现决策顺序

新增功能或修复问题时，按顺序决策：

1. 复用仓库已有的实现、依赖和组件。
2. 使用 WXT / Svelte / Chrome 扩展 API 的官方做法。
3. 评估成熟第三方库。
4. 以上都不合适，才自己写；并说明原因。

不新增与现有依赖重叠的 helper、primitive 或样式系统。

## 样式规则

- 使用 `lib/theme/tokens.css` 的设计 token，经 `theme.css` 映射为 shadcn 命名的语义类（`bg-background`、`text-muted-foreground`、`border-border`、`bg-primary` 等）。
- 基础组件（按钮、输入、下拉、折叠、提示框等）用 shadcn-svelte：`npx shadcn-svelte add <name>`，生成到 `lib/components/ui/`，不手写同类组件；生成的文件不手改风格。聊天相关优先用 shadcn-svelte 的 `message`、`message-scroller`、`input-group`、`trace`、`item`、`code-block`；`code-block` 带的 shiki 高亮（`lib/highlighter.ts`、`lib/hooks/`）我们不用，装完删掉，只传纯文本 `code`。
- 不使用 Tailwind 原始调色板颜色（如 `bg-pink-500`）；需要新颜色时先加 token。
- 避免任意值类名（如 `p-[13.5px]`）；用预设刻度，必要时扩展 token。
- 新增的 Tailwind 类要出现在 `@source` 扫描范围内（见 `theme.css`），改完看构建产物 CSS 里确实生成了该类。

## 安全规则（本项目特有）

- 网页内容是不可信输入，会进入有本机权限的 Agent：默认有副作用的工具必须经侧边栏确认，不得绕过；显式设置的 Claude `permissions.ask` 规则也必须弹确认。仅当用户在 Claude Code 设置中启用 `permissions.defaultMode: "bypassPermissions"`（完全访问）时，才跟随 Claude 的权限规则跳过确认，且界面必须显示完全访问风险提示。
- Claude Code 自带的 Bash、文件写入工具默认关闭（`tools` 白名单）；仅完全访问时放开核心工具（Read/Grep/Glob/Edit/Write/Bash/Skill/WebFetch/WebSearch，不是 Claude Code 的整套默认工具），并显示风险提示。
- 密钥类环境变量不回显、不写日志、不进诊断信息；host 默认不记录页面正文。
- host 只接受固定扩展 ID（`extension-key.json`）的连接。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | WXT 开发构建 |
| `npm run build` | 生产构建，输出 `.output/chrome-mv3` |
| `npm run typecheck` | `svelte-check` 类型检查（TS 固定 6.x，原因见 README） |
| `npm run host:install` / `host:uninstall` | 注册 / 移除 native host（Windows 注册表 / macOS NativeMessagingHosts，当前用户） |

目前没有 lint 脚本和测试框架，不要假设存在。

## 验证要求

默认做与任务匹配的最小验证：

- 类型或结构改动：`npm run typecheck`
- 构建相关或样式改动：`npm run build`，并检查产物
- 扩展行为或 UI 改动：在 Chrome 中加载 `.output/chrome-mv3` 实际操作
- host 或协议改动：在命令行驱动 host 跑一轮对话

无法验证时，明确写出没有执行什么、可能残留什么风险。
