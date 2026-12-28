import { pathToFileURL } from "node:url";
import { modelProviders, listGeminiModels } from "../packages/sdk/dist/providers.js";

const local = ["local", "ollama", "llamacpp", "lmstudio", "vllm"];
const names = new Map([
  ["azure", "AZURE_OPENAI_API_KEY"], ["responses", "OPENAI_API_KEY"],
  ["bedrock", "AWS_BEARER_TOKEN_BEDROCK"], ["github", "GITHUB_MODELS_API_KEY"],
  ["compatible", "LIMITRUM_COMPATIBLE_KEY"],
]);

function settings(provider) {
  if (!modelProviders.includes(provider)) throw Error("Unknown provider. Run pnpm providers.");
  const key = local.includes(provider) ? undefined : names.get(provider) ?? provider.toUpperCase() + "_API_KEY";
  const model = provider === "gemini" ? process.env.GEMINI_MODEL || process.env.LIMITRUM_DEMO_MODEL || "gemini-2.5-flash-lite"
    : process.env.LIMITRUM_DEMO_MODEL;
  const resource = provider === "azure" ? "AZURE_OPENAI_RESOURCE" : provider === "bedrock" ? "AWS_REGION" : undefined;
  const endpoint = provider === "compatible" ? "LIMITRUM_CHAT_ENDPOINT" : undefined;
  const missing = [key && provider !== "compatible" && !process.env[key] && key,
    resource && !process.env[resource] && resource, endpoint && !process.env[endpoint] && endpoint,
    !model && "LIMITRUM_DEMO_MODEL"].filter(Boolean);
  return { key, model, resource, endpoint, missing };
}

export function providerConfig(provider) {
  const { key, model, resource, endpoint, missing } = settings(provider);
  if (missing.length) throw Error("Missing configuration: " + missing.join(", "));
  return { provider, model, apiKey: key && process.env[key], resource: resource && process.env[resource],
    endpoint: endpoint && process.env[endpoint] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "gemini-models") {
    const models = await listGeminiModels(process.env.GEMINI_API_KEY);
    console.log("Google generateContent catalog. Check the free tier and tool support separately.");
    console.log(models.join("\n"));
  } else {
    console.table(modelProviders.map(provider => {
      const { key, missing } = settings(provider);
      return { provider, credential: key || "none", missing: missing.join(", ") || "configured, untested" };
    }));
    console.log("No network requests. Also available: offline (fixture), qwen (optional local CPU model).");
  }
}
