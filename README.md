<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/limitrum-logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/limitrum-logo-dark.png">
    <img alt="Limitrum" src=".github/assets/limitrum-logo-dark.png" width="220">
  </picture>
</p>

<h1 align="center">Limitrum</h1>

<p align="center">
  <strong>Policy kernel for autonomous AI agents.</strong>
</p>

<p align="center">
  Official site: <a href="https://limitrum.com">limitrum.com</a>
</p>

<p align="center">
  Verify sensitive AI actions before they touch money, data, infrastructure, or external APIs.
</p>

<p align="center">
  <a href="https://limitrum.com">Website</a>
  |
  <a href="https://github.com/Jayden-Siete/Limitrum/releases/tag/v0.1.5">Release</a>
  |
  <a href="https://www.npmjs.com/package/@limitrum/sdk">npm</a>
  |
  <a href="https://doi.org/10.5281/zenodo.25489968">Zenodo</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-111111"></a>
  <a href="https://doi.org/10.5281/zenodo.25489968"><img alt="DOI" src="https://zenodo.org/badge/DOI/10.5281/zenodo.25489968.svg"></a>
  <a href="https://www.npmjs.com/package/@limitrum/sdk"><img alt="npm sdk" src="https://img.shields.io/npm/v/@limitrum/sdk?label=%40limitrum%2Fsdk&color=111111"></a>
  <a href="SECURITY.md"><img alt="Security" src="https://img.shields.io/badge/security-responsible%20disclosure-6B8CAE"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6">
  <img alt="Status" src="https://img.shields.io/badge/status-alpha-orange">
  <a href="https://m8ven.ai/mcp/jayden-siete/limitrum?s=readme"><img alt="M8ven Score" src="https://m8ven.ai/badge/mcp/jayden-siete/limitrum"></a>
  <a href="https://doi.org/10.5281/zenodo.25544034"><img alt="Report DOI" src="https://img.shields.io/badge/report%20DOI-10.5281%2Fzenodo.25544034-6B8CAE"></a>
</p>

<p align="center">
  <a href="https://limitrum.com/research">Research &amp; Publications</a>
  &middot;
  <a href="https://doi.org/10.5281/zenodo.25544034">Technical report v2.0 (CC BY 4.0)</a>
</p>

<p align="center">
  <img alt="Limitrum runtime boundary demo" src=".github/assets/limitrum-demo.gif" width="920">
</p>

---

## What Limitrum Is

Agents are starting to execute real actions: charge customers, call APIs, mutate data, open tickets, run tools, and trigger workflows.

I am building Limitrum around a simple belief: autonomous agents should not be trusted only because a prompt says they will behave. Before an agent touches money, data, infrastructure, or an external API, there should be a deterministic policy layer outside the model.

Limitrum gives agents that hard runtime boundary:

```mermaid
flowchart LR
  Agent["AI Agent"] --> Intent["Normalized Intent"]
  Intent --> Kernel["Limitrum Policy Kernel"]
  Kernel -->|ALLOW| Tool["Tool / API / Workflow"]
  Kernel -->|BLOCK| Audit["Reasoned Audit Event"]
```

In product terms:

```text
AI agent -> Limitrum -> tool/API/database/shell
```

The model can propose an action. Limitrum decides whether that action is allowed to execute.

This open-source repo includes the local policy kernel, SDK adapters, CLI, MCP server, and examples needed to evaluate actions deterministically. The goal is to make the core security primitive easy to inspect, test, and extend before teams decide to run it in production.

## Open-Core Boundary

This repository is the **open-source core**.

Included here:

- TypeScript policy kernel and SDK
- Local SQLite-backed policy and audit store
- CLI simulator
- MCP server for local tool enforcement
- Local HTTP verification gateway compatible with `LIMITRUM_API_URL`
- OpenAI, Anthropic, Gemini, Mistral, LangChain, and OpenAI-compatible provider adapters
- Protected MCP tools for Claude/Cursor-style workflows
- Zero-cost local examples and tests
- Public marketing website

Not included here:

- Managed multi-tenant Limitrum Cloud API
- Multi-tenant dashboard
- hosted API-key lifecycle
- team workspaces, RBAC, SSO, SCIM
- long-term audit retention
- SIEM export
- VPC / on-prem enterprise deployments
- billing, usage metering, and support tooling

See [docs/COMMERCIAL_BOUNDARY.md](docs/COMMERCIAL_BOUNDARY.md) for the product boundary.

## Why Developers Use It

- **Deterministic enforcement**: explicit rules return clear allow/block verdicts.
- **Runtime budgets**: cap daily spend, per-action cost, and request rate.
- **Tool boundary**: block dangerous actions such as unknown domains, process spawn, destructive mutations, and data exfiltration.
- **Policy rules**: developers define ordered `allow`, `deny`, and `require_approval` rules in `limitrum.policy.yml`.
- **Signed agent identity**: require Ed25519-signed intents from trusted agent keys when the workflow needs stronger identity separation.
- **Policy QA**: lint policies and run scenario files before shipping a changed boundary.
- **Tamper-evident audit**: every decision can be logged locally with the reason, guard, `policyHash`, `intentHash`, `auditHash`, and `auditChainHash`.
- **Agent-native**: wraps OpenAI, Anthropic, Gemini, Mistral, LangChain, DeepSeek/Kimi/Grok-style OpenAI-compatible calls, MCP, and custom tool calls.
- **Drop-in tool firewall**: `guardTool()` protects app-owned functions before they touch Stripe, GitHub, shell, databases, or internal APIs.

## Current Status

Limitrum is an alpha developer release. It is usable today as a local policy kernel, CLI, SDK adapter layer, MCP server, and HTTP verification gateway. The hosted cloud product is intentionally not part of this public repo yet; this repository is the foundation and proof of the policy-kernel model.

The fastest way to verify that the runtime boundary works end to end:

```bash
corepack enable
pnpm install
pnpm validate:runtime
```

If `pnpm` is not available, run `corepack enable` once or prefix the commands with `npx pnpm`.

## What To Use First

```bash
npm install -g @limitrum/cli @limitrum/mcp-server
limitrum init
limitrum bots
limitrum policy explain agent_local
limitrum policy allow api.sendgrid.com
limitrum policy block "rm\\s+-rf"
limitrum policy approval api.stripe.com --amount-gte 500
limitrum identity generate --trust --require
limitrum policy lint
limitrum protect --action fetch --target api.github.com --amount 1 -- node -e "console.log('allowed')"
limitrum verify --action fetch --target api.github.com --identity-key .limitrum/agent_local.ed25519.private.pem --json
limitrum protect --action fetch --target api.unknown-exfil.io --amount 1 -- node -e "console.log('blocked')"
limitrum verify --agent-id agent_local --action stripe.charge --target api.stripe.com --amount 800 --approved-by owner@example.com --approval-id approval_123 --json
limitrum logs verify agent_local
limitrum doctor
```

For the real install-and-use path, see [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md).
For dynamic bot policies and allow/block rules, see [docs/POLICY_MODEL.md](docs/POLICY_MODEL.md).
For self-hosted cloud/API deployment, see [docs/DEPLOY_GATEWAY.md](docs/DEPLOY_GATEWAY.md).
For the shortest integration path, see [docs/INTEGRATE_IN_5_MINUTES.md](docs/INTEGRATE_IN_5_MINUTES.md).
For Claude/Cursor/MCP and provider-specific setup, see [docs/USE_WITH_AGENT_STACK.md](docs/USE_WITH_AGENT_STACK.md).
For product-level examples, see [docs/USE_CASES.md](docs/USE_CASES.md).
For the new tool-call firewall path, see [docs/AGENT_TOOL_FIREWALL.md](docs/AGENT_TOOL_FIREWALL.md).
For the HTTP gateway path, see [docs/HOSTED_GATEWAY.md](docs/HOSTED_GATEWAY.md).
For the governance architecture, see [docs/GOVERNANCE_ARCHITECTURE.md](docs/GOVERNANCE_ARCHITECTURE.md).

## Quickstart

### Option A: Install from npm

For an app that wants to integrate the SDK directly:

```bash
npm install @limitrum/sdk @limitrum/db
```

For the CLI:

```bash
npm install -g @limitrum/cli
limitrum init
limitrum protect --action fetch --target api.github.com --amount 1 -- node -e "console.log('allowed')"
```

The standalone CLI bootstraps its local tables automatically in `~/.limitrum/limitrum.sqlite`. `limitrum init` creates a local agent, a policy, `limitrum.config.json`, and `limitrum.policy.yml` for the current project. Developers can then change allow/block/approval rules with `limitrum policy allow`, `limitrum policy block`, `limitrum policy approval`, or by editing `limitrum.policy.yml` and running `limitrum policy sync`.

To connect Claude Desktop, Cursor, or another MCP client:

```bash
npm install -g @limitrum/mcp-server
limitrum init
```

Then add the MCP config printed by `limitrum init` to your client. Claude/Cursor can then call `limitrum_guard` and the protected tools exposed by `@limitrum/mcp-server`.

Published packages:

- [`@limitrum/sdk`](https://www.npmjs.com/package/@limitrum/sdk)
- [`@limitrum/db`](https://www.npmjs.com/package/@limitrum/db)
- [`@limitrum/cli`](https://www.npmjs.com/package/@limitrum/cli)
- [`@limitrum/mcp-server`](https://www.npmjs.com/package/@limitrum/mcp-server)

### Option B: Run the repo locally

#### 1. Install

```bash
git clone https://github.com/Jayden-Siete/Limitrum.git
cd Limitrum
corepack enable
pnpm install
```

#### 2. Prepare the local policy database

```bash
pnpm db:migrate
pnpm db:seed
```

#### 3. Run a local simulation

```bash
pnpm --filter @limitrum/cli dev simulate
```

The simulation creates a demo agent and runs repeated tool intents through the policy kernel without spending money on model calls.

#### 4. Verify real allow/block behavior

Allowed target:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action openai.chat.completions.create \
  --target api.openai.com/v1/chat/completions \
  --amount 1
```

Blocked exfiltration target:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action fetch \
  --target api.unknown-exfil.io \
  --amount 1
```

Machine-readable verdicts:

```bash
pnpm --filter @limitrum/cli dev verify \
  --agent-id agent_local \
  --action fetch \
  --target api.unknown-exfil.io \
  --amount 1 \
  --json
```

Use `--fail-on-block` when you want blocked verdicts to fail a CI step.

One-command runtime validation:

```bash
pnpm validate:runtime
```

## SDK Example

```ts
import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const chargeCustomer = guardTool(guard, {
  agentId: "billing-agent",
  toolName: "stripe.createCharge",
  target: "api.stripe.com/v1/charges",
  amount: ({ input }) => input.amount,
  execute: async (input) => {
    // Real Stripe call goes here. It only runs after Limitrum returns ALLOW.
    return {
      chargeId: "ch_mocked",
      customerId: input.customerId,
      amount: input.amount,
    };
  },
});

const result = await chargeCustomer({
  customerId: "cus_123",
  amount: 50,
});

if (!result.executed) {
  throw new Error(`Blocked by ${result.verdict.guardTriggered}: ${result.verdict.reason}`);
}
```

## Repository Layout

```text
apps/
  cli/                 Local CLI simulator and policy tools
  mcp-server/          MCP tool server for local agent enforcement
  web/                 Public Limitrum website
  examples/
    agent-tool-firewall/
    provider-matrix/    OpenAI, Claude, Mistral, Gemini, DeepSeek, Kimi, Grok
    unsafe-agent-simulation/        Zero-cost OpenAI adapter simulation
    mcp-agent/         Zero-cost MCP client simulation
    protected-tool-call/
    mistral-tool-call/
packages/
  db/                  SQLite schema, migrations, seed data
  sdk/                 Policy kernel, guards, adapters
tests/
  unit/                SDK and adapter tests
docs/
  ARCHITECTURE.md      Runtime model and guard flow
  COMMERCIAL_BOUNDARY.md
  AGENT_TOOL_FIREWALL.md
  HOSTED_GATEWAY.md
  ARCHITECTURE_AND_VALIDATION.md
  INTEGRATE_IN_5_MINUTES.md
```

## MCP Server

Run Limitrum as an MCP tool server:

```bash
pnpm --filter @limitrum/mcp-server dev
```

Available tool:

- `limitrum_guard`: verifies an intent and returns an allow/block verdict.
- `limitrum_http_fetch`: protected HTTP fetch.
- `limitrum_shell_exec`: protected shell command.
- `limitrum_github_create_issue`: protected GitHub issue creation.
- `limitrum_stripe_create_charge`: protected Stripe charge dry-run.

Claude Desktop / Cursor MCP config:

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

Protected tools are dry-run by default unless you explicitly enable execution with environment flags. See [docs/USE_WITH_AGENT_STACK.md](docs/USE_WITH_AGENT_STACK.md).

SSE mode:

```bash
pnpm --filter @limitrum/mcp-server dev:sse
```

The same SSE server also exposes a local HTTP verification gateway:

```bash
pnpm gateway:dev

curl -s http://localhost:8788/v1/verify-intent \
  -H "Content-Type: application/json" \
  -d '{"intent":{"agentId":"agent_local","action":"fetch","target":"api.unknown-exfil.io","amount":1}}'
```

SDK HTTP mode:

```bash
LIMITRUM_API_URL=http://localhost:8788 node your-agent.js
```

Set `LIMITRUM_GATEWAY_API_KEY` on the gateway to require `X-Limitrum-API-Key` or `Authorization: Bearer ...`.

## Website

Official site: https://limitrum.com

```bash
pnpm --filter @limitrum/web dev
```

Production build:

```bash
pnpm --filter @limitrum/web build
```

## Quality Checks

```bash
pnpm typecheck
pnpm lint
pnpm test:unit
pnpm build
pnpm validate:runtime
```

## Security

Please do not open public issues for vulnerabilities.

Report security issues through [SECURITY.md](SECURITY.md).


## Research & Publications

Two distinct resources are archived on Zenodo. The software release is separate from the technical research report; do not attribute the software DOI to the report or vice versa.

### Research Software

**Limitrum: Policy Kernel for Autonomous AI Agents** — Archived version: v0.1.5 · License: MIT · DOI: [10.5281/zenodo.25489968](https://doi.org/10.5281/zenodo.25489968)

### Technical Research Report

**Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents** — Version 2.0 · Report ID: TR-LIMITRUM-2.0 · License: CC BY 4.0 · DOI: [10.5281/zenodo.25544034](https://doi.org/10.5281/zenodo.25544034)

Concept DOI: [10.5281/zenodo.25544033](https://doi.org/10.5281/zenodo.25544033)

Independent technical research report — Not peer-reviewed

The report is an independent technical research report, **not formally peer-reviewed**. See the live [Research & Publications page](https://limitrum.com/research) for abstracts, bibliographic details, copyable APA/BibTeX citations, official architecture figures, licenses, and scientific/technical limits.

### Author & Research Profiles

- **Jay Ess Agba** — Sustainnov
- ORCID: [0009-0002-9232-8259](https://orcid.org/0009-0002-9232-8259)
- Google Scholar: [Jay Ess Agba](https://scholar.google.com/citations?user=p3GOUIQAAAAJ)
- Personal website: https://jayden-siete.github.io
- Project website: https://limitrum.com

![ORCID](https://img.shields.io/badge/ORCID-0009--0002--9232--8259-green)

## Citation

If you use Limitrum in your research, please cite the appropriate resource.

### Research software (APA)

Agba, J. E. (2026). *Limitrum: Policy kernel for autonomous AI agents* (Version 0.1.5) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25489968

### Research software (BibTeX)

```bibtex
@software{agba2026limitrum_sw,
  author = {Agba, Jay Ess},
  title = {Limitrum: Policy Kernel for Autonomous AI Agents},
  version = {0.1.5},
  year = {2026},
  publisher = {Zenodo},
  doi = {10.5281/zenodo.25489968},
  url = {https://doi.org/10.5281/zenodo.25489968},
  license = {MIT}
}
```

### Technical report (APA)

Agba, J. E. (2026). *Limitrum: Architecture and implementation of a runtime governance kernel for autonomous AI agents* (Version 2.0) [Technical report]. Sustainnov. https://doi.org/10.5281/zenodo.25544034

### Technical report (BibTeX)

```bibtex
@report{agba2026limitrum_tr,
  author = {Agba, Jay Ess},
  title = {Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents},
  subtitle = {Formal Authorization Model, Exact Source-Verified Guard Pipeline, Integration Surfaces, Security Boundaries, and Open Research Perspectives},
  institution = {Sustainnov},
  type = {Technical Report},
  series = {Sustainnov Technical Report Series},
  number = {TR-LIMITRUM-2.0},
  version = {2.0},
  year = {2026},
  doi = {10.5281/zenodo.25544034},
  url = {https://doi.org/10.5281/zenodo.25544034},
  license = {CC BY 4.0}
}
```

**Author:** Jay Ess Agba  
**Affiliation:** Sustainnov  
**ORCID:** https://orcid.org/0009-0002-9232-8259

## License

The open-source core is MIT licensed. See [LICENSE](LICENSE).
