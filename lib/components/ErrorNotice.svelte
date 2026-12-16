<script lang="ts">
  import { t } from '../i18n.svelte';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import { Alert, AlertDescription, AlertTitle } from '@/lib/components/ui/alert';

  let { message }: { message: string } = $props();

  /** Turn the raw error into a cause and a next step (PRD U8). */
  const hint = $derived.by(() => {
    if (/native messaging host not found/i.test(message)) {
      return {
        title: t('The local host is not installed'),
        steps: t('Run npm run host:install in the project folder, then reopen this panel.'),
      };
    }
    if (/access to the specified native messaging host is forbidden/i.test(message)) {
      return {
        title: t('The host does not trust this extension'),
        steps: t('Check that the extension ID matches extension-key.json, then run npm run host:install again.'),
      };
    }
    if (/host has exited|host disconnected/i.test(message)) {
      return {
        title: t('The local host stopped'),
        steps: t('Make sure Node.js is on your PATH and Claude Code is signed in, then reopen this panel.'),
      };
    }
    return null;
  });
</script>

<Alert variant="destructive" class="message-in rounded-2xl border-destructive/30 bg-destructive/10 text-xs shadow-sm backdrop-blur-sm">
  <CircleAlert />
  {#if hint}
    <AlertTitle class="font-medium">{hint.title}</AlertTitle>
    <AlertDescription class="text-muted-foreground">
      <p>{hint.steps}</p>
      <p class="break-words">{message}</p>
    </AlertDescription>
  {:else}
    <AlertDescription class="break-words whitespace-pre-wrap text-foreground">{message}</AlertDescription>
  {/if}
</Alert>
