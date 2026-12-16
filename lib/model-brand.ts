import claude from '@lobehub/icons-static-svg/icons/claude-color.svg?raw';
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg?raw';
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg?raw';
import glm from '@lobehub/icons-static-svg/icons/glmv-color.svg?raw';
import kimi from '@lobehub/icons-static-svg/icons/kimi-color.svg?raw';
import minimax from '@lobehub/icons-static-svg/icons/minimax-color.svg?raw';
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg?raw';
import openai from '@lobehub/icons-static-svg/icons/openai.svg?raw';
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg?raw';
import type { ModelOption } from './protocol';

// Claude Code can point at other providers through ANTHROPIC_BASE_URL, so match the common families too.
const BRANDS: [RegExp, string][] = [
  [/claude|opus|sonnet|haiku/i, claude],
  [/deepseek/i, deepseek],
  [/kimi|moonshot/i, kimi],
  [/glm|zhipu/i, glm],
  [/qwen/i, qwen],
  [/gemini/i, gemini],
  [/minimax/i, minimax],
  [/mistral|codestral/i, mistral],
  [/gpt|openai|\bo\d\b/i, openai],
];

/** The provider logo (inline SVG) for a model id or name; Claude Code's own aliases (default, best…) are Claude. */
export function modelBrand(...ids: (string | null | undefined)[]): string | null {
  const text = ids.filter(Boolean).join(' ');
  for (const [pattern, svg] of BRANDS) if (pattern.test(text)) return svg;
  return null;
}

/** Short label such as "Opus 4.8": the SDK puts it first in the description ("Opus 4.8 · Best for complex tasks"). */
export function shortModelName(m: ModelOption): string {
  const head = m.description.split('·')[0]?.trim();
  return head && head.length <= 24 ? head : m.name;
}
