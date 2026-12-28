# Deploy The Limitrum Gateway

See [model connections and tenant isolation](MODELS_AND_TENANTS.md) for the source checkout’s optional HTTP model connectors, per-tenant databases, setup commands and tests.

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

The compose file builds the gateway from this checkout, binds the published port to loopback and requires a nonempty `LIMITRUM_GATEWAY_API_KEY`. Supply it from your secret store. With a new local volume, initialize a **demo only** policy once before testing.

```bash
docker compose -f docker-compose.gateway.yml build
docker compose -f docker-compose.gateway.yml run --rm limitrum-gateway node packages/db/dist/seed.js
docker compose -f docker-compose.gateway.yml up
```

The gateway initializes the schema in `/data/limitrum.sqlite` at startup. An empty policy store rejects actions. Seeding resets demo policies, so keep it away from live data. The image runs as the node user and uses libSQL. See [the integration guide](GOVERNANCE_RELEASE.md) for action restrictions.

## Cloud Deploy

For the multi-tenant profile use [the persistent-storage deployment guide](RELEASE_OPERATIONS.md). The following container platforms are potential options for the single-gateway profile with durable storage configured separately. A serverless filesystem is ephemeral.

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
LIMITRUM_GATEWAY_HOST=0.0.0.0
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
