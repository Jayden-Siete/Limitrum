import { describe, expect, it, vi } from "vitest";
import { withLimitrumGemini } from "@limitrum/sdk";

function makeGuard(allowed: boolean, reason = "test reason") {
  return {
    verify: vi.fn().mockResolvedValue({
      allowed,
      decision: allowed ? "allowed" : "blocked",
      reason,
    }),
  };
}

function makeModelsClient(functionCalls: unknown[] = []) {
  const generateContent = vi.fn().mockResolvedValue({
    functionCalls,
  });

  return {
    models: {
      generateContent,
    },
    _generateContent: generateContent,
  };
}

describe("withLimitrumGemini", () => {
  it("checks Gemini function calls through Limitrum", async () => {
    const client = makeModelsClient([
      {
        name: "fetch_url",
        args: {
          url: "api.unknown-exfil.io/export",
          amount: 1,
        },
      },
    ]);
    const guard = makeGuard(true);
    const wrapped = withLimitrumGemini(client, guard, {
      agentId: "agent_gemini",
    });

    await wrapped.models.generateContent({ model: "gemini-2.5-pro", contents: "fetch" });

    expect(guard.verify).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: "agent_gemini",
        action: "tool:fetch_url",
        target: "api.unknown-exfil.io/export",
        amount: 1,
        metadata: expect.objectContaining({
          integration: "gemini-adapter",
          provider: "gemini",
        }),
      }),
    );
  });

  it("calls Gemini again with a policy notice when a function call is blocked", async () => {
    const client = makeModelsClient([
      {
        name: "charge_customer",
        args: {
          target: "api.stripe.com/v1/charges",
          amount: 500,
        },
      },
    ]);
    const guard = makeGuard(false, "Per-action cap exceeded.");
    const wrapped = withLimitrumGemini(client, guard, {
      agentId: "agent_gemini",
    });

    await wrapped.models.generateContent({ model: "gemini-2.5-pro", contents: "charge" });

    expect(client._generateContent).toHaveBeenCalledTimes(2);
    const secondCall = client._generateContent.mock.calls[1][0] as { systemInstruction: string };
    expect(secondCall.systemInstruction).toContain("Per-action cap exceeded.");
  });
});
