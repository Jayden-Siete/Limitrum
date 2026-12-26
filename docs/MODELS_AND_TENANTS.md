# Model connections and tenant isolation

These instructions apply to this source tree. Use the root directory, pnpm 10.23.0 and a supported Node version. Start with `pnpm install --frozen-lockfile` and `pnpm validate:runtime`. Builds produce the DB, SDK and gateway modules used below. Keep development databases and keys outside the clone.

## Quick checks

| Command | Network and evidence |
| --- | --- |
| `pnpm providers` | Reads configuration names only for display. No network or secret output. |
| `pnpm demo:agent offline 2 gateway` | Synthetic proposal. Real local gateway, Microsoft checks, budget, audit and quote. |
| `pnpm validate:tenants` | Temporary SQLite stores and two credentials. Real loopback HTTP and MCP over SSE. |
| `pnpm model:install` | Downloads the optional inference runtime and model via the official npm registry. |
| `pnpm validate:local` | Two local Qwen3 inferences and two independent disposable gateway runs. |
| `pnpm gemini:models` | Lists Google models supporting generateContent. Requires a key. No generation. |
| `pnpm validate:gemini` | One live quote proposal with the selected Gemini model via generateContent, followed by a local gateway decision. Requires explicit opt-in and provider quota. |

## Gemini with no paid usage

1. In [Google AI Studio](https://aistudio.google.com/apikey), use a project with billing disabled and restrict the key to the Generative Language API. Check [availability and free quota](https://ai.google.dev/gemini-api/docs/pricing) for your project, region and model. Do not send private data on the free tier.
2. In the Limitrum Cloud environment settings, supply the **personal secret** `GEMINI_API_KEY`, bound to the environment variable of the same name and only the HTTPS destination `generativelanguage.googleapis.com`. Save and publish the environment configuration. Run the checks in a session with those settings and this source revision. Never use a Vite variable, put a key in chat, log a key or commit it.
3. Run `pnpm gemini:models`. Verify that a model offering function calls is available on the free tier. Set `GEMINI_MODEL` to its short name without the `models/` prefix. The demo fallback ID is `gemini-2.5-flash-lite` and availability changes over time.
4. Run `pnpm validate:gemini` once. It asks for two units. A successful run prints `executed: true`, `quoteUsd: 2`, `charged: false` and a Limitrum audit hash. The quote is local. No payment processor is contacted. The Google request happens before tool authorization. Limitrum's demo budget does not cap model-provider charges. No free-tier status can be inferred from an API key or the model catalog.
5. If the environment denies egress, the key is unavailable or the model rejects the request, check configuration before trying again. An HTTP 429 is a quota or rate response. The client does not retry or switch providers.

See [Google function calling](https://ai.google.dev/gemini-api/docs/function-calling) and [model discovery](https://ai.google.dev/api/models).

## Local CPU experiment

Use Node 22.12+ on the 22.x line or Node 24 for this optional runtime. The workspace also supports Node 20.19+ on the 20.x line. Run `pnpm model:install` once, then `pnpm validate:local`. Allow roughly 2 GB of disk space for packages, cache and weights. The installer keeps optional artifacts in `~/.limitrum/inference` or a dedicated empty directory specified by `LIMITRUM_INFERENCE_DIR`. Do not point it at another project. The optional npm installation is separate from the workspace lockfile and audit. It disables package lifecycle scripts. The installer pins top-level versions and overrides the cmake-js dependency on vulnerable tar 7 with tar 8.2.1. This major-version override is for the prebuilt CPU demo only. Native compilation is disabled. The installer generates a private npm lockfile outside the checkout and checks the optional runtime with npm audit. Transitive resolution can vary between fresh installations.

The tested platform is Linux x64 with Node 24. The installer selects matching prebuilt binaries for Linux x64/arm64, macOS x64/arm64 or Windows x64. Other platforms need independent verification. The native runtime is node-llama-cpp 3.22.5. The npm distribution tripilot-model-qwen 0.1.0-alpha.1 supplies five fragments of Qwen3-0.6B Q4_K_M. The assembled 396,705,472-byte GGUF must match SHA-256 `ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a` at install and at inference. See the package provenance and model license before redistributing. Source archives exclude weights.

The model receives a constrained JSON grammar with a choice of quote or refuse and an integer argument. The application checks the requested count independently. Each run uses a fresh $50 allowance. An accepted request for 2 returns a quote. A proposal for 60 is refused. The validation command exits with an error on an unexpected decision, missing audit hash or malformed output. This measures two specific behaviors with a constrained prompt. It cannot establish model accuracy. The tested runtime warned about overriding the model's end-token type.

## Other local and hosted models

Run `pnpm providers` for exact environment variable names and missing settings. Supply only credentials for the intended service. For example, with a function-capable Ollama model already installed, use `LIMITRUM_DEMO_MODEL=your-model pnpm demo:agent ollama 2 gateway`. Omit the final `gateway` argument for the embedded SDK. Each live demo requests one completion. Never run a hosted profile without checking billing and data policy.

| Protocol | Profiles | Deployment settings |
| --- | --- | --- |
| Gemini generateContent | gemini | GEMINI_API_KEY and GEMINI_MODEL |
| Anthropic Messages | anthropic | ANTHROPIC_API_KEY and LIMITRUM_DEMO_MODEL |
| OpenAI Responses | responses | OPENAI_API_KEY and LIMITRUM_DEMO_MODEL |
| Bedrock Converse | bedrock | AWS_REGION, AWS_BEARER_TOKEN_BEDROCK and model ID. This client only supports Bedrock bearer authentication. |
| Azure OpenAI v1 | azure | AZURE_OPENAI_RESOURCE, AZURE_OPENAI_API_KEY and deployment name as LIMITRUM_DEMO_MODEL |
| Hosted Chat Completions | openai, mistral, deepseek, xai, groq, together, fireworks, openrouter, cerebras, moonshot, dashscope, github, cohere, nvidia | Provider-specific key and LIMITRUM_DEMO_MODEL. GitHub uses GITHUB_MODELS_API_KEY. |
| Loopback Chat Completions | local, ollama, llamacpp, lmstudio, vllm | Ports 11434, 11434, 8080, 1234 and 8000 respectively. LIMITRUM_DEMO_MODEL. No hosted credentials. |
| Operator-defined Chat Completions | compatible | LIMITRUM_CHAT_ENDPOINT as a full HTTPS URL or literal loopback HTTP URL, LIMITRUM_DEMO_MODEL and optional dedicated LIMITRUM_COMPATIBLE_KEY |

The 25 HTTP profiles include the local alias for Ollama. Fixtures test serialization and parsing for each profile. Service availability, account permissions, compatible models and current endpoint behavior require separate live runs. Never expose provider selection, custom endpoints or keys to model arguments or untrusted clients. Restrict egress to exact operator-owned destinations. Profiles do not add Cloud egress permissions.

Use `requestModelTool` from `@limitrum/sdk/providers` for a single non-streaming proposal. See [the runnable demo](../scripts/agent-demo.mjs) for a complete handler. The connector refuses redirects, times out after 30 seconds, bounds response size to 1 MB and expects one proposal for the declared tool. It never executes tools. Applications can use their own SDKs for streaming or alternate authentication and pass a completed call to the [dispatcher](GOVERNANCE_RELEASE.md). Validate every argument and compute costs in trusted application code.

## Self-hosted multi-tenant gateway

Use a dedicated OS account and private directory. The following creates two disposable tenants on a Unix-like host. The initializer refuses to overwrite an existing directory. Do not seed a production store.

```sh
export TEST_ROOT="$(mktemp -d)"
pnpm tenants:init "$TEST_ROOT/clients" alpha beta
unset LIMITRUM_GATEWAY_API_KEY LIMITRUM_API_URL DATABASE_AUTH_TOKEN
export DATABASE_URL="$TEST_ROOT/unused.sqlite"
export LIMITRUM_TENANTS_FILE="$TEST_ROOT/clients/tenants.json"
export LIMITRUM_GATEWAY_HOST=127.0.0.1
export LIMITRUM_MICROSOFT_ACTIONS=tool:quote
pnpm gateway:dev
```

The helper generates a 32-byte random key per tenant and saves it as a private `.key` file. Transfer keys through a secret manager and remove provisioned plaintext copies when done. The gateway reads only the manifest and databases. This example client reads one key from a file without printing it. Run in a second terminal with TEST_ROOT pointing at the same temporary directory.

```sh
node --input-type=module <<'JS'
import { readFileSync } from "node:fs"
const key = readFileSync(process.env.TEST_ROOT + "/clients/alpha.key", "utf8")
const response = await fetch("http://127.0.0.1:8788/v1/verify-intent", {
  method: "POST",
  headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
  body: JSON.stringify({ agentId: "agent_local", action: "tool:quote", target: "api.stripe.com/v1/prices", amount: 2 })
})
console.log(response.status, await response.json())
JS
```

- The JSON array holds 1 to 256 records with `id`, `agentId`, `keySha256` and optional positive integer `requestsPerMinute` (default 120). Use random high-entropy tokens, lowercase hexadecimal SHA-256 digests and pre-provisioned agents. Keep the directory operator-only. Each `<id>.sqlite` must be a separate regular file. The manifest is read at startup. Rotate a key by replacing its digest securely and restarting the gateway.
- Authentication uses one Bearer token or X-Limitrum-API-Key on HTTP verification, SSE and MCP messages. The authenticated credential selects the database and agent. No tenant selector from the request body changes routing. Shared upstream and shared gateway key settings conflict with tenant mode. Stdio cannot use a tenant manifest.
- One tenant may open up to eight SSE sessions per replica. Session ownership is verified for every message. Admission counters share the local tenant database across replicas and survive restart. Live sessions and Microsoft history remain process-local. The per-tenant request window is 60 seconds. A public ingress still needs TLS, connection limits, unauthenticated rate limits and private health routing.
- Each verification that reaches the kernel runs in one local database transaction. Reads, budget evaluation and audit inserts share that transaction. The higher of amount and estimatedCostUsd is used for accounting. Audit traversal uses SQLite insertion order for events sharing a timestamp. SDK users should retain a single writer for each store. Two replicas sharing one host have been tested for admission quotas and failover. Multi-host coordination remains unverified. See [operations](RELEASE_OPERATIONS.md).
- Tenant MCP tools support previews only. Process-wide network and GitHub credentials cannot execute tenant requests. The application executes registered handlers after an allowed verdict. Shell and Stripe tools remain previews. A successful paper quote never moves money.
- The model and both test customers share a process during local validation. This design isolates application data with credentials and separate files. It provides no per-tenant OS sandbox, encryption at rest, customer identity provider, billing system or managed cloud control plane. Separate highly sensitive workloads into independent runtimes and storage with least-privilege credentials.

## Evidence for future publications

Record the source archive checksum, lockfile hash, Node version, platform, model ID and digest, exact prompt, policy configuration, decision, count of handler invocations and audit linkage. Keep participant data, tokens and sensitive tool arguments out of published artifacts. Repeat on fresh stores. Report a synthetic fixture, live local model and hosted model separately. See [validation results and limits](GOVERNANCE_RELEASE.md#observed-results-for-this-checkout).
