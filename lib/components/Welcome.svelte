<script lang="ts">
  import { t } from '../i18n.svelte';
  import Camera from '@lucide/svelte/icons/camera';
  import FileText from '@lucide/svelte/icons/file-text';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import * as Empty from '@/lib/components/ui/empty';
  import * as Item from '@/lib/components/ui/item';

  let { disabled, onpick }: { disabled: boolean; onpick: (text: string) => void } = $props();

  const suggestions = [
    { text: 'Summarize this page', icon: FileText },
    { text: 'List the key points as bullets', icon: ListChecks },
    { text: 'Take a screenshot and describe what you see', icon: Camera },
  ];
</script>

<Empty.Root class="border-0">
  <Empty.Header>
    <Empty.Title class="text-2xl">Pangolin</Empty.Title>
    <Empty.Description>{t('Your local Claude Code, in the browser.')}</Empty.Description>
  </Empty.Header>
  <Item.Group class="w-full gap-2">
    {#each suggestions as { text, icon: Icon } (text)}
      <Item.Root variant="outline" size="sm" class="bg-card text-left" onclick={() => onpick(t(text))}>
        {#snippet child({ props })}
          <button {...props} {disabled} class="{props.class} cursor-pointer disabled:opacity-40">
            <Item.Media variant="icon"><Icon /></Item.Media>
            <Item.Content><Item.Title class="font-normal">{t(text)}</Item.Title></Item.Content>
          </button>
        {/snippet}
      </Item.Root>
    {/each}
  </Item.Group>
</Empty.Root>
