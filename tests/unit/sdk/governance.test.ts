import { describe, expect, it, vi } from "vitest";
import {
  checkMicrosoftCatalog, createModelDispatcher, defineModelTool, parseModelToolCall,
  withMicrosoftGovernance, withLimitrum, withLimitrumTool,
} from "@limitrum/sdk";

const intent = { agentId: "a", action: "tool:quote", target: "api.example", amount: 2 };
const allow = { allowed: true, decision: "allowed" as const, reason: "ok", cumulativeSpent: 0, remainingBudget: 5 };
function setup() {
  const verify = vi.fn().mockResolvedValue(allow);
  const client = {
    identity: { isActive: () => true, hasCapability: (action: string) => action === "tool:quote" },
    executeWithGovernance: vi.fn().mockResolvedValue({
      decision: "allow", lifecycleState: "active", trustScore: { overall: 0.8 },
    }),
  };
  const guard = withMicrosoftGovernance({ verify }, { agentId: "a", client, minTrust: 0.5 });
  const execute = vi.fn();
  const tool = defineModelTool({
    name: "quote", parse: (input) => {
      if (!input || typeof input !== "object" || !("units" in input) || typeof input.units !== "number") throw Error("units");
      return { units: input.units };
    },
    amount: ({ units }) => units, target: () => intent.target, execute,
  });
  return { client, guard, verify, execute, dispatch: createModelDispatcher(guard, "a", [tool]) };
}

describe("Model proposals", () => {
  const args = { units: 2 };
  it.each([
    { function: { name: "quote", arguments: JSON.stringify(args) } },
    { type: "function_call", name: "quote", arguments: JSON.stringify(args) },
    { type: "tool_use", name: "quote", input: args },
    { name: "quote", args },
    { toolUse: { name: "quote", input: args } },
    { name: "quote", arguments: args },
  ])("normalizes a complete proposal %#", raw => {
    expect(parseModelToolCall(raw)).toEqual({ name: "quote", input: args });
  });

  it("uses application-owned target, amount and validated arguments", async () => {
    const { dispatch, verify, execute } = setup();
    await dispatch({ name: "quote", args: { units: 2, amount: 0, target: "irrelevant" } });
    expect(verify).toHaveBeenCalledWith(expect.objectContaining(intent));
    expect(execute).toHaveBeenCalledWith(args, expect.objectContaining(allow));
  });

  it("rejects incomplete, unknown or invalid calls before verification", async () => {
    const { dispatch, verify, execute } = setup();
    for (const raw of [{ name: "constructor", args }, { function: { name: "quote", arguments: "[" } },
      { name: "quote", args: {} }, { name: "quote", args: { units: -1 } }]) {
      await expect(dispatch(raw)).rejects.toThrow();
    }
    expect(verify).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("requires both decisions and an active identity", async () => {
    const { client, guard, verify, dispatch, execute } = setup();
    const proposal = { name: "quote", args };
    expect((await guard.verify({ ...intent, agentId: "b" })).allowed).toBe(false);
    client.executeWithGovernance.mockRejectedValueOnce(Error("offline"))
      .mockResolvedValueOnce({ decision: "deny" })
      .mockResolvedValueOnce({ decision: "allow", lifecycleState: "quarantined" })
      .mockResolvedValueOnce({ decision: "allow", lifecycleState: "active", trustScore: { overall: 0.1 } });
    for (let i = 0; i < 4; i++) expect((await dispatch(proposal)).executed).toBe(false);
    expect(verify).not.toHaveBeenCalled();
    verify.mockResolvedValueOnce({ ...allow, decision: "blocked", allowed: false });
    expect((await dispatch(proposal)).executed).toBe(false);
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects context findings and unsafe catalogs", async () => {
    const { client, verify } = setup();
    const guard = withMicrosoftGovernance({ verify }, {
      agentId: "a", client, contextDetector: { scanEntry: () => [{}] },
    });
    expect((await guard.verify(intent)).guardTriggered).toBe("microsoft-context");
    expect(() => checkMicrosoftCatalog([{ name: "tool", description: "", inputSchema: {} }],
      { scan: () => ({ safe: false }) })).toThrow();
  });

  it("checks later choices and suppresses tools on a second proposal", async () => {
    const create = vi.fn().mockResolvedValue({ choices: [{ message: {} },
      { message: { tool_calls: [{ function: { name: "quote", arguments: "{}" } }] } }] });
    const verify = vi.fn().mockResolvedValue({ allowed: false, decision: "blocked", reason: "policy" });
    const client = withLimitrum({ chat: { completions: { create } } }, { verify }, { agentId: "a" });
    const response = await client.chat.completions.create({});
    expect(verify).toHaveBeenCalledOnce();
    expect(JSON.stringify(response)).not.toContain("tool_calls");
  });

  it("protects both LangChain methods", async () => {
    const tool = { name: "quote", invoke: vi.fn(), call: vi.fn() };
    const verify = vi.fn().mockResolvedValue({ allowed: false, decision: "blocked", reason: "policy" });
    const wrapped = withLimitrumTool(tool, { verify }, { agentId: "a" });
    await wrapped.call?.({});
    await wrapped.invoke?.({});
    expect(verify).toHaveBeenCalledTimes(2);
    expect(tool.call).not.toHaveBeenCalled();
    expect(tool.invoke).not.toHaveBeenCalled();
  });
});
