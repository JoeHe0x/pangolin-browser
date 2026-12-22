# 交互、无障碍与性能评估追踪

评估日期：2026-12-22。方法：静态代码审查加构建产物检查，外加两个脱离扩展的微基准（P-1 的快照开销用 Node，P-2 的滚动条读取用无头 Chrome）。**未**在 Chrome 里加载扩展实操，未用屏幕阅读器，未做扩展内的 Performance 录制。
状态：`done` 已改并通过 `typecheck` / `build`；`todo` 未做；`verify` 需实测确认。

## 一、交互

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| I-1 | 权限 / 提问卡片出现时不移动焦点，键盘用户要从输入框一路 Tab 过去 | `PermissionCard.svelte`、`QuestionCard.svelte` | done：焦点移到卡片本身（不是按钮，避免输入时误按 Enter/空格直接答复） |
| I-2 | 悬浮窗键盘移动 / 缩放 | `floating.content.ts` 的 `.handle` | partly done：拖拽柄可聚焦（`role=group`），方向键移动 16px，Shift+方向键缩放（左/上增大），松开按键时保存位置和大小，全屏时不响应。verify：在 Chrome 里实操；8 个 `.edge` 仍只响应指针，键盘靠拖拽柄覆盖 |
| I-3 | 悬浮窗 FAB 与 ask 输入框默认 `tabindex=-1` 且 `inert`，除 Alt+P 外是否有键盘入口 | `floating.content.ts:111`、`setShown` | done（已查代码，未实操，不改）：键盘入口是 Alt+P（`_execute_action` → `showFloating` → `TOGGLE_FLOATING`），会打开窗口并把焦点交给聊天框，Esc / 关闭按钮后焦点回到原处。收起状态下 FAB 与 ask 不在 Tab 顺序里是有意的（`setShown(false)` 时 `tabindex=-1`，ask `inert`），否则每个 http(s) 页面都多一个看不见的 Tab 停靠点；一旦显示（点过 FAB，或有待确认的权限）就进入 Tab 顺序，ask 获得焦点时展开。已补：窗口收起时进入待确认（`waiting`）会向悬浮窗里一个 `role=status` 的隐藏区域写一次“Pangolin 在等你确认”（仅页面可见时、仅状态刚变为 waiting 时；`done` 不播报），待读屏实测。遗留：快捷键被用户改掉或与站点冲突时没有备用入口 |
| I-4 | 聊天历史里的重命名 / 删除按钮嵌在 `role=menuitem` 里，键盘够不到（WCAG 2.1.1） | `SessionList.svelte` | done（`7b7cd3c`，未实操）：行上 F2 重命名、Delete / Backspace 进入删除确认（焦点落在“取消”，再按 Delete 确认，Esc 退回不关菜单）；`aria-keyshortcuts` 声明；编辑 / 确认结束后焦点回到原行。铅笔、垃圾桶按钮保留给指针。假设菜单内 Tab 不移动（未实测），所以确认不依赖 Tab。遗留：快捷键没有界面提示 |

已做得好、无需改动：`isComposing` 处理、Esc 分层、悬浮窗关闭后焦点恢复、`aria-disabled` 发送按钮、流式滚动跟随与末尾预留。

## 二、无障碍

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| A-1 | 对话区缺名称与忙碌状态 | `App.svelte` | done：加 `aria-label`、`aria-busy`。`MessageScroller` 默认已有 `role="log"` 与 `aria-relevant="additions"`，初版评估“没有 live region”是误判 |
| A-2 | 输入框无稳定的可访问名称，只有会变的 placeholder | `Composer.svelte` | done：`aria-label="消息"` |
| A-3 | 斜杠菜单是 `listbox`，输入框缺 combobox 语义 | `Composer.svelte`、`ComposerMenu.svelte` | done：`role=combobox`、`aria-expanded/controls/activedescendant`、选项 id |
| A-4 | 对比度（测量结果见下）| `tokens.css`、`theme.css`、各组件 | done（待目视确认）：方向 1、2 已改（浅色 `--green` → `#1f7550`、`--orange` → `#8f5d10`；小字去掉 `/60 /70 /75`，`Trace.Description` 在调用处覆盖，`ActivityRun` 展开箭头 `/70` → `/80`）；方向 3：新增 `--ring-strong`（浅 50% / 深 40% alpha，约 3:1）作为 `--color-ring`，聚焦环达标；输入框边框默认外观不变，仅在 `prefers-contrast: more` 下加深到 3:1；方向 4：复制按钮 `opacity-50` → `opacity-80`（浅色约 3.4:1）。遗留：默认外观下输入框边框仍是 1.6:1，要默认达标需把 `--color-input` 提到浅 48% / 深 38% alpha，外观会明显变重，由设计决定 |
| A-5 | forced-colors 适配 | `theme.css` 末尾、`floating.content.ts` | partly done：加了焦点轮廓、选中态（`aria-selected/checked/pressed`）轮廓、自绘滚动条拇指、悬浮窗状态点与按钮焦点。verify：Chrome DevTools → Rendering → Emulate `forced-colors: active` 过一遍。另加：状态点（`.rounded-full` 加 `bg-success/warning/destructive`）改成 `CanvasText`，`role=progressbar` 加边框、填充用 `Highlight`，ContextRing 底环 `GrayText`、水位 `CanvasText`。已知遗留：`ConfigRow` 的 `off/pending` 灰点仍不可见，且该圆点只靠颜色表示状态（`aria-hidden`，`ok` 状态无文字）；`prefers-contrast` 只覆盖输入框边框 |
| A-6 | 自绘滚动条仅响应指针（`aria-hidden`），原生键盘滚动不受影响 | `ScrollbarOverlay.svelte` | 低优先，暂不处理 |

待实测（A-1 至 A-3）：NVDA / VoiceOver 下权限卡片标题能否读出、斜杠菜单切换选项是否读出、`aria-busy` 对流式回复朗读的影响；textarea 上使用 `role=combobox` 不是最规范的写法，需在目标环境确认。

## 三、性能

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| P-1 | 有可见跟随端时，leader 每个增量事件都深拷贝整份快照并推送，成本 O(历史长度 × token 数) | `host.svelte.ts` `#publish` | partly done：广播节流为首个变化立即发、其余合并为 ≤100 ms 一次的尾发送（leader 页面隐藏时不节流，因 Chrome 会把其定时器降到约 1 次/秒）。leader 侧每个 token 的 `#snapshot()` 深拷贝仍在。用 Node 对 `$state` 数组做的微基准（消息含 200 字用户文本、1500 字助手文本、工具参数与结果）：每个 token 的 `$state.snapshot` 50 条约 0.3 ms、200 条约 1.0 ms、600 条约 3.2 ms，序列化 600 条约 1.5 ms / 548 KB。结论：量级不大，暂不做增量推送；只是 CPU 估算，follower 重渲染和 `sendMessage` 序列化开销未测，真实收益仍需 Chrome Performance 录制 |
| P-2 | 自绘滚动条每次绘制读 `getComputedStyle` / `getBoundingClientRect`，含读 `documentElement` 的 CSS 变量 | `ScrollbarOverlay.svelte` | done（已测，无需改）：在无头 Chrome 里复刻 `refresh()` / `paint()` 的读取逻辑（`querySelectorAll('*')`、`closest`、`getComputedStyle`、`scrollWidth`），测得 `refresh` 603 个元素约 1.0 ms、2403 个约 2.4 ms、7203 个约 9 ms，单次 `paint` 约 0.005–0.3 ms。`refresh` 是 120 ms 防抖的尾触发，流式输出期间 token 间隔小于 120 ms 时会一直被推迟，结束后才跑一次，所以不构成逐 token 成本。注意这是复刻逻辑的基准，不是扩展里的真实录制 |
| P-3 | 体积：侧边栏 JS 约 694 KB、另有 168 KB chunk、CSS 约 149 KB；初版未能确认 streamdown 是否已拆成独立 chunk | `.output/chrome-mv3` | done（已查，无需改）：streamdown 已拆成独立 chunk `dist-*.js`（168 KB，侧边栏用 `import()` 引用）。用 sourcemap 看构成：该 chunk 是 svelte-streamdown 243 KB、cn 44 KB、marked 42 KB、@tanstack/highlight 8 KB（均为源码体积），没有 katex、mermaid。主 chunk 695 KB 的源码构成：bits-ui 417 KB、应用代码约 420 KB、tailwind-merge 110 KB、tailwind-variants 109 KB、@lucide/svelte 103 KB。注意：`Markdown.svelte` 的 `import('svelte-streamdown')` 写在 module script 顶层，侧边栏一加载就开始取这个 chunk，并不是“首次渲染 Markdown 时才取”（本地文件，成本很小；注释“load on first use”不准确） |
| P-4 | 每个 http(s) 页面常驻空的 2 秒定时器和 document 级 capture 监听 | `floating.content.ts:278` | 低优先 |
| P-5 | 消息无虚拟化，靠 `content-visibility:auto` 兜底，DOM 线性增长 | `message-scroller-item.svelte` | 低优先 |

已做得好：Markdown 库拆成独立 chunk 并先显示纯文本（取用时机是侧边栏加载时，不是首次渲染时，见 P-3）、`groupTurns` 不读 `text` 所以逐 token 不重算历史、正在流式的回合排除在 `content-visibility` 之外、悬浮脚本仅悬浮模式注册、`page-reader` 按需运行。

### A-4 对比度测量结果

方法：用 `tokens.css` 的色值按 WCAG 2.x 公式计算，带透明度的颜色先叠加到背景（`bg-primary` 或 `card`）上再算；不是渲染像素实测。正文阈值 4.5:1，非文字控件和图标 3:1。

| 项 | 浅色 | 深色 | 判定 |
|---|---|---|---|
| 正文 / 次要 / muted 文字 | 15.5 / 7.0 / 5.0 | 14.9 / 9.3 / 6.4 | 通过 |
| `text-faint`（未被任何组件使用） | 3.25 | 4.04 | 不用，无影响 |
| `text-success`（绿） | 4.14–4.44 | 8.6–9.2 | 浅色不达标，7 处用于 `text-xs` 一类小字 |
| `text-warning`（橙） | 3.79–4.06 | 8.1–8.6 | 浅色不达标，10 处 |
| `text-destructive`（红） | 5.8–6.2 | 5.5–5.8 | 通过 |
| `text-muted-foreground/75`（`ActivityRun.svelte:65`、`ComposerMenu.svelte:110` 页脚快捷键提示） | 3.1–3.2 | 4.0–4.1 | 不达标 |
| `text-muted-foreground/60`（`ActivityRun.svelte:87` 当前工具名，含代码字体小字） | 2.4 | 3.1 | 不达标 |
| `text-muted-foreground/70`、`/80`（`ActivityRun` 图标、`ModelPicker.svelte:100`、`trace-description`） | 2.8（/70）、3.4（/80） | 3.7（/70）、4.5（/80） | 图标：/80 过 3:1，/70 浅色差一点；`trace-description`、`ModelPicker` 若是文字则不达标 |
| `opacity-50` 的复制按钮图标（`AssistantMessage.svelte:30`） | 2.0 | 2.5 | 静止态不达标（悬停和聚焦为 100%） |
| `disabled:opacity-50` | 约 2 | 约 2.5 | 按 WCAG 禁用控件免检，不处理 |
| 边框（12% / 11% alpha）对背景 | 1.27–1.28 | 1.30–1.32 | 装饰性分隔线可接受 |
| 输入框边框 `border-input`（约 22% / 20% alpha） | 1.59 | 1.74 | 不达标（1.4.11 要求 3:1） |
| 聚焦环 `ring` / `border-focus`（30% / 28% alpha） | 1.91 | 2.23 | 不达标；但 Composer 的聚焦态另有阴影，需实测 |
| ContextRing 底环 `/35` | 1.6 | 1.8 | 不达标，但水位和悬停提示的数字是主要信息 |

可选修复（均涉及视觉设计，先定方向再改）：
1. 浅色主题把 `--green`、`--orange` 加深到 ≥4.5:1（已算过：`#1f7550` 在背景上 5.0:1、`#8f5d10` 5.0:1），深色不动。
2. 小字不再叠透明度：`/60`、`/75` 的文字统一用 `text-muted-foreground`；纯装饰图标可保留。
3. 输入框边框和聚焦环：加深 `--border-focus` 与 `--color-input`，使 UI 边界达到 3:1；或只在 `forced-colors` / `prefers-contrast: more` 下加深，不动默认外观。
4. 复制按钮静止态 `opacity-50` 提到 `opacity-70` 以上（约 3:1），或接受它是悬停才强调的次要操作。

## 四、下一步建议顺序

1. P-1：先建基线再优化。
2. A-4 / A-5：量对比度，再补 `forced-colors`。
3. I-2 / I-3：悬浮窗键盘操作。
4. 其余低优先项按实测结果再决定。

## 四、剩余事项汇总

截至 `6805f5f`，评估项里能靠代码和测量做的都已做完。下面是需要人在真实环境里确认、或需要决定的：

**需要实操验证（改动已在，未验证）**

- I-4：打开聊天历史，方向键移到一行，按 F2 / Delete / Esc，确认焦点去向；NVDA 下能读出 `aria-keyshortcuts`；确认菜单内 Tab 的行为。
- I-2：Chrome 里 Tab 到悬浮窗拖拽柄，方向键移动 16px，Shift+方向键缩放，松开后刷新页面看位置和大小是否保留。
- A-1 至 A-3、I-3 的播报：NVDA / VoiceOver 下权限卡片、斜杠菜单选项切换、`aria-busy`、收起状态下“Pangolin 在等你确认”是否读出；textarea 上的 `role=combobox` 是否正常。
- A-4：深浅色下目视确认加深的绿 / 橙、聚焦环、复制按钮。
- A-5：DevTools → Rendering → Emulate `forced-colors: active`，过状态点、进度条、ContextRing、聚焦和选中态。
- P-1：扩展内 Performance 录制（200 条消息加双视图流式回复），确认 follower 重渲染和 `sendMessage` 序列化的开销。

**需要决定**

- A-4：默认外观下输入框边框 1.6:1，要默认达标需把 `--color-input` 提到浅 48% / 深 38% alpha，外观会明显变重。
- `Markdown.svelte` 顶层 `import()` 的注释 “load on first use” 与实际行为不符，是改注释还是改成真正的按需加载。

**已知遗留，未处理**

- A-5：`ConfigRow` 的 `off` / `pending` 灰点在 forced-colors 下不可见，且状态点只靠颜色（`aria-hidden`、`ok` 无文字）。
- I-3：快捷键被用户改掉或与站点冲突时没有备用入口；`done`（回复完成）不播报。
- I-2：8 个 `.edge` 缩放手柄只响应指针。
- P-1：leader 侧每个 token 一次 `#snapshot()` 深拷贝仍在（已测，量级不大）。
- I-4：聊天历史快捷键无界面提示。
- 点击目标（WCAG 2.5.8，24px）：会话行铅笔 / 垃圾桶 `p-1` → `p-1.5`（约 26px）、`SharedTabs` 展开按钮 `h-5` → `h-6` 已改，未目视确认布局。`FindBar` 的 12px 匹配标记条不改：上一个 / 下一个按钮（24px）提供同样功能，属于该准则的等效控件例外。
- 低优先：P-4、P-5、A-6。
