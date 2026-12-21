import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  EDITOR_MESSAGES,
  EDITOR_MESSAGES_EN,
  EDITOR_MESSAGES_ES,
  EDITOR_MESSAGES_PSEUDO,
  PSEUDO_LOCALE,
} from '../packages/core/dist/config.js';

function collectFiles(dir, extension) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full, extension));
    else if (entry.name.endsWith(extension)) out.push(full);
  }
  return out.sort();
}

const errors = [];
const englishKeys = Object.keys(EDITOR_MESSAGES_EN).sort();
const catalogs = {
  es: EDITOR_MESSAGES_ES,
  [PSEUDO_LOCALE]: EDITOR_MESSAGES_PSEUDO,
};

if (Object.keys(EDITOR_MESSAGES).sort().join(',') !== ['en', 'es', PSEUDO_LOCALE].sort().join(',')) {
  errors.push(`Built-in locales must be en, es and ${PSEUDO_LOCALE}.`);
}

for (const [locale, catalog] of Object.entries(catalogs)) {
  const keys = Object.keys(catalog).sort();
  const missing = englishKeys.filter((key) => !keys.includes(key));
  const extra = keys.filter((key) => !englishKeys.includes(key));
  if (missing.length) errors.push(`${locale} is missing keys: ${missing.join(', ')}`);
  if (extra.length) errors.push(`${locale} has unknown keys: ${extra.join(', ')}`);
  for (const key of englishKeys) {
    if (typeof catalog[key] !== 'string' || !catalog[key].trim()) {
      errors.push(`${locale}.${key} is empty.`);
    }
  }
}

for (const key of englishKeys) {
  if (typeof EDITOR_MESSAGES_EN[key] !== 'string' || !EDITOR_MESSAGES_EN[key].trim()) {
    errors.push(`en.${key} is empty.`);
  }
  if (!EDITOR_MESSAGES_PSEUDO[key].startsWith('⟦') || !EDITOR_MESSAGES_PSEUDO[key].endsWith('⟧')) {
    errors.push(`Pseudo-locale entry ${key} is missing expansion markers.`);
  }
}

// Catch stale `messages.<key>` references in components even when a template
// expression weakens TypeScript's key checking.
const sourceFiles = [
  ...collectFiles(resolve(process.cwd(), 'packages/vue/src'), '.vue'),
  ...collectFiles(resolve(process.cwd(), 'packages/vue/src'), '.ts'),
  ...collectFiles(resolve(process.cwd(), 'packages/core/src'), '.ts'),
].filter((file) => !file.endsWith('config.ts') && !file.endsWith('types.ts'));

const referencePattern = /(?<![\w$./])messages(?:\.value)?\.([A-Za-z_$][\w$]*)/g;
const missingReferences = new Map();
for (const file of sourceFiles) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(referencePattern)) {
    const key = match[1];
    if (!(key in EDITOR_MESSAGES_EN)) {
      const list = missingReferences.get(key) ?? [];
      list.push(file.replace(process.cwd() + '/', ''));
      missingReferences.set(key, list);
    }
  }
}
for (const [key, files] of missingReferences) {
  errors.push(`Unknown message key messages.${key} referenced in ${[...new Set(files)].join(', ')}`);
}

console.log('Localization catalog check:');
for (const [locale, catalog] of Object.entries(EDITOR_MESSAGES)) {
  console.log(`  ${locale}: ${Object.keys(catalog).length} messages`);
}
if (errors.length) {
  for (const error of errors) console.error(`  FAIL ${error}`);
  process.exit(1);
}
console.log(`  PASS catalogs are complete (${englishKeys.length} keys), pseudo-locale expanded, references valid`);
