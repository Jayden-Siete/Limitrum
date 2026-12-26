import { guardTool, type GuardToolGuard, type GuardedToolResult } from "./guardTool.js";
import { z } from "zod";

const name = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/);
const args = z.record(z.string(), z.unknown());
const encoded = z.union([args, z.string().max(100_000)]);
const call = z.union([
  z.object({ type: z.literal("function_call"), name, arguments: encoded }),
  z.object({ function: z.object({ name, arguments: encoded }) }),
  z.object({ type: z.literal("tool_use"), name, input: args }),
  z.object({ toolUse: z.object({ name, input: args }) }),
  z.object({ name, args }),
  z.object({ name, arguments: args }),
]);

/** Accept one complete proposed call. Only this normalized copy reaches the application. */
export function parseModelToolCall(raw: unknown) {
  const item = call.parse(raw);
  const tool = "function" in item ? item.function : "toolUse" in item ? item.toolUse : item;
  const input = "arguments" in tool ? tool.arguments : "args" in tool ? tool.args : tool.input;
  return { name: tool.name, input: args.parse(typeof input === "string" ? JSON.parse(input) : input) };
}

type ModelTool = {
  name: string;
  run: (guard: GuardToolGuard, agentId: string, input: unknown) => Promise<GuardedToolResult<unknown>>;
};

/** The application owns validation, target, cost and handler. The model supplies arguments only. */
export function defineModelTool<T>(options: {
  name: string;
  parse: (input: unknown) => T;
  target: (input: T) => string;
  amount: (input: T) => number;
  execute: (input: T) => unknown;
}): ModelTool {
  const toolName = name.parse(options.name);
  return {
    name: toolName,
    async run(guard, agentId, raw) {
      const value = structuredClone(options.parse(raw));
      return guardTool<T, unknown>(guard, {
        agentId, toolName,
        target: ({ input }) => z.string().trim().min(1).parse(options.target(input)),
        amount: ({ input }) => z.number().finite().nonnegative().parse(options.amount(input)),
        execute: options.execute,
      })(value);
    },
  };
}

export function createModelDispatcher(guard: GuardToolGuard, agentId: string, tools: readonly ModelTool[]) {
  const registry = new Map(tools.map(tool => [tool.name, tool]));
  if (registry.size !== tools.length) throw new Error("Duplicate tool name");
  return async (raw: unknown) => {
    const proposal = parseModelToolCall(raw);
    const tool = registry.get(proposal.name);
    if (!tool) throw new Error("Unknown tool");
    return tool.run(guard, agentId, proposal.input);
  };
}
