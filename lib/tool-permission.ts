import type { ToolRules } from './protocol';

export type ToolState = { mode: 'default' | 'allow' | 'ask' | 'deny'; /** Set by a server-wide rule, not one for this tool. */ broad: boolean };

/** What Claude Code will do with a tool: deny beats ask beats allow, and a rule may name the tool, the server or all of its tools. */
export function toolState(rules: ToolRules, server: string, tool: string): ToolState {
  const exact = `mcp__${server}__${tool}`;
  const broad = [`mcp__${server}`, `mcp__${server}__*`];
  for (const mode of ['deny', 'ask', 'allow'] as const) {
    if (rules[mode].includes(exact)) return { mode, broad: false };
    if (broad.some((rule) => rules[mode].includes(rule))) return { mode, broad: true };
  }
  return { mode: 'default', broad: false };
}
