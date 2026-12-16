# Svelte 5 Runes 速查

本文记录 Svelte 5 Runes 的常用选型：`$state` 管状态，`$derived` 管计算，`$effect` 管副作用，`$props` 和 `$bindable` 管组件入参，`$inspect` 管开发调试，`$host` 只用于自定义元素。

## 总览

| Rune | 后端类比 | 适合场景 | 避免场景 |
| --- | --- | --- | --- |
| `$state` | 普通业务实体 | 表单、开关、列表增删改等日常 UI 状态 | 大型只读对象、第三方复杂实例 |
| `$state.raw` | 只读缓存 / 大 BLOB | 大数据、只整体替换的数据、第三方对象实例 | 需要深层字段响应式更新的表单 |
| `$state.snapshot` | DTO 转换 | 发请求、存本地、调试时剥离 Proxy | 不要当作状态声明 |
| `$state.eager` | 立即可见的同步提交 | 需要马上读到最新 UI 状态的少数场景，如导航反馈 | 高频批量更新 |
| `$derived` | 计算列 / 只读视图 | 一行表达式派生值 | 副作用、网络请求、写入其他状态 |
| `$derived.by` | 服务层计算方法 | 多行计算、循环、条件分支 | 可写成一行的简单计算 |
| `$effect` | 事务提交后的监听器 | DOM 操作、网络请求、定时器、第三方库同步 | 纯计算派生值 |
| `$effect.pre` | before update 触发器 | DOM 更新前读取旧 DOM 状态，如滚动位置 | 普通业务逻辑 |
| `$effect.root` | 手动管理的后台作用域 | 组件外或需要手动销毁的 effect 树 | 能绑定组件生命周期的普通 effect |
| `$props.id()` | 实例唯一 ID | 给 `for` / `aria-labelledby` 关联元素（5.20+，SSR 与客户端一致） | 当作业务主键 |
| `$effect.tracking` | 依赖追踪探针 | 写可复用抽象时判断是否处于追踪上下文（高级） | 普通业务组件 |
| `$effect.pending` | 待处理 Promise 计数 | 模板里使用 `await` 时显示 pending 状态 | 未使用 await 表达式时 |
| `$props` | 接口入参 DTO | 接收父组件传参、默认值、rest props | Svelte 5 runes 模式下不要用 `export let` |
| `$bindable` | `ref` / `out` 参数 | 子组件需要支持 `bind:` 双向绑定 | 默认单向数据流 |
| `$inspect` | 开发期 watcher | 响应式调试、追踪变化 | 生产逻辑 |
| `$host` | 自定义元素宿主句柄 | Web Components 派发原生事件 | 普通 Svelte 业务组件 |

## `$state`

`$state` 是默认选择。只要状态会被用户操作并驱动视图更新，就先用它。

```svelte
<script lang="ts">
	let count = $state(0);
	let user = $state({ name: '老王', age: 30 });
</script>

<button onclick={() => count++}>{count}</button>
<input bind:value={user.name} />
```

### `$state.raw`

`$state.raw` 不做深层 Proxy。它只能通过整体重新赋值触发更新，适合大型对象、只读 API 响应、Canvas/图表/地图实例等。

```svelte
<script lang="ts">
	let points = $state.raw<Array<{ x: number; y: number }>>([]);

	function replacePoints(next: Array<{ x: number; y: number }>) {
		points = next;
	}
</script>
```

### `$state.snapshot`

`$state.snapshot` 用于把响应式 Proxy 转成普通数据，常见于跨边界传输。

```svelte
<script lang="ts">
	let userForm = $state({ name: '老王', age: 30 });

	async function submit() {
		const payload = $state.snapshot(userForm);
		await fetch('/api/user', {
			method: 'POST',
			body: JSON.stringify(payload)
		});
	}
</script>
```

### `$state.eager`

`$state.eager(value)` 用于需要马上读取最新值的少数交互场景。日常状态更新不要默认使用它。

```svelte
<script lang="ts">
	let pathname = $state('/dashboard');
</script>

<a href="/dashboard" aria-current={$state.eager(pathname) === '/dashboard' ? 'page' : null}>
	工作台
</a>
```

## `$derived`

`$derived` 用于从基础状态计算只读结果。它会自动追踪同步读取到的依赖，并在依赖未变化时复用缓存。

```svelte
<script lang="ts">
	let users = $state(['张三', '李四']);
	let prefix = $state('VIP');

	let userCount = $derived(users.length);
	let displayName = $derived(`${prefix} 用户数: ${userCount}`);
</script>
```

### `$derived.by`

多行计算、循环或条件分支用 `$derived.by`。

```svelte
<script lang="ts">
	let cart = $state([
		{ name: '苹果', price: 10, selected: true },
		{ name: '香蕉', price: 5, selected: false }
	]);

	let totalPrice = $derived.by(() => {
		let sum = 0;

		for (const item of cart) {
			if (item.selected) sum += item.price;
		}

		return sum >= 10 ? sum - 2 : sum;
	});
</script>
```

不要在 `$derived` 或 `$derived.by` 里写副作用。需要发请求、写缓存、操作 DOM 时，用 `$effect`。

## `$effect`

`$effect` 处理副作用，并在 DOM 更新后运行。每次重新运行前和组件销毁时，会执行上一次返回的清理函数。

```svelte
<script lang="ts">
	let userId = $state(1);

	$effect(() => {
		const controller = new AbortController();

		fetch(`/api/users/${userId}`, { signal: controller.signal });

		return () => controller.abort();
	});
</script>
```

纯计算不要写成 effect。

```svelte
<script lang="ts">
	let price = $state(10);

	let total = $derived(price * 2);
</script>
```

### `$effect.pre`

`$effect.pre` 在 DOM 更新前运行，适合读取旧 DOM 状态。

```svelte
<script lang="ts">
	let messages = $state<string[]>([]);
	let list: HTMLDivElement;
	let shouldStickToBottom = false;

	$effect.pre(() => {
		messages.length;
		shouldStickToBottom = list.scrollTop + list.clientHeight >= list.scrollHeight;
	});

	$effect(() => {
		if (shouldStickToBottom) list.scrollTop = list.scrollHeight;
	});
</script>

<div bind:this={list}>
	{#each messages as message}
		<p>{message}</p>
	{/each}
</div>
```

### `$effect.root`

`$effect.root` 创建不会自动清理的 effect 作用域，并返回手动销毁函数。普通组件内优先用 `$effect`。

```ts
const destroy = $effect.root(() => {
	$effect(() => {
		console.log('manual effect scope');
	});
});

destroy();
```

## `$props`

`$props()` 接收组件入参，支持解构、默认值和 rest props。类型写在解构的标注上（`let {...}: Props = $props()`）；`$props` 不是泛型函数，`$props<T>()` 会报类型错误。

```svelte
<script lang="ts">
	let {
		title,
		content,
		showHeader = true
	}: { title: string; content: string; showHeader?: boolean } = $props();
</script>

{#if showHeader}
	<h1>{title}</h1>
{/if}
<p>{content}</p>
```

透传原生属性时，用 rest props。

```svelte
<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let { children, ...rest }: HTMLButtonAttributes = $props();
</script>

<button {...rest}>
	{@render children?.()}
</button>
```

## `$bindable`

Svelte 5 中，组件属性默认不是可绑定的。子组件要支持父组件写 `<Child bind:value={value} />`，必须显式声明 `$bindable()`。

```svelte
<script lang="ts">
	let { value = $bindable('') }: { value?: string } = $props();
</script>

<input bind:value />
```

父组件可以选择是否双向绑定。

```svelte
<script lang="ts">
	import Child from './Child.svelte';

	let name = $state('老王');
</script>

<Child bind:value={name} />
<Child value="只读传入" />
<Child />
```

> [!IMPORTANT]
> `$bindable` 只是子组件开放双向绑定能力；父组件是否同步更新，取决于调用时是否使用 `bind:`。

## `$inspect`

`$inspect` 是开发期调试工具。它像 `console.log`，但会在传入值变化时重新打印；生产构建中它是 noop。

```svelte
<script lang="ts">
	let count = $state(0);
	let user = $state({ name: '老王' });

	$inspect(count, user);
	$inspect(count).with((type, value) => {
		console.trace(type, value);
	});
</script>
```

调试响应式依赖时，可以在函数体第一行使用 `$inspect.trace()`。

```svelte
<script lang="ts">
	let count = $state(0);

	let doubled = $derived.by(() => {
		$inspect.trace('doubled');
		return count * 2;
	});
</script>
```

## `$host`

`$host()` 只用于编译为 Custom Element 的组件，用来访问宿主 HTMLElement，常见用途是派发原生事件。

```svelte
<svelte:options customElement="payment-button" />

<script lang="ts">
	function handlePay() {
		$host().dispatchEvent(
			new CustomEvent('payment_success', {
				detail: { orderId: '12345', amount: 100 },
				bubbles: true,
				composed: true
			})
		);
	}
</script>

<button onclick={handlePay}>支付</button>
```

普通业务组件一般不需要 `$host`。

## 选型口诀

- 会被用户改、要驱动 UI：用 `$state`。
- 数据很大或第三方对象：用 `$state.raw`。
- 数据要离开 Svelte：用 `$state.snapshot`。
- 从状态计算结果：用 `$derived` 或 `$derived.by`。
- 状态变化后要影响外部世界：用 `$effect`。
- 接收父组件参数：用 `$props`。
- 子组件允许父组件 `bind:`：用 `$bindable`。
- 开发期观察响应式变化：用 `$inspect`。
- 只有 Custom Element 需要宿主节点：用 `$host`。
