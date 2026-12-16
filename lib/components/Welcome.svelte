<script lang="ts">
  import { t } from '../i18n.svelte';
  import Wordmark from './Wordmark.svelte';
</script>

<div class="flex w-full flex-col items-start gap-1 px-2 pt-8">
  <Wordmark class="mb-5 w-20 text-muted-foreground" />
  <h1 class="ai-gradient-text welcome-in text-3xl font-semibold tracking-tight">{t('Hello there')}</h1>
  <p class="welcome-in text-2xl font-medium tracking-tight text-muted-foreground" style="--i: 1">{t('What can I do for you today?')}</p>
</div>
