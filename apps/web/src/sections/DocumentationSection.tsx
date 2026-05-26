import { ArrowRight, BookOpen, Bot, Cloud, Github, Server, ShieldCheck, Terminal } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';

const installFlow = `npm install -g @limitrum/cli @limitrum/mcp-server
limitrum init
limitrum bots
limitrum policy explain agent_local
limitrum policy allow api.sendgrid.com
limitrum policy approval api.stripe.com --amount-gte 500
limitrum identity generate --trust --require
limitrum policy lint
limitrum protect \\
  --action fetch \\
  --target api.sendgrid.com \\
  --amount 1 \\
  -- node -e "console.log('allowed')"
limitrum verify --action fetch --target api.github.com \\
  --identity-key .limitrum/agent_local.ed25519.private.pem \\
  --json
limitrum verify --agent-id agent_local \\
  --action stripe.charge --target api.stripe.com \\
  --amount 800 --approved-by owner@example.com \\
  --approval-id approval_123 --json
limitrum logs verify agent_local`;

const policyFile = `version: 1
defaultAgentId: agent_local
agents:
  - id: agent_local
    dailyBudgetUsd: 50
    perActionCapUsd: 100
    allowDomains:
      - api.openai.com
      - api.github.com
      - api.stripe.com
    guards:
      syscallProtection: true
      dataExfiltration: true
      destructiveActions: true
    identity:
      requireSignedIdentity: true
      trustedFingerprints:
        - sha256-public-key-fingerprint
    rules:
      - name: approval-required-for-large-payments
        effect: require_approval
        match:
          domains: [api.stripe.com]
          amountGte: 500`;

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
  target: ({ input }) => input.domain,
  amount: 1,
  execute: async (input) => sendEmail(input),
});`;

const gatewayCall = `limitrum gateway start --port 8788

curl http://localhost:8788/v1/verify-intent \\
  -H "Content-Type: application/json" \\
  -d '{"agentId":"agent_local","action":"fetch","target":"api.github.com","amount":1}'`;

const docs = [
  {
    title: 'Policy model',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/POLICY_MODEL.md',
    desc: 'Bots, allowlists, block patterns, budgets, guards, and policy-as-code.',
  },
  {
    title: 'Real project use',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/GETTING_STARTED.md',
    desc: 'Install Limitrum and protect real local commands, MCP tools, and SDK functions.',
  },
  {
    title: 'Agent stack setup',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/USE_WITH_AGENT_STACK.md',
    desc: 'Claude, Cursor, OpenAI, Gemini, Mistral, DeepSeek, Kimi, Grok, and LangChain.',
  },
  {
    title: 'HTTP gateway',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/DEPLOY_GATEWAY.md',
    desc: 'Expose the policy kernel through an HTTP verification boundary.',
  },
  {
    title: 'Governance architecture',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/GOVERNANCE_ARCHITECTURE.md',
    desc: 'Runtime interception, identity context, approvals, hard guards, and audit chains.',
  },
  {
    title: 'Policy quality',
    href: 'https://github.com/Jayden-Siete/Limitrum/blob/main/docs/GOVERNANCE_ARCHITECTURE.md#7-policy-quality',
    desc: 'Signed identities, policy linting, scenario tests, and audit verification.',
  },
];

function CodeBlock({ value }: { value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background/80 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border text-xs text-muted-foreground font-mono">
        <Terminal className="w-3.5 h-3.5" />
        copy into your project
      </div>
      <pre className="p-4 overflow-x-auto whitespace-pre-wrap break-words text-xs md:text-sm font-mono leading-relaxed text-muted-foreground">
        <code>{value}</code>
      </pre>
    </div>
  );
}

function BoundaryPrinciple({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Bot;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-border bg-card/70 p-4">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-limitrum-steel/20 bg-limitrum-steel/10">
        <Icon className="h-4 w-4 text-limitrum-steel" />
      </div>
      <div className="min-w-0">
        <div className="font-display text-base font-semibold leading-tight text-foreground">{title}</div>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

export default function DocumentationSection() {
  return (
    <section id="docs" className="relative section-padding">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-[0.78fr_1.22fr] gap-12 items-start">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-limitrum-steel/10 border border-limitrum-steel/20 text-limitrum-steel text-xs font-medium mb-6">
              <BookOpen className="w-3 h-3" />
              Documentation
            </div>
            <h2 className="heading-lg mb-6">
              Install it, define the boundary, then let agents run through it.
            </h2>
            <p className="body-lg text-muted-foreground mb-8">
              Limitrum is useful when it sits in the execution path. A model proposes a tool call, your app sends the intent to the policy kernel, and the tool only runs when Limitrum returns ALLOW.
            </p>

            <div className="grid grid-cols-1 gap-3 mb-8">
              <BoundaryPrinciple
                icon={Bot}
                title="Bots are dynamic"
                description="A bot is any agent identity: Claude MCP, billing agent, ops agent, or your app worker."
              />
              <BoundaryPrinciple
                icon={ShieldCheck}
                title="Policy is yours"
                description="Devs choose allowed domains, denied patterns, approvals, budgets, signed identities, rates, and guards."
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button asChild size="lg">
                <a href="https://github.com/Jayden-Siete/Limitrum" target="_blank" rel="noopener noreferrer">
                  <Github data-icon="inline-start" />
                  View GitHub
                </a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="https://github.com/Jayden-Siete/Limitrum/blob/main/docs/GETTING_STARTED.md" target="_blank" rel="noopener noreferrer">
                  Full docs
                  <ArrowRight data-icon="inline-end" />
                </a>
              </Button>
            </div>
          </div>

          <Card className="bg-card/80 border-border shadow-2xl">
            <CardHeader>
              <CardTitle className="text-xl">Developer quickstart</CardTitle>
              <CardDescription>
                The commands below use the published npm packages and the local policy kernel.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="install" className="gap-4">
                <TabsList className="w-full grid grid-cols-2 md:grid-cols-4 h-auto">
                  <TabsTrigger value="install" className="py-2">Install</TabsTrigger>
                  <TabsTrigger value="policy" className="py-2">Policy</TabsTrigger>
                  <TabsTrigger value="mcp" className="py-2">MCP</TabsTrigger>
                  <TabsTrigger value="sdk" className="py-2">SDK</TabsTrigger>
                </TabsList>
                <TabsContent value="install">
                  <CodeBlock value={installFlow} />
                </TabsContent>
                <TabsContent value="policy">
                  <CodeBlock value={policyFile} />
                </TabsContent>
                <TabsContent value="mcp">
                  <CodeBlock value={mcpConfig} />
                </TabsContent>
                <TabsContent value="sdk">
                  <CodeBlock value={sdkCode} />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-10">
          <Card className="bg-card/70 border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Cloud className="w-4 h-4 text-limitrum-steel" />
                Gateway path
              </CardTitle>
              <CardDescription>
                For apps that do not want to embed the SDK, call the same kernel over HTTP before execution.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CodeBlock value={gatewayCall} />
            </CardContent>
          </Card>

          <Card className="bg-card/70 border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Server className="w-4 h-4 text-limitrum-steel" />
                Repository docs
              </CardTitle>
              <CardDescription>
                Go deeper into the real install paths and source code.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-3">
                {docs.map((doc) => (
                  <a
                    key={doc.href}
                    href={doc.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-lg border border-border bg-background/60 p-4 transition-all hover:border-limitrum-steel/40"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="font-display font-semibold text-sm text-foreground">{doc.title}</div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{doc.desc}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                  </a>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
