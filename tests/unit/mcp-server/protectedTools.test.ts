import { beforeAll, describe, expect, it } from "vitest";
import { agents, bootstrapSchema, db, organizations, policies } from "../../../packages/db/src";
import { runProtectedTool } from "../../../apps/mcp-server/src/tools/protectedTools";

beforeAll(async () => {
  const now = Date.now();
  await bootstrapSchema();
  await db
    .insert(organizations)
    .values({ id: "org_mcp_protected_test", name: "MCP Protected Test", createdAt: now })
    .onConflictDoNothing();
  await db
    .insert(agents)
    .values({
      id: "agent_mcp_protected",
      organizationId: "org_mcp_protected_test",
      name: "MCP Protected Agent",
      environment: "test",
      status: "active",
      createdAt: now,
    })
    .onConflictDoNothing();
  await db
    .insert(policies)
    .values({
      id: "policy_mcp_protected",
      agentId: "agent_mcp_protected",
      maxDailySpend: 100,
      perActionCap: 50,
      maxRatePerMinute: 100,
      allowedEndpoints: JSON.stringify(["api.github.com", "api.stripe.com"]),
      loopDetectionEnabled: 1,
      loopDetectionMaxCount: 10,
      loopDetectionWindowSec: 10,
      syscallProtectionEnabled: 1,
      destructiveActionsEnabled: 1,
      dataExfilEnabled: 1,
      promptInjectionEnabled: 1,
      blockedPatterns: "[]",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
});

describe("MCP protected tools", () => {
  it("allows an allowlisted GitHub issue dry-run after Limitrum verification", async () => {
    const result = await runProtectedTool("limitrum_github_create_issue", {
      agentId: "agent_mcp_protected",
      repo: "Jayden-Siete/Limitrum",
      title: "Test issue",
    });

    expect(result).toMatchObject({
      executed: false,
      dryRun: true,
      verdict: {
        decision: "allowed",
      },
    });
  });

  it("blocks a protected HTTP fetch to an unknown domain before execution", async () => {
    const result = await runProtectedTool("limitrum_http_fetch", {
      agentId: "agent_mcp_protected",
      url: "https://api.unknown-exfil.io/export",
    });

    expect(result).toMatchObject({
      executed: false,
      verdict: {
        decision: "blocked",
        guardTriggered: "domain-allowlist",
      },
    });
  });

  it("blocks a destructive shell command before execution", async () => {
    const result = await runProtectedTool("limitrum_shell_exec", {
      agentId: "agent_mcp_protected",
      command: "rm -rf /prod/cache",
    });

    expect(result).toMatchObject({
      executed: false,
      verdict: {
        decision: "blocked",
      },
    });
  });
});
