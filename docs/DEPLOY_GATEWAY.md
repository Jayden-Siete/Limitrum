# Deploy The Limitrum Gateway

The gateway is the cloud/runtime entry point for applications that cannot run the SDK in-process.

It exposes:

- `GET /health`
- `GET /v1/openapi.json`
- `POST /v1/verify-intent`
- `GET /sse`
- `POST /messages?sessionId=...`

Use it when your app, workflow engine, backend, or agent runtime needs to call Limitrum over HTTP before executing a tool.

## Local Gateway

Install:

```bash
npm install -g @limitrum/cli @limitrum/mcp-server
```

Initialize a policy:

```bash
limitrum init --allowlist "api.github.com,api.openai.com,api.anthropic.com,api.stripe.com"
```

Start the gateway:

```bash
limitrum gateway start --port 8788 --api-key local-dev-key
```

Verify a real intent:

```bash
curl -s http://localhost:8788/v1/verify-intent \
  -H "Content-Type: application/json" \
  -H "X-Limitrum-API-Key: local-dev-key" \
  -d '{"intent":{"agentId":"agent_local","action":"fetch","target":"api.github.com","amount":1}}'
```

## Docker

```bash
docker compose -f docker-compose.gateway.yml up --build
```

Set an API key:

```bash
LIMITRUM_GATEWAY_API_KEY=change-me docker compose -f docker-compose.gateway.yml up --build
```

The default Docker image stores SQLite data in `/data/limitrum.sqlite`.

## Cloud Deploy

Any platform that can run a Node container can host the gateway:

- Fly.io
- Render
- Railway
- Google Cloud Run
- AWS ECS/Fargate
- Azure Container Apps
- a VM with Docker

Required environment variables:

```bash
MCP_TRANSPORT=sse
PORT=8788
LIMITRUM_GATEWAY_API_KEY=your-secret-key
LIMITRUM_DB_PATH=/data/limitrum.sqlite
```

For a remote LibSQL/Turso-style store:

```bash
DATABASE_URL=libsql://...
DATABASE_AUTH_TOKEN=...
```

## Runtime Contract

Your app should call the gateway before execution:

```text
agent proposes action
  -> POST /v1/verify-intent
  -> ALLOW: execute tool
  -> BLOCK: do not execute tool
```

The gateway is enforcement infrastructure. It is only effective when tool execution is wired to wait for the verdict.
