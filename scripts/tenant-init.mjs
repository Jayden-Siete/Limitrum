import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

export function provisionDemo(directory, ids) {
  if (!directory || !ids.length || ids.length > 256 || new Set(ids).size !== ids.length ||
      ids.some(id => !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(id))) {
    throw Error("Usage: pnpm tenants:init NEW_DIRECTORY alpha beta");
  }
  const root = resolve(directory);
  mkdirSync(root, { mode: 0o700 });
  const write = (name, data) => writeFileSync(join(root, name), data, { mode: 0o600, flag: "wx" });
  const manifest = ids.map(id => {
    const key = randomBytes(32).toString("hex");
    write(id + ".key", key);
    const db = join(root, id + ".sqlite");
    write(id + ".sqlite", "");
    execFileSync(process.execPath, ["packages/db/dist/seed.js"], {
      env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: db },
    });
    return { id, agentId: "agent_local", keySha256: createHash("sha256").update(key).digest("hex") };
  });
  write("tenants.json", JSON.stringify(manifest, null, 2));
  return join(root, "tenants.json");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("LIMITRUM_TENANTS_FILE=" + provisionDemo(process.argv[2], process.argv.slice(3)));
}
