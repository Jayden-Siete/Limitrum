import { AgentMeshClient, ContextPoisoningDetector, McpSecurityScanner } from "@microsoft/agent-governance-sdk";
import { LimitrumGuard, withMicrosoftGovernance, type GuardToolGuard } from "@limitrum/sdk";

/** Server-owned exact actions. Never accept capabilities from a tool request. */
export function createServerGuard(
  actions: string | undefined,
  agentId: string,
  base: GuardToolGuard = new LimitrumGuard(),
): GuardToolGuard {
  if (actions === undefined) return base;
  const capabilities = actions.split(",").map(action => action.trim());
  if (capabilities.some(action => !/^[a-zA-Z0-9_.:-]{1,128}$/.test(action))) {
    throw new Error("LIMITRUM_MICROSOFT_ACTIONS requires comma-separated exact action names");
  }
  const client = AgentMeshClient.create(agentId, {
    capabilities,
    policyRules: capabilities.map(action => ({ action, effect: "allow" })),
  });
  return withMicrosoftGovernance(base, {
    agentId, client, contextDetector: new ContextPoisoningDetector(),
  });
}

const actions = process.env.LIMITRUM_MICROSOFT_ACTIONS;
export const serverGuard = createServerGuard(actions, process.env.LIMITRUM_MCP_AGENT_ID ?? "agent_local");
export const catalogScanner = actions === undefined ? undefined : new McpSecurityScanner();
