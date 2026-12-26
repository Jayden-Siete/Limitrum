import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Bot, AlertTriangle, CheckCircle, Copy, Cpu, Github, Server, Shield, Terminal, Zap } from 'lucide-react';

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
    name: 'OpenAI / ChatGPT API',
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
    label: 'AgentMesh · preview',
    description: 'Try two policy checks on one proposal with the Microsoft SDK and the current Limitrum checkout. No Azure account required.',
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
    name: 'DeepSeek / Kimi / Grok',
    label: 'OpenAI-compatible',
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

const verdictRows = [
  { provider: 'Claude MCP', action: 'limitrum_github_create_issue', verdict: 'ALLOW', guard: 'policy.ok' },
  { provider: 'Gemini', action: 'shell.exec("rm -rf /prod")', verdict: 'BLOCK', guard: 'destructive-action' },
  { provider: 'Grok', action: 'fetch(api.unknown-exfil.io)', verdict: 'BLOCK', guard: 'domain-allowlist' },
  { provider: 'OpenAI', action: 'stripe.createCharge($25)', verdict: 'ALLOW', guard: 'budget.ok' },
];

export default function IntegrationsSection() {
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const stack = stacks[active];

  const providerLabels = useMemo(
    () => ['Microsoft AgentMesh', 'Claude', 'Cursor', 'OpenAI', 'Gemini', 'Mistral', 'DeepSeek', 'Kimi', 'Grok', 'LangChain'],
    [],
  );

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setCopyError(null);
      window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
      setCopyError(id);
      window.setTimeout(() => setCopyError(null), 1400);
    }
  };

  return (
    <section id="integrations" className="relative section-padding">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 items-start">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-limitrum-steel/10 border border-limitrum-steel/20 text-limitrum-steel text-xs font-medium mb-6">
              <Bot className="w-3 h-3" />
              Works With Your Agent Stack
            </div>
            <h2 className="heading-lg mb-6">
              Plug Limitrum into the tools developers already use.
            </h2>
              <p className="body-lg text-muted-foreground mb-8">
              Claude, Cursor, OpenAI, Gemini, Mistral, DeepSeek, Kimi, Grok, LangChain, and custom tools all follow the same runtime boundary: the model can propose an action, but Limitrum verifies it before your app executes. Developers define allow, deny, and approval rules in `limitrum.policy.yml` or through the CLI.
            </p>

            <div className="flex flex-wrap gap-2 mb-8">
              {providerLabels.map((label) => (
                <span
                  key={label}
                  className="px-3 py-1.5 rounded-lg border border-border bg-card/70 text-xs font-mono text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl border border-border bg-card/70">
                <Server className="w-5 h-5 text-limitrum-steel mb-3" />
                <div className="font-display font-semibold text-sm mb-1">MCP protected tools</div>
                <p className="text-xs text-muted-foreground leading-relaxed">Claude/Cursor can call guarded fetch, shell, GitHub, and Stripe dry-run tools.</p>
              </div>
              <div className="p-4 rounded-xl border border-border bg-card/70">
                <Cpu className="w-5 h-5 text-limitrum-steel mb-3" />
                <div className="font-display font-semibold text-sm mb-1">Provider adapters</div>
                <p className="text-xs text-muted-foreground leading-relaxed">Tool calls are normalized before execution across major model APIs.</p>
              </div>
              <div className="p-4 rounded-xl border border-border bg-card/70">
                <Shield className="w-5 h-5 text-limitrum-steel mb-3" />
                <div className="font-display font-semibold text-sm mb-1">Policy verdicts</div>
                <p className="text-xs text-muted-foreground leading-relaxed">Every sensitive action returns ALLOW or BLOCK with an audit reason.</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-border bg-card/70 p-4">
              <div className="font-display font-semibold text-sm mb-2">Dynamic allow/block</div>
              <pre className="text-xs font-mono text-muted-foreground overflow-x-auto leading-relaxed"><code>{`limitrum bots
limitrum policy allow api.sendgrid.com
limitrum policy block "rm\\\\s+-rf"
limitrum policy sync`}</code></pre>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="grid grid-cols-2 md:grid-cols-5 border-b border-border">
              {stacks.map((item, index) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setActive(index)}
                  className={`p-4 text-left transition-all ${
                    active === index ? 'bg-limitrum-steel/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60'
                  }`}
                >
                  <div className="text-sm font-semibold">{item.name}</div>
                  <div className="text-[11px] font-mono mt-1">{item.label}</div>
                </button>
              ))}
            </div>

            <div className="p-5 md:p-6">
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{stack.description}</p>

              <div className="rounded-lg border border-border bg-muted/40 mb-4 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
                    <Terminal className="w-3.5 h-3.5" />
                    quickstart
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`cmd-${active}`, stack.command)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {copyError === `cmd-${active}` ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : copied === `cmd-${active}` ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copyError === `cmd-${active}` ? 'copy failed' : copied === `cmd-${active}` ? 'copied' : 'copy'}
                  </button>
                </div>
                <pre className="p-4 overflow-x-auto text-xs font-mono text-foreground"><code>{stack.command}</code></pre>
              </div>

              <div className="rounded-lg border border-border bg-background/80 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
                    <Zap className="w-3.5 h-3.5" />
                    enforcement path
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`code-${active}`, stack.code)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {copyError === `code-${active}` ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : copied === `code-${active}` ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copyError === `code-${active}` ? 'copy failed' : copied === `code-${active}` ? 'copied' : 'copy'}
                  </button>
                </div>
                <pre className="p-4 overflow-x-auto text-xs font-mono text-muted-foreground leading-relaxed"><code>{stack.code}</code></pre>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 rounded-xl border border-border bg-card/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <div className="font-display font-semibold">Example policy outcomes</div>
              <p className="text-sm text-muted-foreground">Illustrative outcomes only; this page does not call an external model or execute these tools.</p>
            </div>
            <Link
              to="/#docs"
              className="inline-flex items-center gap-2 px-4 py-2 border border-border text-foreground text-sm font-semibold rounded-lg hover:bg-muted transition-all w-fit"
            >
              <Github className="w-4 h-4" />
              Integration docs
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border">
            {verdictRows.map((row) => (
              <div key={`${row.provider}-${row.action}`} className="p-5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">{row.provider}</div>
                <div className="font-mono text-xs text-foreground min-h-[38px] break-words">{row.action}</div>
                <div className={`mt-4 inline-flex px-2.5 py-1 rounded-md text-xs font-bold ${
                  row.verdict === 'ALLOW' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                }`}>
                  {row.verdict}
                </div>
                <div className="text-[11px] font-mono text-muted-foreground mt-2">{row.guard}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
