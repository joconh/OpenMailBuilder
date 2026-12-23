// Assembles the GitHub Pages site from the built docs and demo. Run after `pnpm build`.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const docs = resolve(root, 'apps/docs/.vitepress/dist');
const demo = resolve(root, 'apps/demo/dist');
const site = resolve(root, 'site');

for (const dir of [docs, demo]) {
  if (!existsSync(dir)) {
    console.error(`${dir} is missing; run \`pnpm build\` first.`);
    process.exit(1);
  }
}
rmSync(site, { recursive: true, force: true });
cpSync(docs, site, { recursive: true });
cpSync(demo, resolve(site, 'demo'), { recursive: true });
// Exported emails link to /brand/, so the logos also stay at the site root.
cpSync(resolve(demo, 'brand'), resolve(site, 'brand'), { recursive: true });
console.log('Site assembled in site/.');
