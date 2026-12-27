import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const folder = resolve(import.meta.dirname, '../apps/web/out/downloads');
const zip = resolve(folder, 'limitrum-self-hosted.zip');
const release = JSON.parse(readFileSync(resolve(folder, 'release.json')));
assert.equal(createHash('sha256').update(readFileSync(zip)).digest('hex'), release.sha256);
assert.equal(statSync(zip).size, release.bytes);
const dir = mkdtempSync(resolve(tmpdir(), 'limitrum-consumer-'));
const file = name => resolve(dir, name);
const read = name => readFileSync(file(name), 'utf8');
const tcp = createServer().listen(0, '127.0.0.1');
await once(tcp, 'listening');
const port = tcp.address().port;
await new Promise(done => tcp.close(done));
const base = 'http://127.0.0.1:' + port;
const env = { ...process.env };
for (const name in env) if (/TOKEN|SECRET|PASSWORD|API_KEY|SERVICE_ACCOUNT|^LIMITRUM_|^DATABASE_/.test(name)) delete env[name];
Object.assign(env, { LIMITRUM_PORT: String(port), LIMITRUM_HOME: file('.limitrum'), DATABASE_URL: file('.limitrum/local.sqlite'),
  NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1' });
const opts = { cwd: dir, env, encoding: 'utf8', timeout: 90000 };
const run = (...args) => execFileSync(process.execPath, ['limitrum.mjs', ...args], opts);
let server;
async function start() {
  server = spawn(process.execPath, ['limitrum.mjs', 'start'], { cwd: dir, env, stdio: 'inherit' });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('Startup failed');
    try { if ((await fetch(base + '/health')).ok) return; } catch {}
    await delay(100);
  }
  throw Error('Gateway timeout');
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return;
  const ended = once(server, 'exit');
  server.kill();
  await ended;
}
const key = () => read('.limitrum/gateway.key').trim();
function post(token, amount) {
  return fetch(base + '/v1/verify-intent', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ intent: { agentId: 'agent_local', action: 'read', target: 'limitrum.com', amount } }) });
}
try {
  execFileSync('unzip', ['-q', zip], opts);
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { ...opts, stdio: 'inherit' });
  run('setup');
  const initial = key();
  if (process.platform !== 'win32') assert.equal(statSync(file('.limitrum/gateway.key')).mode & 0o077, 0);
  const policy = JSON.parse(read('.limitrum/limitrum.policy.json'));
  writeFileSync(file('bad.json'), JSON.stringify({ ...policy, invalid: true }));
  assert.equal(spawnSync(process.execPath, ['limitrum.mjs', 'setup', 'bad.json'], opts).status, 1);
  await start();
  assert.equal((await post('missing', 0)).status, 401);
  assert.equal((await (await post(initial, 1)).json()).decision, 'blocked');
  assert.match(run('fetch', 'https://limitrum.com/robots.txt'), /Sitemap:/i);
  const denied = spawnSync(process.execPath, ['limitrum.mjs', 'fetch', 'https://example.org/'], opts);
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /allowlist/);
  await stop();
  const unavailable = spawnSync(process.execPath, ['limitrum.mjs', 'fetch', 'https://limitrum.com/robots.txt'], opts);
  assert.equal(unavailable.status, 1);
  assert.equal(unavailable.stdout, '');
  Object.assign(policy.agents[0], { dailyBudgetUsd: 1, perActionCapUsd: 1 });
  writeFileSync(file('updated.json'), JSON.stringify(policy));
  run('setup', 'updated.json');
  assert.equal(key(), initial);
  run('rotate');
  assert.ok(initial !== key());
  await start();
  assert.equal((await post(initial, 0)).status, 401);
  const results = await Promise.all([1, 1].map(async amount => (await (await post(key(), amount)).json()).decision));
  assert.deepEqual(results.sort(), ['allowed', 'blocked']);
  const integration = `
    import { Client } from '@modelcontextprotocol/sdk/client/index.js';
    import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
    import { dispatch } from './tools.mjs';
    import assert from 'node:assert/strict';
    const client = new Client({ name: 'limitrum-check', version: '1.0.0' });
    const transport = new StdioClientTransport({ command: process.execPath, args: ['limitrum.mjs','mcp'], env: process.env });
    await client.connect(transport);
    try {
      assert.deepEqual((await client.listTools()).tools.map(t => t.name), ['read_source']);
      const result = await client.callTool({ name: 'read_source', arguments: { source: 'robots' } });
      assert.match(result.content[0].text, /Sitemap:/i);
      const unknown = await client.callTool({ name: 'read_source', arguments: { source: 'unknown' } });
      assert.equal(unknown.isError, true);
      const direct = await dispatch({ name: 'read_source', args: {source:'robots'} });
      assert.equal(direct.status, 200);
    } finally { await client.close(); }
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', integration], { ...opts, stdio: 'inherit' });
  assert.match(run('verify'), /Failed:\s+0/);
  run('report');
  const html = read('.limitrum/report.html');
  assert.ok(!html.includes(key()) && !html.includes(initial));
  const snapshot = JSON.parse(html.match(/<script id="report" type="application\/json">([^<]+)<\/script>/)[1]);
  assert.equal(snapshot.events.length, 7);
  assert.equal(snapshot.events.filter(event => event.decision === 'blocked').length, 3);
  console.log('Kit verified: install, authorization, live HTTP and MCP, persistence, key rotation, budgets and reporting.');
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
