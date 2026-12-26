# Limitrum governance integration and reproducibility guide

This document describes changes since Git revision `020795236faac9b56614391ecbad673ddc4d5c8d`. The candidate also incorporates the README changes through `84a7a68`. See [release operations](RELEASE_OPERATIONS.md) and [independent review scope](ASSURANCE.md). It does not revise the [archived software](https://doi.org/10.5281/zenodo.25489968) or [technical report v2.0](https://doi.org/10.5281/zenodo.25544034).

## Reproduce without secrets

Use Node 24, or a compatible Node 20.19+ or 22.12+ runtime, and pnpm 10.23.0. The frozen install uses the repository lockfile. Source builds of the native SQLite check may require Python 3, make, a C++ compiler and matching Node headers. The policy store uses libSQL.

```sh
pnpm install --frozen-lockfile
pnpm validate:runtime
pnpm validate:microsoft
pnpm demo:agent offline 2
pnpm demo:agent offline 60
pnpm --filter @limitrum/web dev
```

The validators use temporary local databases and ignore the application's remote database and Limitrum API settings. The agent demo needs the DB and SDK builds produced by either validation command. Each run starts with a fresh $50 budget and one USD per unit. A proposal for two units returns a quote without charging anything. Sixty units exceeds the budget and returns `executed: false`. An expected refusal is a successful demo run. A malformed proposal throws.

For a standalone copy run `pnpm --filter @limitrum/web export:lab` and open `apps/web/out/limitrum-lab.html`. This file needs no server. Run the export after the standard site build, which clears the output folder.

At [the web lab](http://localhost:3000/#demo), choose presets or type values. This distinct browser policy applies a $100 cap, requires review from $50 through $100 at api.stripe.com, accepts lower amounts there, and denies other hosts. Its JSON export contains the inputs, ordered rules and match. It runs the SDK's pure rule evaluator only. It does not check a persistent budget, call AgentMesh, contact a payment service or produce a signed audit record.

## Connect a model

The model proposes an action. The application selects the agent, validates arguments, determines the actual destination and cost and owns the only handler able to perform the action.

```mermaid
flowchart TD
  P[Completed model proposal] --> R[Registered tool and argument parser]
  R --> M{Microsoft gate enabled?}
  M -->|Yes| A[Identity, capability, context, policy, lifecycle and trust]
  A -->|Allow| K[Limitrum policy and audit]
  A -->|Deny or unavailable| B[No execution]
  M -->|No| K
  K -->|Allow| H[Application handler]
  K -->|Deny or error| B
```

Use one completed call per dispatch. The application must assemble streamed fragments first. Never execute a second copy of the original proposal or give the agent an unguarded copy of the handler.

| Provider or protocol | Value to pass to the dispatcher |
| --- | --- |
| OpenAI, Azure OpenAI, Mistral, DeepSeek, Kimi, Grok, compatible chat APIs | One `message.tool_calls[i]` containing `function.name` and `function.arguments` |
| OpenAI Responses | One `function_call` output item with `name` and `arguments` |
| Anthropic | One `tool_use` content block with `name` and `input` |
| Gemini | One `functionCall` with `name` and `args` |
| Amazon Bedrock Converse | One content block containing `toolUse.name` and `toolUse.input` |
| MCP | One `tools/call` params object with `name` and object `arguments` |

These are payload contracts. Provider availability, billing, tool support and authentication vary by account and model. Legacy model wrappers inspect responses, including additional chat choices. They suppress recognized tool calls on a blocked retry. Prefer the dispatcher at execution time. Applying both adapters to the same proposal can record spend twice.

```ts
import { createModelDispatcher, defineModelTool, LimitrumGuard } from "@limitrum/sdk";

const quote = defineModelTool({
  name: "quote",
  parse(raw) {
    if (!raw || typeof raw !== "object" || !("units" in raw) ||
        typeof raw.units !== "number" || !Number.isSafeInteger(raw.units) || raw.units < 1) {
      throw new Error("Expected a positive integer");
    }
    return { units: raw.units };
  },
  target: () => "api.stripe.com/v1/prices",
  amount: ({ units }) => units,
  execute: ({ units }) => ({ quoteUsd: units, charged: false }),
});
const dispatch = createModelDispatcher(new LimitrumGuard(), "agent_local", [quote]);
const result = await dispatch({ name: "quote", args: { units: 2 } });
```

The code assumes an initialized policy. Unknown names, invalid JSON, duplicate registrations or invalid costs throw before execution. Treat exceptions as denial. Parsed inputs become audit metadata. Pass references to sensitive records and fetch secrets only inside the handler.

### Optional live proposal

Use [model connections and tenant isolation](MODELS_AND_TENANTS.md) for the local CPU model, 25 HTTP profiles, Gemini personal secret, live checks and two-tenant validation. Run `pnpm providers` for the names of dedicated credential variables. The application only computes a local quote. A mismatch in units, multiple calls or missing proposal stops execution. Hosted completions may incur charges.

## Microsoft integration

Reference implementation examined from the [official npm distribution, version 5.0.0](https://registry.npmjs.org/@microsoft/agent-governance-sdk/5.0.0). Microsoft identifies [Agent Governance Toolkit](https://github.com/microsoft/agent-governance-toolkit) as the source and labels this TypeScript SDK public preview. The package README, types and executable API are the basis of this integration. It does not provision Azure services, Entra, Defender, hosted Prompt Shields or a sandbox.

| Microsoft component | Limitrum usage |
| --- | --- |
| AgentMeshClient | One application-owned client per configured agent. Identity must be active and have the exact capability. Decision must be allow and lifecycle active. |
| TrustManager | Reject invalid scores or scores below the application's `minTrust` in [0,1]. Default zero. The score reflects AgentMesh history, not proof of user identity. |
| ContextPoisoningDetector | Scan serialized action, target and metadata as one tool entry. Any finding denies. This is a heuristic. |
| McpSecurityScanner | Check the server catalog before registration. A rejected or duplicate name prevents registration. |
| PromptDefenseEvaluator | Evaluate a sample system prompt during validation. Its grade measures pattern coverage only. |
| AuditLogger | Verify the demo's AgentMesh audit chain. The Limitrum DB records decisions that reached its kernel. Earlier Microsoft denials have no Limitrum budget entry. |

Use `withMicrosoftGovernance(new LimitrumGuard(), { agentId, client, contextDetector, minTrust })` to compose the SDK gates. Microsoft approval alone never runs a handler. The local AgentMesh identity and history are ephemeral. An external provider failure yields a blocked verdict. No provider credentials are passed to AgentMesh.

### Gateway setup

For a disposable local environment with no remote DATABASE_URL, use an absolute local DB path. Never seed a live policy store.

```sh
export DATABASE_URL="$(mktemp -d)/demo.sqlite"
pnpm db:seed
export LIMITRUM_MCP_AGENT_ID=agent_local
export LIMITRUM_MICROSOFT_ACTIONS=fetch.get,tool:quote
pnpm gateway:dev
```

In another terminal, with no key configured on this loopback instance, run

```sh
curl -fsS http://127.0.0.1:8788/v1/verify-intent \
  -H 'Content-Type: application/json' \
  -d '{"intent":{"agentId":"agent_local","action":"tool:quote","target":"api.stripe.com","amount":2}}'
```

Try `tool:publish` for a Microsoft refusal. Use exact action names. An empty or wildcard action list stops startup. Omit the variable to run only Limitrum. HTTP verification records a verdict and does not perform the proposed operation.

## Security boundaries and migration

- The gateway defaults to 127.0.0.1. Any other bind requires `LIMITRUM_GATEWAY_API_KEY` or a valid `LIMITRUM_TENANTS_FILE`. Use TLS in front of remote instances. Send the key with every verification, SSE and message request using a Bearer token or X-Limitrum-API-Key. Browser Origin requests to those paths are rejected. Health and schema endpoints stay public. Each SSE connection has a dedicated MCP server, with a limit of 64 concurrent sessions in shared mode or 8 per tenant in tenant mode.
- A shared gateway key grants access to the gateway. It provides no tenant isolation. Bind a trusted agent with the Microsoft gate, separate deployments by trust domain and enforce network quotas upstream. Remote approvals in metadata are rejected. The local SDK/CLI assumes approval metadata comes from a trusted application. The host must authenticate approvers and bind approvals to the exact operation.
- A disabled agent, malformed stored rules or invalid patterns block verification. Mandatory signed identity also requires configured trusted fingerprints. Intent checks serialize per store and agent within one process. Tenant gateway decisions use a separate write transaction per verification. When both amount and estimated cost are provided, the larger value is budgeted. Multiple processes or replicas require transactional coordination for global budget and audit ordering. Budget accounting records allowed proposals even if a handler later fails.
- MCP shell and Stripe are always previews. The old shell enable flag no longer grants execution. Tenant mode forces previews for all protected tools. In single-agent mode live fetch requires `dryRun: false`, `LIMITRUM_MCP_ENABLE_NETWORK=true`, an exact HTTPS origin in `LIMITRUM_MCP_FETCH_ORIGINS` and GET or HEAD. Restrict outbound destinations at the network boundary. Redirects are refused. GitHub writes require the matching agent, opt-in flag, token and exact `LIMITRUM_MCP_GITHUB_REPO`. Keep both switches off for public trials.
- Pin the current checkout for evaluation. New behavior depends on the updated SDK and gateway together. Do not mix older npm releases with this source. Deployment, package publication, scientific publication and live financial operations are separate actions.

## Evidence for research follow-up

Compare the baseline revision above to this source using identical synthetic proposals. Record Node, pnpm, lockfile checksum, policy, execution counter, reason and both audit sources. Repeat on a fresh DB. Report the browser rules, model fixtures and provider-backed runs as separate experiments. Hash values and timings vary per run. Do not infer false-positive rates, model accuracy, attack resistance or production latency from these deterministic examples.

- `scripts/validate-runtime-boundary.mjs` covers CLI, seeded policy, provider fixtures, MCP stdio and an ephemeral HTTP gateway.
- `scripts/validate-microsoft.mjs` checks one execution, one Microsoft policy refusal, a Limitrum budget refusal, audit verification, catalog scan and authenticated HTTP decisions.
- `tests/unit/sdk/governance.test.ts` and `tests/unit/mcp-server/transport.test.ts` cover parsed calls, deny paths and transport behavior.
- Run `pnpm audit --json` and `pnpm audit --prod --json` against the official registry. Archive date and scope alongside results. A clean registry report only covers advisories known for resolved versions. It does not certify the application.


### Observed results for this checkout

Validation environment: Linux x64, Node 24.22.3, pnpm 10.23.0, Microsoft SDK 5.0.0. The locked dependency graph has SHA-256 `468c88c050a488718d9d3ac7ee0216bef3f67d6c6666e123e908114ed4655099` for pnpm-lock.yaml. No hosted model API was invoked.

| Check | Exit | Observation |
| --- | ---: | --- |
| Frozen install | 0 | All 13 workspace projects, nested pnpm 10.23.0. Native better-sqlite3 12.6.2 opened an in-memory database and returned SQLite 3.51.2. |
| Runtime validation | 0 | All ten steps completed and the HTTP listener closed. |
| Typecheck | 0 | 11 workspace tasks. |
| Unit suite | 0 | 131 tests in 13 files including provider request and response fixtures. |
| Build | 0 | 11 workspace tasks. |
| Microsoft validation | 0 | One quote, two independent refusals, verified Microsoft audit, authenticated HTTP accept and deny. The sample prompt grade is a heuristic only. |
| Tenant validation | 0 | Two independent budgets, persistent audit linkage, concurrent requests, session ownership, per-tenant quota and restart. |
| Local CPU model | 0 | The Qwen3 model proposed 2 and 60 units on independent runs. Through the authenticated gateway the first returned a quote. The second was blocked by the daily budget. |
| Replicas | 0 | 28 concurrent requests, three tenants, three failover checks and 24 linked entries. |
| TLS ingress | 0 | Verified certificate, anonymous denial and alternating gateway shutdowns on one host. |
| npm consumer | 0 | Four archives installed together, registry audit clear, CLI, SDK, tenant and concurrency checks passed, publication dry runs only. |
| Lint | 0 | The web project runs ESLint. DB, SDK and CLI still have placeholder lint scripts. |
| Full registry audit | 0 | 0 reported occurrences across 655 dependencies after the update. Baseline reported 7 critical, 66 high, 120 moderate and 17 low. |
| Optional inference runtime | 0 | Separate npm audit with optional dependencies omitted after overriding tar 7 with 8.2.1. Prebuilt native binaries only. |
| Production registry audit | 0 | 0 reported occurrences across 323 dependencies. Baseline reported 2 critical, 33 high, 84 moderate and 11 low. |

Chromium ran all four browser presets, JSON export checks and invalid amount handling at 390 and 1366 pixels. The standalone document was loaded into an offline browser context because direct file navigation is disabled in Cloud. A local HTTP fixture exercised the model request, returned one proposal and received no hosted key. The Docker test used Node 22, a temporary proxy CA mount during build and a disposable container with external networking disabled. The seeded HTTP gateway allowed a quote and refused publication. A second container run exercised authenticated HTTP and MCP sessions, two distinct local stores and one shared agent identifier.

These counts report a single local validation session. Advisory counts can include multiple dependency paths to the same advisory. The baseline and final graphs differ, including new Microsoft tooling and removed unused packages. Two compatibility overrides move the MCP HTTP adapter and minimatch across major versions. Recheck them when upstream ranges change. The additional concurrent test covers two processes on a single host. The HTTPS test covers two containers and an NGINX edge. Multi-host operation, live hosted models and an independent security assessment remain unverified.
