import { afterEach, describe, expect, it, vi } from "vitest";
import { listGeminiModels, modelProviders, requestModelTool, type ModelProvider } from "@limitrum/sdk";

const args = { units: 2 };
const proposal = { name: "quote", args };
const tool = { name: "quote", description: "Calculate a quote", parameters: { type: "object" } };
const base = { model: "test-model", prompt: "Price for 2 units", tool };
const fn = { name: "quote", arguments: JSON.stringify(args) };
const chat = { choices: [{ finish_reason: "tool_calls", message: { tool_calls: [{ function: fn }] } }] };
const gemini = { candidates: [{ finishReason: "STOP", content: { parts: [{ functionCall: proposal }] } }] };
const fixtures: Partial<Record<ModelProvider, unknown>> = {
  gemini,
  anthropic: { stop_reason: "tool_use", content: [{ type: "tool_use", name: "quote", input: args }] },
  responses: { status: "completed", output: [{ type: "function_call", ...fn }] },
  bedrock: { stopReason: "tool_use", output: { message: { content: [{ toolUse: { name: "quote", input: args } }] } } },
};
const mock = (value: unknown, status = 200) => {
  const fetch = vi.fn().mockResolvedValue(Response.json(value, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe("model HTTP contracts (synthetic responses)", () => {
  it.each([...modelProviders])("formats %s and extracts one proposal", async provider => {
    const fetch = mock(fixtures[provider] ?? chat);
    const local = ["local", "ollama", "llamacpp", "lmstudio", "vllm"].includes(provider);
    const result = await requestModelTool({ ...base, provider, apiKey: local ? undefined : "private-test-value",
      resource: provider === "bedrock" ? "us-east-1" : "test-resource",
      endpoint: provider === "compatible" ? "https://models.example/v1/chat/completions" : undefined });
    expect(result).toEqual(proposal);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(local ? /^http:\/\/127\.0\.0\.1:/ : /^https:\/\//);
    expect(url + init.body).not.toContain("private-test-value");
    expect(init.redirect).toBe("error");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body);
    expect(init.body).toContain("quote");
    if (local) expect(init.headers.Authorization).toBeUndefined();
    else if (provider === "gemini") {
      expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
      expect(init.headers["x-goog-api-key"]).toBe("private-test-value");
      expect(body.toolConfig.functionCallingConfig.allowedFunctionNames).toEqual(["quote"]);
      expect(body.tools[0].functionDeclarations[0].parametersJsonSchema).toEqual(tool.parameters);
    } else if (provider === "anthropic") {
      expect(init.headers["x-api-key"]).toBe("private-test-value");
      expect(body.tools[0].input_schema).toEqual(tool.parameters);
    } else if (provider === "azure") {
      expect(new URL(url).hostname).toBe("test-resource.openai.azure.com");
      expect(init.headers["api-key"]).toBe("private-test-value");
    } else {
      expect(init.headers.Authorization).toBe("Bearer private-test-value");
      if (provider === "bedrock") expect(body.toolConfig.tools[0].toolSpec.inputSchema.json).toEqual(tool.parameters);
      else if (provider === "responses") expect(body.store).toBe(false);
      else expect(body.tools[0].function).toEqual(tool);
    }
  });
  it.each([
    { candidates: [{ finishReason: "STOP", content: { parts: [{ functionCall: { function: fn } }] } }] },
    {}, { candidates: [] }, { candidates: [...gemini.candidates, ...gemini.candidates] },
    { candidates: [{ ...gemini.candidates[0], finishReason: "SAFETY" }] },
    { candidates: [{ finishReason: "STOP", content: { parts: [{ functionCall: proposal }, { functionCall: proposal }] } }] },
    { candidates: [{ finishReason: "STOP", content: { parts: [{ functionCall: { name: "other", args } }] } }] },
  ])("rejects invalid or incomplete Gemini proposals %#", async data => {
    mock(data);
    await expect(requestModelTool({ ...base, provider: "gemini", apiKey: "private" })).rejects.toThrow("one complete");
  });
  it("does not forward a hosted key to an override and rejects insecure custom destinations", async () => {
    const fetch = mock(chat);
    await expect(requestModelTool({ ...base, provider: "gemini", endpoint: "https://models.example/", apiKey: "private" }))
      .rejects.toThrow();
    for (const endpoint of ["http://models.example", "https://user@models.example", "https://models.example/?key=1"]) {
      await expect(requestModelTool({ ...base, provider: "compatible", endpoint })).rejects.toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("lists the Gemini catalog without a generation", async () => {
    const fetch = mock({ models: [{ name: "models/test", supportedGenerationMethods: ["generateContent"] },
      { name: "models/excluded", supportedGenerationMethods: ["embedContent"] }] });
    expect(await listGeminiModels("private")).toEqual(["test"]);
    expect(fetch.mock.calls[0][1].method).toBe("GET");
    expect(fetch.mock.calls[0][1].headers["x-goog-api-key"]).toBe("private");
  });
  it("does not replay failing requests or surface provider details", async () => {
    const fetch = mock({ error: "sensitive" }, 429);
    await expect(requestModelTool({ ...base, provider: "local" })).rejects.toThrow(/^Model endpoint returned HTTP 429$/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("bounds streamed JSON", async () => {
    mock({ text: "a".repeat(1_000_001) });
    await expect(requestModelTool({ ...base, provider: "local" })).rejects.toThrow("oversized");
  });
});
