import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = process.cwd();
const packages = [
  {
    dir: 'packages/core',
    name: '@openmailbuilder/core',
    required: ['package.json', 'dist/index.js', 'dist/index.d.ts'],
  },
  {
    dir: 'packages/dom',
    name: '@openmailbuilder/dom',
    required: ['package.json', 'dist/index.js', 'dist/index.d.ts'],
  },
  {
    dir: 'packages/vue',
    name: '@openmailbuilder/vue',
    required: [
      'package.json',
      'dist/openmailbuilder-vue.js',
      'dist/index.d.ts',
      'dist/style.css',
    ],
  },
];

let failed = false;
console.log('Package contents check:');

for (const pkg of packages) {
  const packageDir = resolve(root, pkg.dir);
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const tempDir = mkdtempSync(join(tmpdir(), 'omb-pack-'));
  try {
    const raw = execFileSync('pnpm', ['pack', '--json', '--pack-destination', tempDir], {
      cwd: packageDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const result = JSON.parse(raw);
    const packed = new Set(result.files.map((file) => file.path));
    const missing = pkg.required.filter((path) => !packed.has(path));
    const forbidden = [...packed].filter(
      (path) =>
        path.startsWith('src/') ||
        path.startsWith('test/') ||
        path.startsWith('node_modules/') ||
        path.endsWith('.tsbuildinfo') ||
        path.endsWith('.tgz'),
    );
    const ok = missing.length === 0 && forbidden.length === 0;
    if (!ok) failed = true;
    console.log(
      `  ${ok ? 'PASS' : 'FAIL'} ${pkg.name}@${manifest.version}: ${packed.size} files` +
        (missing.length ? `, missing: ${missing.join(', ')}` : '') +
        (forbidden.length ? `, unexpected: ${forbidden.join(', ')}` : ''),
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

if (failed) {
  console.error('\nOne or more packages have incorrect publish contents.');
  process.exit(1);
}
