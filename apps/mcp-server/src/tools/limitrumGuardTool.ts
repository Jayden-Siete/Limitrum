import { serverGuard } from "../governance.js";

type LimitrumGuardToolInput = {
  agentId: string;
  action: string;
  target: string;
  amount?: number;
  estimatedCostUsd?: number;
  metadata?: Record<string, unknown>;
};

export const limitrumGuardTool = {
  name: "limitrum_guard",
  description: "Evaluate agent intent with deterministic Limitrum policy checks.",
  inputSchema: {
    type: "object",
    properties: {
      agentId: { type: "string", description: "Agent identifier" },
      action: { type: "string", description: "Action identifier or tool name" },
      target: { type: "string", description: "Target endpoint/resource" },
      amount: { type: "number", description: "Transaction amount to evaluate" },
      estimatedCostUsd: { type: "number", description: "Estimated action cost in USD" },
      metadata: {
        type: "object",
        description: "Optional metadata forwarded to policy evaluation",
      },
    },
    required: ["agentId", "action", "target"],
    additionalProperties: true,
  },
};

export async function runLimitrumGuardTool(rawArgs: unknown, guard = serverGuard) {
  const args = (rawArgs ?? {}) as Partial<LimitrumGuardToolInput>;
  if (typeof args.agentId !== "string" || typeof args.action !== "string" || typeof args.target !== "string" ||
      (args.amount !== undefined && typeof args.amount !== "number") ||
      (args.estimatedCostUsd !== undefined && typeof args.estimatedCostUsd !== "number") ||
      (args.metadata !== undefined && (!args.metadata || typeof args.metadata !== "object" || Array.isArray(args.metadata)))) {
    throw new Error("Invalid MCP intent.");
  }
  const input: LimitrumGuardToolInput = {
    agentId: args.agentId,
    action: args.action,
    target: args.target,
    amount: args.amount,
    estimatedCostUsd: args.estimatedCostUsd,
    metadata: args.metadata,
  };

  if (input.metadata && ("approval" in input.metadata || "limitrumApproval" in input.metadata)) {
    throw new Error("MCP cannot supply approval records.");
  }
  const verdict = await guard.verify(input);
  return {
    tool: "limitrum_guard",
    input,
    ...verdict,
    enforcedBy: "limitrum-policy-kernel",
    timestamp: new Date().toISOString(),
  };
}
