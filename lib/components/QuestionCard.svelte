<script lang="ts">
  import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question';
  import { t } from '../i18n.svelte';
  import { Button } from '@/lib/components/ui/button';
  import { Input } from '@/lib/components/ui/input';
  import * as Item from '@/lib/components/ui/item';
  import type { AgentQuestion } from '../protocol';
  import Hint from './Hint.svelte';

  let { questions, onanswer }: { questions: AgentQuestion[]; onanswer: (answers: Record<string, string> | null) => void } = $props();

  let picked = $state<Record<number, string[]>>({});
  let typed = $state<Record<number, string>>({});

  function toggle(i: number, label: string, multi: boolean | undefined) {
    const now = picked[i] ?? [];
    const on = now.includes(label);
    picked[i] = multi ? (on ? now.filter((l) => l !== label) : [...now, label]) : on ? [] : [label];
  }
  /** Typed text wins over a picked option; several picks are comma-joined. */
  const answerOf = (i: number) => (typed[i] ?? '').trim() || (picked[i] ?? []).join(', ');
  const complete = $derived(questions.every((_, i) => answerOf(i) !== ''));
  const submit = () => onanswer(Object.fromEntries(questions.map((q, i) => [q.question, answerOf(i)])));

  // The agent is blocked until this is answered, so move focus to the card. Focus the card, not a button: a stray Enter
  // or Space from typing in the composer must not answer it. Tab then reaches the first action.
  let card = $state<HTMLElement | null>(null);
  $effect(() => card?.focus());
</script>

<Item.Root variant="outline" class="border-primary/40 bg-card text-xs" bind:ref={card} tabindex={-1} role="dialog" aria-label={t('The agent needs your input')}>
  <Item.Media variant="icon" class="rounded-full bg-primary/15 text-primary"><MessageCircleQuestion /></Item.Media>
  <Item.Content>
    <Item.Title>{t('The agent needs your input')}</Item.Title>
  </Item.Content>
  {#each questions as q, i (q.question)}
    <div class="flex w-full flex-col gap-2">
      <p><span class="mr-1.5 rounded-sm bg-muted px-1.5 py-0.5 text-muted-foreground">{q.header}</span>{q.question}</p>
      <div class="flex flex-wrap gap-1.5">
        {#each q.options as o (o.label)}
          <Hint content={o.description}>
            <Button variant={picked[i]?.includes(o.label) ? 'default' : 'outline'} size="sm" onclick={() => toggle(i, o.label, q.multiSelect)}>
              {o.label}
            </Button>
          </Hint>
        {/each}
      </div>
      <Input placeholder={t('Or type your own answer')} bind:value={() => typed[i] ?? '', (v) => (typed[i] = v)} onkeydown={(e) => e.key === 'Enter' && complete && submit()} />
    </div>
  {/each}
  <Item.Actions class="w-full justify-end">
    <Button variant="outline" onclick={() => onanswer(null)}>{t('Dismiss')}</Button>
    <Button disabled={!complete} onclick={submit}>{t('Submit')}</Button>
  </Item.Actions>
</Item.Root>
