import { createHash } from 'node:crypto';
import { DatabaseSync, backup } from 'node:sqlite';
import {
  closeSync, copyFileSync, createReadStream, existsSync, lstatSync, mkdtempSync, openSync, readFileSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export function lockWorkspace(path) {
  const lock = join(path, 'operator.lock');
  let fd;
  try {
    fd = openSync(lock, 'wx', 0o600);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw Error(`Workspace is in use. Stop the gateway or maintenance command first. Lock: ${lock}`);
  }
  try {
    try {
      writeFileSync(fd, `${process.pid}\n`);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    rmSync(lock, { force: true });
    throw error;
  }
  const unlock = () => rmSync(lock, { force: true });
  process.once('exit', unlock);
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    process.once(signal, () => process.exit(code));
  }
}

// Build in a private staging directory on the destination filesystem.
export async function stageWorkspace(destination, populate) {
  if (existsSync(destination)) throw Error(`Destination already exists: ${destination}`);
  const pending = mkdtempSync(join(dirname(destination), '.limitrum-transfer-'));
  try {
    await populate(pending);
    if (existsSync(destination)) throw Error(`Destination already exists: ${destination}`);
    renameSync(pending, destination);
  } finally {
    rmSync(pending, { recursive: true, force: true });
  }
}

const files = ['local.sqlite', 'limitrum.policy.json', 'sources.json'];

export async function copyWorkspace(source, destination, { snapshot = true } = {}) {
  for (const name of files) {
    const path = resolve(source, name);
    if (!lstatSync(path).isFile()) throw Error(`Expected a regular file: ${name}`);
  }
  if (!snapshot) {
    copyFileSync(join(source, 'backup.json'), join(destination, 'backup.json'));
    for (const name of files) copyFileSync(join(source, name), join(destination, name));
    await validateBackup(destination);
    rmSync(join(destination, 'backup.json'));
    return;
  }
  const db = new DatabaseSync(join(source, 'local.sqlite'), { readOnly: true });
  try {
    const checks = db.prepare('PRAGMA quick_check').all();
    if (checks.length !== 1 || checks[0].quick_check !== 'ok') throw Error('SQLite integrity check failed.');
    await backup(db, join(destination, 'local.sqlite'));
  } finally {
    db.close();
  }
  for (const name of files.slice(1)) copyFileSync(join(source, name), join(destination, name));
}

async function fingerprints(folder) {
  const entries = [];
  for (const name of files) {
    const file = join(folder, name);
    if (!lstatSync(file).isFile()) throw Error(`Expected a regular file: ${name}`);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    entries.push([name, hash.digest('hex')]);
  }
  return Object.fromEntries(entries);
}

export async function writeBackupManifest(folder) {
  const manifest = { format: 1, sha256: await fingerprints(folder) };
  writeFileSync(join(folder, 'backup.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
}

export async function validateBackup(folder) {
  const manifest = JSON.parse(readFileSync(join(folder, 'backup.json'), 'utf8'));
  if (manifest?.format !== 1) throw Error('Unsupported backup format.');
  const actual = await fingerprints(folder);
  for (const name of files) {
    if (manifest.sha256?.[name] !== actual[name]) throw Error(`Backup checksum mismatch: ${name}`);
  }
}
