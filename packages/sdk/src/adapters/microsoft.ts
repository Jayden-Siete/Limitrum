import type { GuardToolGuard } from "../guardTool.js";
import type { VerifyIntentResult } from "../LimitrumGuard.js";

// Structural contracts keep the preview SDK optional for non-Microsoft users.
export interface MicrosoftGovernanceOptions {
  agentId: string;
  client: {
    identity: { isActive(): boolean; hasCapability(action: string): boolean };
    executeWithGovernance(action: string, params: Record<string, unknown>): Promise<{
      decision: string;
      lifecycleState?: string;
      trustScore: { overall: number };
    }>;
  };
  minTrust?: number;
  contextDetector?: {
    scanEntry(entry: {
      entryId: string; sessionId: string; agentId: string; role: "tool";
      content: string; timestamp: string;
    }): unknown[];
  };
}

function deny(guardTriggered: string): VerifyIntentResult {
  return {
    decision: "blocked", allowed: false, guardTriggered,
    reason: `Microsoft governance check blocked the action (${guardTriggered}).`,
    cumulativeSpent: 0, remainingBudget: 0,
  };
}

/** Bind one trusted AgentMesh client to one Limitrum agent. Both must allow. */
export function withMicrosoftGovernance(
  guard: GuardToolGuard,
  options: MicrosoftGovernanceOptions,
): GuardToolGuard {
  const { client, agentId, contextDetector, minTrust = 0 } = options;
  if (!agentId.trim() || !Number.isFinite(minTrust) || minTrust < 0 || minTrust > 1) {
    throw new RangeError("Invalid agent or trust threshold");
  }
  return {
    async verify(raw) {
      const input = structuredClone(raw);
      try {
        if (agentId !== input.agentId || !client.identity.isActive() ||
            !client.identity.hasCapability(input.action)) return deny("microsoft-identity");
        if (contextDetector) {
          const findings = contextDetector.scanEntry({
            entryId: crypto.randomUUID(), sessionId: input.sessionId ?? agentId,
            agentId, role: "tool", timestamp: new Date().toISOString(),
            content: JSON.stringify({ action: input.action, target: input.target, metadata: input.metadata }),
          });
          if (!Array.isArray(findings) || findings.length) return deny("microsoft-context");
        }
        const result = await client.executeWithGovernance(input.action, {
          agentId, target: input.target, amount: Math.max(input.amount ?? 0, input.estimatedCostUsd ?? 0),
        });
        if (result.decision !== "allow" || result.lifecycleState !== "active") return deny("microsoft-policy");
        const score = result.trustScore.overall;
        if (!Number.isFinite(score) || score < minTrust || score > 1) return deny("microsoft-trust");
      } catch {
        return deny("microsoft-unavailable");
      }
      return guard.verify(input);
    },
  };
}

type ToolDefinition = { name: string; description: string; inputSchema: Record<string, unknown> };

/** Run at registration, before exposing the catalog to a model. */
export function checkMicrosoftCatalog(
  tools: readonly ToolDefinition[],
  scanner: { scan(tool: { name: string; description: string; parameters: Record<string, unknown> }): { safe: boolean } },
) {
  const names = new Set<string>();
  for (const { name, description, inputSchema } of tools) {
    if (!name || names.has(name) || scanner.scan({ name, description, parameters: inputSchema }).safe !== true) {
      throw new Error("Microsoft MCP catalog check failed");
    }
    names.add(name);
  }
}
