# 交互、无障碍与性能评估追踪

评估日期：2026-12-22。方法：静态代码审查加构建产物检查，**未**在 Chrome 中实操，未用屏幕阅读器，未做性能录制。
状态：`done` 已改并通过 `typecheck` / `build`；`todo` 未做；`verify` 需实测确认。

## 一、交互

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| I-1 | 权限 / 提问卡片出现时不移动焦点，键盘用户要从输入框一路 Tab 过去 | `PermissionCard.svelte`、`QuestionCard.svelte` | done：焦点移到卡片本身（不是按钮，避免输入时误按 Enter/空格直接答复） |
| I-2 | 悬浮窗键盘移动 / 缩放 | `floating.content.ts` 的 `.handle` | partly done：拖拽柄可聚焦（`role=group`），方向键移动 16px，Shift+方向键缩放（左/上增大），松开按键时保存位置和大小，全屏时不响应。verify：在 Chrome 里实操；8 个 `.edge` 仍只响应指针，键盘靠拖拽柄覆盖 |
| I-3 | 悬浮窗 FAB 与 ask 输入框默认 `tabindex=-1` 且 `inert`，除 Alt+P 外是否有键盘入口 | `floating.content.ts:104` | verify |

已做得好、无需改动：`isComposing` 处理、Esc 分层、悬浮窗关闭后焦点恢复、`aria-disabled` 发送按钮、流式滚动跟随与末尾预留。

## 二、无障碍

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| A-1 | 对话区缺名称与忙碌状态 | `App.svelte` | done：加 `aria-label`、`aria-busy`。`MessageScroller` 默认已有 `role="log"` 与 `aria-relevant="additions"`，初版评估“没有 live region”是误判 |
| A-2 | 输入框无稳定的可访问名称，只有会变的 placeholder | `Composer.svelte` | done：`aria-label="消息"` |
| A-3 | 斜杠菜单是 `listbox`，输入框缺 combobox 语义 | `Composer.svelte`、`ComposerMenu.svelte` | done：`role=combobox`、`aria-expanded/controls/activedescendant`、选项 id |
| A-4 | 对比度疑似不足：边框 12% alpha（`tokens.css:168`）、`text-muted-foreground/75`、`opacity-50` | `tokens.css` 等 | verify：用 axe / Lighthouse 量化 |
| A-5 | forced-colors 适配 | `theme.css` 末尾、`floating.content.ts` | partly done：加了焦点轮廓、选中态（`aria-selected/checked/pressed`）轮廓、自绘滚动条拇指、悬浮窗状态点与按钮焦点。verify：Chrome DevTools → Rendering → Emulate `forced-colors: active` 过一遍。已知遗留：ContextRing 的底环与水位同为一色、侧边栏里仅靠颜色区分的状态点；`prefers-contrast` 未做 |
| A-6 | 自绘滚动条仅响应指针（`aria-hidden`），原生键盘滚动不受影响 | `ScrollbarOverlay.svelte` | 低优先，暂不处理 |

待实测（A-1 至 A-3）：NVDA / VoiceOver 下权限卡片标题能否读出、斜杠菜单切换选项是否读出、`aria-busy` 对流式回复朗读的影响；textarea 上使用 `role=combobox` 不是最规范的写法，需在目标环境确认。

## 三、性能

| # | 问题 | 位置 | 状态 |
|---|---|---|---|
| P-1 | 有可见跟随端时，leader 每个增量事件都深拷贝整份快照并推送，成本 O(历史长度 × token 数) | `host.svelte.ts` `#publish` | partly done：广播节流为首个变化立即发、其余合并为 ≤100 ms 一次的尾发送（leader 页面隐藏时不节流，因 Chrome 会把其定时器降到约 1 次/秒）。leader 侧每个 token 的 `#snapshot()` 深拷贝仍在，`verify`：用 200 条消息加双视图流式回复录 Performance 对比，再决定是否做增量推送 |
| P-2 | 自绘滚动条每次绘制读 `getComputedStyle` / `getBoundingClientRect`，含读 `documentElement` 的 CSS 变量 | `ScrollbarOverlay.svelte` | verify：量级未测 |
| P-3 | 体积：侧边栏 JS 约 694 KB、另有 168 KB chunk、CSS 约 149 KB；未能确认 streamdown 已拆成独立 chunk | `.output/chrome-mv3` | verify |
| P-4 | 每个 http(s) 页面常驻空的 2 秒定时器和 document 级 capture 监听 | `floating.content.ts:278` | 低优先 |
| P-5 | 消息无虚拟化，靠 `content-visibility:auto` 兜底，DOM 线性增长 | `message-scroller-item.svelte` | 低优先 |

已做得好：Markdown 库按需加载并先显示纯文本、`groupTurns` 不读 `text` 所以逐 token 不重算历史、正在流式的回合排除在 `content-visibility` 之外、悬浮脚本仅悬浮模式注册、`page-reader` 按需运行。

## 四、下一步建议顺序

1. P-1：先建基线再优化。
2. A-4 / A-5：量对比度，再补 `forced-colors`。
3. I-2 / I-3：悬浮窗键盘操作。
4. 其余低优先项按实测结果再决定。
