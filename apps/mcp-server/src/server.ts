import type { Tenant } from "./tenants.js";
import { catalogScanner } from "./governance.js";
import { checkMicrosoftCatalog } from "@limitrum/sdk";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { limitrumGuardTool, runLimitrumGuardTool } from "./tools/limitrumGuardTool.js";
import { isProtectedTool, protectedToolDefinitions, runProtectedTool } from "./tools/protectedTools.js";

export function createLimitrumMcpServer(tenant?: Tenant) {
  const catalog = [limitrumGuardTool, ...protectedToolDefinitions];
  if (catalogScanner) checkMicrosoftCatalog(catalog, catalogScanner);
  const server = new Server(
    {
      name: "limitrum-mcp-server",
      version: "0.2.0-rc.1",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: catalog,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== limitrumGuardTool.name && !isProtectedTool(request.params.name)) {
      return {
        content: [{ type: "text", text: `Unknown tool: ${request.params.name}` }],
        isError: true,
      };
    }

    try {
      const result =
        request.params.name === limitrumGuardTool.name
          ? await runLimitrumGuardTool(request.params.arguments, tenant?.guard)
          : await runProtectedTool(request.params.name, request.params.arguments, tenant);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      };
    } catch {
      const message = "Limitrum could not verify or complete this tool request.";
      return {
        content: [{ type: "text", text: message }],
        isError: true,
      };
    }
  });

  return server;
}
