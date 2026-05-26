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
- policy-as-code: `limitrum.policy.yml` or legacy `limitrum.policy.json`
- database/API setup in hosted deployments

## Default Policy

`limitrum init` creates a default `agent_local` policy with:

- daily budget: `$50`
- per-action cap: `$100`
- rate limit: `60/min`
- allowlist: OpenAI, Anthropic, Mistral, Gemini, GitHub, Stripe
- blocked patterns: `rm -rf`, `DROP TABLE`, `curl | sh`, unknown exfil domain example
- guards: loop detection, syscall protection, destructive action protection, data exfiltration protection
- ordered policy rules: `allow`, `deny`, and `require_approval`
- hashed audit events for every verdict

These defaults are not the product boundary. They are just a starter policy.

## Dynamic Policy File

`limitrum.policy.yml` is the editable source of truth for local projects:

```yaml
version: 1
defaultAgentId: agent_local
agents:
  - id: agent_local
    name: Local Agent
    dailyBudgetUsd: 50
    perActionCapUsd: 100
    rateLimitPerMinute: 60
    allowDomains:
      - api.openai.com
      - api.github.com
      - api.stripe.com
    blockPatterns:
      - rm\s+-rf
      - DROP\s+TABLE
    guards:
      loopDetection: true
      syscallProtection: true
      destructiveActions: true
      dataExfiltration: true
      promptInjection: false
    rules:
      - name: deny-shell-and-destructive-actions
        effect: deny
        priority: 1000
        match:
          actionPattern: (shell|exec|spawn|subprocess|DROP\s+TABLE|TRUNCATE|rm\s+-rf)
      - name: approval-required-for-large-payments
        effect: require_approval
        priority: 800
        match:
          domains:
            - api.stripe.com
          amountGte: 500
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

Require approval for high-value Stripe actions:

```bash
limitrum policy approval api.stripe.com --amount-gte 500
```

Then provide approval metadata at verification time:

```bash
limitrum verify \
  --agent-id agent_local \
  --principal-id user_123 \
  --session-id run_456 \
  --capability payments.charge \
  --action stripe.charge \
  --target api.stripe.com \
  --amount 800 \
  --approved-by owner@example.com \
  --approval-id approval_123 \
  --json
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

Verify audit hashes:

```bash
limitrum logs verify agent_local
```

Verdicts now include `policyHash`, `intentHash`, and `auditHash`, so teams can detect whether a stored audit event was modified after the fact.
