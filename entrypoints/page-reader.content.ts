import { Readability } from '@mozilla/readability';

/** Injected on demand by lib/page-tools.ts; the return value of main() is the executeScript result. */
export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  registration: 'runtime',
  main() {
    const article = new Readability(document.cloneNode(true) as Document).parse();
    const extracted = (article?.textContent ?? '').trim();
    const useArticle = extracted.length > 200;
    const raw = useArticle ? extracted : (document.body?.innerText ?? '');
    return {
      title: (useArticle && article?.title) || document.title,
      url: location.href,
      byline: useArticle ? (article?.byline ?? null) : null,
      text: raw.replace(/\n{3,}/g, '\n\n').trim(),
    };
  },
});
