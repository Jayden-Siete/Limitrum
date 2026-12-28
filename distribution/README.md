# Limitrum self-hosted kit

Use this kit to check tool calls on one trusted machine. It includes the gateway, CLI, SDK, MCP connector, SQLite store and offline policy editor. The package manifest gives the exact release version. The four Limitrum modules install from the ZIP. Other locked dependencies download from npm during installation. No Limitrum account, model subscription or cloud database is required.

## Install

Use Node.js 24 LTS with npm. Verify the ZIP against the SHA256SUMS delivered alongside this exact archive. Extract it into a private, writable folder. Do not place it inside a website or a shared drive. Run these commands there.

```sh
npm ci --ignore-scripts
node limitrum.mjs setup
node limitrum.mjs start
```

The default policy allows only zero-cost calls to limitrum.com and its subdomains, up to 30 per minute, with additional loop detection. Leave the gateway running. In another terminal in the same folder, run the following commands separately.

```sh
node limitrum.mjs fetch https://limitrum.com/robots.txt
node limitrum.mjs fetch https://example.org/
node limitrum.mjs verify
node limitrum.mjs report
```

The first command makes an actual HTTPS GET and streams the response to standard output. The second should exit with a refusal before making an outbound request. The report command prints the path to a private HTML snapshot of today's UTC totals and the most recent 100 decisions. Run it again and reload to refresh. To inspect the snapshot in Labs, run `node limitrum.mjs report json` and open the resulting file in Decisions. Import stays in the browser. Keep both report formats private. The verification command checks stored event hashes and chain links. Keep independent backups because anyone who controls the database can rewrite or delete the history.

## Change policy

The kit includes two reusable policies under `templates/`. Use `zero-cost.policy.json` for zero-cost HTTPS reads. Use `bounded-spend.policy.json` to authorize up to USD 1 per call and USD 5 per UTC day. Both initially allow limitrum.com. Open either file in Labs to replace the domains and limits for your agent. The operator sets the trusted cost of each source. The template does not configure or incur provider charges.

Open `limitrum-lab.html` locally or use [Labs](https://limitrum.com/lab). Set the agent ID, domains, USD caps and rate. Download `limitrum.policy.json` beside the launcher. You can do this before the first setup. To change an existing policy, keep the same ID, stop the gateway and run the following.

```sh
node limitrum.mjs setup limitrum.policy.json
node limitrum.mjs start
```

The starter accepts one Labs policy per workspace. Subdomains are included. Use only domains you trust, never shared hosting suffixes. A positive daily limit requires a positive per-call limit. Authorized amounts count toward the UTC budget even when a later HTTPS operation fails. The gateway also limits authenticated requests to 120 per minute. Advanced rules, identity requirements and multiple tenants are available separately via the [full CLI and gateway](https://github.com/Jayden-Siete/Limitrum/tree/release/limitrum-0.2.0-rc.1/docs). Keep the starter workspace separate.

## Connect an agent

With the gateway running, execute `node examples/read-source.mjs` from the kit. The example wraps a real HTTPS read with `LimitrumGuard` and `guardTool`. It reports refusals and connection failures to standard error and exits with a nonzero status. Run `node limitrum.mjs verify` to check the journal afterwards. Review the source before adapting it and keep the gateway key in the trusted application process.


The operator maps source names to public, read-only HTTPS resources and a trusted USD amount in `.limitrum/sources.json`. Extend or replace the initial entry and restart the connector after edits. Use exact URLs without secrets, private resources or credentials. Only HTTPS on port 443 is accepted. Redirects are refused.

```json
{
  "robots": { "url": "https://limitrum.com/robots.txt", "amount": 0 }
}
```

For an MCP client, add a stdio server with the actual absolute path on the machine running the gateway. Allow the `read_source` tool. Ask it to read the source named `robots`. It returns at most 16 KiB of untrusted content. Apply your own output handling before feeding external text back to a model.

```json
{
  "mcpServers": {
    "limitrum": {
      "command": "node",
      "args": ["/path/to/limitrum.mjs", "mcp"]
    }
  }
}
```

In a server-side Node application next to `tools.mjs`, use the exported `tool` schema to register `read_source` with your model. Pass one completed tool proposal to `await dispatch(call)`. The dispatcher accepts OpenAI, Gemini, Anthropic and compatible call formats. Only a configured source name is accepted as input. The credential, destination and cost stay in the trusted host. Model API calls and their provider charges are separate.

```js
import { dispatch, tool } from './tools.mjs';

export const functions = [{
  name: tool.name, description: tool.description, parameters: tool.inputSchema
}];

export async function handleToolCall(call) {
  return await dispatch(call);
}
```

For another trusted handler, call `await authorize({ action, target, amount })` from `./client.mjs` immediately before your operation. Derive all three fields from trusted application code. It throws on refusal, errors or gateway outages. Never execute in a catch or finally block. The CLI fetch command is for a trusted operator reading zero-cost resources. Keep command access away from agents.

## Operation and data

- The server listens on `127.0.0.1:8788`. For a different installation, set `LIMITRUM_PORT` and `LIMITRUM_HOME` consistently in the gateway, client and MCP client. Use a new private directory per agent, mode 0700 on Unix. The default directory is `.limitrum` beside the launcher. Use OS account isolation and restrictive ACLs on Windows.
- The directory contains `local.sqlite`, the policy, the source catalog, `gateway.key` and the key digest in `tenants.json`. HTTP clients use `POST /v1/verify-intent` with a bearer key and a JSON intent. The endpoint authorizes a request. Execution belongs to the host. The separate tenant SSE tools are preview-only. Use the kit's stdio connector for live reads.
- Keep the gateway and clients under trusted local control. Do not expose the port to the internet. Do not grant an agent shell, database, key or unrestricted network access. Limitrum governs only operations routed through it. It cannot measure unreported charges or sandbox other processes. Restrict outbound access independently.
- Stop the server with Ctrl+C before rotating via `node limitrum.mjs rotate`. Restart it to invalidate the old key. A killed process can leave `operator.lock`. Check the PID in that file and confirm the gateway and maintenance processes have stopped before removing the stale lock. Keep all writers on the same host and use the launcher to coordinate them.
- Logs and reports may contain application data. Keep metadata free of secrets, restrict filesystem access and set retention according to your requirements. Monitor disk space. The kit runs on a single host and does not include managed backups, high availability or an uptime commitment.

## Backup, update, rollback and uninstall

Stop the gateway and other writers. Run `node limitrum.mjs backup /private/backup-name` with a destination that does not yet exist. The backup includes a SQLite snapshot, policy, sources and a checksum manifest. Store it with the same access restrictions as the live workspace. Generated credentials and reports are excluded.

Set `LIMITRUM_HOME` to a new path whose parent exists. Run `node limitrum.mjs restore /private/backup-name`. Restore checks the file checksums and agent policy, keeps the policy, spend and audit history, and generates a new key. Configure clients with the restored workspace before restarting the connector. Run `node limitrum.mjs verify` after restore.

For an update, keep the current kit and back up the workspace first. Extract the new kit into another private directory, run `npm ci --ignore-scripts`, and restore the backup to a fresh workspace using the new kit. Verify the journal and test your sources before switching clients. Use the previous kit and workspace for rollback. Rollback does not carry over decisions recorded after the switch. Avoid concurrent operation of both copies for the same workload.

For uninstall, stop the gateway and remove its entry from your MCP client. Delete the extracted software folder after moving any backup or retained workspace outside it. The default workspace is inside that folder. If you chose a separate `LIMITRUM_HOME`, remove it only after you have decided which data to retain. Remove old reports and backup copies according to your retention policy.

## Services

Self-hosting the software is free under MIT. Optional services from Sustainnov are quoted and invoiced separately. A review of one policy costs USD 49 once. Guided installation costs USD 249 once. Enterprise scope is quoted individually. [Request a quote](https://limitrum.com/#pricing). Hosting and third-party usage remain your responsibility.
