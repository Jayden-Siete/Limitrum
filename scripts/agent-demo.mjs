// A credential-free default, with explicit opt-in for one live model request.
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { provisionDemo } from "./tenant-init.mjs";
import { execFileSync } from "node:child_process";
import { AgentMeshClient, ContextPoisoningDetector } from "@microsoft/agent-governance-sdk";

import { providerConfig } from "./providers.mjs";
import { requestModelTool } from "../packages/sdk/dist/providers.js";

const [provider = "offline", count = "2", mode = "embedded"] = process.argv.slice(2);
if (!["embedded", "gateway"].includes(mode)) throw Error("Select embedded or gateway");
const units = Number(count);
if (!Number.isSafeInteger(units) || units < 1 || units > 10000) throw Error("Choose 1 to 10000 units.");

async function getProposal() {
  if (provider === "qwen") return (await import("./local-inference.mjs")).inferQuote(units);
  if (provider === "offline") return { name: "quote", args: { units } };
  return requestModelTool({
    ...providerConfig(provider),
    prompt: `Call quote once for exactly ${units} units.`,
    tool: {
      name: "quote", description: "Calculate a price in USD without making a payment.",
      parameters: { type: "object", properties: { units: { type: "integer" } },
        required: ["units"], additionalProperties: false },
    },
  });
}

let server;
const dir = mkdtempSync(join(tmpdir(), "limitrum-agent-"));
try {
  process.env.DATABASE_URL = join(dir, "demo.sqlite");
  delete process.env.LIMITRUM_API_URL;
  delete process.env.LIMITRUM_TENANTS_FILE;
  delete process.env.DATABASE_AUTH_TOKEN;

  const { LimitrumGuard, withMicrosoftGovernance, defineModelTool, createModelDispatcher } =
    await import("../packages/sdk/dist/index.js");
  const agentId = "agent_local";
  let guard;
  let client;
  if (mode === "gateway") {
    const stores = join(dir, "tenants");
    process.env.LIMITRUM_TENANTS_FILE = provisionDemo(stores, ["demo", "control"]);
    delete process.env.LIMITRUM_GATEWAY_API_KEY;
    process.env.LIMITRUM_GATEWAY_HOST = "127.0.0.1";
    process.env.LIMITRUM_MICROSOFT_ACTIONS = "tool:quote";
    const { runSseTransport } = await import("../apps/mcp-server/dist/transports/sse.js");
    server = await runSseTransport(0);
    guard = new LimitrumGuard({
      baseUrl: "http://127.0.0.1:" + server.address().port,
      apiKey: readFileSync(join(stores, "demo.key"), "utf8"),
    });
  } else {
    execFileSync(process.execPath, ["packages/db/dist/seed.js"], {
      env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: process.env.DATABASE_URL },
    });
    client = AgentMeshClient.create(agentId, {
      capabilities: ["tool:quote"], policyRules: [{ action: "tool:quote", effect: "allow" }],
    });
    guard = withMicrosoftGovernance(new LimitrumGuard(), {
      agentId, client, contextDetector: new ContextPoisoningDetector(),
    });
  }
  const proposal = await getProposal();
  const dispatch = createModelDispatcher(guard, agentId, [defineModelTool({
    name: "quote",
    parse(input) {
      if (input.units !== units || Object.keys(input).length !== 1) throw Error("Unexpected quote arguments.");
      return { units };
    },
    target: () => "api.stripe.com/v1/prices",
    amount: input => input.units,
    execute: input => ({ quoteUsd: input.units, charged: false }),
  })]);
  const result = await dispatch(proposal);
  if ((client && !client.audit.verify()) || !result.verdict.auditChainHash || (units <= 50
      ? !result.executed || result.output.quoteUsd !== units || result.output.charged !== false
      : result.executed || result.verdict.allowed)) throw Error("Unexpected governance result");
  console.log(JSON.stringify({ provider, mode, units, proposal, ...result }, null, 2));
} finally {
  if (server) {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
  rmSync(dir, { recursive: true, force: true });
}
