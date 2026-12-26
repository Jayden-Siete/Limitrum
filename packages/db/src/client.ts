import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema.js";

const userDbDir = path.join(os.homedir(), ".limitrum");
const userDbPath = path.join(userDbDir, "limitrum.sqlite");
const dbSource = process.env.DATABASE_URL ?? process.env.LIMITRUM_DB_PATH ?? userDbPath;
const isRemoteLibsql = dbSource.startsWith("libsql://") || dbSource.startsWith("https://") || dbSource.startsWith("http://");

if (!isRemoteLibsql && !dbSource.startsWith("file:")) {
  fs.mkdirSync(path.dirname(path.resolve(dbSource)), { recursive: true });
}

// Local file path mode uses file:// URL (embedded/local libsql mode).
const sqliteUrl = isRemoteLibsql
  ? dbSource
  : dbSource.startsWith("file:")
    ? dbSource
    : pathToFileURL(path.resolve(dbSource)).toString();

export const sqlite = createClient({
  url: sqliteUrl,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db = drizzle(sqlite, { schema });

/** An explicit local store never inherits a remote URL or auth token. */
export function openLocalStore(file: string) {
  const client = createClient({ url: pathToFileURL(path.resolve(file)).href });
  return { db: drizzle(client, { schema }), close: () => client.close() };
}
