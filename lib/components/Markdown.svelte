<script module lang="ts">
  // Markdown renderer (marked, katex, highlighter) is the bulk of the bundle; load it on first use.
  const streamdown = import('svelte-streamdown');
</script>

<script lang="ts">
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
    allowedImagePrefixes={[]}
    allowedLinkPrefixes={['https://', 'http://']}
  />
{/await}
