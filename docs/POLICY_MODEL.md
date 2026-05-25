# Limitrum Policy Model

Limitrum protects execution, not conversation.

An AI model can propose an action. Limitrum only becomes useful when the application, MCP server, CLI wrapper, or HTTP gateway sends that proposed action to the policy kernel before execution.

## What Is A Bot?

A bot is an agent identity.

Examples:

- `agent_local`: the default local development agent
- `claude_desktop`: an MCP client connected to Claude Desktop
- `billing_agent`: an agent allowed to call Stripe within a budget
- `ops_agent`: an agent allowed to read observability APIs but blocked from shell execution
- `research_agent`: an agent allowed to fetch approved public documentation domains

List configured bots:

```bash
limitrum bots
```

Create a new one:

```bash
limitrum agent create billing_agent --name "Billing Agent" --allowlist api.stripe.com,api.github.com
```

## Who Defines Allow / Block?

The developer does.

Limitrum ships safe defaults, then the team changes the policy for each bot through:

- CLI commands: `limitrum policy allow`, `limitrum policy block`
- policy-as-code: `limitrum.policy.json`
- database/API setup in hosted deployments

## Default Policy

`limitrum init` creates a default `agent_local` policy with:

- daily budget: `$50`
- per-action cap: `$100`
- rate limit: `60/min`
- allowlist: OpenAI, Anthropic, Mistral, Gemini, GitHub, Stripe
- blocked patterns: `rm -rf`, `DROP TABLE`, `curl | sh`, unknown exfil domain example
- guards: loop detection, syscall protection, destructive action protection, data exfiltration protection

These defaults are not the product boundary. They are just a starter policy.

## Dynamic Policy File

`limitrum.policy.json` is the editable source of truth for local projects:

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

Apply changes:

```bash
limitrum policy sync
```

## Runtime Flow

```text
model/tool runner proposes action
-> app normalizes action into { agentId, action, target, amount, metadata }
-> Limitrum checks policy
-> Limitrum returns ALLOW or BLOCK
-> app executes only if ALLOW
-> audit log is written
```

## Practical Examples

Allow SendGrid:

```bash
limitrum policy allow api.sendgrid.com
```

Block an exfiltration endpoint:

```bash
limitrum policy block "api\\.unknown-exfil\\.io"
```

Protect a real local command:

```bash
limitrum protect --action fetch --target api.sendgrid.com --amount 1 -- node -e "console.log('send email')"
```

Block the same execution path:

```bash
limitrum protect --action fetch --target api.unknown-exfil.io --amount 1 -- node -e "console.log('should not run')"
```

If the verdict is `BLOCK`, the command is not executed.
