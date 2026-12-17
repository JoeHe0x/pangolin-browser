import claude from '@lobehub/icons-static-svg/icons/claude-color.svg?raw';
import cohere from '@lobehub/icons-static-svg/icons/cohere-color.svg?raw';
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg?raw';
import doubao from '@lobehub/icons-static-svg/icons/doubao-color.svg?raw';
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg?raw';
import glm from '@lobehub/icons-static-svg/icons/glmv-color.svg?raw';
import grok from '@lobehub/icons-static-svg/icons/grok.svg?raw';
import hunyuan from '@lobehub/icons-static-svg/icons/hunyuan-color.svg?raw';
import kimi from '@lobehub/icons-static-svg/icons/kimi-color.svg?raw';
import meta from '@lobehub/icons-static-svg/icons/meta-color.svg?raw';
import minimax from '@lobehub/icons-static-svg/icons/minimax-color.svg?raw';
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg?raw';
import openai from '@lobehub/icons-static-svg/icons/openai.svg?raw';
import perplexity from '@lobehub/icons-static-svg/icons/perplexity-color.svg?raw';
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg?raw';
import stepfun from '@lobehub/icons-static-svg/icons/stepfun-color.svg?raw';
import wenxin from '@lobehub/icons-static-svg/icons/wenxin-color.svg?raw';
import type { ModelOption } from './protocol';

// Claude Code can point at other providers through ANTHROPIC_BASE_URL (e.g. a gateway), so match the common families too.
const BRANDS: { id: string; pattern: RegExp; svg: string }[] = [
  { id: 'claude', pattern: /claude|opus|sonnet|haiku/i, svg: claude },
  { id: 'openai', pattern: /gpt|openai|chatgpt|\bo\d\b/i, svg: openai },
  { id: 'gemini', pattern: /gemini|gemma/i, svg: gemini },
  { id: 'grok', pattern: /grok|xai/i, svg: grok },
  { id: 'meta', pattern: /llama/i, svg: meta },
  { id: 'deepseek', pattern: /deepseek/i, svg: deepseek },
  { id: 'kimi', pattern: /kimi|moonshot/i, svg: kimi },
  { id: 'glm', pattern: /glm|zhipu/i, svg: glm },
  { id: 'qwen', pattern: /qwen/i, svg: qwen },
  { id: 'minimax', pattern: /minimax/i, svg: minimax },
  { id: 'doubao', pattern: /doubao|seed-/i, svg: doubao },
  { id: 'hunyuan', pattern: /hunyuan/i, svg: hunyuan },
  { id: 'wenxin', pattern: /ernie|wenxin/i, svg: wenxin },
  { id: 'stepfun', pattern: /\bstep-/i, svg: stepfun },
  { id: 'mistral', pattern: /mistral|codestral|mixtral/i, svg: mistral },
  { id: 'cohere', pattern: /cohere|command-/i, svg: cohere },
  { id: 'perplexity', pattern: /perplexity|sonar/i, svg: perplexity },
];

/** The provider (id + inline SVG logo) for a model id or name; Claude Code's own aliases (default, best…) are Claude. */
export function modelProvider(...ids: (string | null | undefined)[]): { id: string; svg: string } | null {
  const text = ids.filter(Boolean).join(' ');
  return BRANDS.find((b) => b.pattern.test(text)) ?? null;
}

export function modelBrand(...ids: (string | null | undefined)[]): string | null {
  return modelProvider(...ids)?.svg ?? null;
}

/** Short label such as "Opus 4.8": the SDK puts it first in the description ("Opus 4.8 · Best for complex tasks"). */
export function shortModelName(m: ModelOption): string {
  const head = m.description.split('·')[0]?.trim();
  return head && head.length <= 24 ? head : m.name;
}
