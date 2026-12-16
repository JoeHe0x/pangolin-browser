<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import type { HostConnection } from '../host.svelte';

  let { host }: { host: HostConnection } = $props();

  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const hint = {
    connecting: 'Connecting to the local host…',
    ready: 'Connected.',
    disconnected: 'Not connected. Run `npm run host:install`, then reload the extension.',
  } as const;

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(host.diagnostics());
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="flex size-6 items-center justify-center rounded-full" aria-label="Host {host.status}, open diagnostics" title="Host {host.status}">
    <span class="size-2 rounded-full {statusDot[host.status]}"></span>
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="w-72 text-xs">
    <p class="px-2 py-1.5 whitespace-pre-line text-muted-foreground">{hint[host.status]}</p>
    <pre class="px-2 pb-1.5 font-code leading-relaxed whitespace-pre-wrap">{host.diagnostics()}</pre>
    <DropdownMenu.Separator />
    <DropdownMenu.Item class="gap-2" closeOnSelect={false} onSelect={copy}>
      {#if copied}<Check />{:else}<Copy />{/if} Copy diagnostics
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
