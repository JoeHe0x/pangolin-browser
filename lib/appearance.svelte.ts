import { language, type Language } from './i18n.svelte';

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'pangolin.appearance';

export const appearance = $state<{ theme: Theme }>({ theme: 'system' });

const dark = matchMedia('(prefers-color-scheme: dark)');

function apply() {
  const effective = appearance.theme === 'system' ? (dark.matches ? 'dark' : 'light') : appearance.theme;
  document.documentElement.dataset.theme = effective;
}

function save() {
  void chrome.storage.local.set({ [KEY]: { theme: appearance.theme, language: language.value } });
}

export function setTheme(theme: Theme) {
  appearance.theme = theme;
  apply();
  save();
}

export function setLanguage(value: Language) {
  language.value = value;
  document.documentElement.lang = value === 'auto' ? navigator.language : value;
  save();
}

/** Apply the OS theme at once (no flash), then the saved choice; keep following the OS while on `system`. */
export async function initAppearance() {
  apply();
  dark.addEventListener('change', apply);
  const saved = (await chrome.storage.local.get(KEY))[KEY] as { theme?: Theme; language?: Language } | undefined;
  if (saved?.theme) appearance.theme = saved.theme;
  if (saved?.language) language.value = saved.language;
  apply();
}
