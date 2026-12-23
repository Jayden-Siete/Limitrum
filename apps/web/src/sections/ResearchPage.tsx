import { useState } from 'react';
import { Link } from 'react-router';
import { useHashScroll } from '../hooks/useHashScroll';
import { useSeo } from '../hooks/useSeo';
import Navigation from './Navigation';
import {
  Download,
  ExternalLink,
  FileText,
  Github,
  Quote,
  Scale,
  AlertTriangle,
  Check,
  Copy,
} from 'lucide-react';

const SOFTWARE_DOI = '10.5281/zenodo.25489968';
const REPORT_DOI = '10.5281/zenodo.25544034';
const REPORT_CONCEPT_DOI = '10.5281/zenodo.25544033';
const ORCID = 'https://orcid.org/0009-0002-9232-8259';
const GITHUB = 'https://github.com/Jayden-Siete/Limitrum';
const NPM = 'https://www.npmjs.com/package/@limitrum/sdk';
const GOOGLE_SCHOLAR = 'https://scholar.google.com/citations?user=p3GOUIQAAAAJ';
const SUSTAINNOV = 'https://sustainnov.net';
const REPORT_SHA256 = 'AE4C1A2B3C9E7168A771BB251DC9F08CA7036A92A0247576FD9DB34CD0417887';
const REPORT_SIZE_BYTES = 1023050;
const REPORT_PAGES = 23;

const figures = [
  { id: 'fig_a', file: 'fig_a_context_boundaries.png', title: 'Context & boundaries', desc: 'System context and trust boundaries.' },
  { id: 'fig_b', file: 'fig_b_package_deps.png', title: 'Package dependencies', desc: 'Dependency surface across SDK, DB, MCP server, CLI.' },
  { id: 'fig_c', file: 'fig_c_guard_pipeline.png', title: 'Guard pipeline', desc: 'Exact source-verified guard execution order.' },
  { id: 'fig_d', file: 'fig_d_sequence_diagram.png', title: 'Sequence diagram', desc: 'End-to-end authorization sequence.' },
  { id: 'fig_e', file: 'fig_e_policy_semantics.png', title: 'Policy semantics', desc: 'Deterministic policy evaluation and rule precedence.' },
  { id: 'fig_f', file: 'fig_f_state_transitions.png', title: 'State transitions', desc: 'Agent and intent state machine.' },
  { id: 'fig_g', file: 'fig_g_crypto_identity.png', title: 'Cryptography & identity', desc: 'Ed25519 signing, verification, and trust.' },
  { id: 'fig_h', file: 'fig_h_approval_workflow.png', title: 'Approval workflow', desc: 'Human-in-the-loop approval lifecycle.' },
  { id: 'fig_i', file: 'fig_i_audit_chain.png', title: 'Audit chain', desc: 'Hash-chained, tamper-evident audit log.' },
  { id: 'fig_j', file: 'fig_j_sdk_integration.png', title: 'SDK integration', desc: 'SDK integration surfaces.' },
  { id: 'fig_k', file: 'fig_k_mcp_architecture.png', title: 'MCP architecture', desc: 'Model Context Protocol architecture.' },
  { id: 'fig_l', file: 'fig_l_gateway_deployment.png', title: 'Gateway deployment', desc: 'HTTP gateway deployment topology.' },
  { id: 'fig_m', file: 'fig_m_deployment_topologies.png', title: 'Deployment topologies', desc: 'Deployment topologies and reference architectures.' },
  { id: 'fig_n', file: 'fig_n_security_responsibility.png', title: 'Security responsibility', desc: 'Security responsibility matrix.' },
];

const researchGraph = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'TechArticle',
      '@id': 'https://limitrum.com/research#report',
      headline:
        'Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents',
      abstract:
        'Formal Authorization Model, Exact Source-Verified Guard Pipeline, Integration Surfaces, Security Boundaries, and Open Research Perspectives.',
      author: { '@id': 'https://limitrum.com/research#author' },
      license: 'https://creativecommons.org/licenses/by/4.0/',
      version: '2.0',
      datePublished: '2026-12-22',
      dateModified: '2026-12-22',
      identifier: 'TR-LIMITRUM-2.0',
      doi: '10.5281/zenodo.25544034',
      url: 'https://doi.org/10.5281/zenodo.25544034',
      inLanguage: 'en',
      isAccessibleForFree: true,
      isPartOf: {
        '@type': 'Publication',
        name: 'Sustainnov Technical Report Series',
        url: 'https://doi.org/10.5281/zenodo.25544033',
      },
      keywords: ['agentic AI', 'runtime governance', 'policy engine', 'authorization', 'AI safety'],
      description:
        'Independent technical research report (not formally peer-reviewed) documenting the Limitrum authorization model and guard pipeline.',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://limitrum.com/research#software',
      name: 'Limitrum',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Cross-platform',
      author: { '@id': 'https://limitrum.com/research#author' },
      license: 'https://opensource.org/licenses/MIT',
      url: 'https://limitrum.com/',
      downloadUrl: 'https://www.npmjs.com/package/@limitrum/sdk',
      softwareVersion: '0.1.5',
      description:
        'Policy kernel for verifying autonomous AI agent actions before execution.',
      sameAs: [
        'https://github.com/Jayden-Siete/Limitrum',
        'https://www.npmjs.com/package/@limitrum/sdk',
      ],
    },
    {
      '@type': 'Person',
      '@id': 'https://limitrum.com/research#author',
      name: 'Jay Ess Agba',
      jobTitle: 'Founder and Independent Researcher',
      affiliation: {
        '@type': 'Organization',
        '@id': 'https://limitrum.com/research#organization',
        name: 'Sustainnov',
        url: 'https://sustainnov.net',
      },
      sameAs: [
        ORCID,
        GOOGLE_SCHOLAR,
        GITHUB,
        'https://jayden-siete.github.io',
      ],
    },
    {
      '@type': 'Organization',
      '@id': 'https://limitrum.com/research#organization',
      name: 'Sustainnov',
      url: 'https://sustainnov.net',
      founder: { '@id': 'https://limitrum.com/research#author' },
    },
  ],
};

const RESEARCH_JSON_LD = JSON.stringify(researchGraph);

export default function ResearchPage() {
  useSeo({
    title: 'Research & Publications — Limitrum',
    description:
      'Limitrum research software (v0.1.5, MIT) and the 23-page technical research report v2.0 (CC BY 4.0), with DOIs, citations, and official architecture figures.',
    path: '/research',
    type: 'article',
    image: '/og-image.png',
    imageAlt: 'Limitrum: an enforcement-first policy kernel for autonomous AI agents.',
    jsonLd: RESEARCH_JSON_LD,
    publishedTime: '2026-12-22T00:00:00Z',
    modifiedTime: '2026-12-22T00:00:00Z',
  });

  useHashScroll((id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setCopyError(null);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
      setCopyError(key);
      setTimeout(() => setCopyError(null), 2000);
    }
  }

  const apaSoftware =
    'Agba, J. E. (2026). Limitrum: Policy kernel for autonomous AI agents (Version 0.1.5) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25489968';

  const apaReport =
    'Agba, J. E. (2026). Limitrum: Architecture and implementation of a runtime governance kernel for autonomous AI agents (Version 2.0) [Technical report]. Sustainnov. https://doi.org/10.5281/zenodo.25544034';

  const bibtexSoftware = `@software{agba2026limitrum_sw,
  author = {Agba, Jay Ess},
  title = {Limitrum: Policy Kernel for Autonomous AI Agents},
  version = {0.1.5},
  year = {2026},
  publisher = {Zenodo},
  doi = {10.5281/zenodo.25489968},
  url = {https://doi.org/10.5281/zenodo.25489968},
  license = {MIT}
}`;

  const bibtexReport = `@report{agba2026limitrum_tr,
  author = {Agba, Jay Ess},
  title = {Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents},
  subtitle = {Formal Authorization Model, Exact Source-Verified Guard Pipeline, Integration Surfaces, Security Boundaries, and Open Research Perspectives},
  institution = {Sustainnov},
  type = {Technical Report},
  series = {Sustainnov Technical Report Series},
  number = {TR-LIMITRUM-2.0},
  version = {2.0},
  year = {2026},
  doi = {10.5281/zenodo.25544034},
  url = {https://doi.org/10.5281/zenodo.25544034},
  license = {CC BY 4.0}
}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navigation />
      <main className="relative z-10 pt-24">
        <header className="border-b border-border/50 bg-gradient-to-b from-muted/40 to-background">
          <div className="max-w-5xl mx-auto px-6 md:px-12 lg:px-20 py-16">
            <div className="flex items-center gap-2 mb-6">
              <Link to="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                &larr; Back to site
              </Link>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border text-xs text-muted-foreground mb-6">
              <Scale className="w-3.5 h-3.5" /> Independent technical research report &mdash; not formally peer-reviewed
            </div>
            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Research &amp; Publications
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed max-w-3xl">
              Limitrum is an open-source policy kernel for deterministic runtime governance of autonomous AI
              agents. This page presents the archived software release and the accompanying technical research
              report that documents its authorization model, guard pipeline, integration surfaces, and security
              boundaries.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <a
                href={`https://doi.org/${REPORT_DOI}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-foreground text-background text-sm font-semibold rounded-lg hover:opacity-90 transition-all"
              >
                <FileText className="w-4 h-4" /> View report (DOI)
              </a>
              <a
                href={`https://doi.org/${SOFTWARE_DOI}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-border text-foreground text-sm font-semibold rounded-lg hover:bg-muted transition-all"
              >
                <Github className="w-4 h-4" /> Software (DOI)
              </a>
            </div>
          </div>
        </header>

        <div className="max-w-5xl mx-auto px-6 md:px-12 lg:px-20 py-16 space-y-20">
          {/* Publications */}
          <section id="publications">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-2">Publications</h2>
            <p className="text-muted-foreground mb-8">Two distinct resources: the research software and the technical report.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Software */}
              <article className="rounded-xl border border-border bg-card p-6 flex flex-col">
                <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-md bg-muted text-xs font-medium mb-4">
                  Research software &middot; MIT
                </div>
                <h3 className="font-display text-xl font-semibold mb-2">Limitrum: Policy Kernel for Autonomous AI Agents</h3>
                <p className="text-sm text-muted-foreground mb-4">Archived version v0.1.5 &middot; Published 2026-12-21 &middot; Resource type: Software</p>
                <dl className="text-sm space-y-1.5 mb-4">
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">DOI</dt><dd className="font-mono text-right break-words"><a href={`https://doi.org/${SOFTWARE_DOI}`} target="_blank" rel="noopener noreferrer" className="text-foreground underline-offset-2 hover:underline">{SOFTWARE_DOI}</a></dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">License</dt><dd>MIT</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Author</dt><dd>Jay Ess Agba</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Affiliation</dt><dd>Sustainnov</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2 mt-auto">
                  <a href={`https://doi.org/${SOFTWARE_DOI}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors">
                    <ExternalLink className="w-3.5 h-3.5" /> Zenodo
                  </a>
                  <a href={NPM} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors">
                    npm SDK
                  </a>
                </div>
              </article>

              {/* Report */}
              <article className="rounded-xl border border-border bg-card p-6 flex flex-col">
                <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-md bg-muted text-xs font-medium mb-4">
                  Technical research report &middot; CC BY 4.0 &middot; Not peer-reviewed
                </div>
                <h3 className="font-display text-xl font-semibold mb-2">
                  Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents
                </h3>
                <p className="text-sm text-muted-foreground mb-1">
                  Subtitle: Formal Authorization Model, Exact Source-Verified Guard Pipeline, Integration Surfaces,
                  Security Boundaries, and Open Research Perspectives
                </p>
                <p className="text-sm text-muted-foreground mb-4">Version 2.0 &middot; Report ID TR-LIMITRUM-2.0 &middot; 23 pages &middot; Published 2026-12-22</p>
                <dl className="text-sm space-y-1.5 mb-4">
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">DOI</dt><dd className="font-mono text-right break-words"><a href={`https://doi.org/${REPORT_DOI}`} target="_blank" rel="noopener noreferrer" className="text-foreground underline-offset-2 hover:underline">{REPORT_DOI}</a></dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Concept DOI</dt><dd className="font-mono text-right break-words"><a href={`https://doi.org/${REPORT_CONCEPT_DOI}`} target="_blank" rel="noopener noreferrer" className="text-foreground underline-offset-2 hover:underline">{REPORT_CONCEPT_DOI}</a></dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">License</dt><dd>CC BY 4.0</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Author</dt><dd>Jay Ess Agba, Sustainnov</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2 mt-auto">
                  <a href={`https://doi.org/${REPORT_DOI}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors">
                    <ExternalLink className="w-3.5 h-3.5" /> Zenodo
                  </a>
                  <a href={GITHUB} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors">
                    <Github className="w-3.5 h-3.5" /> GitHub
                  </a>
                </div>
              </article>
            </div>
          </section>

          {/* Author */}
          <section id="author" className="border-t border-border/50 pt-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-6">Author &amp; affiliation</h2>
            <div className="flex flex-col md:flex-row md:items-center gap-6">
              <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center text-2xl font-display font-semibold">JA</div>
              <div className="space-y-2">
                <p className="font-semibold">Jay Ess Agba</p>
                <p className="text-sm text-muted-foreground">Author and creator of Limitrum &middot; Sustainnov</p>
                <div className="flex flex-wrap gap-4 text-sm">
                  <a href={ORCID} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors">
                    ORCID {ORCID}
                  </a>
                  <a href={GITHUB} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors">
                    <Github className="w-3.5 h-3.5" /> GitHub
                  </a>
                  <a href="https://jayden-siete.github.io" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors">
                    Personal site
                  </a>
                  <a href={GOOGLE_SCHOLAR} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors">
                    Google Scholar
                  </a>
                  <a href={SUSTAINNOV} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors">
                    Sustainnov
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Citations */}
          <section id="citations" className="border-t border-border/50 pt-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-2">How to cite</h2>
            <p className="text-muted-foreground mb-8">APA and BibTeX references for each publication.</p>

            <div className="space-y-8">
              {[
                { key: 'sw-apa', label: 'Software — APA', text: apaSoftware },
                { key: 'sw-bib', label: 'Software — BibTeX', text: bibtexSoftware },
                { key: 'tr-apa', label: 'Report — APA', text: apaReport },
                { key: 'tr-bib', label: 'Report — BibTeX', text: bibtexReport },
              ].map((c) => (
                <div key={c.key} className="rounded-xl border border-border p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold">
                      <Quote className="w-4 h-4 text-muted-foreground" /> {c.label}
                    </span>
                    <button
                      onClick={() => copy(c.text, c.key)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors"
                    >
                      {copyError === c.key ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : copied === c.key ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      {copyError === c.key
                        ? 'Copy failed'
                        : copied === c.key
                          ? 'Copied'
                          : 'Copy'}
                    </button>
                  </div>
                  <pre className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words font-mono">{c.text}</pre>
                </div>
              ))}
            </div>
          </section>

          {/* Figures */}
          <section id="figures" className="border-t border-border/50 pt-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-2">Official architecture figures</h2>
            <p className="text-muted-foreground mb-6">
              Extracted from the technical report (v2.0). The full report, including all figures, is available via
              the DOI above.
            </p>

            <div className="rounded-xl border border-border overflow-hidden mb-8">
              <iframe
                title="Limitrum technical report v2.0 (PDF)"
                src="/assets/research/report.pdf"
                className="w-full h-[640px] bg-muted/30"
                loading="lazy"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-border bg-card">
                <div className="min-w-0">
                  <div className="text-sm text-muted-foreground">
                    Limitrum Technical Report v2.0 — Editorial ({REPORT_PAGES} pages, {(REPORT_SIZE_BYTES / 1024 / 1024).toFixed(1)} MB)
                  </div>
                  <button
                    type="button"
                    onClick={() => copy(REPORT_SHA256, 'pdf-hash')}
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Copy the PDF SHA-256 fingerprint"
                  >
                    {copyError === 'pdf-hash' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : copied === 'pdf-hash' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copyError === 'pdf-hash'
                      ? 'Copy failed'
                      : copied === 'pdf-hash'
                        ? 'Copied SHA-256'
                        : 'Copy SHA-256'}
                  </button>
                  <div className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{REPORT_SHA256}</div>
                </div>
                <div className="flex gap-2">
                  <a href="/assets/research/report.pdf" download className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-foreground text-background rounded-lg hover:opacity-90 transition-all">
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </a>
                  <a href={`https://doi.org/${REPORT_DOI}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors">
                    <ExternalLink className="w-3.5 h-3.5" /> Zenodo record
                  </a>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {figures.map((f) => (
                <figure key={f.id} className="rounded-lg border border-border p-3">
                  <img
                    src={`/assets/research/figures/${f.file}`}
                    alt={`${f.title} (${f.id})`}
                    className="w-full h-auto rounded-md border border-border bg-white"
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption className="pt-3">
                    <div className="font-mono text-xs text-muted-foreground mb-1">{f.id}</div>
                    <div className="font-semibold text-sm mb-1">{f.title}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>

          {/* Status, licenses, limits */}
          <section id="status" className="border-t border-border/50 pt-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-6">Status, licenses &amp; limits</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-border p-5">
                <h3 className="font-semibold mb-3 inline-flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Peer-review status</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  The technical report is an independent research report, not formally peer-reviewed. The software
                  release is an archived research artifact. Neither should be cited as a journal article or as
                  peer-reviewed publication.
                </p>
              </div>
              <div className="rounded-xl border border-border p-5">
                <h3 className="font-semibold mb-3 inline-flex items-center gap-2"><Scale className="w-4 h-4" /> Licenses</h3>
                <ul className="text-sm text-muted-foreground space-y-1.5">
                  <li>Software: MIT (see <a className="text-foreground underline" href={`${GITHUB}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">LICENSE</a>)</li>
                  <li>Report: CC BY 4.0 (attribution permitted)</li>
                </ul>
              </div>
              <div className="rounded-xl border border-border p-5 md:col-span-2">
                <h3 className="font-semibold mb-3">Scientific &amp; technical limits</h3>
                <ul className="text-sm text-muted-foreground space-y-1.5 list-disc pl-5">
                  <li>Local, offline evaluation only; no live financial transactions or production deployments were performed.</li>
                  <li>Benchmarks run against a pinned local build with SQLite; latency includes SQLite I/O.</li>
                  <li>A TOCTOU-consistent concurrency anomaly was observed and documented but not conclusively proven causal.</li>
                  <li>Signed identities carry no nonce or replay cache; replay within the signed-time window is allowed (documented limitation).</li>
                  <li>Truncation of the audit log is detectable only via external anchoring or record counts, not internally.</li>
                </ul>
              </div>
            </div>
          </section>

          <div className="border-t border-border/50 pt-10 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              &copy; {new Date().getFullYear()} Jay Ess Agba / Sustainnov. Software MIT; report CC BY 4.0.
            </p>
            <div className="flex gap-4">
              <Link to="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Home</Link>
              <a href={GITHUB} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                <Github className="w-3.5 h-3.5" /> GitHub
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
