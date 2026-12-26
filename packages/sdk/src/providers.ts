import { z } from "zod";
import { parseModelToolCall } from "./modelTools.js";

// Only the operator chooses a profile, credential and endpoint. No automatic fallback.
const chat = {
  openai: "https://api.openai.com/v1",
  mistral: "https://api.mistral.ai/v1",
  deepseek: "https://api.deepseek.com/v1",
  xai: "https://api.x.ai/v1",
  groq: "https://api.groq.com/openai/v1",
  together: "https://api.together.xyz/v1",
  fireworks: "https://api.fireworks.ai/inference/v1",
  openrouter: "https://openrouter.ai/api/v1",
  cerebras: "https://api.cerebras.ai/v1",
  moonshot: "https://api.moonshot.ai/v1",
  dashscope: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  github: "https://models.github.ai/inference",
  cohere: "https://api.cohere.ai/compatibility/v1",
  nvidia: "https://integrate.api.nvidia.com/v1",
  local: "http://127.0.0.1:11434/v1",
  ollama: "http://127.0.0.1:11434/v1",
  llamacpp: "http://127.0.0.1:8080/v1",
  lmstudio: "http://127.0.0.1:1234/v1",
  vllm: "http://127.0.0.1:8000/v1",
};
const native = ["gemini", "anthropic", "responses", "bedrock", "azure", "compatible"] as const;
export type ModelProvider = keyof typeof chat | typeof native[number];
export const modelProviders: readonly ModelProvider[] = Object.freeze([
  ...Object.keys(chat) as (keyof typeof chat)[], ...native,
]);

export interface ModelRequest {
  provider: ModelProvider;
  model: string;
  apiKey?: string;
  /** Azure resource name or AWS region, never a request parameter from the model. */
  resource?: string;
  /** Operator-configured full chat completions URL for the compatible profile only. */
  endpoint?: string;
  prompt: string;
  tool: { name: string; description: string; parameters: Record<string, unknown> };
}

const google = "https://generativelanguage.googleapis.com/v1beta";
function buildRequest({ provider, model, resource, endpoint, prompt, tool }: ModelRequest) {
  if (!modelProviders.includes(provider) || !model?.trim() || !prompt?.trim() ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.name)) throw Error("Invalid model request");
  if (endpoint !== undefined && provider !== "compatible") throw Error("Unexpected custom endpoint");
  const { name, description, parameters } = tool;
  const messages = [{ role: "user", content: prompt }];
  if (provider === "gemini") {
    if (!/^[a-zA-Z0-9_.-]+$/.test(model)) throw Error("Invalid Gemini model ID");
    return { url: google + "/models/" + model + ":generateContent", body: {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      tools: [{ functionDeclarations: [{ name, description, parametersJsonSchema: parameters }] }],
      toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: [name] } },
      generationConfig: { candidateCount: 1, maxOutputTokens: 512 },
    } };
  }
  if (provider === "anthropic") return { url: "https://api.anthropic.com/v1/messages", body: {
    model, messages, max_tokens: 512, tools: [{ name, description, input_schema: parameters }],
    tool_choice: { type: "tool", name, disable_parallel_tool_use: true },
  } };
  if (provider === "responses") return { url: "https://api.openai.com/v1/responses", body: {
    model, input: prompt, store: false, tools: [{ type: "function", name, description, parameters }],
    tool_choice: "required", parallel_tool_calls: false, max_output_tokens: 512,
  } };
  if (provider === "bedrock") {
    if (!resource || !/^[a-z]{2}(-[a-z]+)+-\d+$/.test(resource)) throw Error("Invalid Bedrock region");
    return { url: "https://bedrock-runtime." + resource + ".amazonaws.com/model/" + encodeURIComponent(model) + "/converse",
      body: { messages: [{ role: "user", content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: 512 },
        toolConfig: { tools: [{ toolSpec: { name, description, inputSchema: { json: parameters } } }] } } };
  }
  let url: string;
  if (provider === "azure") {
    if (!resource || !/^[a-zA-Z0-9-]{2,63}$/.test(resource)) throw Error("Invalid Azure resource");
    url = "https://" + resource + ".openai.azure.com/openai/v1/chat/completions";
  } else if (provider === "compatible") {
    if (!endpoint) throw Error("Missing chat endpoint");
    const dest = new URL(endpoint);
    const loopback = ["127.0.0.1", "[::1]"].includes(dest.hostname);
    if (dest.username || dest.password || dest.search || dest.hash ||
        (dest.protocol !== "https:" && !(dest.protocol === "http:" && loopback))) {
      throw Error("Expected HTTPS or loopback HTTP without credentials, query or fragment");
    }
    url = dest.href;
  } else {
    url = chat[provider] + "/chat/completions";
  }
  return { url, body: { model, messages, tools: [{ type: "function", function: { name, description, parameters } }] } };
}

const item = z.record(z.string(), z.unknown());
const items = z.array(item);
function extract(provider: ModelProvider, data: unknown) {
  const result = item.parse(data);
  if (result.error) throw Error();
  if (provider === "gemini") {
    const [candidate] = items.length(1).parse(result.candidates);
    if (candidate.finishReason !== "STOP") throw Error();
    return items.parse(item.parse(candidate.content).parts).filter(p => p.functionCall).map(p => p.functionCall);
  }
  if (provider === "anthropic") {
    if (result.stop_reason !== "tool_use") throw Error();
    return items.parse(result.content).filter(p => p.type === "tool_use");
  }
  if (provider === "responses") {
    if (result.status !== "completed") throw Error();
    return items.parse(result.output).filter(p => p.type === "function_call");
  }
  if (provider === "bedrock") {
    if (result.stopReason !== "tool_use") throw Error();
    return items.parse(item.parse(item.parse(result.output).message).content).filter(p => p.toolUse);
  }
  const [choice] = items.length(1).parse(result.choices);
  if (!["tool_calls", "stop"].includes(String(choice.finish_reason))) throw Error();
  const message = item.parse(choice.message);
  if (message.refusal) throw Error();
  return items.parse(message.tool_calls);
}

async function request(url: string, headers: Record<string, string>, body?: unknown) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(30_000),
    headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  }).catch(() => { throw Error("Model endpoint unavailable or timed out"); });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error("Model endpoint returned HTTP " + response.status);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 1_000_000) throw Error();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    await reader.cancel().catch(() => {});
    throw Error("Invalid, incomplete or oversized provider response");
  }
}

/** Fetch a single proposal. The dispatcher must still validate arguments and authorize the action. */
export async function requestModelTool(input: ModelRequest) {
  const { provider, apiKey, tool } = input;
  const { url, body } = buildRequest(input);
  const headers: Record<string, string> = {};
  if (!apiKey?.trim() && !url.startsWith("http://") && provider !== "compatible") throw Error("Missing provider key");
  if (apiKey) {
    if (provider === "gemini") headers["x-goog-api-key"] = apiKey;
    else if (provider === "anthropic") {
      headers["x-api-key"] = apiKey;
      headers["anthropic-version"] = "2023-06-01";
    } else if (provider === "azure") headers["api-key"] = apiKey;
    else headers.Authorization = "Bearer " + apiKey;
  }
  const data = await request(url, headers, body);
  try {
    const calls = extract(provider, data);
    if (calls.length !== 1) throw Error();
    const raw = item.parse(calls[0]);
    // Keep each wire format separate. Ignore unrelated provider extension fields.
    const call = parseModelToolCall(
      provider === "gemini" ? { name: raw.name, args: raw.args } :
      provider === "bedrock" ? { toolUse: raw.toolUse } :
      provider === "anthropic" ? { type: raw.type, name: raw.name, input: raw.input } :
      provider === "responses" ? { type: raw.type, name: raw.name, arguments: raw.arguments } :
      { function: raw.function },
    );
    if (call.name !== tool.name) throw Error();
    return { name: call.name, args: call.input };
  } catch {
    throw Error("Expected one complete proposal for the declared tool");
  }
}

/** Discovery only. Model availability is not evidence of a free quota. */
export async function listGeminiModels(apiKey: string) {
  if (!apiKey?.trim()) throw Error("Missing GEMINI_API_KEY");
  const result = await request(google + "/models?pageSize=1000", { "x-goog-api-key": apiKey });
  return items.parse(item.parse(result).models)
    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map(m => z.string().regex(/^models\/[a-zA-Z0-9_.-]+$/).parse(m.name).slice(7));
}
