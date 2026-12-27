import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Bot, CheckCircle2, Github, ShieldCheck, ShieldAlert, ShieldQuestion, Terminal } from 'lucide-react';
import { evaluateProposal, samples } from '../lib/policyDemo';
import ParticleBackground from './ParticleBackground';

export default function HeroSection() {
  const [sample, setSample] = useState(samples[0]);
  const { label, match } = evaluateProposal(sample.target, sample.amount);
  const review = match?.rule.effect === 'require_approval';
  const Verdict = review ? ShieldQuestion : match?.blocked ? ShieldAlert : CheckCircle2;
  const color = review ? 'text-amber-300' : match?.blocked ? 'text-rose-300' : 'text-emerald-300';

  return (
    <section className="hero relative isolate overflow-hidden border-b">
      <ParticleBackground />
      <div className="shell grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="mx-auto max-w-xl text-center lg:text-left">
          <p className="eyebrow mb-5">Open source · v0.2.0-rc.1</p>
          <h1 className="heading-xl">The policy kernel for <span className="text-gradient">AI agents</span></h1>
          <p className="body-lg mt-6 text-muted-foreground">
            Check tool calls against budgets, allowed domains and approval rules before your agent acts. Trace each decision in the audit log.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link className="btn btn-primary" to="/lab">Try Labs <ArrowRight size={17} /></Link>
            <a className="btn border bg-background hover:bg-muted" href="https://github.com/Jayden-Siete/Limitrum/tree/release/limitrum-0.2.0-rc.1">
              <Github size={17} /> GitHub
            </a>
          </div>
        </div>

        <div className="console mx-auto w-full max-w-xl overflow-hidden rounded-2xl text-slate-100">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4 font-mono text-[11px] sm:text-xs text-slate-300">
            <span className="flex items-center gap-2"><Terminal size={17} /> Policy preview</span>
            <span>Simulation</span>
          </div>
          <div className="p-5 sm:p-7">
            <div key={sample.label} className="flex items-center justify-between gap-3" aria-hidden="true">
              <Bot /><span className="trace" /><ShieldCheck className="text-sky-300" />
              <span className="trace" /><Verdict className={color} />
            </div>
            <div className="my-6 space-y-2 text-xs sm:text-sm font-mono">
              <p className="text-slate-400">billing-agent</p>
              <p>stripe.createCharge(<span className="text-sky-200">${sample.amount}</span>)</p>
              <p className="text-slate-300">→ {sample.target}</p>
            </div>
            <div className="border-t border-white/10 pt-5" aria-live="polite" aria-atomic="true">
              <div key={sample.label} className="verdict-in">
                <strong className={`flex items-center gap-2 text-xl ${color}`}><Verdict size={20} />{label}</strong>
                <p className="mt-1 min-h-10 text-sm leading-5 text-slate-300">{match?.reason}</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2" role="group" aria-label="Try a charge amount">
              {samples.slice(0, 3).map(item => (
                <button type="button" key={item.amount} aria-pressed={item === sample} onClick={() => setSample(item)}
                  className="flex-1 rounded-lg border border-white/20 py-2.5 text-sm font-medium hover:bg-white/10 aria-pressed:bg-slate-100 aria-pressed:text-slate-950">
                  ${item.amount}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
