# Limitrum Governance Architecture

Limitrum is built around one wedge:

> The fastest way for developers to add runtime boundaries to AI agents.

The goal is not to clone a broad enterprise governance suite. The goal is to make the core control surface small enough that a developer can add it to a real agent workflow in minutes, then grow into stronger governance as risk increases.

## Core Architecture

```text
agent/tool runner
  -> normalized intent
  -> Limitrum policy kernel
  -> identity + capability context
  -> signed identity check when required
  -> policy rules + hard guards
  -> allow/block verdict
  -> hashed audit chain
  -> tool executes only when ALLOW
```

## 1. Runtime Interception

Limitrum must sit before execution. It can be called from:

- `guardTool()` around any app-owned function
- OpenAI / Anthropic / Gemini / Mistral / OpenAI-compatible adapters
- LangChain tool wrappers
- MCP protected tools for Claude/Cursor-style clients
- `limitrum protect` for local commands
- HTTP gateway for services that do not embed the SDK

If an action does not pass through Limitrum, Limitrum cannot enforce it.

## 2. Policy-As-Code

`limitrum init` creates `limitrum.policy.yml`.

Policies include:

- agent identities
- allowed domains
- blocked patterns
- budgets
- rate limits
- hard guards
- signed identity requirements
- ordered rules with `allow`, `deny`, and `require_approval`

Example:

```yaml
rules:
  - name: deny-shell
    effect: deny
    priority: 1000
    match:
      actionPattern: (shell|exec|spawn|subprocess)

  - name: approval-required-for-large-payments
    effect: require_approval
    priority: 800
    match:
      domains:
        - api.stripe.com
      amountGte: 500
```

## 3. Identity And Capability Context

Every intent has an `agentId`. Developers can also pass:

- `principalId`
- `sessionId`
- `capability`
- custom metadata

These fields can be matched by policy rules. This keeps Limitrum lightweight while still supporting real identity separation between a billing agent, support agent, ops agent, MCP client, or background worker.

For stronger boundaries, policies can require signed identity. Limitrum uses local Ed25519 keys:

```bash
limitrum identity generate --trust --require
limitrum verify \
  --action fetch \
  --target api.github.com \
  --identity-key .limitrum/agent_local.ed25519.private.pem \
  --json
```

When signed identity is required, an action is blocked if the proof is missing, expired, invalid, or signed by an untrusted public key fingerprint. This is not a full enterprise PKI or mTLS stack. It is the lightweight open-source identity boundary developers can use immediately before moving to hosted key lifecycle and organization controls.

CLI example:

```bash
limitrum verify \
  --agent-id billing_agent \
  --principal-id user_123 \
  --session-id run_456 \
  --capability payments.charge \
  --action stripe.charge \
  --target api.stripe.com \
  --amount 800
```

## 4. Approval Gates

Some actions should not be only allow/block. They should require explicit approval.

```bash
limitrum policy approval api.stripe.com --amount-gte 500
```

Then pass approval metadata without fragile shell JSON:

```bash
limitrum verify \
  --agent-id billing_agent \
  --action stripe.charge \
  --target api.stripe.com \
  --amount 800 \
  --approved-by owner@example.com \
  --approval-id approval_123 \
  --json
```

## 5. Hard Guards

Policy rules are developer-owned. Hard guards provide a safer default baseline:

- domain allowlist
- daily budget cap
- per-action cap
- rate limit
- loop detection
- syscall/process-spawn protection
- destructive action protection
- data exfiltration protection
- prompt injection metadata patterns
- custom blocked regex patterns
- signed identity enforcement when enabled

The important product principle: the tool runs only after all active checks pass.

## 6. Tamper-Evident Audit

Every decision includes:

- `policyHash`
- `intentHash`
- `auditHash`
- `auditChainHash`

`auditHash` commits to the decision payload. `auditChainHash` links the current event to the previous event for the same agent, giving local audit logs tamper-evident chain verification.

```bash
limitrum logs verify agent_local
```

This is intentionally local-first. Hosted retention, external anchoring, SIEM export, and team dashboards belong in the managed product.

## 7. Policy Quality

Teams should be able to prove the boundary before it reaches production:

```bash
limitrum policy lint
limitrum policy test limitrum.scenarios.yml
```

`policy lint` checks policy structure, regexes, duplicate agents, and risky wildcard-like configuration. `policy test` runs declared intents against the local kernel and fails when the observed decision or guard does not match expectation.

## 8. Product Boundary

Open-source Limitrum focuses on:

- local policy kernel
- CLI
- SDK
- MCP server
- HTTP verification gateway
- local SQLite audit store
- framework/provider adapters
- signed local agent identity
- policy linting and scenario testing

Managed Limitrum Cloud should add:

- hosted policy API
- team workspaces
- API key lifecycle
- hosted identity/key lifecycle
- dashboard
- long-term audit retention
- SIEM export
- external chain anchoring
- SSO / SCIM / RBAC
- VPC / on-prem deployment

## Why This Wedge Wins

Broad governance platforms are useful when companies already know they need governance.

Limitrum starts earlier:

```bash
npm install -g @limitrum/cli @limitrum/mcp-server
limitrum init
limitrum protect --action fetch --target api.github.com --amount 1 -- node app.js
```

That is the wedge: get into the execution path first, then become more important as agents touch more sensitive systems.
