import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

function collectFiles(dir, extension) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full, extension));
    else if (entry.name.endsWith(extension)) out.push(full);
  }
  return out.sort();
}

const budgets = [
  // Core grew when the complete localized catalogs, background layers, button
  // icons, mobile column layout, advanced typography/direction, image
  // crop/focal point, countdown and product cards shipped; keep headroom for small
  // copy fixes.
  { name: '@openmailbuilder/core (ESM, all files)', dir: 'packages/core/dist', ext: '.js', maxKb: 84 },
  // Vue grew with the reusable background image/gradient editor, crop/focal
  // point, countdown and product card inspector controls and shared inspector wiring.
  { name: '@openmailbuilder/vue (JS)', file: 'packages/vue/dist/openmailbuilder-vue.js', maxKb: 91 },
  { name: '@openmailbuilder/vue (CSS)', file: 'packages/vue/dist/style.css', maxKb: 12 },
];

let failed = false;
console.log('Bundle size budgets (gzip):');
for (const budget of budgets) {
  const files = budget.dir
    ? collectFiles(resolve(process.cwd(), budget.dir), budget.ext)
    : [resolve(process.cwd(), budget.file)];
  const combined = Buffer.concat(files.map((file) => readFileSync(file)));
  const gzipKb = gzipSync(combined).length / 1024;
  const rawKb = files.reduce((sum, file) => sum + statSync(file).size, 0) / 1024;
  const ok = gzipKb <= budget.maxKb;
  if (!ok) failed = true;
  console.log(
    `  ${ok ? 'PASS' : 'FAIL'} ${budget.name}: ${gzipKb.toFixed(2)} KB gzip / ${rawKb.toFixed(2)} KB raw (budget ${budget.maxKb} KB)`,
  );
}

if (failed) {
  console.error('\nOne or more bundles exceed their size budget.');
  process.exit(1);
}
