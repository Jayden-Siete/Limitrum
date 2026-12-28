import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import { dirname, resolve } from "node:path";
import { agents, eq, openLocalStore, sql } from "@limitrum/db";
import { LimitrumGuard, type GuardToolGuard } from "@limitrum/sdk";
import { createServerGuard } from "./governance.js";

export type Tenant = {
  id: string;
  agentId: string;
  guard: GuardToolGuard;
  admit: () => Promise<boolean>;
};

// All replicas on this host consult the same fixed window, including after restart.
async function createTenantQueue(store: ReturnType<typeof openLocalStore>, limit: number) {
  await store.db.run(sql`PRAGMA busy_timeout = 2000`);
  await store.db.run(sql`CREATE TABLE IF NOT EXISTS limitrum_admission (
    id INTEGER PRIMARY KEY CHECK (id = 1), started INTEGER NOT NULL, used INTEGER NOT NULL
  )`);
  let pending = Promise.resolve();
  function schedule<T>(work: () => Promise<T>): Promise<T> {
    const result = pending.then(async () => {
      // libSQL may acquire a fresh connection after each write transaction.
      await store.db.run(sql`PRAGMA busy_timeout = 2000`);
      return work();
    });
    pending = result.then(() => {}, () => {});
    return result;
  }
  function admit() {
    return schedule(async () => {
      const now = Date.now();
      const result = await store.db.run(sql`
        INSERT INTO limitrum_admission (id, started, used) VALUES (1, ${now}, 1)
        ON CONFLICT(id) DO UPDATE SET
          used = CASE WHEN excluded.started - started >= 60000 THEN 1 ELSE used + 1 END,
          started = CASE WHEN excluded.started - started >= 60000 THEN excluded.started ELSE started END
        WHERE excluded.started - started >= 60000 OR used < ${limit}
      `);
      return result.rowsAffected === 1;
    });
  }
  return { schedule, admit };
}

function token(headers: IncomingHttpHeaders) {
  const direct = headers["x-limitrum-api-key"];
  if (direct !== undefined && headers.authorization !== undefined) return;
  if (typeof direct === "string") return direct;
  return /^Bearer ([^\s,]+)$/i.exec(headers.authorization ?? "")?.[1];
}

/** The manifest and database directory are controlled by the operator, never by a caller. */
export async function loadTenants(file: string) {
  if (!file.trim()) throw Error("Missing tenant manifest path");
  const entries: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(entries) || !entries.length || entries.length > 256) throw Error("Invalid tenant count");
  const tenants = new Map<string, Tenant>();
  const files = new Set<string>();
  const stores: ReturnType<typeof openLocalStore>[] = [];
  const close = () => stores.splice(0).forEach(store => store.close());
  try {
    for (const entry of entries) {
      const { id, agentId, keySha256, requestsPerMinute = 120 } = entry ?? {};
      if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(id) ||
          typeof agentId !== "string" || !agentId.trim() ||
          typeof keySha256 !== "string" || !/^[0-9a-f]{64}$/.test(keySha256) || tenants.has(keySha256) ||
          !Number.isSafeInteger(requestsPerMinute) || requestsPerMinute < 1 ||
          Object.keys(entry).some(k => !["id", "agentId", "keySha256", "requestsPerMinute"].includes(k))) {
        throw Error("Invalid or duplicate tenant configuration");
      }
      const path = resolve(dirname(file), id + ".sqlite");
      const stat = lstatSync(path, { bigint: true });
      const identity = `${stat.dev}:${stat.ino}`;
      if (!stat.isFile() || stat.nlink !== 1n || files.has(identity)) throw Error("Tenant store must be a unique file");
      files.add(identity);
      const store = openLocalStore(path);
      stores.push(store);
      const [agent] = await store.db.select({ id: agents.id }).from(agents).where(eq(agents.id, agentId)).limit(1);
      if (!agent) throw Error("Tenant agent must be provisioned before startup");
      // Keep the policy read, budget check and audit insert in one write transaction.
      const { schedule, admit } = await createTenantQueue(store, requestsPerMinute);
      const base: GuardToolGuard = {
        verify: input => schedule(() => store.db.transaction(tx =>
          new LimitrumGuard({ database: tx }).verify(input))),
      };
      const scoped = createServerGuard(process.env.LIMITRUM_MICROSOFT_ACTIONS, agentId, base);
      const guard: GuardToolGuard = {
        async verify(input) {
          if (input.agentId !== agentId) throw Error("Agent is outside the tenant scope");
          return scoped.verify(input);
        },
      };
      tenants.set(keySha256, { id, agentId, guard, admit });
    }
  } catch (error) {
    close();
    throw error;
  }
  return {
    close,
    authenticate(headers: IncomingHttpHeaders) {
      const key = token(headers);
      if (!key || key.length < 32 || key.length > 512 || /[\s,]/.test(key)) return;
      return tenants.get(createHash("sha256").update(key).digest("hex"));
    },
  };
}
