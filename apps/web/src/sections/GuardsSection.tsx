import { useState } from 'react';
import { Link } from 'react-router';
import {
  DollarSign, Globe, Gauge, RefreshCw,
  Shield, Trash2, Lock, MessageSquareWarning, PenTool
} from 'lucide-react';

const guards = [
  { name: 'Budget Caps', desc: 'Limit the cost your application declares per call and per UTC day.', icon: DollarSign },
  { name: 'Domain Allowlists', desc: 'Block API calls to untrusted domains. Allowed domains include their subdomains.', icon: Globe },
  { name: 'Rate Limits', desc: 'Prevent abuse by throttling the number of actions an agent can take per minute.', icon: Gauge },
  { name: 'Loop Detection', desc: 'Block repeated calls when they reach the configured loop threshold.', icon: RefreshCw },
  { name: 'Syscall Protection', desc: 'Check proposed actions for shell commands and process launches.', icon: Shield },
  { name: 'Destructive Actions', desc: 'Flag actions and targets that match destructive operation patterns.', icon: Trash2 },
  { name: 'Data Exfiltration', desc: 'Restrict outbound calls to external destinations under your policy.', icon: Lock },
  { name: 'Prompt Injection', desc: 'Detect known prompt injection patterns and jailbreak attempts in incoming messages.', icon: MessageSquareWarning },
  { name: 'Custom Patterns', desc: 'Match action names and destinations against your own patterns.', icon: PenTool },
];

export default function GuardsSection() {
  const [active, select] = useState(0);
  const FocusIcon = guards[active].icon;
  return (
    <section id="guards" className="section-padding">
      <div className="shell">
        <div className="policy-intro">
          <div className="space-y-5">
            <p className="eyebrow">Policy guards</p>
            <h2 className="heading-lg">What the kernel checks</h2>
            <p className="body-lg text-muted-foreground">Configure checks for each agent. They apply to actions your application routes through Limitrum.</p>
            <Link to="/lab" className="inline-block font-medium underline underline-offset-4">Open Limitrum Labs</Link>
          </div>
          <div className="aperture">
            <svg viewBox="0 0 580 310" aria-hidden="true">
              <defs><linearGradient id="alloy"><stop stopColor="#818893"/><stop offset=".3" stopColor="#fff"/><stop offset=".7" stopColor="#737b8a"/><stop offset="1" stopColor="#d3dbea"/></linearGradient></defs>
              <path d="M10 144H570" stroke="currentColor" opacity=".3"/>
              <path className="intent" d="M12 144H220M360 144H568" stroke="#4579ff" strokeWidth="3" strokeDasharray="34 185"/>
              <g transform="translate(290 144)">
                <circle r="123" stroke="url(#alloy)" strokeWidth="7" fill="none"/>
                <circle className="rotor" r="109" fill="none" stroke="currentColor" strokeDasharray="1 7" strokeWidth="9"/>
                <circle r="91" fill="none" stroke="url(#alloy)" strokeWidth="21"/>
                <circle r="74" fill="none" stroke="#467cff" strokeWidth="5" strokeDasharray="48 417" style={{transform:'rotate('+(active*40-109)+'deg)'}}/>
                <circle r="66" fill="hsl(var(--background))" stroke="currentColor" strokeOpacity=".3"/>
                <FocusIcon x="-23" y="-23" width="46" height="46" strokeWidth="1.3"/>
              </g>
              <g fill="currentColor" fontSize="14" letterSpacing="2" textAnchor="middle">
                <text x="80" y="125">INTENT</text><text x="501" y="125">VERDICT</text>
              </g>
            </svg>
            <p aria-live="polite">{guards[active].name}</p>
          </div>

        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
          {guards.map((guard, index) => (
            <button key={guard.name} className="guard flex gap-4 text-left" aria-pressed={active === index}
              onPointerEnter={e => { if (e.pointerType === 'mouse') select(index); }}
              onClick={() => select(index)} onFocus={() => select(index)}>
              <guard.icon className="mt-0.5 shrink-0 text-limitrum-steel" size={21} />
              <span>
                <span className="block font-semibold mb-2">{guard.name}</span>
                <span className="text-sm text-muted-foreground leading-relaxed">{guard.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
