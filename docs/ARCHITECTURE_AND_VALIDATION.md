# Architecture And Validation

For the current checkout see the [governance integration, architecture delta and measured validation results](GOVERNANCE_RELEASE.md).

Limitrum is a policy kernel for autonomous AI agents.

Before an agent executes a sensitive tool call, your app sends an intent to Limitrum. Limitrum checks policy, returns a deterministic verdict, and records the decision locally.

## What Is In This Repository

This public repo contains the open-source core:

- `packages/sdk`: TypeScript SDK with `LimitrumGuard`
- `packages/db`: local SQLite/libSQL schema and seed data
- `apps/cli`: local command-line simulator
- `apps/mcp-server`: MCP tool server for local agent enforcement
- `apps/examples`: zero-cost agent simulations
- `apps/web`: public website

The hosted API, dashboard, team workspaces, hosted key lifecycle, SIEM export, SSO, and enterprise deployments are commercial product surface and are intentionally not included here.

## Runtime Flow

1. Agent plans a tool call.
2. App creates an intent: `agentId`, `action`, `target`, cost estimate, metadata.
3. `LimitrumGuard.verify()` checks the intent.
4. The kernel loads local policy.
5. Guards run in order: syscall, domain, budget, per-action cap, rate limit, loop detection, destructive action, data exfiltration, prompt injection, custom patterns.
6. Limitrum returns `allowed` or `blocked` with a reason.
7. The local audit log records the decision.
8. Your app executes the tool only if `allowed` is true.

## Local Setup

```bash
pnpm install
pnpm db:migrate
pnpm db:seed
```

## Run The CLI Simulation

```bash
pnpm --filter @limitrum/cli dev simulate
```

Try a stricter run:

```bash
pnpm --filter @limitrum/cli dev simulate --requests 20 --amount 50
```

## Run A Protected Tool Call

```bash
pnpm example:protected-tool
```

This creates a local policy, runs one allowed action, then shows blocked verdicts for a high-cost action and a non-allowlisted domain.

## Run The Agent Tool Firewall Demo

```bash
pnpm example:agent-firewall
```

This is the best end-to-end product demo for developers. It shows `guardTool()` protecting app-owned functions, then shows OpenAI-style, Claude-style, Mistral-style, and LangChain-style tool calls going through the same policy boundary.

For the broader provider matrix, run:

```bash
pnpm example:provider-matrix
```

That zero-cost example covers OpenAI, Claude, Mistral, Gemini, DeepSeek, Kimi, and Grok-shaped tool calls while still using real Limitrum policy checks.

The important signal is `NOT_EXECUTED` on blocked actions. That means Limitrum returned `BLOCK` before the mocked sensitive tool ran.

## Verify One Intent

Allowed target:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action openai.chat.completions.create \
  --target api.openai.com/v1/chat/completions \
  --amount 1
```

Blocked target:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action fetch \
  --target api.unknown-exfil.io \
  --amount 1
```

JSON output for automation:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action fetch \
  --target api.unknown-exfil.io \
  --amount 1 \
  --json
```

Add `--fail-on-block` if you want a blocked verdict to exit with code `2` in CI.

## Run The MCP Server

```bash
pnpm --filter @limitrum/mcp-server dev
```

SSE mode:

```bash
pnpm --filter @limitrum/mcp-server dev:sse
```

## Run The Website

Official site: https://limitrum.com

```bash
pnpm --filter @limitrum/web dev
```

Open `http://localhost:3000`.

## Run Tests

```bash
pnpm test:unit
pnpm typecheck
pnpm lint
pnpm build
pnpm validate:runtime
```

## Release Status

Ready for public developer demos:

- local policy kernel works
- SDK adapters are implemented
- CLI simulation works without model spend
- CLI one-off verification returns allow/block verdicts
- MCP server exposes a guard tool and protected dry-run tools for HTTP fetch, shell, GitHub issues, and Stripe charge checks
- local audit and budget behavior are testable
- `pnpm validate:runtime` validates the runtime boundary path end to end
- `pnpm example:protected-tool` shows the allow/block flow around a mocked sensitive tool call
- `pnpm example:agent-firewall` shows the tool-call firewall path across provider-style integrations
- `pnpm example:provider-matrix` shows the named provider path for OpenAI, Claude, Mistral, Gemini, DeepSeek, Kimi, and Grok

Commercial roadmap:

- hosted policy API
- production dashboard
- team workspaces
- hosted key lifecycle
- long-term audit retention
- SIEM export
- SSO / SCIM / RBAC
- VPC or on-prem deployment
