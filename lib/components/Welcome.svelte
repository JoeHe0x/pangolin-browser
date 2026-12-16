<script lang="ts">
  import { t } from '../i18n.svelte';
  import Wordmark from './Wordmark.svelte';
</script>

<div class="flex w-full flex-col items-center px-1 pt-7 text-center">
  <Wordmark class="mb-3.5 w-full max-w-56 text-foreground" />
  <p class="text-sm text-secondary-foreground">{t('Your local Claude Code, in the browser.')}</p>
</div>
