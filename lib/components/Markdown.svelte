<script module lang="ts">
  // The renderer (marked, highlighter) is its own chunk, kept out of the main bundle. Loading starts when this module is
  // first evaluated, so it is usually ready by the first reply; until then the text shows as plain text.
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
