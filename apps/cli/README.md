# @limitrum/cli

Command-line tools for the Limitrum local policy kernel.

```bash
npm install -g @limitrum/cli
```

```bash
limitrum init
limitrum bots
limitrum policy explain agent_local
limitrum policy allow api.sendgrid.com
limitrum policy block "rm\\s+-rf"
limitrum protect --action fetch --target api.github.com --amount 1 -- node -e "console.log('allowed')"
limitrum protect --action fetch --target api.unknown-exfil.io --amount 1 -- node -e "console.log('blocked')"
limitrum doctor
```

The standalone CLI creates its local tables automatically in `~/.limitrum/limitrum.sqlite`. `limitrum init` creates a local agent, writes `limitrum.config.json`, writes `limitrum.policy.json`, and prints an MCP config for Claude Desktop / Cursor.

Useful commands:

- `limitrum init`
- `limitrum protect`
- `limitrum doctor`
- `limitrum bots`
- `limitrum mcp config`
- `limitrum gateway start`
- `limitrum verify`
- `limitrum simulate`
- `limitrum agent create <agentId>`
- `limitrum agent list`
- `limitrum policy explain [agentId]`
- `limitrum policy show <agentId>`
- `limitrum policy sync`
- `limitrum policy allow <domain>`
- `limitrum policy block <pattern>`
- `limitrum logs tail`
- `limitrum budget report`

See the main repository README for local setup.
