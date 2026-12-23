import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Verifies the layout of the assembled GitHub Pages site.
const site = resolve(process.cwd(), 'site');
const required = [
  'index.html',
  'guide/getting-started.html',
  'api/index.html',
  'demo/index.html',
  'demo/playground.html',
];
// Exported emails link to these, so they must stay at the site root.
const logos = readdirSync(resolve(process.cwd(), 'apps/demo/public/brand'));
const missing = [...required, ...logos.map((file) => `brand/${file}`)].filter(
  (file) => !existsSync(resolve(site, file)),
);
if (missing.length) {
  console.error(`Missing from site/:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
if (!readFileSync(resolve(site, 'demo/index.html'), 'utf8').includes('/OpenMailBuilder/demo/')) {
  console.error('The demo was not built for /OpenMailBuilder/demo/.');
  process.exit(1);
}
console.log(`Site layout OK (${required.length} pages, ${logos.length} brand files).`);
