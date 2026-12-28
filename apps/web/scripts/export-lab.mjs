import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const entry = resolve('src/standalone-lab.js');
const result = await build({
  plugins: [{
    name: 'limitrum-offline-entry',
    resolveId: id => id === entry ? entry : null,
    load: id => id === entry ? `
      import { createElement } from 'react';
      import { createRoot } from 'react-dom/client';
      import Builder from './sections/PolicyBuilder.tsx';
      import './index.css';
      createRoot(document.querySelector('main')).render(createElement(Builder));
    ` : null,
  }],
  build: {
    write: false,
    rollupOptions: { input: entry, output: { inlineDynamicImports: true } },
    cssCodeSplit: false,
  },
});
const js = result.output.find(item => item.type === 'chunk' && item.isEntry).code;
const css = result.output.find(item => item.fileName.endsWith('.css')).source;
const html = `<!doctype html>
<html lang="en" class="dark">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Limitrum · Offline policy lab</title>
<style>${css.replace(/@font-face\s*\{[^}]+\}/g, '')}
header{padding:24px 6%;border-bottom:1px solid #28303e;font-size:20px;font-weight:bold}
header span{float:right;color:#9fbad1;font-size:14px;font-weight:400}
main{max-width:1060px;margin:auto;padding:3rem 5%}</style>
<header><a href="https://limitrum.com/">Limitrum</a> <span>Offline edition</span></header>
<main></main><script id="report" type="application/json"></script><script>${js.replaceAll('</script', '<\\/script')}</script></html>`;
await mkdir('out', { recursive: true });
await writeFile('out/limitrum-lab.html', html);
