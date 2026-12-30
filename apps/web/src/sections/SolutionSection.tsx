import { useState } from 'react';
import { Send, Search, CheckCircle, ClipboardList, Play } from 'lucide-react';

const steps = [
  { title: 'Propose', icon: Send, desc: 'The model selects a source by name. The connector looks up its URL and cost in a file you control.', example: 'read_source → robots' },
  { title: 'Verify', icon: Search, desc: 'Limitrum loads the active policy, checks the proposed destination and applies the configured rules and spending limits.', example: 'https://limitrum.com/robots.txt' },
  { title: 'Decide', icon: CheckCircle, desc: 'The gateway checks the agent’s budget, rate and domain list. A refusal or an unavailable gateway stops the call.', example: 'node limitrum.mjs report' },
  { title: 'Record', icon: ClipboardList, desc: 'The local runtime records the decision with hashes of the intent, policy and previous audit entry. You can verify the chain later.', example: 'node limitrum.mjs verify' },
  { title: 'Execute', icon: Play, desc: 'Once allowed, the connector makes an HTTPS GET without following redirects. Try it with the default policy in the self-hosted kit.', example: 'node limitrum.mjs fetch https://limitrum.com/robots.txt' },
];

export default function SolutionSection() {
  const [selected, setSelected] = useState(0);
  const step = steps[selected];
  return (
    <section id="solution" className="section-padding">
      <div className="shell">
        <div id="problem" className="section-intro">
          <p className="eyebrow">How it works</p>
          <h2 className="heading-lg">From proposal to execution</h2>
          <p className="body-lg text-muted-foreground">Follow a request for a public file through the connector included in the kit.</p>
        </div>
        <div className="execution-grid">
          <div className="execution-art" aria-hidden="true">
            <img src="/assets/layers-visual.jpg" width="1344" height="768" loading="lazy" alt="" />
            <div className="scan" style={{ top: (20 + selected * 14) + '%' }} />
          </div>
          <div>
          <div className="grid grid-cols-5" role="group" aria-label="Runtime steps">
            {steps.map((item, index) => (
              <button key={item.title} onClick={() => setSelected(index)} aria-pressed={index === selected}
                className="flex flex-col items-center gap-3 border-b-2 pb-4 text-[11px] sm:text-base font-medium text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:border-foreground">
                <item.icon size={21} />{item.title}
              </button>
            ))}
          </div>
          <div className="track"><i style={{width: (10 + selected * 20) + '%'}}/></div>
          <div aria-live="polite" className="mt-6 mx-auto max-w-2xl text-center">
            <p className="min-h-[5em] leading-relaxed text-muted-foreground">{step.desc}</p>
            <code className="block mt-3 text-sm break-words">{step.example}</code>
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}
