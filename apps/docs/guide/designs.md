# Designs, templates and versions

## Design library

Plug in `DesignLibraryPort` to let users manage multiple drafts. `createBrowserEditor()` wires `LocalStorageDesignLibrary` by default (persisted under `openmailbuilder:designs`, with name validation, search/sort/pagination and quota-safe errors). The Designs tab lists drafts with row/block counts, search, inline rename, duplicate, confirmed delete, and per-draft dirty/autosave state; switching flushes the active draft first and is undoable.

```ts
const draft = await editor.saveDesignAs('Spring launch'); // creates a draft from the current canvas and links it
editor.addRow(1);
await editor.saveDesign(); // updates the legacy design store (if configured) and the active draft
await editor.createDesign('Blank draft', editor.createDefaultDesign());
await editor.openDesign(draft.id);
await editor.renameDesign(draft.id, 'Spring launch v2');
const copy = await editor.duplicateDesign(draft.id);
await editor.deleteDesign(copy.id);
const drafts = await editor.listDesigns({ search: 'spring', sort: 'updated' });
```

## Templates and saved content

Manage reusable templates, rows and blocks through existing store ports without changing the persistence contract. Names are trimmed and validated (required, 120-character limit via `validateContentName` / `cleanContentName`), and the Templates and Saved tabs render sandboxed previews, search and filter controls, inline rename forms, duplicate actions, confirmed deletion and loading/empty/error states with retry. Using a template confirms before replacing a design that has work and stays undoable.

```ts
const template = await editor.saveTemplate('Spring launch');
await editor.renameTemplate(template.id, 'Spring campaign');
const templateCopy = await editor.duplicateTemplate(template.id); // also works for starter templates
await editor.deleteTemplate(templateCopy.id);

const rows = await editor.listSavedRows();
await editor.renameSavedRow(rows[0]!.id, 'Hero row');
await editor.duplicateSavedRow(rows[0]!.id, 'Hero row alt');

const blocks = await editor.listSavedBlocks();
await editor.renameSavedBlock(blocks[0]!.id, 'Primary CTA');
const blockCopy = await editor.duplicateSavedBlock(blocks[0]!.id);
await editor.deleteSavedBlock(blockCopy.id);
```

## Workflow hooks & version history

```ts
const off = editor.on('change', ({ design, previousDesign }) => {
  console.log('Design changed', previousDesign.rows.length, '->', design.rows.length);
});
editor.on('save', ({ design }) => console.log('Saved', design.name));

await editor.saveVersion('Launch draft');
const versions = await editor.listVersions({ search: 'launch' });
await editor.renameVersion(versions[0]!.id, 'Launch candidate');
await editor.restoreVersion(versions[0]!.id); // auto-snapshots the current design first
await editor.deleteVersion(versions[0]!.id);
off(); // unsubscribe
```
