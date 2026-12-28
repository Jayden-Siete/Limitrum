import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { provisionDemo } from "./tenant-init.mjs";

const dir = mkdtempSync(join(tmpdir(), "limitrum-tenants-"));
const stores = join(dir, "stores");
let server;
async function stop() {
  if (!server) return;
  const closed = once(server, "close");
  server.close();
  server.closeAllConnections();
  await closed;
  server = undefined;
}

try {
  const file = provisionDemo(stores, ["alpha", "beta"]);
  const [a, b] = ["alpha", "beta"].map(id => readFileSync(join(stores, id + ".key"), "utf8"));
  const entries = JSON.parse(readFileSync(file, "utf8"));
  Object.assign(process.env, {
    DATABASE_URL: join(dir, "unused.sqlite"), LIMITRUM_TENANTS_FILE: file,
    LIMITRUM_GATEWAY_HOST: "127.0.0.1", LIMITRUM_MICROSOFT_ACTIONS: "tool:quote",
  });
  delete process.env.DATABASE_AUTH_TOKEN;
  delete process.env.LIMITRUM_API_URL;
  delete process.env.LIMITRUM_GATEWAY_API_KEY;
  const { runSseTransport } = await import("../apps/mcp-server/dist/transports/sse.js");
  const { openLocalStore, intentLogs, sql } = await import("../packages/db/dist/index.js");
  const setManifest = data => writeFileSync(file, JSON.stringify(data));
  setManifest([entries[0], { ...entries[1], keySha256: entries[0].keySha256 }]);
  await assert.rejects(runSseTransport(0), /duplicate/);
  setManifest([entries[0], { ...entries[1], id: "alpha" }]);
  await assert.rejects(runSseTransport(0), /unique/);
  setManifest(entries);
  process.env.LIMITRUM_GATEWAY_API_KEY = "shared";
  await assert.rejects(runSseTransport(0), /shared/);
  delete process.env.LIMITRUM_GATEWAY_API_KEY;
  server = await runSseTransport(0);
  const send = (key, path, data, headers = {}) => fetch("http://127.0.0.1:" + server.address().port + path, {
    method: data ? "POST" : "GET", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", ...(key && { Authorization: "Bearer " + key }), ...headers },
    body: JSON.stringify(data),
  });
  const intent = { agentId: "agent_local", action: "tool:quote", target: "api.stripe.com/v1/prices", amount: 30 };
  const verify = (key, extra, headers) => send(key, "/v1/verify-intent", { ...intent, ...extra }, headers);
  const verdict = async (key, extra) => {
    const res = await verify(key, extra);
    assert.equal(res.status, 200);
    return res.json();
  };
  assert.equal((await verify()).status, 401);
  assert.equal((await verify("x".repeat(64))).status, 401);
  assert.equal((await verify(a, {}, { "x-limitrum-api-key": b })).status, 401);
  assert.equal((await verify(a, { agentId: "other" })).status, 400);
  assert.equal((await verdict(a, { action: "tool:publish" })).allowed, false);
  const [first, second, third] = await Promise.all([verdict(a), verdict(a), verdict(b)]);
  assert.deepEqual([first.allowed, second.allowed].sort(), [false, true]);
  assert.equal(third.allowed, true);
  const stream = await send(a, "/sse");
  assert.equal(stream.status, 200);
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  async function event() {
    while (!buffer.includes("\n\n")) {
      const { value, done } = await reader.read();
      assert.equal(done, false);
      buffer += value;
    }
    const end = buffer.indexOf("\n\n");
    const data = buffer.slice(0, end).match(/^data: (.*)$/m)[1];
    buffer = buffer.slice(end + 2);
    return data;
  }
  const path = await event();
  assert.match(path, /^\/messages\?sessionId=/);
  const rpc = (key, id, method, params) => send(key, path, { jsonrpc: "2.0", id, method, params });
  const init = { protocolVersion: "2024-11-05", clientInfo: { name: "validation", version: "1" }, capabilities: {} };
  assert.equal((await rpc(b, 1, "initialize", init)).status, 404);
  assert.equal((await rpc(a, 1, "initialize", init)).status, 202);
  assert.ok(JSON.parse(await event()).result);
  await rpc(a, undefined, "notifications/initialized", {});
  const call = async (id, name, args) => {
    assert.equal((await rpc(a, id, "tools/call", { name, arguments: args })).status, 202);
    const reply = JSON.parse(await event());
    assert.equal(reply.id, id);
    return reply.result;
  };
  assert.equal((await call(2, "limitrum_guard", intent)).structuredContent.guardTriggered, "budget-daily");
  assert.equal((await call(3, "limitrum_guard", { ...intent, agentId: "other" })).isError, true);
  assert.equal((await call(4, "limitrum_http_fetch", { url: "https://example.org", dryRun: false })).isError, true);
  await reader.cancel();
  await stop();
  setManifest([{ ...entries[0], requestsPerMinute: 1 }, entries[1]]);
  server = await runSseTransport(0);
  assert.equal((await verdict(b)).guardTriggered, "budget-daily");
  assert.equal((await verify(a)).status, 429);
  assert.equal((await verdict(b, { amount: 5 })).allowed, true);
  await stop();
  for (const [id, amounts] of [["alpha", [30]], ["beta", [5, 30]]]) {
    const store = openLocalStore(join(stores, id + ".sqlite"));
    try {
      const rows = await store.db.select().from(intentLogs).orderBy(sql`rowid`);
      for (const [index, row] of rows.entries()) {
        assert.equal(row.previousEventHash, rows[index - 1]?.eventHash ?? null);
        assert.ok(row.chainHash);
      }
      assert.deepEqual(rows.filter(r => r.decision === "allowed").map(r => r.amount).sort((x, y) => x - y), amounts);
    } finally {
      store.close();
    }
  }
  console.log("Two stores verified: concurrent budgets, audit separation, auth, SSE ownership, MCP tools, restart, quotas.");
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
