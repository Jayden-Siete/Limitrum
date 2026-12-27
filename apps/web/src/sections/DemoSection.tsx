import { useState } from 'react';
import { CheckCircle2, Download, RotateCcw, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { evaluateProposal, rules, samples } from '../lib/policyDemo';

export default function DemoSection() {
  const [target, setTarget] = useState(samples[0].target);
  const [amount, setAmount] = useState(samples[0].amount);
  function choose(sample: typeof samples[number]) {
    setTarget(sample.target);
    setAmount(sample.amount);
  }
  const { intent, match, label, validAmount } = evaluateProposal(target, amount);
  const review = match?.rule.effect === 'require_approval';
  const Icon = !match || review ? ShieldQuestion : match.blocked ? ShieldAlert : CheckCircle2;
  const color = !match || review ? 'text-amber-300' : match.blocked ? 'text-rose-300' : 'text-emerald-300';
  const evidence = JSON.stringify({ mode: 'browser-rules-only', intent, rules, result: match }, null, 2);
  return (
    <section id="demo" className="relative">
      <div className="max-w-5xl mx-auto">
        <p className="eyebrow mb-3">Limitrum Labs</p>
        <h1 className="heading-lg mb-4">Would this charge go through?</h1>
        <p className="body-lg text-muted-foreground max-w-2xl mb-8">
          Change the amount or destination to see which rule applies. This demo runs locally in your browser and never sends a payment.
        </p>
        <p aria-hidden="true" className="md:hidden mb-3 text-sm font-semibold sticky top-[65px] py-2 bg-background z-10">
          Verdict · {label}
        </p>
        <div className="grid md:grid-cols-2 rounded-2xl border border-border bg-card overflow-hidden shadow-xl">
          <div className="p-4 sm:p-7 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold">Payment proposal</span>
              <button type="button" onClick={() => choose(samples[0])} className="flex items-center gap-2 min-h-10 text-sm text-muted-foreground hover:text-foreground">
                <RotateCcw size={14}/> Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {samples.map(sample => <button key={sample.label} type="button" onClick={() => choose(sample)}
                aria-pressed={target === sample.target && amount === sample.amount}
                className="rounded-lg border border-border px-1 min-h-11 text-sm hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background">
                {sample.label}
              </button>)}
            </div>
            <label className="block text-sm font-medium">Destination host
              <input value={target} onChange={e => setTarget(e.target.value)} aria-invalid={!intent.target} maxLength={253} spellCheck={false}
                className="block text-base w-full mt-2 p-3 rounded-lg border border-border bg-background font-mono" />
            </label>
            <label className="block text-sm font-medium">Amount in USD
              <input value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={!validAmount} maxLength={11} inputMode="decimal"
                className="block text-base w-full mt-2 p-3 rounded-lg border border-border bg-background font-mono" />
            </label>
            <p className="text-sm leading-relaxed text-muted-foreground">Only api.stripe.com is allowed. Review starts at $50. The maximum is $100.</p>
          </div>
          <div className="bg-[#101723] p-4 sm:p-7 text-slate-100 flex flex-col gap-6">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-sky-300" /> LOCAL EVALUATION
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className={`flex items-center gap-3 text-xl sm:text-2xl font-semibold ${color}`}><Icon />{label}</div>
              <p className="mt-2 text-sm text-slate-300">{match?.reason ?? 'Enter a host and a positive amount with up to two decimal places.'}</p>
            </div>
            <ol className="font-mono text-xs sm:text-sm divide-y divide-slate-700">
              {rules.map((rule, index) => <li key={rule.name} className={`flex justify-between py-2 ${rule === match?.rule ? color : 'text-slate-400'}`}>
                <span>0{index + 1} / {rule.name}</span>
                <span>{rule === match?.rule ? 'matched' : !match || index > rules.indexOf(match.rule) ? '—' : 'no match'}</span>
              </li>)}
            </ol>
            {match && <a download="limitrum-decision.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(evidence)}
              className="inline-flex items-center gap-2 text-sm hover:underline mt-auto min-h-10"><Download size={16}/> Export rules and verdict</a>}
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">The first matching rule decides the outcome. The full runtime also checks agent identity, spending history and other configured guards.</p>
      </div>
    </section>
  );
}
