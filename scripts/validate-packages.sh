#!/usr/bin/env bash
# Run after pnpm build. Optionally pass output directory and an existing archive directory.
set -euo pipefail
unset NPM_TOKEN NODE_AUTH_TOKEN GEMINI_API_KEY DATABASE_AUTH_TOKEN LIMITRUM_API_URL
export npm_config_registry=https://registry.npmjs.org/
source_dir="$PWD"
out="${1:-$(mktemp -d)}"
mkdir -p "$out/npm"
out="$(cd "$out" && pwd)"
version="$(node -p 'require("./package.json").version')"
archive_dir="${2:-}"
files=()
for pkg in packages/db packages/sdk apps/cli apps/mcp-server; do
  name="limitrum-${pkg##*/}-$version.tgz"
  file="$out/npm/$name"
  if [[ -n "$archive_dir" ]]; then
    cp "$archive_dir/$name" "$file"
  else
    (cd "$pkg" && pnpm pack --pack-destination "$out/npm" >/dev/null)
  fi
  test -f "$file"
  files+=("$file")
done
consumer="$(mktemp -d)"
trap 'rm -rf "$consumer"' EXIT
cd "$consumer"
export DATABASE_URL="$consumer/validation.sqlite"
printf '{"name":"limitrum-consumer-test","version":"1.0.0","private":true}\n' > package.json
npm install --ignore-scripts --no-audit --no-fund "${files[@]}"
npm audit --json > "$out/npm-audit.json"
npm sbom --omit dev --sbom-format cyclonedx > "$out/npm-sbom.cdx.json"
node --input-type=module - "$out/npm-sbom.cdx.json" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
import { modelProviders } from "@limitrum/sdk/providers";
import { bootstrapSchema } from "@limitrum/db";
import assert from "node:assert/strict";
await bootstrapSchema();
assert.ok(modelProviders.includes("gemini"));
const path = process.argv[2];
const bom = JSON.parse(readFileSync(path));
const gateway = bom.components.find(c => c.name === "@limitrum/mcp-server" || (c.group === "@limitrum" && c.name === "mcp-server"));
assert.ok(gateway);
const id = "@microsoft/agent-governance-sdk@5.0.0";
bom.components.push({ "bom-ref": id, type: "library", group: "@microsoft", name: "agent-governance-sdk",
  version: "5.0.0", licenses: [{ license: { id: "MIT" } }],
  description: "Bundled by the gateway, using its pinned runtime dependencies." });
bom.dependencies.find(d => d.ref === gateway["bom-ref"]).dependsOn.push(id);
bom.dependencies.push({ ref: id, dependsOn: bom.components.filter(c =>
  c.group === "@noble" || c.name.startsWith("@noble/") || c.name === "js-yaml").map(c => c["bom-ref"]) });
bom.metadata.component.name = "limitrum-consumer-test";
for (const component of bom.components) {
  if (component.externalReferences) component.externalReferences =
    component.externalReferences.filter(r => !r.url.startsWith("file:"));
}
writeFileSync(path, JSON.stringify(bom, null, 2));
JS
test "$(node_modules/.bin/limitrum --version)" = "$version"
mkdir packages apps scripts
ln -s ../node_modules/@limitrum/db packages/db
ln -s ../node_modules/@limitrum/mcp-server apps/mcp-server
cp "$source_dir"/scripts/{tenant-init,validate-distributed,validate-tenants}.mjs scripts/
node scripts/validate-tenants.mjs
node scripts/validate-distributed.mjs
for file in "${files[@]}"; do
  npm publish --dry-run --ignore-scripts --access public --tag next "$file" > /dev/null
done
echo "Validated four candidate archives in an isolated npm project. Output directory $out"
