import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { policyFor, templates } from '../apps/web/src/lib/policy.ts';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const web = resolve(root, 'apps/web');
const out = resolve(web, 'out/downloads');
const dir = mkdtempSync(resolve(tmpdir(), 'limitrum-package-'));
const version = JSON.parse(readFileSync(resolve(root, 'package.json'))).version;
const env = { ...process.env, npm_config_registry: 'https://registry.npmjs.org/' };
for (const name in env) if (/TOKEN|SECRET|PASSWORD|API_KEY|SERVICE_ACCOUNT/.test(name)) delete env[name];
const exec = (cmd, args, cwd = dir) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit' });
try {
  mkdirSync(resolve(dir, 'packages'));
  const dependencies = { '@modelcontextprotocol/sdk': JSON.parse(readFileSync(resolve(root, 'apps/mcp-server/package.json'))).dependencies['@modelcontextprotocol/sdk'] };
  for (const path of ['packages/db', 'packages/sdk', 'apps/mcp-server', 'apps/cli']) {
    const pkg = path.split('/')[1];
    exec('pnpm', ['pack', '--pack-destination', resolve(dir, 'packages')], resolve(root, path));
    dependencies['@limitrum/' + pkg] = `file:packages/limitrum-${pkg}-${version}.tgz`;
  }
  const manifest = { name: 'limitrum-self-hosted', version, private: true, type: 'module',
    license: 'MIT', engines: { node: '>=24' }, dependencies };
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
  exec('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund']);
  exec('npm', ['audit', '--omit=dev']);
  for (const file of ['limitrum.mjs', 'tools.mjs', 'client.mjs', 'workspace.mjs', 'README.md']) cpSync(resolve(root, 'distribution', file), resolve(dir, file));
  mkdirSync(resolve(dir, 'templates'));
  for (const [name, settings] of Object.entries(templates)) {
    const filename = name + '.policy.json';
    const source = resolve(root, 'distribution/templates', filename);
    if (!isDeepStrictEqual(JSON.parse(readFileSync(source, 'utf8')), policyFor(settings))) {
      throw Error(`Template ${filename} differs from Labs settings`);
    }
    cpSync(source, resolve(dir, 'templates', filename));
  }
  cpSync(resolve(root, 'distribution/examples'), resolve(dir, 'examples'), { recursive: true });
  cpSync(resolve(root, 'CHANGELOG.md'), resolve(dir, 'CHANGELOG.md'));
  cpSync(resolve(root, 'LICENSE'), resolve(dir, 'LICENSE'));
  cpSync(resolve(web, 'src/lib/policy.ts'), resolve(dir, 'policy.ts'));
  cpSync(resolve(web, 'out/limitrum-lab.html'), resolve(dir, 'limitrum-lab.html'));
  writeFileSync(resolve(dir, '.gitignore'), '.limitrum/\nnode_modules/\n*.key\n*.sqlite*\nreport.html\nreport.json\n');
  exec('zip', ['-Xqr', 'release.zip', 'packages', 'package.json', 'package-lock.json', 'LICENSE', 'README.md',
    '.gitignore', 'limitrum-lab.html', 'limitrum.mjs', 'policy.ts', 'tools.mjs', 'client.mjs', 'workspace.mjs', 'templates', 'examples', 'CHANGELOG.md']);
  const buffer = readFileSync(resolve(dir, 'release.zip'));
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  mkdirSync(out, { recursive: true });
  const name = 'limitrum-self-hosted.zip';
  writeFileSync(resolve(out, name), buffer);
  writeFileSync(resolve(out, 'SHA256SUMS'), `${sha256}  ${name}\n`);
  writeFileSync(resolve(out, 'release.json'), JSON.stringify({ version, sha256, bytes: buffer.length }, null, 2) + '\n');
  console.log(`${name} ${version} · ${buffer.length} bytes · ${sha256}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
