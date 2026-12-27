import { useState } from 'react';
import CodeBlock from '../components/CodeBlock';

type Stack = {
  name: string;
  label: string;
  description: string;
  command: string;
  code: string;
};

const stacks: Stack[] = [
  {
    name: 'Claude / Cursor',
    label: 'MCP',
    description: 'Connect Limitrum as an MCP server and expose protected tools directly inside agent clients.',
    command: 'npm install -g @limitrum/cli @limitrum/mcp-server\nlimitrum init\nlimitrum policy allow api.github.com\nlimitrum doctor\nlimitrum-mcp-server',
    code: `{
  "mcpServers": {
    "limitrum": {
      "command": "limitrum-mcp-server",
      "args": [],
      "env": {
        "LIMITRUM_MCP_AGENT_ID": "agent_local"
      }
    }
  }
}`,
  },
  {
    name: 'OpenAI',
    label: 'tool_calls',
    description: 'Wrap OpenAI-style tool calls before your app executes the function.',
    command: 'npm install @limitrum/sdk @limitrum/db @limitrum/cli\nnpx limitrum init',
    code: `import { LimitrumGuard, withLimitrum } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedOpenAI = withLimitrum(openai, guard, {
  agentId: "agent_local"
});`,
  },
  {
    name: 'Microsoft',
    label: 'AgentMesh',
    description: 'In the release candidate checkout, run the Microsoft AgentMesh preview checks locally before the Limitrum policy checks.',
    command: 'pnpm install --frozen-lockfile\npnpm validate:microsoft',
    code: `import { AgentMeshClient } from "@microsoft/agent-governance-sdk";
import { LimitrumGuard, withMicrosoftGovernance } from "@limitrum/sdk";

const agentId = "agent_local";
const client = AgentMeshClient.create(agentId, {
  capabilities: ["tool:quote"],
  policyRules: [{ action: "tool:quote", effect: "allow" }]
});
const guard = withMicrosoftGovernance(
  new LimitrumGuard(), { agentId, client }
);`,
  },
  {
    name: 'Gemini',
    label: 'functionCall',
    description: 'Normalize Gemini function calls into Limitrum intents before execution.',
    command: 'npm install @limitrum/sdk @limitrum/db @limitrum/cli\nnpx limitrum init',
    code: `import { LimitrumGuard, withLimitrumGemini } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedGemini = withLimitrumGemini(gemini, guard, {
  agentId: "agent_local"
});`,
  },
  {
    name: 'Compatible APIs',
    label: 'DeepSeek · Kimi · Grok',
    description: 'Use one adapter for OpenAI-compatible providers and custom gateways.',
    command: 'npm install @limitrum/sdk @limitrum/db @limitrum/cli\nnpx limitrum init',
    code: `import { LimitrumGuard, withLimitrumOpenAICompatible } from "@limitrum/sdk";

const guard = new LimitrumGuard();
const protectedModel = withLimitrumOpenAICompatible(client, guard, {
  agentId: "agent_local",
  provider: "deepseek"
});`,
  },
];

export default function IntegrationsSection() {
  const [active, setActive] = useState(0);
  const stack = stacks[active];

  return (
    <section id="integrations" className="relative section-padding">
      <div className="shell">
        <div className="section-intro">
          <p className="eyebrow">Integrations</p>
          <h2 className="heading-lg">Connect your agent stack</h2>
          <p className="body-lg text-muted-foreground">Choose an adapter to see how your application can check a tool call before the handler runs.</p>
        </div>
        <div className="mx-auto max-w-5xl rounded-xl border bg-card overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-5 border-b" role="group" aria-label="Integration examples">
            {stacks.map((item, index) => (
              <button
                key={item.name}
                type="button"
                onClick={() => setActive(index)}
                aria-pressed={active === index}
                className="p-3 text-left text-muted-foreground transition-colors hover:bg-muted last:col-span-2 lg:last:col-span-1 aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:shadow-[inset_0_-2px_var(--limitrum-steel)]"
              >
                <span className="block text-sm font-semibold">{item.name}</span>
                <span className="block text-[11px] font-mono mt-1">{item.label}</span>
              </button>
            ))}
          </div>
          <div key={stack.name} className="grid md:grid-cols-2 gap-4 p-4 sm:p-6">
            <p className="md:col-span-2 text-sm text-muted-foreground leading-relaxed">{stack.description}</p>
            <CodeBlock label="Setup" value={stack.command} />
            <CodeBlock label="Example" value={stack.code} />
          </div>
        </div>
      </div>
    </section>
  );
}
