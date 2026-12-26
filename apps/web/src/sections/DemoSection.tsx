import { useState } from 'react';
import { CheckCircle2, Download, RotateCcw, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { evaluatePolicyRules, type PolicyRule } from '../../../../packages/sdk/src/policyRules';

const samples = [
  { label: 'Small charge', target: 'api.stripe.com', amount: '24' },
  { label: 'Needs approval', target: 'api.stripe.com', amount: '75' },
  { label: 'Over budget', target: 'api.stripe.com', amount: '120' },
  { label: 'Unknown host', target: 'unknown.example', amount: '5' },
];

const rules: PolicyRule[] = [
  { name: 'action-cap', effect: 'deny', match: { amountGt: 100 }, description: 'The charge exceeds the $100 limit.' },
  { name: 'review', effect: 'require_approval', match: { targets: ['api.stripe.com'], amountGte: 50 },
    description: 'A reviewer must approve charges of $50 or more.' },
  { name: 'billing', effect: 'allow', match: { targets: ['api.stripe.com'] }, description: 'The billing host and amount match your policy.' },
  { name: 'default-deny', effect: 'deny', match: {}, description: 'Only api.stripe.com is registered for billing.' },
];

export default function DemoSection() {
  const [target, setTarget] = useState(samples[0].target);
  const [amount, setAmount] = useState(samples[0].amount);
  function choose(sample: typeof samples[number]) {
    setTarget(sample.target);
    setAmount(sample.amount);
  }
  const host = target.trim().toLowerCase();
  const valid = !!host && /^\d{1,8}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0;
  const intent = { agentId: 'billing-agent', action: 'stripe.createCharge', target: host, amount: Number(amount) };
  const result = valid && evaluatePolicyRules({ rules, ...intent, targetHost: host, metadataString: '' });
  const match = result && result.matched ? result : null;
  const review = match?.rule.effect === 'require_approval';
  const Icon = !match || review ? ShieldQuestion : match.blocked ? ShieldAlert : CheckCircle2;
  const label = !match ? 'Check input' : review ? 'Approval required' : match.blocked ? 'Blocked' : 'Allowed';
  const color = !match || review ? 'text-amber-300' : match.blocked ? 'text-rose-300' : 'text-emerald-300';
  const evidence = JSON.stringify({ mode: 'browser-rules-only', intent, rules, result: match }, null, 2);
  return (
    <section id="demo" className="relative section-padding">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs uppercase tracking-widest text-limitrum-steel font-medium mb-4">Interactive policy lab</p>
        <h2 className="heading-lg mb-4">Would this charge go through?</h2>
        <p className="body-lg text-muted-foreground max-w-2xl mb-8">
          Edit a proposal to run four SDK rules in your browser. No payment, API key or network request.
        </p>
        <div className="grid md:grid-cols-2 rounded-2xl border border-border bg-card overflow-hidden shadow-xl">
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold">Payment proposal</span>
              <button type="button" onClick={() => choose(samples[0])} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <RotateCcw size={14}/> Reset
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {samples.map(sample => <button key={sample.label} type="button" onClick={() => choose(sample)}
                aria-pressed={target === sample.target && amount === sample.amount}
                className="rounded-full border border-border px-3 py-2 text-xs hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background">
                {sample.label}
              </button>)}
            </div>
            <label className="block text-sm font-medium">Destination host
              <input value={target} onChange={e => setTarget(e.target.value)} maxLength={253} spellCheck={false}
                className="block w-full mt-2 p-3 rounded-lg border border-border bg-background font-mono" />
            </label>
            <label className="block text-sm font-medium">Amount in USD
              <input value={amount} onChange={e => setAmount(e.target.value)} maxLength={11} inputMode="decimal"
                className="block w-full mt-2 p-3 rounded-lg border border-border bg-background font-mono" />
            </label>
            <p className="text-xs leading-relaxed text-muted-foreground">Only api.stripe.com is allowed. Review starts at $50. The maximum is $100.</p>
          </div>
          <div className="bg-[#101723] p-6 sm:p-8 text-slate-100 flex flex-col gap-6">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-sky-300" /> LOCAL EVALUATION
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className={`flex items-center gap-3 text-2xl font-semibold ${color}`}><Icon />{label}</div>
              <p className="mt-2 text-sm text-slate-300">{match?.reason ?? 'Enter a host and a positive amount with up to two decimal places.'}</p>
            </div>
            <ol className="font-mono text-sm divide-y divide-slate-700">
              {rules.map((rule, index) => <li key={rule.name} className={`flex justify-between py-2 ${rule === match?.rule ? color : 'text-slate-400'}`}>
                <span>0{index + 1} / {rule.name}</span>
                <span>{rule === match?.rule ? 'matched' : !match || index > rules.indexOf(match.rule) ? '—' : 'no match'}</span>
              </li>)}
            </ol>
            {match && <a download="limitrum-decision.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(evidence)}
              className="inline-flex items-center gap-2 text-sm hover:underline mt-auto"><Download size={16}/> Export rules and verdict</a>}
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">This lab evaluates ordered rules only. Run <code>pnpm validate:runtime</code> for database, budget and gateway checks.</p>
      </div>
    </section>
  );
}
