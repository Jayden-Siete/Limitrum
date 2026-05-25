# Use Limitrum In A Real Project

Limitrum is not a prompt. It only protects actions that pass through its execution path.

That means it can protect:

- your app's OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Kimi, or Grok tool calls
- Claude Desktop, Cursor, or other MCP clients when they use the Limitrum MCP server
- local commands wrapped with `limitrum protect`
- internal tools wrapped with the SDK
- an HTTP verification gateway you call before execution

It does not control the consumer ChatGPT, Claude, Gemini, or Grok web apps by magic. If a model can call a tool without going through Limitrum, Limitrum cannot enforce that action.

## 1. Install

```bash
npm install -g @limitrum/cli @limitrum/mcp-server
```

## 2. Initialize A Policy

From your project:

```bash
limitrum init
```

This creates:

- a local SQLite policy store at `~/.limitrum/limitrum.sqlite`
- a local agent named `agent_local`
- a default policy with budgets, rate limits, domain allowlist, destructive action guard, syscall guard, and audit logs
- `limitrum.config.json` in your project
- `limitrum.policy.json`, the policy-as-code file developers edit or sync

## 3. Understand Bots / Agents

In Limitrum, a "bot" is an agent identity. It can represent a Claude MCP client, an OpenAI tool runner, a Gemini workflow, a background billing agent, or any internal AI worker.

List configured bots:

```bash
limitrum bots
```

The first bot is usually:

```text
agent_local
```

Each bot has its own policy:

```bash
limitrum policy explain agent_local
limitrum policy show agent_local
```

## 4. Change Allow / Block Rules Dynamically

Developers are not locked into our defaults. The default policy is only a safe starter:

- allow common model/provider APIs and developer APIs
- block unknown external domains
- block high spend
- block process-spawn/syscall risk
- block destructive patterns such as `rm -rf` and `DROP TABLE`
- write an audit log for every verdict

Allow a new domain:

```bash
limitrum policy allow api.sendgrid.com
```

Block a custom action or target pattern:

```bash
limitrum policy block "api\\.unknown-exfil\\.io"
limitrum policy block "rm\\s+-rf"
```

Or edit `limitrum.policy.json` directly:

```json
{
  "version": 1,
  "defaultAgentId": "agent_local",
  "agents": [
    {
      "id": "agent_local",
      "name": "Local Agent",
      "dailyBudgetUsd": 50,
      "perActionCapUsd": 100,
      "rateLimitPerMinute": 60,
      "allowDomains": ["api.openai.com", "api.github.com"],
      "blockPatterns": ["rm\\s+-rf", "DROP\\s+TABLE"],
      "guards": {
        "loopDetection": true,
        "syscallProtection": true,
        "destructiveActions": true,
        "dataExfiltration": true,
        "promptInjection": false
      }
    }
  ]
}
```

Apply the file:

```bash
limitrum policy sync
```

## 5. Protect A Real Command

Allowed action:

```bash
limitrum protect --action fetch --target api.github.com --amount 1 -- node -e "console.log('allowed')"
```

Blocked action:

```bash
limitrum protect --action fetch --target api.unknown-exfil.io --amount 1 -- node -e "console.log('this will not run')"
```

When the policy returns `BLOCK`, the command is not executed.

## 6. Connect Claude Desktop Or Cursor

Run:

```bash
limitrum init
```

Copy the printed MCP config into Claude Desktop, Cursor, or another MCP client:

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

The MCP server exposes:

- `limitrum_guard`
- `limitrum_http_fetch`
- `limitrum_shell_exec`
- `limitrum_github_create_issue`
- `limitrum_stripe_create_charge`

Protected tools are dry-run by default. To allow real network, shell, or GitHub execution, opt in explicitly:

```bash
LIMITRUM_MCP_ENABLE_NETWORK=true
LIMITRUM_MCP_ENABLE_SHELL=true
LIMITRUM_MCP_ENABLE_GITHUB=true
GITHUB_TOKEN=...
```

Stripe charge creation remains dry-run in the public MCP package.

## 7. Wrap Your Own Tool

```ts
import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const createGithubIssue = guardTool(
  {
    guard,
    agentId: "agent_local",
    action: "github.createIssue",
    target: "api.github.com",
    amount: 0,
  },
  async () => {
    return github.issues.create({
      owner: "acme",
      repo: "app",
      title: "Agent-created issue",
    });
  },
);

await createGithubIssue();
```

## 8. Use Model Provider Adapters

OpenAI-compatible providers:

```ts
import { LimitrumGuard, withLimitrumOpenAICompatible } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedClient = withLimitrumOpenAICompatible(client, guard, {
  agentId: "agent_local",
  provider: "deepseek",
});
```

Gemini:

```ts
import { LimitrumGuard, withLimitrumGemini } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedGemini = withLimitrumGemini(gemini, guard, {
  agentId: "agent_local",
});
```

Anthropic, Mistral, LangChain, and the OpenAI adapter are also exported from `@limitrum/sdk`.

## 9. Inspect What Happened

```bash
limitrum logs tail agent_local
limitrum logs stats agent_local
limitrum budget report agent_local
limitrum policy show agent_local
```

This is the real product loop:

```text
model proposes action -> Limitrum verifies -> command/tool executes only if ALLOW -> audit log is written
```
