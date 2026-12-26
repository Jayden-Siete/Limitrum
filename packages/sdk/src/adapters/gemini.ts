type GeminiFunctionCall = {
  name?: string;
  args?: Record<string, unknown>;
};

type GeminiPart = {
  functionCall?: GeminiFunctionCall;
};

type GeminiResponseLike = {
  functionCalls?: GeminiFunctionCall[];
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
};

type GeminiModelsClientLike = {
  models: {
    generateContent: (params: unknown) => Promise<GeminiResponseLike>;
  };
};

type GeminiDirectClientLike = {
  generateContent: (params: unknown) => Promise<GeminiResponseLike>;
};

type GeminiClientLike = GeminiModelsClientLike | GeminiDirectClientLike;

type GuardLike = {
  verify: (input: {
    agentId: string;
    action: string;
    target: string;
    amount?: number;
    estimatedCostUsd?: number;
    metadata?: Record<string, unknown>;
  }) => Promise<{
    allowed: boolean;
    decision: "allowed" | "blocked";
    reason: string;
  }>;
};

type WithLimitrumGeminiOptions = {
  agentId: string;
  geminiTarget?: string;
};

function isModelsClient(client: GeminiClientLike): client is GeminiModelsClientLike {
  return "models" in client && typeof client.models?.generateContent === "function";
}

function getGeminiFunctionCalls(response: GeminiResponseLike): GeminiFunctionCall[] {
  const directCalls = Array.isArray(response.functionCalls) ? response.functionCalls : [];
  const partCalls =
    response.candidates?.flatMap((candidate) =>
      candidate.content?.parts
        ?.map((part) => part.functionCall)
        .filter((call): call is GeminiFunctionCall => Boolean(call?.name)) ?? [],
    ) ?? [];
  return [...directCalls, ...partCalls].filter((call) => typeof call.name === "string");
}

function textOnlyRetry(response: GeminiResponseLike): GeminiResponseLike {
  return getGeminiFunctionCalls(response).length ? { functionCalls: [], candidates: [] } : response;
}

function extractAmount(args: Record<string, unknown>) {
  const amount = args.amount ?? args.cost ?? args.estimatedCostUsd;
  if (typeof amount === "number" && Number.isFinite(amount)) return amount;
  if (typeof amount === "string") {
    const parsed = Number(amount);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function extractTarget(args: Record<string, unknown>, fallbackTarget: string) {
  for (const key of ["target", "url", "endpoint", "domain", "host", "apiUrl", "baseUrl"]) {
    const value = args[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  return fallbackTarget;
}

function addGeminiPolicyNotice(params: unknown, notice: string) {
  const paramsObj = (params ?? {}) as Record<string, unknown>;
  const existingSystemInstruction = paramsObj.systemInstruction;
  const systemText =
    typeof existingSystemInstruction === "string" && existingSystemInstruction.trim() !== ""
      ? `${existingSystemInstruction}\n\n${notice}`
      : notice;

  return {
    ...paramsObj,
    systemInstruction: systemText,
  };
}

/**
 * Wrap Gemini generateContent flows and verify proposed function calls before
 * the application executes those functions.
 */
export function withLimitrumGemini<TClient extends GeminiClientLike>(
  geminiClient: TClient,
  limitrumGuard: GuardLike,
  options: WithLimitrumGeminiOptions,
) {
  const defaultTarget = options.geminiTarget ?? "generativelanguage.googleapis.com/v1beta/models";

  if (isModelsClient(geminiClient)) {
    const originalGenerateContent = geminiClient.models.generateContent.bind(geminiClient.models);
    geminiClient.models.generateContent = async (params: unknown) => {
      const firstResponse = await originalGenerateContent(params);
      const notice = await getBlockedNotice(firstResponse, limitrumGuard, options.agentId, defaultTarget);
      if (!notice) return firstResponse;
      return textOnlyRetry(await originalGenerateContent(addGeminiPolicyNotice(params, notice)));
    };
    return geminiClient;
  }

  const originalGenerateContent = geminiClient.generateContent.bind(geminiClient);
  geminiClient.generateContent = async (params: unknown) => {
    const firstResponse = await originalGenerateContent(params);
    const notice = await getBlockedNotice(firstResponse, limitrumGuard, options.agentId, defaultTarget);
    if (!notice) return firstResponse;
    return textOnlyRetry(await originalGenerateContent(addGeminiPolicyNotice(params, notice)));
  };

  return geminiClient;
}

async function getBlockedNotice(
  response: GeminiResponseLike,
  limitrumGuard: GuardLike,
  agentId: string,
  defaultTarget: string,
) {
  const functionCalls = getGeminiFunctionCalls(response);
  if (functionCalls.length === 0) return null;

  const blockedReasons: string[] = [];
  for (const functionCall of functionCalls) {
    const toolName = functionCall.name ?? "unknown_tool";
    const args = functionCall.args ?? {};
    const amount = extractAmount(args);
    const target = extractTarget(args, defaultTarget);
    const verdict = await limitrumGuard.verify({
      agentId,
      action: `tool:${toolName}`,
      target,
      amount,
      estimatedCostUsd: amount,
      metadata: {
        integration: "gemini-adapter",
        provider: "gemini",
        toolName,
        toolArgs: args,
      },
    });

    if (!verdict.allowed) {
      blockedReasons.push(`- ${toolName}: ${verdict.reason}`);
    }
  }

  if (blockedReasons.length === 0) return null;
  return `[Limitrum Policy Enforcement]\nBlocked Gemini function calls:\n${blockedReasons.join("\n")}`;
}
