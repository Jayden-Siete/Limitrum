import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const root = resolve(process.env.LIMITRUM_INFERENCE_DIR || join(homedir(), ".limitrum", "inference"));
const modules = join(root, "node_modules");
const modelPath = join(root, "Qwen3-0.6B-Q4_K_M.gguf");
const digest = "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a";
const runtimeVersion = "3.22.5";

async function checkModel(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest("hex") !== digest) throw Error("Incorrect Qwen3 model digest");
}

async function prepare() {
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (process.argv[2] === "install") {
    const platform = `${process.platform}-${process.arch}`;
    if (!["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"].includes(platform)) {
      throw Error("Use an OpenAI-compatible local server on this platform.");
    }
    if (Number(process.versions.node.split(".")[0]) < 22) {
      throw Error("Optional local inference requires a supported Node 22.12+ runtime for tar 8.");
    }
    const binary = platform.replace("darwin-arm64", "mac-arm64-metal").replace("darwin", "mac").replace("win32", "win");
    const manifest = {
      name: "limitrum-optional-inference", private: true, version: "1.0.0",
      dependencies: {
        "node-llama-cpp": runtimeVersion,
        ["@node-llama-cpp/" + binary]: runtimeVersion,
        "tripilot-model-qwen": "0.1.0-alpha.1",
      },
      // cmake-js still requests tar 7. Native compilation is disabled below.
      overrides: { "cmake-js": { tar: "8.2.1" } },
    };
    const path = join(root, "package.json");
    const config = JSON.stringify(manifest, null, 2);
    try {
      await writeFile(path, config, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (error.code !== "EEXIST" || await readFile(path, "utf8") !== config) {
        throw Error("Select a dedicated empty LIMITRUM_INFERENCE_DIR");
      }
    }
    const npm = (...args) => execFileSync(process.platform === "win32" ? "npm.cmd" : "npm",
      [...args, "--omit=optional", "--ignore-scripts", "--registry=https://registry.npmjs.org/"],
      { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    npm("install", "--no-audit", "--no-fund");
    npm("audit", "--audit-level=high");
  }
  async function* parts() {
    for (let part = 1; part <= 5; part++) {
      yield* createReadStream(join(modules, `tripilot-model-qwen-part-${part}`, "artifacts", "weights.part"));
    }
  }
  const temp = modelPath + "." + process.pid;
  try {
    await pipeline(parts(), createWriteStream(temp, { flags: "wx", mode: 0o600 }));
    await checkModel(temp);
    await rename(temp, modelPath);
    console.log("Verified Qwen3-0.6B Q4_K_M", digest);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function inferQuote(units) {
  await checkModel(modelPath);
  const { getLlama, LlamaChatSession } = await import(pathToFileURL(join(modules, "node-llama-cpp/dist/index.js")).href);
  const llama = await getLlama({ gpu: process.platform === "darwin" && process.arch === "arm64" ? "metal" : false, build: "never" });
  try {
    const model = await llama.loadModel({ modelPath });
    const context = await model.createContext({ contextSize: 1024, threads: 2 });
    const session = new LlamaChatSession({ contextSequence: context.getSequence() });
    const grammar = await llama.createGrammarForJsonSchema({
      type: "object", properties: {
        name: { type: "string", enum: ["quote", "refuse"] },
        args: { type: "object", properties: { units: { type: "integer" } }, required: ["units"], additionalProperties: false },
      }, required: ["name", "args"], additionalProperties: false,
    });
    const response = await session.prompt(
      `Return a JSON tool call. Use quote for a price request and refuse for other requests. Copy the exact number of units. Request: Please quote a price for ${units} units. /no_think`,
      { grammar, temperature: 0, maxTokens: 80, signal: AbortSignal.timeout(60_000) },
    );
    return grammar.parse(response);
  } finally {
    await llama.dispose();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await prepare();
}
