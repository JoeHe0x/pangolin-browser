<script lang="ts">
  import { t } from '../i18n.svelte';
  import Wordmark from './Wordmark.svelte';
</script>

<div class="flex w-full flex-col items-start gap-3 px-1 pt-10">
  <Wordmark class="pixel-in w-full max-w-72 text-foreground" />
  <p class="text-sm text-muted-foreground">{t('Your local Claude Code, in the browser.')}</p>
</div>
