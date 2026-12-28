import { spawnSync } from "node:child_process";

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

// Isolate validation from any existing development or hosted database.
const dir = mkdtempSync(join(tmpdir(), "limitrum-check-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
process.env.DATABASE_URL = join(dir, "check.sqlite");
delete process.env.DATABASE_AUTH_TOKEN;
delete process.env.LIMITRUM_API_URL;
delete process.env.LIMITRUM_TENANTS_FILE;
delete process.env.LIMITRUM_MICROSOFT_ACTIONS;
delete process.env.LIMITRUM_GATEWAY_API_KEY;
delete process.env.LIMITRUM_GATEWAY_HOST;
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

function run(args, options = {}) {
  const result = spawnSync(pnpm, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32",
  });

  if (options.allowFailure !== true && result.status !== 0) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.error) throw result.error;
    throw new Error(`Command failed: pnpm ${args.join(" ")}`);
  }

  return result;
}

function extractJson(output) {
  const start = output.indexOf("{");
  const end = output.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`Could not find JSON object in output:\n${output}`);
  }
  return JSON.parse(output.slice(start, end + 1));
}

async function runGatewaySmoke() {
  run(["--filter", "@limitrum/mcp-server", "build"]);
  const { runSseTransport } = await import("../apps/mcp-server/dist/transports/sse.js");
  const server = await runSseTransport(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await fetch(`${baseUrl}/health`);
    if (!health.ok) throw new Error("Gateway is unhealthy");
    await health.json();
    const allowed = await fetch(`${baseUrl}/v1/verify-intent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: {
          agentId: "agent_local",
          action: "stripe.createCharge",
          target: "api.stripe.com/v1/charges",
          amount: 1,
        },
      }),
    }).then((response) => response.json());

    if (allowed.decision !== "allowed") {
      throw new Error(`Expected HTTP gateway allow verdict, got ${allowed.decision}: ${allowed.reason}`);
    }

    const blocked = await fetch(`${baseUrl}/v1/verify-intent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: {
          agentId: "agent_local",
          action: "fetch",
          target: "api.unknown-exfil.io",
          amount: 1,
        },
      }),
    }).then((response) => response.json());

    if (blocked.decision !== "blocked" || blocked.guardTriggered !== "domain-allowlist") {
      throw new Error(
        `Expected HTTP gateway domain-allowlist block, got ${blocked.decision}/${blocked.guardTriggered}: ${blocked.reason}`,
      );
    }
  } finally {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

console.log("Limitrum runtime boundary validation");
console.log("1/10 building local workspace packages");
run(["--filter", "@limitrum/db", "build"]);
run(["--filter", "@limitrum/sdk", "build"]);

console.log("2/10 preparing local policy database");
run(["db:migrate"]);
run(["db:seed"]);

console.log("3/10 verifying allowed intent");
const allowed = run([
  "--filter",
  "@limitrum/cli",
  "exec", "tsx", "src/index.ts",
  "verify",
  "--agent-id",
  "agent_local",
  "--action",
  "openai.chat.completions.create",
  "--target",
  "api.openai.com/v1/chat/completions",
  "--amount",
  "1",
  "--json",
]);
const allowedVerdict = extractJson(allowed.stdout);
if (allowedVerdict.decision !== "allowed") {
  throw new Error(`Expected allowed verdict, got ${allowedVerdict.decision}: ${allowedVerdict.reason}`);
}

console.log("4/10 verifying blocked exfiltration intent");
const blocked = run(
  [
    "--filter",
    "@limitrum/cli",
    "exec", "tsx", "src/index.ts",
    "verify",
    "--agent-id",
    "agent_local",
    "--action",
    "fetch",
    "--target",
    "api.unknown-exfil.io",
    "--amount",
    "1",
    "--json",
  ],
  { allowFailure: true },
);
const blockedVerdict = extractJson(blocked.stdout);
if (blockedVerdict.decision !== "blocked" || blockedVerdict.guardTriggered !== "domain-allowlist") {
  throw new Error(
    `Expected domain-allowlist block, got ${blockedVerdict.decision}/${blockedVerdict.guardTriggered}: ${blockedVerdict.reason}`,
  );
}

console.log("5/10 running zero-cost agent examples");
run(["--filter", "@limitrum/example-unsafe-agent-simulation", "exec", "tsx", "src/index.ts"]);
run(["--filter", "@limitrum/example-mcp-agent", "exec", "tsx", "src/index.ts"]);

console.log("6/10 running protected tool-call example");
run(["--filter", "@limitrum/example-protected-tool-call", "exec", "tsx", "src/index.ts"]);

console.log("7/10 running Mistral tool-call example");
run(["--filter", "@limitrum/example-mistral-tool-call", "exec", "tsx", "src/index.ts"]);

console.log("8/10 running agent tool firewall example");
run(["--filter", "@limitrum/example-agent-tool-firewall", "exec", "tsx", "src/index.ts"]);

console.log("9/10 running provider matrix example");
run(["--filter", "@limitrum/example-provider-matrix", "exec", "tsx", "src/index.ts"]);

console.log("10/10 running HTTP gateway verification");
await runGatewaySmoke();

console.log("Runtime validation passed: SDK, CLI, DB, policy kernel, adapters, MCP path, HTTP gateway, and protected tool calls are usable.");
