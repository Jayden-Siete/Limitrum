![Limitrum · A policy kernel for AI agents](.github/assets/execution-layers.gif)

<h1 align="center">Limitrum</h1>

<p align="center">
  <strong>Deterministic runtime governance for AI agents.</strong><br>
  Authorize tool calls in your application, independently of the model proposing them.
</p>

<p align="center">
  <a href="https://limitrum.com">Website</a>
  · <a href="#quick-start">Quick start</a>
  · <a href="#integrations">Integrations</a>
  · <a href="#documentation">Documentation</a>
  · <a href="#research-and-citation">Research</a>
</p>

<p align="center">
  <a href="https://github.com/Jayden-Siete/Limitrum/releases"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/Jayden-Siete/Limitrum?label=release&color=111111"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Jayden-Siete/Limitrum?color=111111"></a>
  <a href="https://www.npmjs.com/package/@limitrum/sdk"><img alt="npm SDK" src="https://img.shields.io/npm/v/@limitrum/sdk?label=%40limitrum%2Fsdk&color=111111"></a>
  <a href="https://www.npmjs.com/package/@limitrum/mcp-server"><img alt="npm MCP server" src="https://img.shields.io/npm/v/@limitrum/mcp-server?label=%40limitrum%2Fmcp-server&color=111111"></a>
  <a href="https://m8ven.ai/mcp/jayden-siete/limitrum?s=readme"><img alt="M8ven Score" src="https://m8ven.ai/badge/mcp/jayden-siete/limitrum"></a>
</p>

<p align="center">
  <a href="https://doi.org/10.5281/zenodo.25720516"><img alt="Research software DOI" src="https://zenodo.org/badge/DOI/10.5281/zenodo.25720516.svg"></a>
  <a href="https://doi.org/10.5281/zenodo.25544034"><img alt="Technical report DOI" src="https://img.shields.io/badge/report%20DOI-10.5281%2Fzenodo.25544034-6B8CAE"></a>
</p>

<p align="center">
  <sub>The M8ven badge shows an external project grade and monitoring status. It is not a security certification.</sub>
</p>

## How Limitrum Works

[Explore Limitrum Labs](https://limitrum.com/lab) · [Download 0.2.0](https://limitrum.com/#download) · [Documentation](https://limitrum.com/#docs)

![Limitrum Labs policy editor](apps/web/public/assets/labs-policy.jpg)

An agent can propose an action. Limitrum evaluates the normalized intent against explicit policy before the application executes the tool.

![Protected calls pass through identity and policy checks. Only an allow decision permits the host to invoke a tool.](.github/assets/authority.svg)

Only calls routed through the guard are covered. A request requiring approval stays blocked until the host submits it again with valid approval metadata and all remaining checks pass.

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

### Run the self-hosted kit

[Download 0.2.0](https://limitrum.com/#download) and verify the [SHA-256 checksum](https://limitrum.com/downloads/SHA256SUMS). Use Node.js 24 LTS on Linux x64. Windows and macOS qualification remains open. From the extracted kit directory run the following commands.

~~~sh
npm ci --ignore-scripts
node limitrum.mjs setup
node limitrum.mjs start
~~~

In a second terminal in that directory, run `node limitrum.mjs fetch https://limitrum.com/robots.txt` and `node limitrum.mjs report json`. Open the local report in [Labs → Decisions](https://limitrum.com/lab). See the [kit guide](https://github.com/Jayden-Siete/Limitrum/blob/v0.2.0/distribution/README.md) for configuration and operations.

All MIT software features are free to self-host. [Optional services](https://limitrum.com/#pricing) cover human policy review and guided installation by Sustainnov.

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
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm validate:runtime
~~~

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
- <code>limitrum_shell_exec</code> checks a shell command before execution.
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

[Software series DOI](https://doi.org/10.5281/zenodo.25489967) · [Initial software archive 0.1.5](https://doi.org/10.5281/zenodo.25489968) · [Report reader and bibliography](https://limitrum.com/research)

### Research software

**Limitrum: Policy Kernel for Autonomous AI Agents** — archived software release v0.2.0 · MIT license · [DOI 10.5281/zenodo.25720516](https://doi.org/10.5281/zenodo.25720516)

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

Agba, J. E. (2026). *Limitrum: Policy kernel for autonomous AI agents* (Version 0.2.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25720516

#### Research software (BibTeX)

~~~bibtex
@software{agba2026limitrum_sw,
  author = {Agba, Jay Ess},
  title = {Limitrum: Policy Kernel for Autonomous AI Agents},
  version = {0.2.0},
  year = {2026},
  publisher = {Zenodo},
  doi = {10.5281/zenodo.25720516},
  url = {https://doi.org/10.5281/zenodo.25720516},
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
