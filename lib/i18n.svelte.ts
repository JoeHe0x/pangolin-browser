import zh from './locales/zh';

export type Language = 'auto' | 'en' | 'zh';

/** The user's choice; `auto` follows the browser language. Persisted by appearance.svelte.ts. */
export const language = $state<{ value: Language }>({ value: 'auto' });

export function resolvedLanguage(): 'en' | 'zh' {
  if (language.value !== 'auto') return language.value;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

/**
 * Translate an English UI string. English is the key, so a string without a Chinese entry reads in English.
 * `{name}` placeholders are filled from `params`. Reads `language`, so templates update when it changes.
 */
export function t(text: string, params?: Record<string, string | number>): string {
  const base = resolvedLanguage() === 'zh' ? (zh[text] ?? text) : text;
  return params ? base.replace(/\{(\w+)\}/g, (_, key: string) => String(params[key] ?? '')) : base;
}
