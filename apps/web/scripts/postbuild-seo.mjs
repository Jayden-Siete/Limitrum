import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(appRoot, 'out');
const homePath = join(output, 'index.html');
let html = await readFile(homePath, 'utf8');

function setAttribute(tag, name, value) {
  const escaped = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const pattern = new RegExp(`\\b${name}="[^"]*"`);
  return pattern.test(tag) ? tag.replace(pattern, `${name}="${escaped}"`) : tag.replace(/\s*\/?>(?=$)/, ` ${name}="${escaped}">`);
}

function setMeta(document, attribute, key, value) {
  const selector = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}="${key}")[^>]*>`, 'i');
  const match = document.match(selector);
  if (match) return document.replace(selector, setAttribute(match[0], 'content', value));
  return document.replace('</head>', `    <meta ${attribute}="${key}" content="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" />\n  </head>`);
}

function setLink(document, rel, href) {
  const selector = new RegExp(`<link\\b(?=[^>]*\\brel="${rel}")[^>]*>`, 'i');
  const match = document.match(selector);
  if (match) return document.replace(selector, setAttribute(match[0], 'href', href));
  return document.replace('</head>', `    <link rel="${rel}" href="${href}" />\n  </head>`);
}

// Preload the visible stack only on the landing page, before React mounts.
const critical = [
  '<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/inter-500.woff2" crossorigin>',
  ...[2, 0, 4, 1, 3].map(i => `<link rel="preload" as="image" type="image/webp" href="/assets/plate-${i}.webp">`),
];
await writeFile(homePath, html.replace('</title>', '</title>\n    ' + critical.join('\n    ')));

const report = JSON.parse(await readFile(join(appRoot, 'src/lib/report.json'), 'utf8'));
const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function breadcrumb(name, path) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Limitrum', item: 'https://limitrum.com/' },
      { '@type': 'ListItem', position: 2, name, item: 'https://limitrum.com/' + path },
    ],
  };
}
const labTitle = 'Labs · Policy builder | Limitrum';
const labDescription = 'Create a policy for your self-hosted Limitrum gateway. Set domains, budgets and rate limits, then download the JSON file.';
let lab = html.replace(/<title>[^<]*<\/title>/i, `<title>${labTitle}</title>`);
lab = setLink(lab, 'canonical', 'https://limitrum.com/lab');
lab = setMeta(lab, 'name', 'description', labDescription);
lab = setMeta(lab, 'property', 'og:url', 'https://limitrum.com/lab');
lab = setMeta(lab, 'property', 'og:title', labTitle);
lab = setMeta(lab, 'property', 'og:description', labDescription);
lab = setMeta(lab, 'name', 'twitter:title', labTitle);
lab = setMeta(lab, 'name', 'twitter:description', labDescription);
lab = lab.replace(/<noscript>[\s\S]*?<\/noscript>/i,
  '<noscript><main><h1>Limitrum Labs · AI agent policy builder</h1><p>Choose a policy template, set allowed domains, budgets and request rates. Export JSON to your self-hosted gateway and open decision reports locally. Enable JavaScript for editing.</p><a href="/downloads/limitrum-self-hosted.zip">Get the kit</a> · </main> <a href="/">Back to Limitrum</a></noscript>');
lab = lab.replace('</head>', `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...breadcrumb('Labs', 'lab') })}</script></head>`);
await writeFile(join(output, 'lab.html'), lab);

const title = 'AI Agent Runtime Governance | Limitrum Technical Report v2';
const description = 'Technical report and research archive for Limitrum, a deterministic runtime policy kernel for autonomous AI agent authorization. Includes the source-verified guard pipeline, integration surfaces, deployment boundaries, DOI, and reproducible artifacts.';
const article = {
  '@context': 'https://schema.org',
  '@graph': [
    breadcrumb('Research', 'research'),
    {
      '@type': ['TechArticle', 'ScholarlyArticle'],
      genre: 'Independent technical report',
      encoding: { '@type': 'MediaObject', encodingFormat: 'application/pdf', contentUrl: 'https://limitrum.com/assets/research/report.pdf' },
      '@id': 'https://limitrum.com/research#report',
      headline: 'Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents',
      abstract: report.abstract,
      author: { '@id': 'https://limitrum.com/research#author' },
      publisher: { '@id': 'https://limitrum.com/research#sustainnov' },
      license: 'https://creativecommons.org/licenses/by/4.0/',
      version: '2.0',
      datePublished: '2026-12-22',
      dateModified: '2026-12-22',
      identifier: 'TR-LIMITRUM-2.0',
      sameAs: 'https://doi.org/10.5281/zenodo.25544034',
      url: 'https://doi.org/10.5281/zenodo.25544034',
      mainEntityOfPage: 'https://limitrum.com/research',
      inLanguage: 'en',
      isAccessibleForFree: true,
      isPartOf: { '@type': 'CreativeWorkSeries', name: 'Sustainnov Technical Report Series', url: 'https://doi.org/10.5281/zenodo.25544033' },
      keywords: ['AI Policy Kernel', 'Deterministic Runtime Governance', 'Autonomous AI Agent Governance', 'AI Agent Authorization', 'Runtime Policy Enforcement', 'AI Agent Security'],
      description: 'Independent technical report; it has not been formally peer-reviewed. It documents the Limitrum authorization model and source-verified guard pipeline.',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://limitrum.com/research#software',
      name: 'Limitrum',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Linux x64',
      author: { '@id': 'https://limitrum.com/research#author' },
      license: 'https://opensource.org/licenses/MIT',
      url: 'https://limitrum.com/',
      downloadUrl: 'https://www.npmjs.com/package/@limitrum/sdk',
      softwareVersion: '0.2.0',
      codeRepository: 'https://github.com/Jayden-Siete/Limitrum',
      description: 'Open-source TypeScript policy kernel for deterministic runtime authorization of autonomous AI agent actions.',
    },
    {
      '@type': 'Person',
      '@id': 'https://limitrum.com/research#author',
      name: 'Jay Ess Agba',
      alternateName: 'Jay Agba',
      jobTitle: 'Founder and Independent Researcher',
      affiliation: { '@id': 'https://limitrum.com/research#sustainnov' },
      sameAs: [
        'https://orcid.org/0009-0002-9232-8259',
        'https://scholar.google.com/citations?user=p3GOUIQAAAAJ',
        'https://github.com/Jayden-Siete',
        'https://x.com/jaydensiete',
        'https://jayden-siete.github.io',
      ],
    },
    {
      '@type': 'Organization',
      '@id': 'https://limitrum.com/research#sustainnov',
      name: 'Sustainnov',
      url: 'https://sustainnov.net',
      founder: { '@id': 'https://limitrum.com/research#author' },
    },
  ],
};

html = html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`);
html = setMeta(html, 'name', 'description', description);
html = setMeta(html, 'name', 'author', 'Jay Ess Agba');
html = setMeta(html, 'name', 'robots', 'index,follow,max-image-preview:large');
html = setMeta(html, 'property', 'og:type', 'article');
html = setMeta(html, 'property', 'og:title', title);
html = setMeta(html, 'property', 'og:description', description);
html = setMeta(html, 'property', 'og:url', 'https://limitrum.com/research');
html = setMeta(html, 'property', 'og:image', 'https://limitrum.com/launch.png');
html = setMeta(html, 'property', 'og:image:alt', 'Limitrum technical research report on deterministic runtime governance for autonomous AI agents.');
html = setMeta(html, 'name', 'twitter:title', title);
html = setMeta(html, 'name', 'twitter:description', description);
html = setMeta(html, 'name', 'twitter:image', 'https://limitrum.com/launch.png');
html = setMeta(html, 'property', 'article:published_time', '2026-12-22T00:00:00Z');
html = setMeta(html, 'property', 'article:modified_time', '2026-12-22T00:00:00Z');
html = setLink(html, 'canonical', 'https://limitrum.com/research');

const citations = [
  ['citation_title', 'Limitrum: Architecture and Implementation of a Runtime Governance Kernel for Autonomous AI Agents'],
  ['citation_author', 'Jay Ess Agba'],
  ['citation_publication_date', '2026/12/22'],
  ['citation_doi', '10.5281/zenodo.25544034'],
  ['citation_pdf_url', 'https://limitrum.com/assets/research/report.pdf'],
  ['citation_author_institution', 'Sustainnov'],
  ['citation_technical_report_institution', 'Sustainnov'],
  ['citation_technical_report_number', 'TR-LIMITRUM-2.0'],
  ['citation_abstract_html_url', 'https://limitrum.com/research'],
  ['citation_language', 'en'],
  ['citation_license', 'https://creativecommons.org/licenses/by/4.0/'],
  ['citation_author_orcid', 'https://orcid.org/0009-0002-9232-8259'],
];
for (const [name, content] of citations) html = setMeta(html, 'name', name, content);

const jsonLd = JSON.stringify(article).replaceAll('<', '\\u003c');
html = html.replace(/<script\b(?=[^>]*\bid="structured-data")[^>]*>[\s\S]*?<\/script>/i, `<script id="structured-data" type="application/ld+json">${jsonLd}</script>`);

const fallback = `<main id="research-fallback" class="research-fallback">
  <header><a href="/">Limitrum</a><nav aria-label="Primary"><a href="/">Product</a> <a href="https://github.com/Jayden-Siete/Limitrum">GitHub source</a></nav></header>
  <article>
    <p>Research &amp; Publications</p>
    <h1>${report.title}</h1>
    <p>By <a href="https://orcid.org/0009-0002-9232-8259">Jay Ess Agba</a>, independent researcher at <a href="https://sustainnov.net">Sustainnov</a>. Technical report v2.0, published 22 December 2026. This independent report has not been formally peer-reviewed.</p>
    <h2>Abstract</h2><p>${escapeText(report.abstract)}</p>
    <p><a href="https://doi.org/10.5281/zenodo.25544034">Report DOI: 10.5281/zenodo.25544034</a> · <a href="https://doi.org/10.5281/zenodo.25544033">Report series DOI</a> · <a href="/assets/research/report.pdf">Read the 23-page report (PDF)</a></p>
    <h2>Research artifacts</h2>
    <p>The public software archive v0.2.0 is licensed MIT (DOI <a href="https://doi.org/10.5281/zenodo.25720516">10.5281/zenodo.25720516</a>). The technical report is licensed CC BY 4.0. The current source and package versions are maintained separately in the <a href="https://github.com/Jayden-Siete/Limitrum">Limitrum repository</a> and <a href="https://www.npmjs.com/package/@limitrum/sdk">npm SDK registry</a>.</p>
    <p><a href="https://doi.org/10.5281/zenodo.25489968">Software 0.1.5</a> · <a href="https://doi.org/10.5281/zenodo.25489967">All software versions</a></p>
    <h2>BibTeX</h2><pre>${escapeText(report.bibtex)}</pre>
    <h2>References</h2><ol>${report.references.map(item => `<li>${escapeText(item)}</li>`).join('')}</ol>
  </article>
</main>`;
const root = /<div id="root">[\s\S]*?<\/div>/i;
if (!root.test(html)) throw new Error('Vite output is missing the application root.');
html = html.replace(root, `<div id="root">${fallback}</div>`);

const researchPath = join(output, 'research.html');
await mkdir(dirname(researchPath), { recursive: true });
await writeFile(researchPath, html);
console.log('Generated static research route with route-specific metadata and readable no-JS content.');
