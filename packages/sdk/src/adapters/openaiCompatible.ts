type ToolCall = {
  function?: {
    name?: string;
    arguments?: string | Record<string, unknown>;
  };
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: unknown;
      tool_calls?: ToolCall[];
      toolCalls?: ToolCall[];
    };
  }>;
};

type OpenAICompatibleClientLike = {
  chat: {
    completions: {
      create: (params: unknown) => Promise<ChatCompletionResponse>;
    };
  };
};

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

type WithLimitrumOpenAICompatibleOptions = {
  agentId: string;
  provider: "deepseek" | "grok" | "kimi" | "openai-compatible" | (string & {});
  providerTarget?: string;
};

function safeToolArgs(raw: string | Record<string, unknown> | undefined) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function extractAmount(toolArgs: Record<string, unknown>) {
  const amount = toolArgs.amount ?? toolArgs.cost ?? toolArgs.estimatedCostUsd;
  if (typeof amount === "number" && Number.isFinite(amount)) return amount;
  if (typeof amount === "string") {
    const parsed = Number(amount);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function extractTarget(toolArgs: Record<string, unknown>, fallbackTarget: string) {
  for (const key of ["target", "url", "endpoint", "domain", "host", "apiUrl", "baseUrl"]) {
    const value = toolArgs[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  return fallbackTarget;
}

function getProviderDefaultTarget(provider: string) {
  switch (provider.toLowerCase()) {
    case "deepseek":
      return "api.deepseek.com/chat/completions";
    case "grok":
    case "xai":
      return "api.x.ai/v1/chat/completions";
    case "kimi":
    case "moonshot":
      return "api.moonshot.ai/v1/chat/completions";
    default:
      return `${provider}.openai-compatible.local/chat/completions`;
  }
}

function getToolCalls(response: ChatCompletionResponse) {
  return response.choices?.flatMap(({ message }) => message?.tool_calls ?? message?.toolCalls ?? []) ?? [];
}

/**
 * Wrap OpenAI-compatible chat completions providers such as DeepSeek, Kimi,
 * Grok/xAI, and custom OpenAI-compatible gateways.
 */
export function withLimitrumOpenAICompatible<TClient extends OpenAICompatibleClientLike>(
  client: TClient,
  limitrumGuard: GuardLike,
  options: WithLimitrumOpenAICompatibleOptions,
) {
  const originalCreate = client.chat.completions.create.bind(client.chat.completions);
  const provider = options.provider;
  const defaultTarget = options.providerTarget ?? getProviderDefaultTarget(provider);

  client.chat.completions.create = async (params: unknown) => {
    const firstResponse = await originalCreate(params);
    const toolCalls = getToolCalls(firstResponse);
    if (toolCalls.length === 0) {
      return firstResponse;
    }

    for (const toolCall of toolCalls) {
      const toolName = toolCall.function?.name ?? "unknown_tool";
      const toolArgs = safeToolArgs(toolCall.function?.arguments);
      const amount = extractAmount(toolArgs);
      const target = extractTarget(toolArgs, defaultTarget);

      const verdict = await limitrumGuard.verify({
        agentId: options.agentId,
        action: `tool:${toolName}`,
        target,
        amount,
        estimatedCostUsd: amount,
        metadata: {
          integration: "openai-compatible-adapter",
          provider,
          toolName,
          toolArgs,
        },
      });

      if (!verdict.allowed) {
        const paramsObj = (params ?? {}) as { messages?: unknown };
        const previousMessages = Array.isArray(paramsObj.messages)
          ? (paramsObj.messages as Array<Record<string, unknown>>)
          : [];
        const retry = await originalCreate({
          ...(paramsObj as Record<string, unknown>),
          messages: [
            ...previousMessages,
            {
              role: "system",
              content: `Limitrum Policy Enforcement: ${provider} tool call blocked because ${verdict.reason}`,
            },
          ],
        });
        if (getToolCalls(retry).length) {
          return { choices: [{ message: { content: "Limitrum blocked tool execution." } }] };
        }
        return retry;
      }
    }

    return firstResponse;
  };

  return client;
}
