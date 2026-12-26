import { build } from "esbuild";
import { readFile } from "node:fs/promises";

// The preview SDK pins js-yaml 5.2.1. Downstream npm installs ignore pnpm
// overrides. Bundle only Microsoft's MIT code and resolve its runtime imports
// from the gateway manifest, including the patched js-yaml version.
const manifest = JSON.parse(await readFile("package.json", "utf8"));
const sdk = JSON.parse(await readFile("node_modules/@microsoft/agent-governance-sdk/package.json", "utf8"));
if (sdk.version !== "5.0.0") throw Error("Review Microsoft SDK packaging and notices before upgrading");
for (const dep of Object.keys(sdk.dependencies)) {
  if (manifest.dependencies[dep] !== (dep === "js-yaml" ? "5.6.1" : sdk.dependencies[dep])) {
    throw Error("Unexpected Microsoft runtime dependency " + dep);
  }
}
const result = await build({
  entryPoints: ["src/governance.ts"],
  bundle: true, platform: "node", format: "esm", target: "node20.19",
  outfile: "dist/governance.js", sourcemap: true, metafile: true,
  external: ["@limitrum/sdk", ...Object.keys(sdk.dependencies)],
  banner: { js: `// Includes @microsoft/agent-governance-sdk 5.0.0, MIT. See THIRD-PARTY-NOTICES.txt
import {createRequire as createNodeRequire} from "node:module";
const require = createNodeRequire(import.meta.url);` },
});
if (Object.keys(result.metafile.inputs).some(path =>
  path.includes("node_modules/") && !path.includes("/@microsoft/agent-governance-sdk/dist/"))) {
  throw Error("Unexpected third-party code in the gateway bundle");
}
