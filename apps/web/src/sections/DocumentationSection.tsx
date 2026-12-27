import { ArrowUpRight } from 'lucide-react';
import CodeBlock from '../components/CodeBlock';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';

const installFlow = `npm install -g @limitrum/cli @limitrum/mcp-server
limitrum init
limitrum policy allow api.github.com
limitrum policy lint
limitrum verify --agent-id agent_local \\
  --action fetch --target api.github.com \\
  --amount 1 --json
limitrum logs verify agent_local`;

const policyFile = `version: 1
defaultAgentId: agent_local
agents:
  - id: agent_local
    dailyBudgetUsd: 200
    perActionCapUsd: 100
    allowDomains:
      - api.openai.com
      - api.github.com
      - api.stripe.com
    guards:
      syscallProtection: true
      dataExfiltration: true
      destructiveActions: true
    rules:
      - name: approval-required-for-large-payments
        effect: require_approval
        match:
          domains: [api.stripe.com]
          amountGte: 50`;

const mcpConfig = `{
  "mcpServers": {
    "limitrum": {
      "command": "limitrum-mcp-server",
      "args": [],
      "env": {
        "LIMITRUM_MCP_AGENT_ID": "agent_local"
      }
    }
  }
}`;

const sdkCode = `import { LimitrumGuard, guardTool } from "@limitrum/sdk";

const guard = new LimitrumGuard();

const protectedTool = guardTool(guard, {
  agentId: "agent_local",
  toolName: "sendEmail",
  action: "sendgrid.send",
  target: () => "api.sendgrid.com",
  amount: 1,
  execute: async (input) => sendEmail(input),
});`;

const gatewayCall = `# Start the gateway in a separate terminal
limitrum gateway start --port 8788 --api-key local-dev-key

curl http://localhost:8788/v1/verify-intent \\
  -H "Content-Type: application/json" \\
  -H "X-Limitrum-API-Key: local-dev-key" \\
  -d '{"intent":{"agentId":"agent_local","action":"fetch","target":"api.github.com","amount":1}}'`;

const examples = [
  ['Install', installFlow],
  ['Policy', policyFile],
  ['MCP', mcpConfig],
  ['SDK', sdkCode],
  ['Gateway', gatewayCall],
];

const docs = [
  {
    title: 'Policy model',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/POLICY_MODEL.md',
  },
  {
    title: 'Real project use',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/GETTING_STARTED.md',
  },
  {
    title: 'Agent stack setup',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/USE_WITH_AGENT_STACK.md',
  },
  {
    title: 'HTTP gateway',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/DEPLOY_GATEWAY.md',
  },
  {
    title: 'Governance architecture',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/GOVERNANCE_ARCHITECTURE.md',
  },
  {
    title: 'Release checks',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/GOVERNANCE_RELEASE.md',
  },
];

export default function DocumentationSection() {
  return (
    <section id="docs" className="section-padding">
      <div className="shell grid lg:grid-cols-[2fr_3fr] gap-8 lg:gap-16">
        <div>
          <p className="eyebrow mb-3">Documentation</p>
          <h2 className="heading-lg mb-5">Run your first check</h2>
          <p className="text-muted-foreground leading-relaxed">
            Install the published CLI, initialize a local policy and verify a request to GitHub. The source guides cover the 0.2.0 release candidate.
          </p>
          <div className="mt-6">
            {docs.map(doc => (
              <a key={doc.href} href={doc.href} className="group flex gap-3 justify-between items-center border-t py-3 text-sm hover:underline">
                {doc.title} <ArrowUpRight size={16} className="text-limitrum-steel" />
              </a>
            ))}
          </div>
        </div>
        <Tabs defaultValue="Install" className="gap-4 min-w-0">
          <TabsList aria-label="Quickstart examples" className="flex flex-wrap w-full h-auto">
            {examples.map(([label]) => (
              <TabsTrigger key={label} value={label} className="h-auto min-h-10">{label}</TabsTrigger>
            ))}
          </TabsList>
          {examples.map(([label, value]) => (
            <TabsContent key={label} value={label}><CodeBlock value={value} /></TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}
