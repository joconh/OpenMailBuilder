// Generates the API reference from the packages' TypeScript sources.
import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Application } from 'typedoc';

const at = (path) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const out = fileURLToPath(new URL('../api/', import.meta.url));

const packages = {
  core: ['index.ts'],
  dom: ['index.ts'],
  // The `.vue` components are documented by hand; these are the TypeScript exports.
  vue: ['createBrowserEditor.ts', 'useEditorState.ts', 'messages.ts', 'background.ts', 'confirm.ts', 'autosave.ts', 'drag.ts'],
};

rmSync(out, { recursive: true, force: true });
for (const [name, files] of Object.entries(packages)) {
  const app = await Application.bootstrapWithPlugins({
    name: `@openmailbuilder/${name}`,
    entryPoints: files.map((file) => at(`packages/${name}/src/${file}`)),
    tsconfig: at(`packages/${name}/tsconfig.json`),
    plugin: ['typedoc-plugin-markdown'],
    out: `${out}${name}`,
    readme: 'none',
    entryFileName: 'index',
    hideBreadcrumbs: false,
    sanitizeComments: true,
    excludeInternal: true,
    hidePageHeader: true,
    // TypeDoc cannot read `.vue` imports; `pnpm typecheck` covers those with vue-tsc.
    skipErrorChecking: name === 'vue',
    disableSources: true,
  });
  const project = await app.convert();
  if (!project) throw new Error(`TypeDoc could not read @openmailbuilder/${name}`);
  await app.generateOutputs(project);
}
writeFileSync(
  `${out}index.md`,
  `# API reference

Generated from the source on every build.

- [@openmailbuilder/core](./core/) — domain model, \`Editor\`, renderers and ports. No DOM or Vue.
- [@openmailbuilder/dom](./dom/) — browser adapters for the ports.
- [@openmailbuilder/vue](./vue/) — helpers around the editor UI. The components are described under [EmailEditor](../components/email-editor).

\`@openmailbuilder/vue\` also re-exports everything from core and dom.
`,
);
