import type { Streamdown } from 'svelte-streamdown';
import type { ComponentProps } from 'svelte';

type Theme = NonNullable<ComponentProps<typeof Streamdown>['theme']>;

/** Tightens the shadcn base theme for a 360px column: smaller headings, narrower table cells, hanging list bullets. */
export const markdownTheme: Theme = {
  h1: { base: 'mt-5 mb-2 text-lg font-semibold text-foreground' },
  h2: { base: 'mt-4 mb-1.5 text-base font-semibold text-foreground' },
  h3: { base: 'mt-4 mb-1 text-sm font-semibold text-foreground' },
  h4: { base: 'mt-3 mb-1 text-sm font-semibold text-foreground' },
  h5: { base: 'mt-3 mb-1 text-sm font-medium text-foreground' },
  h6: { base: 'mt-3 mb-1 text-sm font-medium text-muted-foreground' },
  ul: { base: 'my-2 ml-5 list-outside list-disc whitespace-normal text-foreground' },
  ol: { base: 'my-2 ml-5 list-outside list-decimal whitespace-normal text-foreground' },
  li: { base: 'py-0.5 pl-0.5' },
  code: { base: 'my-3 w-full overflow-hidden rounded-xl border border-border/70 flex flex-col shadow-sm' },
  blockquote: { base: 'border-border text-muted-foreground my-3 border-l-2 pl-3' },
  table: { base: 'overflow-x-auto max-w-full my-3 rounded-xl border border-border/70' },
  td: { base: 'px-3 py-2 text-xs text-foreground min-w-20 max-w-64 break-words' },
  th: { base: 'px-3 py-2 text-xs font-medium text-foreground min-w-20 max-w-64 break-words' },
  hr: { base: 'border-border my-4' },
};
