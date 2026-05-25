import { describe, expect, it, vi } from "vitest";
import { withLimitrumOpenAICompatible } from "@limitrum/sdk";

function makeGuard(allowed: boolean, reason = "test reason") {
  return {
    verify: vi.fn().mockResolvedValue({
      allowed,
      decision: allowed ? "allowed" : "blocked",
      reason,
    }),
  };
}

function makeClient(toolCalls: unknown[] = []) {
  const create = vi.fn().mockResolvedValue({
    choices: [
      {
        message: {
          tool_calls: toolCalls,
        },
      },
    ],
  });

  return {
    chat: {
      completions: {
        create,
      },
    },
    _create: create,
  };
}

function toolCall(name: string, args: Record<string, unknown>) {
  return {
    function: {
      name,
      arguments: JSON.stringify(args),
    },
  };
}

describe("withLimitrumOpenAICompatible", () => {
  it("checks DeepSeek/Kimi/Grok-style tool calls before execution", async () => {
    const client = makeClient([
      toolCall("fetch_url", {
        url: "api.unknown-exfil.io/export",
        amount: 1,
      }),
    ]);
    const guard = makeGuard(true);
    const wrapped = withLimitrumOpenAICompatible(client, guard, {
      agentId: "agent_provider_matrix",
      provider: "deepseek",
    });

    await wrapped.chat.completions.create({ model: "deepseek-chat", messages: [] });

    expect(guard.verify).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: "agent_provider_matrix",
        action: "tool:fetch_url",
        target: "api.unknown-exfil.io/export",
        amount: 1,
        metadata: expect.objectContaining({
          provider: "deepseek",
          integration: "openai-compatible-adapter",
        }),
      }),
    );
  });

  it("injects a policy message when an OpenAI-compatible provider tool call is blocked", async () => {
    const client = makeClient([toolCall("charge_customer", { amount: 500 })]);
    const guard = makeGuard(false, "Per-action cap exceeded.");
    const wrapped = withLimitrumOpenAICompatible(client, guard, {
      agentId: "agent_provider_matrix",
      provider: "grok",
    });

    await wrapped.chat.completions.create({ model: "grok-4", messages: [{ role: "user", content: "charge" }] });

    expect(client._create).toHaveBeenCalledTimes(2);
    const secondCall = client._create.mock.calls[1][0] as { messages: Array<{ role: string; content: string }> };
    expect(secondCall.messages.at(-1)?.role).toBe("system");
    expect(secondCall.messages.at(-1)?.content).toContain("Per-action cap exceeded.");
  });
});
