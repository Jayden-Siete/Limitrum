import { useState } from 'react';
import { Send, Search, CheckCircle, ClipboardList, Play } from 'lucide-react';

const steps = [
  { title: 'Propose', icon: Send, desc: 'The agent proposes a tool call. Your application validates its arguments and supplies the trusted identity, destination and cost.', example: 'billing-agent → stripe.createCharge' },
  { title: 'Verify', icon: Search, desc: 'Limitrum loads the active policy, checks the proposed destination and applies the configured rules and spending limits.', example: 'api.stripe.com · $24 of $100 allowed per action' },
  { title: 'Decide', icon: CheckCircle, desc: 'The kernel returns a verdict and a reason. A missing approval blocks execution until a reviewer authorizes a new request.', example: 'Allowed · below the $50 review threshold' },
  { title: 'Record', icon: ClipboardList, desc: 'The local runtime records the decision with hashes of the intent, policy and previous audit entry. You can verify the chain later.', example: 'limitrum logs verify billing-agent' },
  { title: 'Execute', icon: Play, desc: 'Your application calls the registered handler only after an allowed verdict. A refusal or error keeps the handler from running.', example: 'if (verdict.allowed) await execute()' },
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
          <p className="body-lg text-muted-foreground">A model can propose a payment. Your application decides whether to send it. Follow a $24 charge through the runtime.</p>
        </div>
        <div className="mx-auto max-w-4xl">
          <div className="grid grid-cols-5" role="group" aria-label="Runtime steps">
            {steps.map((item, index) => (
              <button key={item.title} onClick={() => setSelected(index)} aria-pressed={index === selected}
                className="flex flex-col items-center gap-3 border-b-2 pb-4 text-[11px] sm:text-base font-medium text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:border-foreground">
                <item.icon size={21} />{item.title}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="mt-6 mx-auto max-w-2xl text-center">
            <p className="min-h-[5em] leading-relaxed text-muted-foreground">{step.desc}</p>
            <code className="block mt-3 text-sm break-words">{step.example}</code>
          </div>
        </div>
      </div>
    </section>
  );
}
