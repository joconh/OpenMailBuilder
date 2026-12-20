import { describe, expect, it } from 'vitest';
import {
  Editor,
  createEmptyDesign,
  type Design,
  type DesignStorePort,
  type DesignVersion,
  type EditorEventMap,
  type VersionHistoryStorePort,
} from '../src/index.js';

function memoryDesignStore(initial: Design | null = null): DesignStorePort & { saved: Design | null } {
  const store = {
    saved: initial,
    async save(design: Design) {
      store.saved = design;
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

function versionStore(): VersionHistoryStorePort & { versions: DesignVersion[] } {
  const versions: DesignVersion[] = [];
  return {
    versions,
    async list() {
      return [...versions];
    },
    async save(version) {
      const index = versions.findIndex((item) => item.id === version.id);
      if (index === -1) versions.push(version);
      else versions.splice(index, 1, version);
    },
    async remove(id) {
      const index = versions.findIndex((item) => item.id === id);
      if (index !== -1) versions.splice(index, 1);
    },
  };
}

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 5000,
    ...extra,
  });
}

describe('typed editor events', () => {
  it('emits change and selection change events and supports unsubscribe', () => {
    const editor = makeEditor();
    const changes: EditorEventMap['change'][] = [];
    const selections: EditorEventMap['selectionChange'][] = [];
    const offChange = editor.on('change', (event) => changes.push(event));
    const offSelect = editor.on('selectionChange', (event) => selections.push(event));

    const row = editor.addRow(2);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.previousDesign.rows).toHaveLength(0);
    expect(changes[0]!.design.rows[0]!.id).toBe(row.id);
    expect(selections).toHaveLength(1);
    expect(selections[0]).toEqual({
      previousSelection: null,
      selected: { kind: 'row', id: row.id },
    });

    editor.select({ kind: 'row', id: row.id });
    expect(selections).toHaveLength(1);
    editor.select({ kind: 'design' });
    expect(selections).toHaveLength(2);
    expect(selections[1]!.selected).toEqual({ kind: 'design' });

    editor.undo();
    expect(changes).toHaveLength(2);
    expect(changes[1]!.design.rows).toHaveLength(0);
    expect(selections).toHaveLength(3);
    expect(selections[2]!.selected).toBeNull();
    editor.redo();
    expect(changes).toHaveLength(3);
    expect(selections).toHaveLength(4);
    expect(selections[3]!.selected).toEqual({ kind: 'design' });

    offChange();
    offSelect();
    editor.select(null);
    editor.addRow(1);
    expect(changes).toHaveLength(3);
    expect(selections).toHaveLength(4);
  });

  it('emits save and load events for design persistence', async () => {
    const store = memoryDesignStore();
    const editor = makeEditor({ designStore: store });
    const saves: EditorEventMap['save'][] = [];
    const loads: EditorEventMap['load'][] = [];
    editor.on('save', (event) => saves.push(event));
    editor.on('load', (event) => loads.push(event));
    editor.addRow(1);
    await editor.saveDesign();
    expect(saves).toHaveLength(1);
    expect(saves[0]!.design.rows).toHaveLength(1);
    await editor.loadDesign();
    expect(loads).toHaveLength(1);
    expect(loads[0]!.design.rows).toHaveLength(1);
  });
});

describe('version history', () => {
  it('saves, lists, restores and deletes versions with typed events', async () => {
    const store = versionStore();
    const editor = makeEditor({ versionStore: store });
    const created: DesignVersion[] = [];
    const restored: DesignVersion[] = [];
    const deleted: string[] = [];
    editor.on('versionCreate', (event) => created.push(event.version));
    editor.on('versionRestore', (event) => restored.push(event.version));
    editor.on('versionDelete', (event) => deleted.push(event.versionId));

    editor.addRow(1);
    editor.setDesignName('Version one');
    const first = await editor.saveVersion('  Launch draft  ');
    expect(first).toMatchObject({
      name: 'Launch draft',
      createdAt: 5000,
      design: { name: 'Version one' },
    });
    expect(first.id).toMatch(/^version-/);
    expect(created).toHaveLength(1);
    expect(await editor.listVersions()).toHaveLength(1);

    editor.setDesignName('Version two');
    const second = await editor.saveVersion('   ');
    expect(second.name).toBe('Untitled version');
    expect(await editor.listVersions()).toHaveLength(2);

    editor.setDesignName('Edited again');
    await editor.restoreVersion(first.id);
    expect(editor.getState().design.name).toBe('Version one');
    expect(editor.getState().design.rows).toHaveLength(1);
    expect(restored).toHaveLength(1);
    expect(restored[0]!.id).toBe(first.id);
    expect(first.design.name).toBe('Version one');

    await editor.deleteVersion(second.id);
    expect(deleted).toEqual([second.id]);
    const remaining = await editor.listVersions();
    expect(remaining).toHaveLength(2);
    expect(remaining.some((version) => version.auto)).toBe(true);
    expect(remaining.some((version) => version.id === first.id)).toBe(true);

    await expect(editor.restoreVersion('missing')).rejects.toThrow('Version not found');
  });

  it('reports missing version stores or versions', async () => {
    const editor = makeEditor();
    expect(await editor.listVersions()).toEqual([]);
    await expect(editor.saveVersion('x')).rejects.toThrow('No version store configured');
    await expect(editor.restoreVersion('x')).rejects.toThrow('No version store configured');
    await expect(editor.deleteVersion('x')).rejects.toThrow('No version store configured');

    const stored = makeEditor({ versionStore: versionStore() });
    await expect(stored.restoreVersion('missing')).rejects.toThrow('Version not found');
    expect(createEmptyDesign().rows).toEqual([]);
  });
});
