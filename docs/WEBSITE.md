# Operating limitrum.com

The public site lives in apps/web. Website changes do not version the SDK, kit or report.

## Motion and UI

ExecutionLayers owns the hero. Five transparent WebP layers from the Limitrum campaign use independent phase, depth and cursor offsets. A single animation frame batches pointer changes. CSS interpolates towards each target. A local observer stops the stack off screen or on tab hide. Below 45 sampled frames per second the stack switches to planar outer transforms and retains the rotating centre, moving highlights, signals and light field. This threshold is a heuristic. Reduced motion starts with stationary layers and a paused film. The film control permits explicit playback. Decorative motion follows the system preference. The film starts muted on arrival, suspends below the fold after its first frames and resumes when visible unless manually paused. Touch uses pointer events and scroll without sensors. useSceneMotion handles other visible sections. No new animation library is required.

The approved film is assets/launch.mp4 with optional VTT tracks. Keep the silent Web version. Campaign artwork, video and branding are distinct from the MIT software. Do not substitute private masters or assume third-party music rights. The report and its figures are by Jay Ess Agba, Sustainnov, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Figure SVGs are cropped from [report v2](https://doi.org/10.5281/zenodo.25544034). See figures.json for the page map and report.json for the abstract, references and BibTeX. The locally served Mozilla PDF.js 5.4.624 worker and library carry their Apache 2.0 license in assets/pdfjs/LICENSE.

Labs handles local files only. The approval filter uses the explicit blocked reason in 0.2.0 reports. It cannot grant approval. Retest the filter if the report format changes. Never upload private logs to a test service. The archived offline kit has its own frozen editor.

## Discovery and pricing

The homepage targets AI agent governance, self-hosted tool call authorization and MCP integration. Labs targets policy creation and decision logs. Research targets the exact title, author and runtime governance model. postbuild-seo.mjs emits HTML for direct requests with citation metadata and a readable bibliography. Maintain canonicals, navigation, sitemap, robots, llms.txt and useSeo together. Research uses document navigation to isolate publication metadata. Keep /research/ as a compatible alias for previously cached permanent redirects. Unknown paths must return 404. Verify indexing independently in webmaster tools. Sitemap publication alone is insufficient.

The software remains free. Update prices, deliverables, service caps, comparison, FAQ and generated email together in PricingSection.tsx. Check the public contact in lib/contact.ts. The form prepares a draft or local text file and never records an order. Quotes and invoices are handled by Sustainnov.

## Production checklist

1. Record the current Git revision, live Firebase release and version before deploying. Confirm the changes are limited to the intended site and docs. Save a verified copy of the existing downloads directory and standalone limitrum-lab.html outside the output directory.
2. Use the workspace lockfile, Node 24 and the existing build in apps/web. Run npm run typecheck and npm run build. Restore the preserved downloads and standalone HTML to apps/web/out. Verify the kit SHA-256 against the frozen manifest (0.2.0 = 0c629e353ff724c8f951c3c56b2029a7604adfd1e324fc6c5e629a66bd353b59). Verify report.pdf (ae4c1a2b3c9e7168a771bb251dc9f08ca7036a92a0247576fd9db34cd0417887). Keep the verification file in public.
3. Check phone, tablet and desktop widths in both themes. Test pointer over copy and imagery, ambient motion, scroll, reduced motion, film loop and pause, keyboard, each guard and integration tab, all quote requests, policy round trip, malformed files, real decision reports, download checks, 23 PDF pages and 15 figure dialogs. On hardware, record a 15-second DevTools Performance trace with the pointer crossing the hero and returning to rest, check GPU status and dropped frames. Compare 60 and 30 FPS targets with recordings on real devices. Lab events do not establish field Web Vitals.
4. From the repository root deploy only Hosting with firebase deploy --only hosting --project mind-chat-ai. Check firebase.json targets limitrum-web. Never change billing or other services. Verify the live channel and domain, compare HTML, JS and CSS hashes, inspect headers, redirects, missing routes and repeat browser checks in a fresh session.
5. For a regression use the existing Firebase Hosting release history for limitrum-web to roll back to the recorded prior live version. Recheck hashes and domain. Keep history intact and reconcile the site via a normal reviewed follow-up change.
