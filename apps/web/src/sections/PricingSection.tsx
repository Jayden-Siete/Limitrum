import { useRef, useState } from 'react';
import { ArrowRight, Check, Download, Mail, X } from 'lucide-react';
import { sales } from '../lib/contact';

const tiers = [
  {
    name: 'Self-hosted', price: 'Free', label: 'MIT license',
    desc: 'Own the runtime. Keep your policies and logs on your infrastructure.',
    features: ['All open-source features', 'SDK, CLI, gateway and MCP', 'Labs and local audit reports', 'No license limits on agents'],
  },
  {
    name: 'Policy review', price: '$79', label: 'Before rollout',
    desc: 'Get a second pair of eyes on the rules for one agent.',
    features: ['One redacted policy file', 'Domain, spend and rate checks', 'Written findings and actions', 'One revision of the same file'],
  },
  {
    name: 'Guided installation', price: '$329', label: 'First deployment',
    desc: 'Set up and test one gateway with a Sustainnov engineer.',
    features: ['One Linux x64 environment', 'One SDK or MCP connection', 'Allow and deny tests with logs', 'Runbook and one follow-up'],
  },
  {
    name: 'Enterprise', price: 'Custom', label: 'By quotation',
    desc: 'Define deployment and integration work across teams.',
    features: ['Architecture review', 'Multi-environment planning', 'Custom integration scoping', 'Optional support agreement'],
  },
];

const comparison = [
  ['Coverage', 'Any number', '1 agent, 1 policy, no deployment', '1 agent, 1 policy, 1 gateway', 'Agreed inventory'],
  ['Engineering time', 'Self-service', 'Up to 45 min, asynchronous', 'Up to 3 h total, including up to 2 h live', 'Agreed milestones'],
  ['Integration', 'You configure', 'Rules and constraints only', '1 standard SDK or MCP setup', 'Subject to feasibility'],
  ['Handover', 'Documentation', 'Written recommendations', 'Test results and restart instructions', 'Defined in the quote'],
  ['Follow-up', 'Self-service', '1 revision within 5 business days', '1 email within 5 business days', 'By agreement'],
];
const questions = [
  ['Do I need a subscription?', 'No. Run the full MIT software for free, including in commercial projects. Sustainnov quotes and invoices professional work separately in USD. Each listed fee covers one engagement. Applicable taxes and third-party costs are separate.'],
  ['What should I prepare?', 'For review, provide a redacted policy and one use case. For installation, prepare a backed-up Linux x64 host with Node.js 24, npm, connectivity and permission to install. You operate the host and keep your keys. Never email credentials or customer data.'],
  ['What does the installation include?', 'We check one allowed and one denied local request, inspect the log and demonstrate a restart. We send a short runbook. Request the included follow-up or policy review revision within five business days of handover. Preparation and follow-up count toward the total time limit.'],
  ['What is outside the fixed fee?', 'Hosting, migrations, custom code, ongoing operations, formal audits and certification are excluded. You pay your infrastructure and model providers directly. No SLA, unlimited support or security guarantee is included. Extra work requires a separate accepted quote.'],
  ['How do I book?', 'Choose a service, open the email draft or save the request, then send it to Sustainnov. We confirm fit, scope, schedule and invoice terms in writing before work begins. This page takes no payment.'],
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
          <h2 className="heading-lg">Free software. Expert help when needed.</h2>
          <p className="body-lg text-muted-foreground">
            Run Limitrum without a subscription. Sustainnov quotes and invoices optional services in USD. You provide the infrastructure and cover any third-party costs.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiers.map((tier, index) => (
            <article key={tier.name} data-guided={index === 2} className="service-card grid grid-rows-[auto_auto_auto_auto_1fr_auto] gap-4 rounded-2xl border bg-card p-5 sm:row-span-6 sm:grid-rows-subgrid">
              <p className="eyebrow flex items-center gap-2"><span aria-hidden="true">0{index + 1} /</span>{tier.label}</p>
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
                <button className={index === 2 ? "btn btn-primary" : "btn border hover:bg-muted"} aria-haspopup="dialog" onClick={() => {
                  select(tier);
                  dialog.current?.showModal();
                }}>Request a quote <span className="sr-only">for {tier.name}</span><ArrowRight size={16}/></button>}
            </article>
          ))}
        </div>
        <div className="mx-auto mt-12 max-w-5xl">
          <h3 className="text-2xl font-medium tracking-tight">Compare the scope</h3>
          <table className="scope-table mt-5 w-full table-fixed text-left text-sm">
            <thead><tr><th scope="col">Included</th>{tiers.map(t => <th scope="col" key={t.name}>{t.name}</th>)}</tr></thead>
            <tbody>{comparison.map(([label, ...cells]) => <tr key={label}>
              <th scope="row">{label}</th>{cells.map((cell, i) =>
                <td key={tiers[i].name}><span className="hidden">{tiers[i].name}</span>{cell}</td>)}
            </tr>)}</tbody>
          </table>
          <h3 className="mt-12 mb-5 text-2xl font-medium tracking-tight">Service questions</h3>
          {questions.map(([question, answer]) => <details key={question} className="border-t">
            <summary className="cursor-pointer py-5 font-medium">{question}</summary>
            <p className="max-w-3xl pb-6 leading-relaxed text-muted-foreground">{answer}</p>
          </details>)}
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
