import { describe, expect, it, vi } from "vitest";
import { runLimitrumGuardTool } from "../../../apps/mcp-server/src/tools/limitrumGuardTool";
import { runProtectedTool } from "../../../apps/mcp-server/src/tools/protectedTools";
import { createServerGuard } from "../../../apps/mcp-server/src/governance";
import { runSseTransport } from "../../../apps/mcp-server/src/transports/sse";
import { handleGatewayRequest } from "../../../apps/mcp-server/src/http/gateway";

describe("Remote trust boundary", () => {
  it("rejects nonnumeric cost and untrusted approvals on the MCP path", async () => {
    const intent = { agentId: "a", target: "api.example", action: "fetch" };
    await expect(runLimitrumGuardTool({ ...intent, amount: "1" })).rejects.toThrow();
    await expect(runLimitrumGuardTool({ ...intent, metadata: { approval: {} } })).rejects.toThrow();
    await expect(runProtectedTool("limitrum_stripe_create_charge", { amount: -1 })).rejects.toThrow();
    await expect(runProtectedTool("limitrum_http_fetch", { dryRun: false, agentId: "other" })).rejects.toThrow();
  });

  it("refuses wildcard and empty Microsoft action lists", () => {
    for (const actions of ["", "tool:*", "fetch.get,"]) {
      expect(() => createServerGuard(actions, "agent_local")).toThrow();
    }
  });

  it("requires the configured key for HTTP and both MCP channels", async () => {
    vi.stubEnv("LIMITRUM_GATEWAY_API_KEY", "test-key");
    vi.stubEnv("LIMITRUM_GATEWAY_HOST", "127.0.0.1");
    const server = await runSseTransport(0);
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw Error("Missing port");
      const url = `http://127.0.0.1:${address.port}`;
      for (const path of ["/sse", "/messages", "/v1/verify-intent"]) {
        const response = await fetch(url + path, { method: path === "/sse" ? "GET" : "POST" });
        expect(response.status).toBe(401);
      }
      const headers = { authorization: "Bearer test-key" };
      expect((await fetch(url + "/messages", { method: "POST", headers })).status).toBe(400);
      expect((await fetch(url + "/sse", { headers: { ...headers, origin: "https://example.org" } })).status).toBe(403);
      expect((await fetch(url + "/sse", { headers: { ...headers, "x-limitrum-api-key": "second" } })).status).toBe(401);
      const stream = await fetch(url + "/sse", { headers });
      expect(stream.status).toBe(200);
      await stream.body?.cancel();
    } finally {
      server.close();
      server.closeAllConnections();
      vi.unstubAllEnvs();
    }
  });

  it.each(["approval", "limitrumApproval"])("rejects client-supplied %s", async field => {
    const verify = vi.fn();
    const result = await handleGatewayRequest({
      pathname: "/v1/verify-intent", method: "POST",
      body: JSON.stringify({ intent: { metadata: { [field]: { approved: true } } } }),
    }, { guard: { verify }, apiKey: "" });
    expect(result?.status).toBe(400);
    expect(verify).not.toHaveBeenCalled();
  });
});
