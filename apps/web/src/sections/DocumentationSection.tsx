import { DownloadKit } from './HeroSection';
import { ArrowUpRight } from 'lucide-react';
import CodeBlock from '../components/CodeBlock';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';

const examples = [
  ['Install', `# Inside the extracted kit, with Node.js 24 LTS
npm ci --ignore-scripts
node limitrum.mjs setup
node limitrum.mjs start`],
  ['Run', `# In a second terminal, in the same folder
# The default policy allows limitrum.com
node limitrum.mjs fetch https://limitrum.com/robots.txt

# This destination is outside the default policy
node limitrum.mjs fetch https://example.org/

# Inspect both decisions
node limitrum.mjs verify
node limitrum.mjs report`],
  ['Policy', `# Download limitrum.policy.json from Labs
# Save it beside limitrum.mjs
# Stop the gateway and keep the same agent ID
node limitrum.mjs setup limitrum.policy.json
node limitrum.mjs start`],
  ['Client', `// Save as read.mjs beside limitrum.mjs
// Run with node read.mjs
import { protectedGet } from './client.mjs';

const response = await protectedGet(
  'https://limitrum.com/robots.txt'
);
if (!response.ok) throw Error(response.statusText);
console.log(await response.text());`],
  ['Gateway', `# From a POSIX shell with the default agent
curl -sS http://127.0.0.1:8788/v1/verify-intent \\
  -H "Authorization: Bearer $(cat .limitrum/gateway.key)" \\
  -H "Content-Type: application/json" \\
  -d '{"intent":{"agentId":"agent_local","action":"http.get","target":"limitrum.com","amount":0}}'

# A decision is recorded. Your trusted app must
# check allowed === true before executing.`],
];

const docs = [
  { title: 'Self-hosted kit guide', href: 'https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/distribution/README.md' },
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
            <a href="#download" className="underline underline-offset-4">Download the kit</a> and unzip it. Start the gateway, then use the Run tab to make a real HTTPS request and open your audit report. The default policy allows zero-cost calls to limitrum.com and its subdomains.
          </p>
          <div className="mt-6">
            {docs.map(doc => (
              <a key={doc.href} href={doc.href} className="group flex gap-3 justify-between items-center border-t py-3 text-sm hover:underline">
                {doc.title} <ArrowUpRight size={16} className="text-limitrum-steel" />
              </a>
            ))}
          </div>
        </div>
        <div className="space-y-8">
          <DownloadKit />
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
      </div>
    </section>
  );
}
