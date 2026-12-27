import {
  DollarSign, Globe, Gauge, RefreshCw,
  Shield, Trash2, Lock, MessageSquareWarning, PenTool
} from 'lucide-react';

const guards = [
  { name: 'Budget Caps', desc: 'Enforce daily and per-action spending limits on LLM usage and third-party services.', icon: DollarSign },
  { name: 'Domain Allowlists', desc: 'Block API calls to untrusted domains. Only pre-approved endpoints can receive requests.', icon: Globe },
  { name: 'Rate Limits', desc: 'Prevent abuse by throttling the number of actions an agent can take per minute or hour.', icon: Gauge },
  { name: 'Loop Detection', desc: 'Block repeated calls when they reach the configured loop threshold.', icon: RefreshCw },
  { name: 'Syscall Protection', desc: 'Check proposed actions for shell commands and process launches.', icon: Shield },
  { name: 'Destructive Actions', desc: 'Flag actions and targets that match destructive operation patterns.', icon: Trash2 },
  { name: 'Data Exfiltration', desc: 'Restrict outbound calls to external destinations under your policy.', icon: Lock },
  { name: 'Prompt Injection', desc: 'Detect known prompt injection patterns and jailbreak attempts in incoming messages.', icon: MessageSquareWarning },
  { name: 'Custom Patterns', desc: 'Match action names and destinations against your own patterns.', icon: PenTool },
];

export default function GuardsSection() {
  return (
    <section id="guards" className="section-padding">
      <div className="shell">
        <div className="section-intro">
          <p className="eyebrow">Policy guards</p>
          <h2 className="heading-lg">What the kernel checks</h2>
          <p className="body-lg text-muted-foreground">Configure checks for each agent. They apply to actions your application routes through Limitrum.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
          {guards.map(guard => (
            <div key={guard.name} className="flex gap-4 border-t py-6">
              <guard.icon className="mt-0.5 shrink-0 text-limitrum-steel" size={21} />
              <div>
                <h3 className="font-semibold mb-2">{guard.name}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{guard.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
