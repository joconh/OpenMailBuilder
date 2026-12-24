/**
 * Bundle size budgets, gzipped.
 *
 * "In an app" budgets bundle and minify what an application would import, which
 * is what its users download. They also fail if tree-shaking stops working.
 * "Published" budgets watch the files shipped by the Vue package as they are.
 *
 * Limits are the size at the first release plus about 5%. Raise one only for a
 * feature that is worth its weight, and say so in the pull request.
 */
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const budgets = [
  { name: 'core: everything, in an app', imports: `export * from '@openmailbuilder/core'`, maxKb: 63 },
  { name: 'core: renderEmailHtml only, in an app', imports: `export { renderEmailHtml } from '@openmailbuilder/core'`, maxKb: 19 },
  { name: 'core: one small helper, in an app', imports: `export { safeLinkUrl } from '@openmailbuilder/core'`, maxKb: 1 },
  { name: 'dom: one adapter, in an app', imports: `export { MemoryStorage } from '@openmailbuilder/dom'`, maxKb: 1 },
  { name: 'vue: EmailEditor with core, in an app', imports: `export { EmailEditor } from '@openmailbuilder/vue'`, maxKb: 143 },
  { name: 'vue: published JS', file: 'packages/vue/dist/openmailbuilder-vue.js', maxKb: 94 },
  { name: 'vue: published CSS', file: 'packages/vue/dist/style.css', maxKb: 12 },
];

async function bundle(imports) {
  const result = await build({
    // The Vue package depends on both others, so all three resolve from it.
    stdin: { contents: imports, resolveDir: resolve('packages/vue') },
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    // Vue belongs to the host app.
    external: ['vue', '*.css'],
    logLevel: 'error',
  });
  return result.outputFiles[0].contents;
}

let failed = false;
console.log('Bundle size budgets (gzip):');
for (const budget of budgets) {
  const code = budget.imports ? await bundle(budget.imports) : readFileSync(resolve(budget.file));
  const gzipKb = gzipSync(code).length / 1024;
  const ok = gzipKb <= budget.maxKb;
  if (!ok) failed = true;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${budget.name}: ${gzipKb.toFixed(2)} KB (budget ${budget.maxKb} KB)`);
}

if (failed) {
  console.error('\nOne or more bundles exceed their size budget.');
  process.exit(1);
}
