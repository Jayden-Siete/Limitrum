// Two separate Node workers, one host, shared local SQLite and real loopback HTTP.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { provisionDemo } from "./tenant-init.mjs";

async function worker() {
  const { runSseTransport } = await import("../apps/mcp-server/dist/transports/sse.js");
  const server = await runSseTransport(0);
  process.send(server.address().port);
  process.once("disconnect", () => {
    server.close();
    server.closeAllConnections();
  });
}

async function verifyCluster() {
  const dir = mkdtempSync(join(tmpdir(), "limitrum-cluster-"));
  const stores = join(dir, "clients");
  const workers = new Set();
  try {
    const ids = ["alpha", "beta", "quota"];
    const file = provisionDemo(stores, ids);
    const entries = JSON.parse(readFileSync(file, "utf8"));
    entries[2].requestsPerMinute = 4;
    writeFileSync(file, JSON.stringify(entries));
    const keys = ids.map(id => readFileSync(join(stores, id + ".key"), "utf8"));
    async function launch(name) {
      const child = fork(new URL(import.meta.url), ["worker"], {
        env: {
          PATH: process.env.PATH, HOME: dir, DATABASE_URL: join(dir, name + ".sqlite"),
          LIMITRUM_GATEWAY_HOST: "127.0.0.1", LIMITRUM_TENANTS_FILE: file,
          LIMITRUM_MICROSOFT_ACTIONS: "tool:quote",
        },
      });
      workers.add(child);
      const [port] = await once(child, "message", { signal: AbortSignal.timeout(15000) });
      return { child, url: "http://127.0.0.1:" + port };
    }
    async function stop({ child }) {
      if (child.exitCode === null && child.signalCode === null) {
        const done = once(child, "exit");
        child.kill("SIGKILL");
        await done;
      }
      workers.delete(child);
    }
    const a = await launch("a");
    const b = await launch("b");
    const nodes = [a, b];
    async function send(node, tenant, amount, serial) {
      const started = performance.now();
      const response = await fetch(node.url + "/v1/verify-intent", {
        method: "POST", signal: AbortSignal.timeout(15000),
        headers: { Authorization: "Bearer " + keys[tenant], "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "agent_local", action: "tool:quote",
          target: "api.stripe.com/v1/prices/" + serial, amount }),
      });
      const body = await response.text();
      return { durationMs: performance.now() - started, status: response.status, verdict: response.ok ? JSON.parse(body) : undefined };
    }
    const race = (tenant, amount, count) => Promise.all(Array.from({ length: count },
      (_, n) => send(nodes[n % 2], tenant, amount, n)));
    const [alpha, beta, quota] = await Promise.all([race(0, 10, 12), race(1, 25, 6), race(2, 1, 10)]);
    for (const [results, allowed] of [[alpha, 5], [beta, 2]]) {
      assert.ok(results.every(r => r.status === 200), JSON.stringify(results.map(r => r.status)));
      assert.equal(results.filter(r => r.verdict.allowed).length, allowed);
      assert.ok(results.every(r => r.verdict.allowed || r.verdict.guardTriggered === "budget-daily"));
    }
    assert.equal(quota.filter(r => r.status === 200 && r.verdict.allowed).length, 4);
    assert.equal(quota.filter(r => r.status === 429).length, 6);
    await stop(a);
    assert.equal((await send(b, 0, 1, 100)).verdict.guardTriggered, "budget-daily");
    const restarted = await launch("replacement");
    assert.equal((await send(restarted, 1, 1, 101)).verdict.guardTriggered, "budget-daily");
    assert.equal((await send(restarted, 2, 1, 102)).status, 429);
    await stop(b);
    await stop(restarted);
    process.env.DATABASE_URL = join(dir, "check.sqlite");
    delete process.env.DATABASE_AUTH_TOKEN;
    const { openLocalStore, intentLogs, sql } = await import("../packages/db/dist/index.js");
    for (const [i, id] of ids.entries()) {
      const store = openLocalStore(join(stores, id + ".sqlite"));
      try {
        const rows = await store.db.select().from(intentLogs).orderBy(sql`rowid`);
        assert.equal(rows.length, [13, 7, 4][i]);
        assert.equal(rows.reduce((sum, row) => sum + (row.decision === "allowed" ? row.amount : 0), 0), [50, 50, 4][i]);
        for (const [n, row] of rows.entries()) {
          assert.ok(row.eventHash && row.chainHash);
          assert.equal(row.previousEventHash, rows[n - 1]?.eventHash ?? null);
        }
      } finally {
        store.close();
      }
    }
    const durations = [...alpha, ...beta, ...quota].map(result => result.durationMs).sort((a, b) => a - b);
    const nearestRank = percentile => Number(durations[Math.ceil(percentile * durations.length) - 1].toFixed(2));
    console.log(JSON.stringify({
      measurement: "loopback HTTP response body, first concurrent burst, including refusals and quota responses",
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      requests: durations.length,
      p50Ms: nearestRank(0.50),
      p95Ms: nearestRank(0.95),
      maxMs: nearestRank(1),
    }));
    console.log("2 processes, 3 tenants, 28 concurrent requests, 3 failover checks, 24 linked audit entries verified.");
  } finally {
    await Promise.all([...workers].map(child => stop({ child })));
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[2] === "worker") await worker();
else await verifyCluster();
