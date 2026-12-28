import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, lstatSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { identity, port, protectedGet, state } from './client.mjs';
import { copyWorkspace, lockWorkspace, stageWorkspace, writeBackupManifest } from './workspace.mjs';
import { defaults, importPolicy, policyFor } from './policy.ts';

process.umask(0o077);
const [command, arg] = process.argv.slice(2);
const root = import.meta.dirname;
const manifest = resolve(state, 'tenants.json');
const database = resolve(state, 'local.sqlite');
const policyFile = resolve(state, 'limitrum.policy.json');
const help = `Limitrum · self-hosted gateway
  node limitrum.mjs setup [limitrum.policy.json]    Initialize or update one agent
  node limitrum.mjs start                           Serve on 127.0.0.1
  node limitrum.mjs fetch https://limitrum.com/    Authorize and perform an HTTPS GET
  node limitrum.mjs mcp                             Connect an MCP client via stdio
  node limitrum.mjs report [json]                   Save a private HTML dashboard or Labs JSON
  node limitrum.mjs verify                          Check the local audit chain
  node limitrum.mjs rotate                          Replace the key with gateway stopped
  node limitrum.mjs backup <new-directory>          Save SQLite, policy and sources
  node limitrum.mjs restore <backup-directory>      Restore to a new LIMITRUM_HOME`;

function save(path, data) {
  const tmp = path + '.' + randomBytes(10).toString('hex');
  writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 });
  renameSync(tmp, path);
}
const json = obj => JSON.stringify(obj, null, 2) + '\n';
const read = path => readFileSync(path, 'utf8');

function cli(...args) {
  const bin = resolve(root, 'node_modules/@limitrum/cli/dist/index.js');
  const child = spawnSync(process.execPath, [bin, ...args], { cwd: state, stdio: 'inherit' });
  if (child.status !== 0) throw Error('CLI operation failed.');
}

function bind(agentId, rotate = false, folder = state) {
  const keyFile = resolve(folder, 'gateway.key');
  const manifest = resolve(folder, 'tenants.json');
  if (rotate || !existsSync(keyFile)) save(keyFile, randomBytes(32).toString('base64url') + '\n');
  const keySha256 = createHash('sha256').update(read(keyFile).trim()).digest('hex');
  save(manifest, json([{ id: 'local', agentId, keySha256 }]));
}

function validatePolicy(policy) {
  try {
    importPolicy(policy);
  } catch {
    throw Error('Unsupported policy. Use a Labs export or the full CLI for advanced policies.');
  }
  return policy;
}

async function restore() {
  if (!arg) throw Error('Provide a backup directory.');
  const backup = resolve(arg);
  await stageWorkspace(state, async pending => {
    await copyWorkspace(backup, pending, { snapshot: false });
    const policy = validatePolicy(JSON.parse(read(resolve(pending, 'limitrum.policy.json'))));
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(resolve(pending, 'local.sqlite'), { readOnly: true });
    try {
      if (!db.prepare('SELECT 1 FROM policies WHERE agent_id = ?').get(policy.defaultAgentId)) {
        throw Error('The backup does not contain a policy for this agent.');
      }
    } finally { db.close(); }
    bind(policy.defaultAgentId, true, pending);
  });
  console.log(`Restored ${state} with a new gateway key.`);
}

function setup() {
  const candidate = resolve(state, 'candidate.json');
  const current = existsSync(manifest);
  const policy = arg ? JSON.parse(read(resolve(arg))) : current ? JSON.parse(read(policyFile)) : policyFor(defaults);
  validatePolicy(policy);
  if (current && identity() !== policy.defaultAgentId) throw Error('Use a different LIMITRUM_HOME for another agent.');
  if (current && !existsSync(database)) throw Error('Missing database. Restore your backup first.');
  save(candidate, json(policy));
  cli('policy', 'lint', candidate);
  cli('policy', 'sync', candidate);
  renameSync(candidate, policyFile);
  bind(policy.defaultAgentId);
  const sources = resolve(state, 'sources.json');
  if (!existsSync(sources)) save(sources, json({ robots: { url: 'https://limitrum.com/robots.txt', amount: 0 } }));
  console.log(`Private workspace: ${state}\nNext: node limitrum.mjs start`);
}

async function report() {
  if (arg && arg !== 'json') throw Error('Choose report or report json.');

  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout=3000; BEGIN');
    const agent = identity();
    const now = new Date();
    const since = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const counts = db.prepare(`SELECT count(*) AS total, count(*) FILTER (WHERE decision='blocked') AS blocked,
      coalesce(sum(amount) FILTER (WHERE decision='allowed'),0) AS approved
      FROM intent_logs WHERE agent_id=? AND created_at>=?`).get(agent, since);
    const events = db.prepare(`SELECT created_at AS time, substr(action,1,150) AS action,
      substr(target,1,255) AS target, decision, amount, substr(reason,1,300) AS reason
      FROM intent_logs WHERE agent_id=? ORDER BY rowid DESC LIMIT 100`).all(agent);
    const data = { format: 'limitrum.decisions.v1', agent, now, ...counts, events };
    if (arg === 'json') {
      const file = resolve(state, 'report.json');
      save(file, json(data));
      return console.log(`Open ${file} in the Decisions view of Labs.`);
    }
    // Inert data in the offline document. Never inject a log value as HTML.
    const html = read(resolve(root, 'limitrum-lab.html'));
    const slot = '<script id="report" type="application/json"></script>';
    if (!html.includes(slot)) throw Error('Offline report template is missing');
    save(resolve(state, 'report.html'), html.replace(slot, () =>
      slot.slice(0, -9) + json(data).replaceAll('<', '\\u003c') + '</script>'));
    console.log(`Open ${resolve(state, 'report.html')} in your browser.`);
  } finally { db.close(); }
}

async function main() {
  if (!command || command === 'help') return console.log(help);
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Install Node.js 24 LTS.');
  if (!existsSync(resolve(root, 'node_modules/@limitrum/cli/dist/index.js'))) throw Error('Run npm ci --ignore-scripts first.');
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('LIMITRUM_') || name.startsWith('DATABASE_')) delete process.env[name];
  }
  process.env.DATABASE_URL = database;
  process.env.LIMITRUM_HOME = state;
  if (command === 'restore') return restore();
  if (command === 'setup') mkdirSync(state, { recursive: true, mode: 0o700 });
  if (!existsSync(state)) throw Error('Run node limitrum.mjs setup first.');
  if (!lstatSync(state).isDirectory()) throw Error('Choose a private workspace directory.');
  if (process.platform !== 'win32' && (lstatSync(state).mode & 0o077)) {
    throw Error('Choose a private LIMITRUM_HOME directory with mode 0700.');
  }
  if (['setup', 'start', 'rotate', 'backup'].includes(command)) lockWorkspace(state);
  if (command === 'setup') return setup();
  if (!existsSync(manifest) || !existsSync(database)) throw Error('Missing workspace. Check your path or run setup.');
  switch (command) {
    case 'start':
      Object.assign(process.env, {
        MCP_TRANSPORT: 'sse', PORT: String(port), LIMITRUM_GATEWAY_HOST: '127.0.0.1',
        LIMITRUM_TENANTS_FILE: manifest,
      });
      return import('@limitrum/mcp-server');
    case 'fetch': {
      if (!arg) throw Error('Provide an approved HTTPS URL. Example: https://limitrum.com/robots.txt');
      const response = await protectedGet(arg);
      console.error(`Allowed · GET · HTTP ${response.status}`);
      if (!response.ok) throw Error('Upstream HTTP request failed.');
      const { pipeline } = await import('node:stream/promises');
      return pipeline(response.body, process.stdout);
    }
    case 'mcp': return (await import('./tools.mjs')).startMcp();
    case 'report': return report();
    case 'verify': return cli('logs', 'verify', identity(), '-n', '-1');
    case 'backup': {
      if (!arg) throw Error('Provide a new backup directory outside the workspace.');
      const destination = resolve(arg);
      const fromWorkspace = relative(state, destination);
      const outsideWorkspace = isAbsolute(fromWorkspace) || fromWorkspace.split(sep)[0] === '..';
      if (!outsideWorkspace) {
        throw Error('Choose a backup directory outside the workspace.');
      }
      await stageWorkspace(destination, async pending => {
        await copyWorkspace(state, pending);
        await writeBackupManifest(pending);
      });
      return console.log(`Private backup saved to ${destination}.`);
    }
    case 'rotate':
      bind(identity(), true);
      return console.log('Key replaced. Restart the gateway to revoke the old key.');
    default: throw Error(help);
  }
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
