import { ArrowUpRight, Check } from 'lucide-react';

const tiers = [
  {
    name: 'Open source',
    price: 'Free',
    desc: 'Run the MIT-licensed kernel on your own infrastructure.',
    features: ['TypeScript SDK and CLI', 'Local policy and audit store', 'MCP server and HTTP gateway'],
    cta: 'Get started',
    href: '#docs',
  },
  {
    name: 'Developer Cloud',
    price: '$49',
    desc: 'Proposed managed access for individual developers.',
    features: ['Hosted verification API', '50,000 checks per month', 'Usage dashboard'],
    cta: 'Ask about access',
    href: 'mailto:contact@limitrum.com?subject=Limitrum%20Developer%20Cloud',
  },
  {
    name: 'Team',
    price: '$249',
    desc: 'Proposed shared workspace for teams running multiple agents.',
    features: ['Shared policies', '500,000 checks per month', 'Audit exports'],
    cta: 'Ask about Team',
    href: 'mailto:contact@limitrum.com?subject=Limitrum%20Team',
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    desc: 'Discuss your deployment and support requirements.',
    features: ['Private deployment options', 'Identity integration', 'Security and support review'],
    cta: 'Contact sales',
    href: 'mailto:contact@limitrum.com?subject=Limitrum%20Enterprise',
  },
];

export default function PricingSection() {
  return (
    <section id="pricing" className="section-padding">
      <div className="shell">
        <div className="section-intro">
          <p className="eyebrow">Pricing</p>
          <h2 className="heading-lg">Free to self-host</h2>
          <p className="body-lg text-muted-foreground">
            The open-source core is available today. Hosted plans, prices in USD and usage limits are proposals. Contact us to confirm availability and terms.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {tiers.map(tier => (
            <article key={tier.name} className="rounded-xl border bg-card p-6 grid grid-rows-[auto_auto_auto_1fr_auto] sm:row-span-5 sm:grid-rows-subgrid gap-5">
              <h3 className="text-lg font-semibold">{tier.name}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{tier.desc}</p>
              <p className="font-display font-semibold text-3xl">
                {tier.price}
                {tier.price.startsWith('$') && <span className="text-sm font-normal text-muted-foreground"> / month</span>}
              </p>
              <ul className="space-y-3 border-t pt-5">
                {tier.features.map(feature => (
                  <li key={feature} className="flex gap-2 text-sm">
                    <Check size={16} className="mt-0.5 shrink-0 text-limitrum-steel" />{feature}
                  </li>
                ))}
              </ul>
              <a href={tier.href} className={tier.price === 'Free' ? 'btn btn-primary' : 'btn border hover:bg-muted'}>
                {tier.cta} <ArrowUpRight size={16} />
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
