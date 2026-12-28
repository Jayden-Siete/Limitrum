import { loadTenants } from "../tenants.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { handleGatewayRequest, isAuthorized, type GatewayResponse } from "../http/gateway.js";
import { createLimitrumMcpServer } from "../server.js";

const maxGatewayBodyBytes = 1_000_000;

function sendGatewayResponse(res: ServerResponse, response: GatewayResponse) {
  res.writeHead(response.status, response.headers);
  res.end(response.body);
}

async function readRequestBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > maxGatewayBodyBytes) {
      throw new Error("Request body exceeds 1MB limit.");
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function runSseTransport(port: number) {
  const host = process.env.LIMITRUM_GATEWAY_HOST ?? "127.0.0.1";
  const key = process.env.LIMITRUM_GATEWAY_API_KEY;
  const manifest = process.env.LIMITRUM_TENANTS_FILE;
  if (manifest !== undefined && (key || process.env.LIMITRUM_API_URL)) {
    throw Error("Tenant mode cannot use a shared gateway key or a shared upstream API");
  }
  const tenants = manifest === undefined ? undefined : await loadTenants(manifest);
  if (!tenants && host !== "127.0.0.1" && !key?.trim()) {
    throw new Error("Set LIMITRUM_GATEWAY_API_KEY before exposing the gateway.");
  }
  const transports = new Map<string, { transport: SSEServerTransport; owner?: string }>();

  const httpServer = createServer(async (req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (req.method === "POST" && Number(req.headers["content-length"]) > maxGatewayBodyBytes) {
      res.writeHead(413).end();
      return;
    }
    const protectedPath = ["/v1/verify-intent", "/sse", "/messages"].includes(url.pathname);
    if (protectedPath && (req.headers.origin || (!tenants && !key && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "")))) {
      res.writeHead(403).end();
      return;
    }
    if (protectedPath && ["authorization", "x-limitrum-api-key"].some(k => (req.headersDistinct[k]?.length ?? 0) > 1)) {
      res.writeHead(401).end();
      return;
    }
    const tenant = tenants?.authenticate(req.headers);
    if (protectedPath && (tenants ? !tenant : !isAuthorized(req.headers as Record<string, string>, key))) {
      res.writeHead(401).end();
      return;
    }

    if (protectedPath && tenant) {
      try {
        if (!await tenant.admit()) {
          res.writeHead(429, { "Retry-After": "60" }).end();
          return;
        }
      } catch {
        res.writeHead(503, { "Retry-After": "2" }).end();
        return;
      }
    }
    if (url.pathname === "/" || url.pathname === "/health" || url.pathname === "/v1/openapi.json" || url.pathname === "/v1/verify-intent") {
      try {
        const response = await handleGatewayRequest({
          method: req.method ?? "GET",
          pathname: url.pathname,
          headers: req.headers as Record<string, string | undefined>,
          body: req.method === "POST" ? await readRequestBody(req) : undefined,
        }, { guard: tenant?.guard });

        if (response) {
          sendGatewayResponse(res, response);
          return;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Gateway request failed.";
        res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "request_too_large", message }));
        return;
      }
    }

    if (req.method === "GET" && url.pathname === "/mcp/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, service: "limitrum-mcp-server", transport: "sse" }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/sse") {
      const sessions = [...transports.values()].filter(s => s.owner === tenant?.id).length;
      if (sessions >= (tenant ? 8 : 64)) {
        res.writeHead(503).end();
        return;
      }
      let server;
      try {
        server = createLimitrumMcpServer(tenant);
      } catch {
        res.writeHead(503).end();
        return;
      }
      const transport = new SSEServerTransport("/messages", res);
      transports.set(transport.sessionId, { transport, owner: tenant?.id });
      res.on("close", () => {
        transports.delete(transport.sessionId);
      });
      await server.connect(transport).catch(() => res.destroy());
      return;
    }

    if (req.method === "POST" && url.pathname === "/messages") {
      const sessionId = url.searchParams.get("sessionId");
      if (!sessionId) {
        res.writeHead(400);
        res.end("Missing sessionId");
        return;
      }

      const session = transports.get(sessionId);
      if (!session || session.owner !== tenant?.id) {
        res.writeHead(404);
        res.end("SSE transport session not found");
        return;
      }

      await session.transport.handlePostMessage(req, res).catch(() => res.destroy());
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  httpServer.once("close", () => tenants?.close());
  await new Promise<void>((resolve, reject) => {
    const failed = (error: Error) => { tenants?.close(); reject(error); };
    httpServer.once("error", failed);
    httpServer.listen(port, host, () => {
      httpServer.off("error", failed);
      resolve();
    });
  });
  return httpServer;
}
