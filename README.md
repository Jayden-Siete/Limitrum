<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/limitrum-logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/limitrum-logo-dark.png">
    <img alt="Limitrum" src=".github/assets/limitrum-logo-dark.png" width="220">
  </picture>
</p>

<h1 align="center">Limitrum</h1>

<p align="center">
  <strong>Policy kernel for autonomous AI agents.</strong><br>
  Evaluate sensitive actions before they reach tools, APIs, data, or infrastructure.
</p>

<p align="center">
  <a href="https://limitrum.com">Website</a>
  · <a href="#quick-start">Quick start</a>
  · <a href="#integrations">Integrations</a>
  · <a href="#documentation">Documentation</a>
  · <a href="#research-and-citation">Research</a>
</p>

<p align="center">
  <a href="https://github.com/Jayden-Siete/Limitrum/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Jayden-Siete/Limitrum/actions/workflows/ci.yml/badge.svg?branch=main&event=push"></a>
  <a href="https://github.com/Jayden-Siete/Limitrum/releases"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/Jayden-Siete/Limitrum?label=release&color=111111"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Jayden-Siete/Limitrum?color=111111"></a>
  <a href="https://www.npmjs.com/package/@limitrum/sdk"><img alt="npm SDK" src="https://img.shields.io/npm/v/@limitrum/sdk?label=%40limitrum%2Fsdk&color=111111"></a>
  <a href="https://www.npmjs.com/package/@limitrum/mcp-server"><img alt="npm MCP server" src="https://img.shields.io/npm/v/@limitrum/mcp-server?label=%40limitrum%2Fmcp-server&color=111111"></a>
  <a href="https://m8ven.ai/mcp/jayden-siete/limitrum?s=readme"><img alt="M8ven Score" src="https://m8ven.ai/badge/mcp/jayden-siete/limitrum"></a>
</p>

<p align="center">
  <a href="https://doi.org/10.5281/zenodo.25489968"><img alt="Research software DOI" src="https://zenodo.org/badge/DOI/10.5281/zenodo.25489968.svg"></a>
  <a href="https://doi.org/10.5281/zenodo.25544034"><img alt="Technical report DOI" src="https://img.shields.io/badge/report%20DOI-10.5281%2Fzenodo.25544034-6B8CAE"></a>
</p>

<p align="center">
  <sub>The M8ven badge shows an external project grade and monitoring status. It is not a security certification.</sub>
</p>

<p align="center">
  <img alt="Limitrum runtime boundary demo" src=".github/assets/limitrum-demo.gif" width="920">
</p>

## How Limitrum Works

An agent can propose an action. Limitrum evaluates the normalized intent against explicit policy before the application executes the tool.

~~~mermaid
flowchart LR
  Agent["AI agent"] --> Intent["Normalized intent"]
  Intent --> Kernel["Limitrum policy kernel"]
  Kernel -->|ALLOW| Tool["Tool, API, or workflow"]
  Kernel -->|DENY or APPROVAL| Stop["Stop or request approval"]
~~~

The model does not make the final authorization decision. The policy kernel returns an explicit verdict that the surrounding application can enforce.

## Capabilities

| Capability | What it provides |
| --- | --- |
| Policy decisions | Ordered allow, deny, and require-approval rules |
| Runtime limits | Spend budgets, per-action limits, and request-rate controls |
| Agent identity | Optional Ed25519-signed intents |
| Audit records | Local decision records with policy, intent, and chain hashes |
| Tool protection | Guards for app-owned functions and protected MCP tools |
| Integration surfaces | TypeScript SDK, CLI, MCP server, and local HTTP verification gateway |
| Provider adapters | OpenAI, Anthropic, Gemini, Mistral, LangChain, and OpenAI-compatible APIs |

## Quick Start

### Self-hosted kit

[Download the kit](https://limitrum.com/#download) and extract it into a private folder. Use Node.js 24 LTS. Run `npm ci --ignore-scripts`, then `node limitrum.mjs setup` and `node limitrum.mjs start`. The kit uses the four local release packages and a locked dependency tree. It contains a local HTTP gateway, an MCP connector for approved sources and an offline policy editor.

See the [operator guide](distribution/README.md) for policy updates, real HTTPS calls, model integration and audit reports. Use `pnpm hosting:prepare` to rebuild the web distribution from this branch.

### Add the SDK to an application

~~~bash
npm install @limitrum/sdk @limitrum/db
~~~

Wrap an app-owned tool so the real operation runs only after an allow verdict:

~~~ts
import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const chargeCustomer = guardTool(guard, {
  agentId: "billing-agent",
  toolName: "stripe.createCharge",
  target: "api.stripe.com/v1/charges",
  amount: ({ input }) => input.amount,
  execute: async (input) => {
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
  throw new Error("Blocked: " + result.verdict.reason);
}
~~~

See [Integrate in 5 minutes](docs/INTEGRATE_IN_5_MINUTES.md) for the full path.

### Try the MCP server and CLI

~~~bash
npm install -g @limitrum/cli @limitrum/mcp-server
limitrum init
limitrum policy lint
~~~

The setup command creates a local agent and policy and prints the MCP client configuration. See [Use with an agent stack](docs/USE_WITH_AGENT_STACK.md) for Claude Desktop, Cursor, and provider-specific setup.

### Run the repository locally

~~~bash
git clone https://github.com/Jayden-Siete/Limitrum.git
cd Limitrum
corepack enable
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm validate:runtime
~~~

## Try the current checkout

This source candidate is intended for evaluation. Read the [replica and TLS runbook](docs/RELEASE_OPERATIONS.md) and [security evidence and open controls](docs/ASSURANCE.md) before staging a service.

[Guide en français pour tester Limitrum](docs/ESSAI_LIMITRUM_FR.md)

Use Node 20.19+ on the 20.x line, 22.12+ on the 22.x line, or Node 24, and pnpm 10.23.0. Run these from a clone with no provider keys.

```bash
pnpm install --frozen-lockfile
pnpm validate:runtime
pnpm validate:microsoft
pnpm validate:tenants
pnpm validate:distributed
pnpm demo:agent offline 2
pnpm --filter @limitrum/web dev
```

Open [Labs](https://limitrum.com/lab) to create a policy for the self-hosted gateway. The validation commands use disposable local databases. Microsoft validation exercises real AgentMesh checks with synthetic proposals. See the [integration and reproducibility guide](docs/GOVERNANCE_RELEASE.md) for the model dispatcher, gateway configuration, security changes and evidence limits. These additions apply to this checkout. Published packages and archived reports have separate versions.

### Try real inference

Run `pnpm model:install` once and `pnpm validate:local` to send two live Qwen3 proposals through an authenticated two-tenant gateway on your machine. The first produces a $2 quote. The second exceeds the $50 daily cap. No card is charged. The optional model and native runtime download separately from npm.

For Gemini or another model, run `pnpm providers` to check configuration without making requests. See [model connections and tenant isolation](docs/MODELS_AND_TENANTS.md) for the Gemini secret, supported API formats, test matrix and deployment limits. The source checkout includes a self-hosted gateway with separate SQLite stores. A managed service requires separate operations and infrastructure.

## Integrations

| Use case | Start here |
| --- | --- |
| Protect an application function | [SDK integration](docs/INTEGRATE_IN_5_MINUTES.md) and [tool firewall](docs/AGENT_TOOL_FIREWALL.md) |
| Connect Claude, Cursor, or another MCP client | [Agent stack setup](docs/USE_WITH_AGENT_STACK.md) |
| Create and explain policy rules | [Policy model](docs/POLICY_MODEL.md) |
| Run the command-line tools | [Getting started](docs/GETTING_STARTED.md) |
| Use the local HTTP gateway | [Deploy the gateway](docs/DEPLOY_GATEWAY.md) and [gateway guide](docs/HOSTED_GATEWAY.md) |
| Explore provider and agent examples | [Use cases](docs/USE_CASES.md) and the [examples directory](apps/examples) |

### MCP tools

The MCP server exposes five tools:

- <code>limitrum_guard</code> evaluates an intent and returns an allow or block verdict.
- <code>limitrum_http_fetch</code> performs a policy-checked HTTP fetch.
- <code>limitrum_shell_exec</code> previews a shell command without executing it.
- <code>limitrum_github_create_issue</code> checks policy before creating a GitHub issue.
- <code>limitrum_stripe_create_charge</code> provides a protected Stripe charge dry-run.

Protected tools are dry-run by default unless execution is explicitly enabled. See the [MCP setup guide](docs/USE_WITH_AGENT_STACK.md) for configuration and execution settings.

## Project Status and Scope

Limitrum is an alpha developer release for local policy enforcement, integration, and evaluation. The public repository contains the open-source core; the hosted multi-tenant cloud product is not included.

Included in this repository:

- TypeScript policy kernel, SDK, and adapters
- SQLite-backed policy and audit store
- CLI simulator and MCP server
- Local HTTP verification gateway
- Provider integrations, examples, tests, and the public website

Outside the current repository:

- Managed multi-tenant API and dashboard
- Team workspaces, RBAC, SSO, and SCIM
- Hosted audit retention, SIEM export, and enterprise deployments
- Billing, metering, and support tooling

See the [open-core boundary](docs/COMMERCIAL_BOUNDARY.md) for the detailed product scope.

## Documentation

| Guide | Purpose |
| --- | --- |
| [Getting started](docs/GETTING_STARTED.md) | Install and use the CLI and packages |
| [Integrate in 5 minutes](docs/INTEGRATE_IN_5_MINUTES.md) | Add Limitrum to an application |
| [Policy model](docs/POLICY_MODEL.md) | Define, lint, and explain rules |
| [Agent stack setup](docs/USE_WITH_AGENT_STACK.md) | Configure MCP clients and provider adapters |
| [Agent tool firewall](docs/AGENT_TOOL_FIREWALL.md) | Guard application-owned tool calls |
| [Deploy gateway](docs/DEPLOY_GATEWAY.md) | Deploy the self-hosted verification gateway |
| [Gateway guide](docs/HOSTED_GATEWAY.md) | Configure and call the HTTP gateway |
| [Architecture](docs/ARCHITECTURE.md) | Runtime model and guard flow |
| [Governance architecture](docs/GOVERNANCE_ARCHITECTURE.md) | Policy and execution-authority model |
| [Architecture and validation](docs/ARCHITECTURE_AND_VALIDATION.md) | Validation approach and evidence |
| [Use cases](docs/USE_CASES.md) | Integration examples |
| [Open-core boundary](docs/COMMERCIAL_BOUNDARY.md) | Open-source and hosted product scope |

## Repository Structure

| Path | Contents |
| --- | --- |
| <code>apps/cli</code> | CLI simulator and policy commands |
| <code>apps/mcp-server</code> | MCP tools and local HTTP gateway |
| <code>apps/web</code> | Public Limitrum website |
| <code>apps/examples</code> | Provider, MCP, and protected-tool examples |
| <code>packages/sdk</code> | Policy kernel, guards, and provider adapters |
| <code>packages/db</code> | SQLite schema, migrations, and seed data |
| <code>tests/unit</code> | SDK and adapter tests |
| <code>docs</code> | User, architecture, and integration guides |
| <code>scripts</code> | Runtime validation and hosting preparation |

## Development Checks

~~~bash
pnpm typecheck
pnpm lint
pnpm test:unit
pnpm build
pnpm validate:runtime
~~~

The GitHub Actions CI workflow is linked in the badge above. Its current status is shown live there.

## Research and Citation

### Research software

**Limitrum: Policy Kernel for Autonomous AI Agents** — archived software release v0.1.5 · MIT license · [DOI 10.5281/zenodo.25489968](https://doi.org/10.5281/zenodo.25489968)

### Technical research report

**Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents** — version 2.0 · report ID TR-LIMITRUM-2.0 · CC BY 4.0 · [DOI 10.5281/zenodo.25544034](https://doi.org/10.5281/zenodo.25544034)

Concept DOI: [10.5281/zenodo.25544033](https://doi.org/10.5281/zenodo.25544033)

The technical report is an independent technical research report and has not been formally peer-reviewed. See the [Research & Publications page](https://limitrum.com/research) for abstracts, figures, licenses, bibliographic details, and technical limits.

### Author and research profiles

**Jay Ess Agba** · Sustainnov · [ORCID 0009-0002-9232-8259](https://orcid.org/0009-0002-9232-8259) · [Google Scholar](https://scholar.google.com/citations?user=p3GOUIQAAAAJ) · [Personal website](https://jayden-siete.github.io) · [Project website](https://limitrum.com)

For the software citation metadata, see [CITATION.cff](CITATION.cff).

<details>
  <summary>Full citation formats</summary>

#### Research software (APA)

Agba, J. E. (2026). *Limitrum: Policy kernel for autonomous AI agents* (Version 0.1.5) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25489968

#### Research software (BibTeX)

~~~bibtex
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
~~~

#### Technical report (APA)

Agba, J. E. (2026). *Limitrum: Architecture and implementation of a runtime governance kernel for autonomous AI agents* (Version 2.0) [Technical report]. Sustainnov. https://doi.org/10.5281/zenodo.25544034

#### Technical report (BibTeX)

~~~bibtex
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
~~~

</details>

## Security

Please do not report vulnerabilities in public issues. Use the process in [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

The open-source core is MIT licensed. See [LICENSE](LICENSE).
