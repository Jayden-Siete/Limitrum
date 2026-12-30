import { useState } from 'react';
import CodeBlock from '../components/CodeBlock';

type Stack = {
  name: string;
  label: string;
  description: string;
  command: string;
  code: string;
};

const start = `# In the extracted kit
npm ci --ignore-scripts
node limitrum.mjs setup
node limitrum.mjs start`;
const stacks: Stack[] = [
  {
    name: 'Claude / Cursor',
    label: 'MCP',
    description: 'Run setup first. Add this server to your MCP client with the absolute path to the extracted kit. The read_source tool can fetch only entries from your sources.json that pass the gateway policy.',
    command: start,
    code: `{
  "mcpServers": {
    "limitrum": {
      "command": "node",
      "args": ["/path/to/limitrum.mjs", "mcp"]
    }
  }
}`,
  },
  {
    name: 'OpenAI',
    label: 'tool_calls',
    description: 'Use the supplied tool definition with your existing Chat Completions client. Dispatch each completed call in the trusted host application.',
    command: start,
    code: `import { tool, dispatch } from "./tools.mjs";

const tools = [{ type: "function", function: {
  name: tool.name, description: tool.description,
  parameters: tool.inputSchema
} }];

async function runCalls(message) {
  const results = [];
  for (const call of message.tool_calls ?? []) {
    results.push(await dispatch(call));
  }
  return results;
}`,
  },
  {
    name: 'Gemini',
    label: 'functionCalls',
    description: 'Pass the function declarations to your Gemini client. The connector resolves each source and checks its cost and destination before fetching data.',
    command: start,
    code: `import { tool, dispatch } from "./tools.mjs";

const tools = [{ functionDeclarations: [{
  name: tool.name, description: tool.description,
  parametersJsonSchema: tool.inputSchema
}] }];

async function runCalls(response) {
  for (const call of response.functionCalls ?? []) {
    console.log(await dispatch(call));
  }
}`,
  },
  {
    name: 'Anthropic',
    label: 'tool_use',
    description: 'Register the tool on your Messages request. Pass complete tool_use blocks to the connector and return the results to your client.',
    command: start,
    code: `import { tool, dispatch } from "./tools.mjs";

const tools = [{
  name: tool.name, description: tool.description,
  input_schema: tool.inputSchema
}];

async function runCalls(message) {
  for (const block of message.content) {
    if (block.type === "tool_use") {
      console.log(await dispatch(block));
    }
  }
}`,
  },
  {
    name: 'Microsoft',
    label: 'AgentMesh',
    description: 'In the source checkout, validate the optional AgentMesh preview integration. The shared SDK can run Microsoft checks before the Limitrum policy checks.',
    command: 'pnpm install --frozen-lockfile\npnpm validate:microsoft',
    code: `import { AgentMeshClient } from "@microsoft/agent-governance-sdk";
import { withMicrosoftGovernance } from "@limitrum/sdk";

function addGovernance(guard, agentId) {
  const client = AgentMeshClient.create(agentId, {
    capabilities: ["tool:read_source"],
    policyRules: [{ action: "tool:read_source", effect: "allow" }]
  });
  return withMicrosoftGovernance(guard, { agentId, client });
}`,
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
          <p className="body-lg text-muted-foreground">Use the kit with MCP or a model client you already run. The OpenAI format also works with compatible providers. Provider fees depend on your account.</p>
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
          <div className="link-line" aria-hidden="true" style={{transform: 'translateX(' + (active*100) + '%)'}}/>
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
