import { describe, expect, it } from 'vitest';
import {
  Editor,
  cleanDesignName,
  countDesignContent,
  createBlock,
  createEmptyDesign,
  setDesignName,
  validateDesignName,
  type Design,
  type DesignLibraryItem,
  type DesignLibraryPort,
  type DesignLibraryQuery,
  type DesignStorePort,
  type DesignVersion,
  type VersionHistoryStorePort,
} from '../src/index.js';

interface Stored {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  design: Design;
}

function makeLibrary(initial: Stored[] = []) {
  const records: Stored[] = [...initial];
  let seq = 0;
  const calls: string[] = [];
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const toItem = (record: Stored): DesignLibraryItem => ({
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...countDesignContent(record.design),
  });
  const find = (id: string) => {
    const record = records.find((item) => item.id === id);
    if (!record) throw new Error(`Design not found: ${id}`);
    return record;
  };
  const port: DesignLibraryPort = {
    async list(query?: DesignLibraryQuery) {
      calls.push(`list:${JSON.stringify(query ?? {})}`);
      let items = [...records];
      const search = query?.search?.trim().toLowerCase();
      if (search) {
        items = items.filter((item) => item.name.toLowerCase().includes(search));
      }
      if (query?.sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
      else items.sort((a, b) => b.updatedAt - a.updatedAt);
      return items.map(toItem);
    },
    async create(name: string, design: Design) {
      calls.push(`create:${name}`);
      const now = 1000 + records.length;
      const record: Stored = {
        id: `lib-${++seq}`,
        name,
        createdAt: now,
        updatedAt: now,
        design: clone(setDesignName(design, name)),
      };
      records.unshift(record);
      return toItem(record);
    },
    async rename(id: string, name: string) {
      calls.push(`rename:${id}:${name}`);
      const record = find(id);
      record.name = name;
      record.design = setDesignName(record.design, name);
      record.updatedAt += 1;
      return toItem(record);
    },
    async duplicate(id: string, name?: string) {
      calls.push(`duplicate:${id}:${name ?? ''}`);
      const source = find(id);
      const now = 2000 + records.length;
      const record: Stored = {
        id: `lib-${++seq}`,
        name: name ?? `${source.name} (copy)`,
        createdAt: now,
        updatedAt: now,
        design: clone(setDesignName(source.design, name ?? `${source.name} (copy)`)),
      };
      records.unshift(record);
      return toItem(record);
    },
    async remove(id: string) {
      calls.push(`remove:${id}`);
      const index = records.findIndex((item) => item.id === id);
      if (index !== -1) records.splice(index, 1);
    },
    async load(id: string) {
      calls.push(`load:${id}`);
      const record = records.find((item) => item.id === id);
      return record ? clone(record.design) : null;
    },
    async save(id: string, design: Design) {
      calls.push(`save:${id}:${design.name}`);
      const record = find(id);
      record.design = clone(design);
      record.name = design.name || record.name;
      record.updatedAt += 2;
      return toItem(record);
    },
  };
  return { port, records, calls };
}

function memoryVersions(initial: DesignVersion[] = []) {
  const versions = [...initial];
  const store: VersionHistoryStorePort = {
    async list() {
      return versions.map((version) => JSON.parse(JSON.stringify(version)) as DesignVersion);
    },
    async save(version) {
      const index = versions.findIndex((item) => item.id === version.id);
      if (index === -1) versions.push(JSON.parse(JSON.stringify(version)) as DesignVersion);
      else versions[index] = JSON.parse(JSON.stringify(version)) as DesignVersion;
    },
    async remove(id) {
      const index = versions.findIndex((item) => item.id === id);
      if (index !== -1) versions.splice(index, 1);
    },
  };
  return { store, versions };
}

function memoryDesignStore(): DesignStorePort & { saved: Design | null } {
  const store: DesignStorePort & { saved: Design | null } = {
    saved: null,
    async save(design) {
      store.saved = JSON.parse(JSON.stringify(design)) as Design;
    },
    async load() {
      return store.saved;
    },
    async clear() {
      store.saved = null;
    },
  };
  return store;
}

function makeEditor(options: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 5000,
    ...options,
  });
}

describe('design library helpers', () => {
  it('cleans and validates draft names', () => {
    expect(cleanDesignName('  Spring launch  ')).toBe('Spring launch');
    expect(cleanDesignName('   ', 'Fallback')).toBe('Fallback');
    expect(cleanDesignName('')).toBe('Untitled email');
    expect(cleanDesignName('x'.repeat(140))).toHaveLength(120);
    expect(validateDesignName('Valid name')).toBeNull();
    expect(validateDesignName('   ')).toBe('Design name is required');
    expect(validateDesignName('x'.repeat(121))).toMatch(/120 characters/);
  });

  it('counts rows and blocks for summaries', () => {
    const design = createEmptyDesign();
    design.rows.push({
      id: 'r1',
      columns: [
        {
          id: 'c1',
          width: 50,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
          backgroundColor: 'transparent',
          blocks: [createBlock('spacer', 'b1'), createBlock('divider', 'b2')],
        },
        { id: 'c2', width: 50, padding: { top: 0, right: 0, bottom: 0, left: 0 }, backgroundColor: 'transparent', blocks: [] },
      ],
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      backgroundColor: 'transparent',
    });
    expect(countDesignContent(design)).toEqual({ rowCount: 1, blockCount: 2 });
  });
});

describe('editor design library facade', () => {
  it('throws clearly when no library is configured', async () => {
    const editor = makeEditor();
    expect(editor.hasDesignLibrary()).toBe(false);
    expect(editor.getActiveDesignId()).toBeNull();
    expect(await editor.listDesigns()).toEqual([]);
    await expect(editor.createDesign('Draft')).rejects.toThrow('No design library configured');
    await expect(editor.saveDesignAs('Draft')).rejects.toThrow('No design library configured');
    await expect(editor.openDesign('d1')).rejects.toThrow('No design library configured');
    await expect(editor.renameDesign('d1', 'Name')).rejects.toThrow('No design library configured');
    await expect(editor.duplicateDesign('d1')).rejects.toThrow('No design library configured');
    await expect(editor.deleteDesign('d1')).rejects.toThrow('No design library configured');
    editor.detachDesign();
  });

  it('creates, saves as, opens, renames, duplicates and deletes drafts with undo-safe switching', async () => {
    const library = makeLibrary();
    const designStore = memoryDesignStore();
    const editor = makeEditor({ designLibrary: library.port, designStore });
    const events: string[] = [];
    editor.on('designCreate', (event) => events.push(`create:${event.item.name}`));
    editor.on('designOpen', (event) => events.push(`open:${event.id}`));
    editor.on('designRename', (event) => events.push(`rename:${event.item.name}`));
    editor.on('designDuplicate', (event) => events.push(`duplicate:${event.item.name}`));
    editor.on('designDelete', (event) => events.push(`delete:${event.id}`));
    editor.on('designSave', (event) => events.push(`save:${event.id}`));

    editor.addRow(1);
    editor.setDesignName('Launch email');
    const first = await editor.createDesign('Draft A');
    expect(first).toMatchObject({ name: 'Draft A', rowCount: 1 });
    expect(editor.getActiveDesignId()).toBeNull();

    const second = await editor.saveDesignAs('Draft B');
    expect(second.name).toBe('Draft B');
    expect(editor.getActiveDesignId()).toBe(second.id);
    expect(editor.getState().design.name).toBe('Draft B');
    expect((await editor.listDesigns()).map((item) => item.name)).toEqual(['Draft B', 'Draft A']);

    // Editing and saving updates the active draft and the legacy store.
    const row = editor.getState().design.rows[0]!;
    editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    await editor.saveDesign();
    const savedB = library.records.find((record) => record.id === second.id)!;
    expect(savedB.design.rows[0]!.columns[0]!.blocks).toHaveLength(1);
    expect(designStore.saved?.name).toBe('Draft B');
    expect(events).toContain(`save:${second.id}`);

    const opened = await editor.openDesign(first.id);
    expect(opened.name).toBe('Draft A');
    expect(editor.getActiveDesignId()).toBe(first.id);
    expect(editor.getState().design.rows).toHaveLength(1);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    // Switching drafts is undoable and restores the previous active draft too.
    editor.undo();
    expect(editor.getState().design.name).toBe('Draft B');
    expect(editor.getActiveDesignId()).toBe(second.id);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(1);
    editor.redo();
    expect(editor.getActiveDesignId()).toBe(first.id);

    editor.addBlock('divider', {
      rowId: editor.getState().design.rows[0]!.id,
      columnId: editor.getState().design.rows[0]!.columns[0]!.id,
    });
    await editor.saveDesign();
    expect(library.records.find((record) => record.id === first.id)!.design.rows[0]!.columns[0]!.blocks).toHaveLength(1);

    await expect(editor.renameDesign(first.id, '  ')).rejects.toThrow('Design name is required');
    await expect(editor.renameDesign(first.id, 'x'.repeat(121))).rejects.toThrow(/120 characters/);
    const renamed = await editor.renameDesign(first.id, 'Renamed A');
    expect(renamed.name).toBe('Renamed A');
    expect(editor.getState().design.name).toBe('Renamed A');

    const duplicate = await editor.duplicateDesign(first.id);
    expect(duplicate.name).toBe('Renamed A (copy)');
    const customCopy = await editor.duplicateDesign(first.id, 'Custom copy');
    expect(customCopy.name).toBe('Custom copy');
    await expect(editor.duplicateDesign(first.id, 'x'.repeat(121))).rejects.toThrow(/120 characters/);
    expect(editor.getActiveDesignId()).toBe(first.id);

    await expect(editor.openDesign('missing')).rejects.toThrow('Design not found');
    await editor.deleteDesign(first.id);
    expect(editor.getActiveDesignId()).toBeNull();
    expect(library.calls).toContain(`remove:${first.id}`);
    expect(events).toEqual(
      expect.arrayContaining([
        'create:Draft A',
        'create:Draft B',
        `open:${first.id}`,
        'rename:Renamed A',
        'duplicate:Renamed A (copy)',
        'duplicate:Custom copy',
        `delete:${first.id}`,
      ]),
    );

    // With no legacy design store, an active draft can still be saved.
    const libraryOnly = makeLibrary();
    const editorOnly = makeEditor({ designLibrary: libraryOnly.port });
    const item = await editorOnly.saveDesignAs('Only library');
    editorOnly.addRow(1);
    await editorOnly.saveDesign();
    expect(libraryOnly.calls).toContain(`save:${item.id}:Only library`);
    editorOnly.detachDesign();
    await expect(editorOnly.saveDesign()).rejects.toThrow('No design store configured');
  });

  it('passes list queries and supports detaching the active draft', async () => {
    const library = makeLibrary();
    const editor = makeEditor({ designLibrary: library.port });
    await editor.saveDesignAs('One');
    const query = { search: 'On', sort: 'name' as const, limit: 2 };
    await editor.listDesigns(query);
    expect(library.calls).toContain(`list:${JSON.stringify(query)}`);
    expect(editor.getActiveDesignId()).not.toBeNull();
    editor.detachDesign();
    expect(editor.getActiveDesignId()).toBeNull();
    expect(editor.getState().design.name).toBe('One');
  });
});

describe('version history parity additions', () => {
  it('renames and searches versions', async () => {
    const { store, versions } = memoryVersions();
    const editor = makeEditor({ versionStore: store });
    const renames: string[] = [];
    editor.on('versionRename', (event) => renames.push(event.version.name));
    editor.setDesignName('Spring launch');
    const first = await editor.saveVersion('First snapshot');
    editor.setDesignName('Winter sale');
    await editor.saveVersion('Second snapshot');

    expect(await editor.listVersions({ search: 'first' })).toHaveLength(1);
    expect(await editor.listVersions({ search: '  ' })).toHaveLength(2);
    expect(await editor.listVersions({ search: 'WINTER' })).toHaveLength(1);
    expect(await editor.listVersions({ search: 'spring' })).toHaveLength(1);
    expect(await editor.listVersions({ search: 'missing' })).toEqual([]);
    expect(await makeEditor().listVersions({ search: 'x' })).toEqual([]);

    const renamed = await editor.renameVersion(first.id, '  Launch candidate  ');
    expect(renamed.name).toBe('Launch candidate');
    expect(renamed.design.name).toBe('Spring launch');
    expect(renames).toEqual(['Launch candidate']);
    expect(versions.find((version) => version.id === first.id)!.name).toBe('Launch candidate');

    const fallback = await editor.renameVersion(first.id, '   ');
    expect(fallback.name).toBe('Untitled version');
    await expect(editor.renameVersion('missing', 'Name')).rejects.toThrow('Version not found');
    await expect(makeEditor().renameVersion('x', 'Y')).rejects.toThrow('No version store configured');
  });

  it('auto-snapshots the current design before restoring and keeps restore undoable', async () => {
    const { store, versions } = memoryVersions();
    const editor = makeEditor({ versionStore: store });
    const created: DesignVersion[] = [];
    editor.on('versionCreate', (event) => created.push(event.version));

    editor.setDesignName('Snapshot target');
    const target = await editor.saveVersion('Target');
    editor.setDesignName('Unsaved work');
    editor.addRow(1);
    editor.addBlock('text', {
      rowId: editor.getState().design.rows[0]!.id,
      columnId: editor.getState().design.rows[0]!.columns[0]!.id,
    });

    await editor.restoreVersion(target.id);
    expect(editor.getState().design.name).toBe('Snapshot target');
    expect(editor.getState().design.rows).toHaveLength(0);
    const snapshot = versions.find((version) => version.auto)!;
    expect(snapshot).toMatchObject({
      name: expect.stringContaining('Auto-snapshot before restoring'),
      auto: true,
      design: { name: 'Unsaved work' },
    });
    expect(snapshot.design.rows).toHaveLength(1);
    expect(created.some((version) => version.auto)).toBe(true);
    expect(versions).toHaveLength(2);

    // Undo recovers the design that was open before restoring.
    editor.undo();
    expect(editor.getState().design.name).toBe('Unsaved work');
    expect(editor.getState().design.rows).toHaveLength(1);

    // The auto snapshot can itself be restored later.
    await editor.restoreVersion(snapshot.id);
    expect(editor.getState().design.name).toBe('Unsaved work');
    expect(editor.getState().design.rows).toHaveLength(1);
  });
});
