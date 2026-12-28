# Use Limitrum With Your Agent Stack

Limitrum does not control consumer chat apps directly. It controls the execution path in applications and MCP servers that give models access to tools.

The pattern is always the same:

```text
model proposes tool call -> Limitrum verifies intent -> app executes only if ALLOW
```

## 1. Claude Desktop, Claude Code, Cursor, and MCP Clients

Run Limitrum as an MCP server:

```bash
npm install -g @limitrum/mcp-server
```

Claude Desktop / Cursor style config:

```json
{
  "mcpServers": {
    "limitrum": {
      "command": "limitrum-mcp-server",
      "args": [],
      "env": {
        "LIMITRUM_MCP_AGENT_ID": "agent_local"
      }
    }
  }
}
```

Available MCP tools:

- `limitrum_guard`: returns an allow/block verdict for any proposed intent.
- `limitrum_http_fetch`: protected HTTP fetch. Blocks unknown domains before network execution.
- `limitrum_shell_exec`: preview a command against policy. It cannot execute shell commands.
- `limitrum_github_create_issue`: protected GitHub issue creation.
- `limitrum_stripe_create_charge`: protected Stripe charge dry-run with spend limits.

Protected tools are dry-run by default. To enable real execution for selected tools:

```bash
LIMITRUM_MCP_ENABLE_NETWORK=true
LIMITRUM_MCP_FETCH_ORIGINS=https://api.github.com
LIMITRUM_MCP_ENABLE_GITHUB=true
LIMITRUM_MCP_GITHUB_REPO=owner/repository
GITHUB_TOKEN=...
```

Stripe remains dry-run in the public MCP server on purpose. Use `guardTool()` inside your app when you want to wrap a real Stripe call.

## 2. OpenAI / ChatGPT API Tool Calls

Use the OpenAI adapter when your app receives OpenAI-style `tool_calls`:

```ts
import OpenAI from "openai";
import { LimitrumGuard, withLimitrum } from "@limitrum/sdk";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const guard = new LimitrumGuard();

const protectedOpenAI = withLimitrum(openai, guard, {
  agentId: "agent_local",
});

const result = await protectedOpenAI.chat.completions.create({
  model: "gpt-5.4",
  messages: [{ role: "user", content: "Refund this customer $250" }],
  tools: [
    {
      type: "function",
      function: {
        name: "stripe_create_charge",
        parameters: {
          type: "object",
          properties: {
            amount: { type: "number" },
            target: { type: "string" }
          },
          required: ["amount", "target"]
        }
      }
    }
  ]
});
```

If the model proposes a risky tool call, Limitrum blocks the execution path before your app runs the real function.

## 3. Claude / Anthropic Tool Use

```ts
import Anthropic from "@anthropic-ai/sdk";
import { LimitrumGuard, withLimitrumAnthropic } from "@limitrum/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const guard = new LimitrumGuard();

const protectedClaude = withLimitrumAnthropic(anthropic, guard, {
  agentId: "agent_local",
});
```

Claude `tool_use` blocks are checked before your app executes the tool.

## 4. Gemini Function Calling

```ts
import { GoogleGenAI } from "@google/genai";
import { LimitrumGuard, withLimitrumGemini } from "@limitrum/sdk";

const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const guard = new LimitrumGuard();

const protectedGemini = withLimitrumGemini(gemini, guard, {
  agentId: "agent_local",
});
```

Gemini `functionCall` responses are normalized into Limitrum intents.

## 5. Mistral Function Calling

```ts
import { Mistral } from "@mistralai/mistralai";
import { LimitrumGuard, withLimitrumMistral } from "@limitrum/sdk";

const mistral = new Mistral({ apiKey: process.env.MISTRAL_API_KEY });
const guard = new LimitrumGuard();

const protectedMistral = withLimitrumMistral(mistral, guard, {
  agentId: "agent_local",
});
```

## 6. DeepSeek, Kimi, Grok, and OpenAI-Compatible Providers

Many providers expose OpenAI-compatible chat completions and tool calls. Use the generic adapter:

```ts
import { LimitrumGuard, withLimitrumOpenAICompatible } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const protectedDeepSeek = withLimitrumOpenAICompatible(deepseekClient, guard, {
  agentId: "agent_local",
  provider: "deepseek",
});

const protectedKimi = withLimitrumOpenAICompatible(kimiClient, guard, {
  agentId: "agent_local",
  provider: "kimi",
});

const protectedGrok = withLimitrumOpenAICompatible(grokClient, guard, {
  agentId: "agent_local",
  provider: "grok",
});
```

## 7. LangChain Tools

```ts
import { LimitrumGuard, withLimitrumTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedTool = withLimitrumTool(rawLangChainTool, guard, {
  agentId: "agent_local",
});
```

## 8. Vercel AI SDK / Custom Tools

For frameworks that execute tools in your application code, wrap the tool itself:

```ts
import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

export const chargeCustomer = guardTool(guard, {
  agentId: "agent_local",
  toolName: "stripe.createCharge",
  target: "api.stripe.com/v1/charges",
  amount: ({ input }) => input.amount,
  execute: async (input) => {
    // Real Stripe call runs only after Limitrum returns ALLOW.
    return stripe.charges.create(input);
  },
});
```

## Try The Full Provider Matrix

```bash
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm example:provider-matrix
```

This example uses zero-cost mocked providers for OpenAI, Claude, Mistral, Gemini, DeepSeek, Kimi, and Grok while still running real Limitrum policy checks.
