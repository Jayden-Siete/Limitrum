import { useRef, useState } from 'react';
import { ArrowRight, Check, Download, Mail, X } from 'lucide-react';
import { sales } from '../lib/contact';

const tiers = [
  {
    name: 'Self-hosted',
    price: 'Free',
    desc: 'Run Limitrum on your own hardware under the MIT license.',
    features: ['SDK, CLI and gateway', 'Offline policy editor', 'Local audit reports'],
  },
  {
    name: 'Policy review',
    price: '$49',
    desc: 'Have Sustainnov review one agent policy before deployment.',
    features: ['One policy file', 'Budget and domain checks', 'Written recommendations'],
  },
  {
    name: 'Guided installation',
    price: '$249',
    desc: 'Set up the gateway on your infrastructure with Sustainnov.',
    features: ['One installation', 'Help applying your policy', 'Verification of the first calls'],
  },
  {
    name: 'Enterprise',
    price: 'On request',
    desc: 'Plan a deployment around your organization’s requirements.',
    features: ['Multiple environments', 'Integration planning', 'Support scope agreed by quote'],
  },
];

export default function PricingSection() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(tiers[1]);
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const subject = `Limitrum · Quote request · ${selected.name}`;
  const rate = selected.price.startsWith('$') ? `${selected.price} USD, one time` : 'Custom quote';
  const body = [
    'Hello Sustainnov,', '', `Please send me a quote for Limitrum — ${selected.name}.`,
    `Listed price: ${rate}`, company.trim() && `Organization: ${company.trim()}`, message.trim(), '', 'Thank you.',
  ].join('\r\n');
  const mailto = `mailto:${sales}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <section id="pricing" className="section-padding">
      <div className="shell">
        <div className="section-intro">
          <p className="eyebrow">Pricing</p>
          <h2 className="heading-lg">Free to self-host</h2>
          <p className="body-lg text-muted-foreground">
            Run Limitrum without a subscription. Sustainnov quotes and invoices optional services in USD. You provide the infrastructure and cover any third-party costs.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiers.map((tier, index) => (
            <article key={tier.name} className="grid grid-rows-[auto_auto_auto_1fr_auto] gap-5 rounded-xl border bg-card p-6 sm:row-span-5 sm:grid-rows-subgrid">
              <h3 className="text-lg font-semibold">{tier.name}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{tier.desc}</p>
              <p className="font-display text-3xl font-semibold">
                {tier.price}
                {tier.price.startsWith('$') && <span className="text-sm font-normal text-muted-foreground"> USD · once</span>}
              </p>
              <ul className="space-y-3 border-t pt-5">
                {tier.features.map(feature => <li key={feature} className="flex gap-2 text-sm">
                  <Check size={16} className="mt-0.5 shrink-0 text-limitrum-steel" />{feature}
                </li>)}
              </ul>
              {index === 0 ? <a className="btn btn-primary" href="#download">Get the kit <Download size={16}/></a> :
                <button className="btn border hover:bg-muted" aria-haspopup="dialog" onClick={() => {
                  select(tier);
                  dialog.current?.showModal();
                }}>Request a quote <span className="sr-only">for {tier.name}</span><ArrowRight size={16}/></button>}
            </article>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">Questions about the scope? <a className="underline underline-offset-4" href={`mailto:${sales}`}>{sales}</a></p>
        <dialog ref={dialog} aria-labelledby="quote-heading" className="m-auto max-h-[90dvh] w-[min(92%,30rem)] rounded-2xl border bg-card p-5 text-foreground shadow-xl backdrop:bg-black/60 sm:p-7">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Sustainnov · Quote request</p>
            <button className="grid size-10 place-items-center rounded-lg hover:bg-muted" onClick={() => dialog.current?.close()} aria-label="Close"><X size={20}/></button>
          </div>
          <h3 id="quote-heading" className="mt-3 text-2xl font-semibold">{selected.name}</h3>
          <p className="mt-2 text-sm">{rate}</p>
          <label className="mt-6 block text-sm">Organization (optional)
            <input className="field mt-2" autoComplete="organization" value={company} onChange={e => setCompany(e.target.value)} maxLength={80}/>
          </label>
          <label className="mt-4 block text-sm">What do you need? (optional)
            <textarea rows={3} className="field mt-2" maxLength={350} placeholder="Your stack, goals and timeline" value={message} onChange={e => setMessage(e.target.value)}/>
          </label>
          <p className="my-4 text-sm leading-6 text-muted-foreground">Leave out passwords, keys and client data. Review and send the request in your email app, or save it and email it to <strong>{sales}</strong>.</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-primary grow" href={mailto}><Mail size={16}/> Open email app</a>
            <a className="btn grow border hover:bg-muted" href={`data:text/plain;charset=utf-8,${encodeURIComponent(sales + '\r\n' + subject + '\r\n\r\n' + body)}`} download="limitrum-quote-request.txt"><Download size={16}/> Save request</a>
          </div>
        </dialog>
      </div>
    </section>
  );
}
