# @limitrum/sdk

TypeScript policy kernel SDK for verifying autonomous AI agent actions before execution.

```bash
pnpm add @limitrum/sdk @limitrum/db
```

```ts
import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const chargeCustomer = guardTool(guard, {
  agentId: "agent_local",
  toolName: "stripe.createCharge",
  target: "api.stripe.com/v1/charges",
  amount: ({ input }) => input.amount,
  execute: async (input) => {
    return {
      chargeId: "ch_mocked",
      amount: input.amount,
    };
  },
});

const result = await chargeCustomer({ amount: 25 });

if (!result.executed) {
  throw new Error(result.verdict.reason);
}
```

Configure a local policy first through the CLI, repo seed command, or your own database bootstrap. If no policy exists for the agent, the guard blocks by default.

Adapters included today:

- `guardTool` for app-owned functions that must not execute before an allow verdict
- `withLimitrum` for OpenAI-style `tool_calls`
- `withLimitrumAnthropic` for Claude / Anthropic `tool_use` blocks
- `withLimitrumGemini` for Gemini `functionCall` responses
- `withLimitrumMistral` for Mistral function calling
- `withLimitrumOpenAICompatible` for DeepSeek, Kimi, Grok, and custom OpenAI-compatible providers
- `withLimitrumTool` and `withLimitrumToolkit` for LangChain tools

Adapters extract risky targets from tool arguments such as `target`, `url`, `endpoint`, `domain`, `host`, and `apiUrl` before falling back to the model provider endpoint.

This package is part of the Limitrum alpha developer release. I am keeping the core policy-kernel SDK open so developers can inspect how verdicts are produced before trusting it in agent workflows.

See the main repository README and `docs/USE_WITH_AGENT_STACK.md` for setup, CLI usage, MCP usage, provider-specific examples, and the open-core boundary.
