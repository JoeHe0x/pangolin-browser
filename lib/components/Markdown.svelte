<script module lang="ts">
  // Markdown renderer (marked, katex, highlighter) is the bulk of the bundle; load it on first use.
  const streamdown = import('svelte-streamdown');
</script>

<script lang="ts">
  import { markdownTheme } from '../markdown-theme';

  let { content, class: className }: { content: string; class?: string } = $props();
</script>

<!-- Replies can be steered by web content: no remote images (exfiltration), http(s) links only. -->
{#await streamdown}
  <p class="whitespace-pre-wrap {className}">{content}</p>
{:then { Streamdown }}
  <Streamdown
    {content}
    class={className}
    baseTheme="shadcn"
    theme={markdownTheme}
    allowedImagePrefixes={[]}
    allowedLinkPrefixes={['https://', 'http://']}
  />
{/await}
