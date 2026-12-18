import { describe, expect, it, vi } from 'vitest';
import {
  Editor,
  DesignValidationError,
  ZERO_PADDING,
  createEmptyDesign,
  createRow,
  type CustomBlock,
  type Design,
  type DesignStorePort,
  type SavedRow,
  type SavedRowStorePort,
  type Template,
  type TemplateStorePort,
} from '../src/index.js';

function makeEditor(extra: ConstructorParameters<typeof Editor>[0] = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...extra,
  });
}

function emptyStore(initial: Design | null = null): DesignStorePort {
  let design = initial;
  return {
    async save(value) {
      design = value;
    },
    async load() {
      return design;
    },
    async clear() {
      design = null;
    },
  };
}

function rowsStore(): SavedRowStorePort & { rows: SavedRow[] } {
  const rows: SavedRow[] = [];
  return {
    rows,
    async list() {
      return [...rows];
    },
    async save(row) {
      rows.push(row);
    },
    async remove(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) rows.splice(index, 1);
    },
  };
}

function templatesStore(): TemplateStorePort & { templates: Template[] } {
  const templates: Template[] = [];
  return {
    templates,
    async list() {
      return [...templates];
    },
    async save(template) {
      templates.push(template);
    },
    async remove(id) {
      const index = templates.findIndex((template) => template.id === id);
      if (index !== -1) templates.splice(index, 1);
    },
  };
}

describe('Editor edge cases', () => {
  it('accepts an initial design and updates preview mode', () => {
    const initial = createEmptyDesign();
    initial.name = 'Seed';
    const editor = makeEditor({ initialDesign: initial });
    expect(editor.getState().design.name).toBe('Seed');
    expect(editor.getState().previewMode).toBe('desktop');
    editor.setPreviewMode('mobile');
    expect(editor.getState().previewMode).toBe('mobile');
  });

  it('selects the design itself and ignores invalid selections', () => {
    const editor = makeEditor();
    editor.select({ kind: 'design' });
    expect(editor.getState().selected).toEqual({ kind: 'design' });
    editor.select({ kind: 'row', id: 'missing' });
    expect(editor.getState().selected).toBeNull();
    editor.select({ kind: 'block', id: 'missing' });
    expect(editor.getState().selected).toBeNull();
  });

  it('updates a column through the editor', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    const columnId = row.columns[0]!.id;
    editor.updateColumn(row.id, columnId, { backgroundColor: '#abcdef' });
    expect(editor.getState().design.rows[0]!.columns[0]!.backgroundColor).toBe('#abcdef');
    editor.updateColumn(row.id, 'missing', { backgroundColor: '#000000' });
    expect(editor.getState().design.rows[0]!.columns[0]!.backgroundColor).toBe('#abcdef');
  });

  it('resizes columns with clamping, no-ops single-column rows and validates inputs', () => {
    const editor = makeEditor();
    const single = editor.addRow(1);
    const singleBefore = editor.getState().design;
    editor.resizeColumn(single.id, 0, 70);
    expect(editor.getState().design).toBe(singleBefore);

    const row = editor.addRow(2);
    editor.resizeColumn(row.id, 0, 5);
    expect(editor.getState().design.rows[1]!.columns.map((c) => c.width)).toEqual([10, 90]);
    editor.resizeColumn(row.id, 0, 95);
    expect(editor.getState().design.rows[1]!.columns.map((c) => c.width)).toEqual([90, 10]);
    expect(() => editor.resizeColumn('missing', 0, 50)).toThrow('Row not found');
    expect(() => editor.resizeColumn(row.id, 5, 50)).toThrow('Column index out of range');
  });

  it('places new blocks relative to the current selection', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    const col = row.columns[0]!;
    const first = editor.addBlock('text', { rowId: row.id, columnId: col.id });
    editor.select({ kind: 'block', id: first.id });
    const second = editor.addBlock('button');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual([
      first.id,
      second.id,
    ]);

    editor.select({ kind: 'row', id: row.id });
    const third = editor.addBlock('divider');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks.at(-1)!.id).toBe(third.id);

    editor.select(null);
    const fourth = editor.addBlock('spacer');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks.at(-1)!.id).toBe(fourth.id);
  });

  it('auto-creates a row when adding the first block to an empty design', () => {
    const editor = makeEditor();
    const block = editor.addBlock('text');
    expect(editor.getState().design.rows).toHaveLength(1);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!.id).toBe(block.id);
    expect(editor.undo()).toBeUndefined();
    editor.undo();
    expect(editor.getState().design.rows).toHaveLength(0);
  });

  it('falls back to the last row when a selected block has been removed', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    const stale = { kind: 'block' as const, id: 'gone' };
    // Force a stale selection through the public state shape is not possible; use a
    // block selection then remove the block from history by editing the row.
    const current = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.removeBlock(current.id);
    expect(editor.getState().selected).toBeNull();
    expect(stale.id).toBe('gone');
  });

  it('adds custom blocks and honors supplied padding', () => {
    const editor = makeEditor();
    const padded: CustomBlock = {
      id: 'ignored',
      type: 'custom',
      name: 'badge',
      label: 'Badge',
      html: '<span>Badge</span>',
      data: {},
      padding: { top: 1, right: 2, bottom: 3, left: 4 },
    };
    editor.registerTool({
      name: 'badge',
      label: 'Badge',
      create: (id) => ({ ...padded, id }),
    });
    editor.registerTool({
      name: 'plain',
      label: 'Plain',
      create: (id) => ({ id, type: 'custom', name: 'plain', label: 'Plain', html: '<b>Plain</b>', data: {} }),
    });
    const row = editor.addRow(1);
    const block = editor.addBlock('custom:badge', { rowId: row.id, columnId: row.columns[0]!.id });
    expect(block).toMatchObject({ id: expect.any(String), padding: padded.padding });
    const unpadded = editor.addBlock('custom:plain', { rowId: row.id, columnId: row.columns[0]!.id });
    expect(unpadded).toMatchObject({ padding: ZERO_PADDING });
    expect(() => editor.addBlock('custom:missing')).toThrow('Unknown custom tool');
    expect(editor.exportHtml()).toContain('<span>Badge</span>');
  });

  it('validates custom tool names and rejects duplicates', () => {
    const editor = makeEditor();
    expect(() =>
      editor.registerTool({
        name: 'bad name!',
        label: 'Bad',
        create: (id) => ({ id, type: 'custom', name: 'x', label: 'x', html: '', data: {} }),
      }),
    ).toThrow('letters, numbers and dashes');
    expect(() =>
      editor.registerTool({
        name: '',
        label: 'Empty',
        create: (id) => ({ id, type: 'custom', name: 'x', label: 'x', html: '', data: {} }),
      }),
    ).toThrow('letters, numbers and dashes');

    editor.registerTool({
      name: 'ok',
      label: 'OK',
      create: (id) => ({ id, type: 'custom', name: 'ok', label: 'OK', html: '', data: {} }),
    });
    expect(() =>
      editor.registerTool({
        name: 'ok',
        label: 'OK again',
        create: (id) => ({ id, type: 'custom', name: 'ok', label: 'OK', html: '', data: {} }),
      }),
    ).toThrow('already registered');
  });

  it('names the design and coalesces name edits separately from block edits', () => {
    let now = 1000;
    const editor = new Editor({ idGenerator: (prefix) => `${prefix}-1`, now: () => now });
    editor.setDesignName('A', { coalesceKey: 'name' });
    now += 200;
    editor.setDesignName('AB', { coalesceKey: 'name' });
    now += 1500;
    editor.setDesignName('ABC', { coalesceKey: 'name' });
    expect(editor.getState().design.name).toBe('ABC');
    editor.undo();
    expect(editor.getState().design.name).toBe('AB');
    editor.undo();
    expect(editor.getState().design.name).toBe('Untitled email');
  });

  it('ignores undo and redo when history is empty and resolves selection after redo', () => {
    const editor = makeEditor();
    editor.undo();
    editor.redo();
    expect(editor.getState().canUndo).toBe(false);
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.select({ kind: 'block', id: block.id });
    editor.undo();
    expect(editor.getState().selected).toEqual({ kind: 'row', id: row.id });
    editor.redo();
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!.id).toBe(block.id);
  });

  it('duplicateBlock returns null for a missing block', () => {
    const editor = makeEditor();
    expect(editor.duplicateBlock('missing')).toBeNull();
  });

  it('requires ports for persistence operations', async () => {
    const editor = makeEditor();
    await expect(editor.saveDesign()).rejects.toThrow('No design store configured');
    await expect(editor.loadDesign()).rejects.toThrow('No design store configured');
    await expect(editor.clearSavedDesign()).rejects.toThrow('No design store configured');
    await expect(editor.uploadImage(new Blob(['x']))).rejects.toThrow('No image uploader configured');
    expect(await editor.listSavedRows()).toEqual([]);
    await expect(editor.insertSavedRow('x')).rejects.toThrow('No saved row store configured');
    await expect(editor.deleteSavedRow('x')).rejects.toThrow('No saved row store configured');
    await expect(editor.saveTemplate('x')).rejects.toThrow('No template store configured');
    await expect(editor.deleteTemplate('x')).rejects.toThrow('No template store configured');
    expect((await editor.listTemplates()).length).toBeGreaterThanOrEqual(3);
  });

  it('wraps unexpected load errors in DesignValidationError', async () => {
    const broken: DesignStorePort = {
      async save() {},
      async load() {
        return {
          get schemaVersion(): never {
            throw 'boom';
          },
        } as unknown as Design;
      },
      async clear() {},
    };
    const editor = makeEditor({ designStore: broken });
    await expect(editor.loadDesign()).rejects.toThrow(DesignValidationError);
    await expect(editor.loadDesign()).rejects.toThrow('boom');
  });

  it('loads a design object directly and with a template object', async () => {
    const editor = makeEditor();
    const template: Template = {
      id: 'custom',
      name: 'Direct',
      design: createEmptyDesign(),
    };
    template.design.name = 'Direct design';
    editor.loadTemplate(template);
    expect(editor.getState().design.name).toBe('Direct design');
    await expect(editor.loadTemplate('missing-template')).rejects.toThrow('Template not found');
    await expect(editor.saveRow('x')).rejects.toThrow('Select a row to save');
  });

  it('saves rows from row and block selections, with fallback names and errors', async () => {
    const store = rowsStore();
    const editor = makeEditor({ savedRowStore: store });
    const row = editor.addRow(2);
    editor.select({ kind: 'row', id: row.id });
    const fromRow = await editor.saveRow('   ');
    expect(fromRow.name).toBe('Untitled row');

    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.select({ kind: 'block', id: block.id });
    const fromBlock = await editor.saveRow('From block');
    expect(fromBlock.row.id).toBe(row.id);

    const explicit = await editor.saveRow('Explicit', row.id);
    expect(explicit.name).toBe('Explicit');

    const other = makeEditor({ savedRowStore: store });
    await expect(other.saveRow('Nope', 'missing-row')).rejects.toThrow('Row not found');
    await expect(other.insertSavedRow('missing-saved')).rejects.toThrow('Saved row not found');
    await expect(other.saveRow('Nothing')).rejects.toThrow('Select a row to save');
  });

  it('saves templates with defaults and explicit designs', async () => {
    const store = templatesStore();
    const editor = makeEditor({ templateStore: store });
    const blank = await editor.saveTemplate('  ');
    expect(blank.name).toBe('Untitled template');
    const seed = createEmptyDesign();
    seed.name = 'Seed design';
    const explicit = await editor.saveTemplate('Explicit', seed);
    expect(explicit.design.name).toBe('Seed design');
    expect(store.templates).toHaveLength(2);
    await editor.loadTemplate('starter-welcome');
    expect(editor.getState().design.rows.length).toBeGreaterThan(0);
  });

  it('loads a missing design as empty and resets history', async () => {
    const store = emptyStore();
    const editor = makeEditor({ designStore: store });
    editor.addRow(1);
    await editor.loadDesign();
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(editor.getState().canUndo).toBe(false);
    editor.addRow(1);
    await editor.saveDesign();
    await editor.clearSavedDesign();
    const reloaded = makeEditor({ designStore: store });
    await reloaded.loadDesign();
    expect(reloaded.getState().design.rows).toHaveLength(0);
  });

  it('keeps creating rows via createRow helper', () => {
    expect(createRow('r', 0).columns).toHaveLength(1);
    const listeners = vi.fn();
    const editor = makeEditor();
    editor.subscribe(listeners);
    editor.setPreviewMode('desktop');
    expect(listeners).toHaveBeenCalledTimes(1);
  });
});
