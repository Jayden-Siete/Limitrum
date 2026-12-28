# Limitrum 0.2.0-rc.1 operations and release gates

The candidate is for controlled evaluation. A Git branch, npm distribution, web hosting, public API activation and an independent assessment are distinct events. Record a URL or registry response for each completed event. Never use a repository score, a passing test or the Microsoft SDK as a certificate.

## Reproduce

From a clean source directory use Node 24 and pnpm 10.23.0. Use an isolated working directory and a disposable DATABASE_URL. No personal keys are needed for the default checks.

```sh
pnpm install --frozen-lockfile
pnpm validate:runtime
pnpm typecheck
pnpm test:unit
pnpm build
pnpm validate:microsoft
pnpm validate:tenants
pnpm validate:distributed
pnpm audit
pnpm audit --prod
pnpm validate:packages
```

The optional Qwen run and the single-request Gemini check are described in [model setup](MODELS_AND_TENANTS.md). Confirm billing is disabled before any Gemini generation. Treat an absent key, unsupported model, service restriction or incomplete output as an unverified hosted integration. Never silently substitute a local result.

## Two replicas on one Linux host

```mermaid
flowchart LR
  A[API clients] -->|TLS with tenant token| E[NGINX]
  E -->|private HTTP| G1[Gateway A]
  E -->|private HTTP| G2[Gateway B]
  G1 --> T[Credential to tenant mapping]
  G2 --> T
  T --> X[Alpha local SQLite]
  T --> Y[Beta local SQLite]
```

The gateways load the same manifest at startup. Each request selects an agent by credential. A single atomic SQLite statement accounts for a protected request in the tenant's 60-second window. This counter persists in `limitrum_admission`, which is created automatically in each tenant database. A separate write transaction protects the policy read, budget and audit insert. A rejected request can consume admission capacity. A successful authorization can consume budget even if the downstream action later fails. External side effects require application-owned idempotency and reconciliation.

Both replicas require working local file locks on the same disk. Never copy these files independently to active hosts or use network filesystems for concurrent writers. A host or disk outage affects both replicas. Multi-host operation needs a coordinated transactional store and a separate fault-injection campaign. Clock synchronization matters for fixed windows and daily budgets.

### HTTPS test

Use a Linux Docker daemon, Compose v2, OpenSSL, curl and a free loopback port. Build the DB, SDK and gateway first with `pnpm validate:tenants`.

```sh
docker build -f Dockerfile.gateway -t limitrum-gateway:0.2.0-rc.1 .
bash scripts/validate-edge.sh
```

The script creates temporary client keys, a test-only self-signed certificate, two gateway containers, an NGINX container and private storage. It opens 127.0.0.1:19443 by default, verifies TLS with the exact test certificate, checks anonymous denial and both tenants' budgets, stops each gateway in turn and removes the test stack. The Cloud build used a temporary BuildKit CA secret for registry downloads. No local CA or test key is packaged for deployment.

### Deployment inputs

1. Assign a dedicated host, owner, DNS name, ingress firewall and on-call contact. Serve only the TLS port. The Firebase static hosting project in this repository does not provide the gateway runtime.
2. Provision tenants as described in [tenant setup](MODELS_AND_TENANTS.md). Use reviewed production policies, unique tokens and private files. Place the manifest and databases together in an operator-owned directory. Transfer the original credentials to a separate managed secret store. Never mount plaintext API key files in the gateway. The demo helper seeds synthetic identities and is only for disposable environments.
3. Mount a dedicated TLS directory containing only `fullchain.pem` and `privkey.pem` for the intended hostname. Use a trusted issuer, monitor expiry, automate renewal and verify the chain after reload. The Compose processes run as UID/GID 1000. Map file ownership to the daemon's user namespace. Grant only the gateway write access to its stores and only the proxy read access to the TLS directory.
4. Supply absolute `LIMITRUM_STORE_DIR`, `LIMITRUM_TLS_DIR`, an exact comma-separated `LIMITRUM_MICROSOFT_ACTIONS` list and an immutable `LIMITRUM_GATEWAY_IMAGE` from the tested build. Validate with `docker compose -f docker-compose.tenants.yml config --quiet`. The default bind is 127.0.0.1:9443. Only change the bind after the owner confirms DNS, trusted TLS, external ingress policy and live monitoring.
5. Start staging with `docker compose -f docker-compose.tenants.yml up -d --wait`. Check both containers with `docker compose -f docker-compose.tenants.yml ps`. Use a synthetic tenant for an authenticated canary. Verify anonymous HTTP 401, an allowed quote, a blocked over-budget quote and two independent stores. Keep all external tool effects disabled. Never use a real customer's budget for a probe.

### Operational limits and recovery

- The edge only forwards verification and MCP paths. It enforces a 1 MB body limit, per-IP throttling and connection limits. It uses credential affinity for SSE. A client must reconnect after losing the owning process or hitting the 300-second idle timeout. Avoid blindly replaying POST requests. Do not forward raw credentials, request bodies or session query strings to monitoring.
- Validate alerts for sustained HTTP 429 or 5xx responses, unauthorized access spikes, missing audit links, storage pressure, replica health and certificate expiry. Access logging is disabled at this edge. Provide privacy-reviewed aggregate monitoring before public launch. The health endpoint checks process availability. A tenant canary is necessary to detect database errors.
- The application shares a process and OS identity across tenants. The storage directory is writable by both gateways. Use separate deployments and encryption keys where the threat model requires stronger isolation. Microsoft trust history and live sessions are process-local. The local journal contains action metadata. Define a retention schedule, deletion procedure and protected external evidence archive.
- To revoke a compromised key, block ingress for the affected client, generate a new random credential in a trusted secret manager, replace its digest, restart both gateways, and verify the old key fails on both. Rotate the TLS key separately if exposed. A rolling restart alone leaves a window with the old mapping.
- Before upgrades, drain ingress, stop both writers and take an encrypted consistent snapshot of each database, sidecar files and manifest. Test restores in an isolated directory with external effects disabled. Check row counts, latest chain pointers, balances and authorizations. Keep plaintext credentials out of the snapshot.
- If a release fails, isolate traffic, preserve logs, return to the last tested immutable image and check schema compatibility. Reconcile allowed actions against downstream records before restoring older state. An old snapshot can reopen spent budget. Never reset state to make a health check pass.

## npm candidate

`pnpm validate:packages` builds tarballs from the previously compiled output, installs them into a new npm consumer, audits that graph, emits a CycloneDX 1.5 inventory and runs tenant and cross-process tests from the installed files. It runs four npm publication simulations. Supply a dedicated output directory as its last argument to keep the resulting artifacts.

The Microsoft preview SDK pins js-yaml 5.2.1. The gateway bundles the Microsoft MIT implementation and resolves js-yaml 5.6.1 directly. Consolidated inventory includes an explicit entry for the bundled SDK. Review its notices and the dependency check in `apps/mcp-server/bundle-governance.mjs` on any upgrade. Keep auditing the pnpm lock and the actual npm consumer separately. Audit tools alone cannot inspect every bundled code path.

The authorized publisher should verify package ownership, provenance, MFA, access scope and the immutable archive checksums. Use a trusted publisher where configured. A personal short-lived NPM_TOKEN can be bound only to registry.npmjs.org. Never commit credentials. Publish the exact verified archives to the public `next` tag in dependency order, DB, SDK, CLI, MCP server. Stop on the first failure. Verify each dist.integrity against the local file, install all four exact versions from npm in a fresh consumer and repeat the tests. A partial publication needs reconciliation before retry. Keep `latest` unchanged for a candidate. For rollback, move tags to known-good versions and deprecate affected releases without overwriting history.

## Website and self-hosted release

The Firebase Hosting site `limitrum-web` serves the website, research archive, Labs editor and self-hosted download. With Node 24, pnpm, npm, zip and unzip installed, run `pnpm hosting:prepare` after the regular build. This creates the offline editor, packs the four local modules and writes the kit ZIP, release manifest and SHA-256 checksum to `apps/web/out/downloads`. The build checks the consumer dependency lock with npm audit.

Run `pnpm validate:distribution` before deploying. This installs a fresh copy, calls the public robots.txt through the authenticated gateway and MCP stdio connector and checks denials, rotation, persistence, concurrency and reports. In an environment requiring an outbound proxy, enable the Node proxy and system trust store for external HTTPS and exclude loopback. Never put keys, databases or customer reports under the public directory.

Deploy only Hosting to project `mind-chat-ai`. Verify `/`, `/research`, `/lab`, the redirect from `/labs`, the offline HTML and the ZIP digest on the public domain. Keep the previous release available for rollback. The site distributes client software. Customers run the private API on their own hardware.

Reserve `api.limitrum.com` for the service only after verifying domain control, any existing record, an allocated persistent server, a valid certificate and a rollback target. This is a proposed hostname. No DNS record is generated by this repository. Route only HTTPS traffic to the tested edge. Leave the main site's DNS and unrelated mail records untouched. The gateway refuses browser Origin requests on protected paths. Keep model credentials and tenant keys server-side. The standalone lab does not need a public backend.

A static hosting rewrite cannot run a stateful service on its own. Do not place the live database on ephemeral container filesystems or rely on serverless instances sharing a local directory. When the operating budget is zero, use an already provisioned compatible host with approved capacity or keep the API private. Confirm quotas and provider terms before enabling services.

## External assurance

[The assurance matrix](ASSURANCE.md) separates available evidence from controls requiring organizational or independent review. A production release and any public certification statement require documented evidence for their actual scope.

### Local timing measurement

Run `pnpm validate:distributed` on an otherwise idle host and retain the JSON timing line with the commit, CPU model and Node version. It measures wall-clock time through consumption of the HTTP response body for the initial burst of 28 requests across two loopback workers. The nearest-rank p50, p95 and maximum include permissions, policy refusals and quota responses. This small single-host sample has cold connections and excludes model inference and tool execution. It should only be compared across comparable workloads and hardware.
