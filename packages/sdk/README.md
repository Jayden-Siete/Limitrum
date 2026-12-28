# @limitrum/sdk

See [model connections and tenant isolation](../../docs/MODELS_AND_TENANTS.md) for the source checkout’s optional HTTP model connectors, per-tenant databases, setup commands and tests.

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

## Model dispatcher and Microsoft Agent Governance

Use `createModelDispatcher(guard, agentId, tools)` with `defineModelTool({ name, parse, target, amount, execute })` to accept one completed model proposal per call. Derive target and amount in application code. Unknown tools, parser errors and malformed arguments reject the promise. A denied verdict returns `executed: false`.

To compose with Microsoft's preview SDK, supply an application-owned AgentMesh client to `withMicrosoftGovernance(guard, { agentId, client, contextDetector, minTrust })`. The host installs `@microsoft/agent-governance-sdk@5.0.0` separately. The examples and integration guide in the source repository describe supported call shapes and trust boundaries.
