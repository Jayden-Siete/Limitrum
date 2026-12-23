import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(appRoot, 'out');

async function imageData(name) {
  const bytes = await readFile(join(output, name));
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

const blackMark = await imageData('favicon-light-mark.png');
const whiteMark = await imageData('favicon-dark-mark.png');
const svg = (mark) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><image href="${mark}" width="64" height="64" /></svg>\n`;

await writeFile(join(output, 'favicon-light.svg'), svg(blackMark));
await writeFile(join(output, 'favicon-dark.svg'), svg(whiteMark));
await writeFile(
  join(output, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><image id="light" href="${blackMark}" width="64" height="64" /><image id="dark" href="${whiteMark}" width="64" height="64" /><style>#dark{display:none}@media(prefers-color-scheme:dark){#light{display:none}#dark{display:inline}}</style></svg>\n`,
);

console.log('Generated self-contained light, dark, and adaptive official-logo SVG favicons.');
