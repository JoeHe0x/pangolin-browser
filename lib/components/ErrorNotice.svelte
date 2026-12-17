<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Copy from '@lucide/svelte/icons/copy';
  import { Alert, AlertDescription, AlertTitle } from '@/lib/components/ui/alert';

  let { message }: { message: string } = $props();

  // macOS: install.sh downloads the latest release and runs its installer. Windows: a `irm ... | iex` command line is
  // flagged by Defender's ClickFix heuristic, so Windows users download the package and run install.cmd instead.
  const windows = navigator.userAgent.includes('Windows');
  const INSTALL_COMMAND = windows
    ? 'https://github.com/JoeHe0x/pangolin-browser/releases/latest/download/pangolin-browser.zip'
    : 'curl -fsSL https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.sh | bash';
  let copied = $state(false);
  async function copyInstall() {
    await navigator.clipboard.writeText(INSTALL_COMMAND);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  /** Turn the raw error into a cause and a next step (PRD U8). */
  const hint = $derived.by(() => {
    if (/native messaging host not found/i.test(message)) {
      return {
        title: t('The local host is not installed'),
        steps: windows
          ? t('Download this file, unzip it, run install.cmd, then reopen this panel.')
          : t('Install the local host once with this command, then reopen this panel.'),
        install: true,
      };
    }
    if (/access to the specified native messaging host is forbidden/i.test(message)) {
      return {
        title: t('The host does not trust this extension'),
        steps: t('Install the host again for this extension, then reopen this panel.'),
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

<Alert variant="destructive" class="message-in border-destructive/40 bg-destructive/10 text-xs">
  <CircleAlert />
  {#if hint}
    <AlertTitle class="font-medium">{hint.title}</AlertTitle>
    <AlertDescription class="text-muted-foreground">
      <p>{hint.steps}</p>
      {#if hint.install}
        <div class="mt-1.5 flex items-start gap-1.5 rounded-md border border-border bg-background/60 px-2 py-1.5">
          <code class="min-w-0 flex-1 font-mono break-all">{INSTALL_COMMAND}</code>
          <span class="relative inline-flex shrink-0">
            <button
              type="button"
              class="text-muted-foreground hover:text-foreground"
              aria-label={copied ? t('Copied') : t('Copy the install command')}
              onclick={copyInstall}
            >
              <span class="roll-swap" data-done={copied || undefined} aria-hidden="true">
                <Copy class="size-3.5" /><Check class="size-3.5" />
              </span>
            </button>
            {#if copied}<span class="copy-tip" role="status">{t('Copied')}</span>{/if}
          </span>
        </div>
      {/if}
      <p class="break-words">{message}</p>
    </AlertDescription>
  {:else}
    <AlertDescription class="break-words whitespace-pre-wrap text-foreground">{message}</AlertDescription>
  {/if}
</Alert>
