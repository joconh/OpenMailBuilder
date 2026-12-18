import { describe, expect, it, vi } from 'vitest';
import {
  Editor,
  createBlock,
  createEmptyDesign,
  createRow,
  type DesignStorePort,
  type ImageUploadPort,
  type SavedRow,
  type SavedRowStorePort,
  type TemplateStorePort,
  type Template,
  type Design,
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

function memoryRowsStore(): SavedRowStorePort & { rows: SavedRow[] } {
  const store = {
    rows: [] as SavedRow[],
    async list() {
      return [...store.rows];
    },
    async save(row: SavedRow) {
      store.rows = [...store.rows.filter((r) => r.id !== row.id), row];
    },
    async remove(id: string) {
      store.rows = store.rows.filter((r) => r.id !== id);
    },
  };
  return store;
}

function memoryTemplateStore(): TemplateStorePort & { templates: Template[] } {
  const store = {
    templates: [] as Template[],
    async list() {
      return [...store.templates];
    },
    async save(template: Template) {
      store.templates = [...store.templates.filter((t) => t.id !== template.id), template];
    },
    async remove(id: string) {
      store.templates = store.templates.filter((t) => t.id !== id);
    },
  };
  return store;
}

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  const editor = new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...extra,
  });
  return editor;
}

describe('Editor use cases', () => {
  it('notifies subscribers on state change and supports unsubscribe', () => {
    const editor = makeEditor();
    const listener = vi.fn();
    const off = editor.subscribe(listener);
    editor.addRow(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(editor.getState().design.rows).toHaveLength(1);
    off();
    editor.addRow(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('adds rows and selects them', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    expect(row.columns).toHaveLength(2);
    expect(editor.getState().selected).toEqual({ kind: 'row', id: row.id });
  });

  it('adds blocks to the selected row first column by default', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    const block = editor.addBlock('text');
    expect(block.type).toBe('text');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual([block.id]);
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });
    expect(row.id).toBeTruthy();
  });

  it('supports adding a block to an explicit target', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    const column = row.columns[1]!;
    editor.addBlock('button', { rowId: row.id, columnId: column.id });
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks).toHaveLength(1);
  });

  it('undoes and redoes design changes, clearing redo on new action', () => {
    const editor = makeEditor();
    editor.addRow(1);
    expect(editor.getState().canUndo).toBe(true);
    editor.undo();
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(editor.getState().canRedo).toBe(true);
    editor.redo();
    expect(editor.getState().design.rows).toHaveLength(1);
    editor.undo();
    editor.addRow(2);
    expect(editor.getState().canRedo).toBe(false);
  });

  it('coalesces rapid edits sharing a key into one undo step', () => {
    let now = 1000;
    const editor = new Editor({ idGenerator: (p) => `${p}-1`, now: () => now });
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.updateBlock(block.id, { content: 'H' }, { coalesceKey: `text:${block.id}` });
    now += 200;
    editor.updateBlock(block.id, { content: 'He' }, { coalesceKey: `text:${block.id}` });
    now += 200;
    editor.updateBlock(block.id, { content: 'Hey' }, { coalesceKey: `text:${block.id}` });
    editor.undo();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({ content: 'Write something…' });
  });

  it('removes, duplicates and moves blocks', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    const c1 = row.columns[0]!;
    const c2 = row.columns[1]!;
    const a = editor.addBlock('text', { rowId: row.id, columnId: c1.id });
    editor.addBlock('text', { rowId: row.id, columnId: c1.id });
    editor.moveBlock(a.id, { rowId: row.id, columnId: c2.id, index: 0 });
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual([a.id]);
    const copy = editor.duplicateBlock(a.id)!;
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks).toHaveLength(2);
    editor.removeBlock(copy.id);
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual([a.id]);
    expect(editor.getState().selected).toBeNull();
  });

  it('updates design, rows and columns', () => {
    const editor = makeEditor();
    const row = editor.addRow(2);
    editor.updateBody({ backgroundColor: '#111111' });
    editor.updateRow(row.id, { backgroundColor: '#222222' });
    editor.resizeColumn(row.id, 0, 70);
    const updated = editor.getState().design.rows[0]!;
    expect(editor.getState().design.body.backgroundColor).toBe('#111111');
    expect(updated.backgroundColor).toBe('#222222');
    expect(updated.columns.map((c) => c.width)).toEqual([70, 30]);
  });

  it('moves rows and removes rows clearing selection', () => {
    const editor = makeEditor();
    const r1 = editor.addRow(1);
    const r2 = editor.addRow(1);
    editor.moveRow(r2.id, 0);
    expect(editor.getState().design.rows.map((r) => r.id)).toEqual([r2.id, r1.id]);
    editor.select({ kind: 'row', id: r1.id });
    editor.removeRow(r1.id);
    expect(editor.getState().selected).toBeNull();
  });

  it('manages merge tags', () => {
    const editor = makeEditor();
    editor.setMergeTags(['first_name', 'first_name', 'company']);
    expect(editor.getState().design.mergeTags).toEqual(['first_name', 'company']);
  });

  it('exports and imports JSON round-trip and rejects invalid JSON', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    const json = editor.exportJson();
    const other = makeEditor();
    other.importJson(json);
    expect(other.getState().design).toEqual(editor.getState().design);
    expect(other.getState().canUndo).toBe(true);
    other.undo();
    expect(other.getState().design.rows).toHaveLength(0);
    expect(() => other.importJson('{nope')).toThrow();
    expect(() => other.importJson('{"schemaVersion":99}')).toThrow();
  });

  it('keeps the previous design and selection recoverable after replaceDesign', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    const replacement = makeEditor();
    const replacementRow = replacement.addRow(2);
    editor.select({ kind: 'block', id: block.id });

    editor.replaceDesign(replacement.getState().design);
    expect(editor.getState().design.rows[0]!.id).toBe(replacementRow.id);
    expect(editor.getState().selected).toBeNull();
    expect(editor.getState().canUndo).toBe(true);

    editor.undo();
    expect(editor.getState().design.rows[0]!.id).toBe(row.id);
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });
    editor.redo();
    expect(editor.getState().design.rows[0]!.id).toBe(replacementRow.id);
    expect(editor.getState().selected).toBeNull();
  });

  it('saves and loads designs through the design store port', async () => {
    const store = memoryDesignStore();
    const editor = makeEditor({ designStore: store });
    editor.addRow(1);
    await editor.saveDesign();
    const loaded = makeEditor({ designStore: store });
    await loaded.loadDesign();
    expect(loaded.getState().design.rows).toHaveLength(1);
    await loaded.clearSavedDesign();
    await loaded.loadDesign();
    expect(loaded.getState().design.rows).toHaveLength(0);
  });

  it('loads a design into history and supports undo', async () => {
    const store = memoryDesignStore();
    const seed = makeEditor();
    seed.addRow(1);
    await store.save(seed.getState().design);
    const editor = makeEditor({ designStore: store });
    await editor.loadDesign();
    expect(editor.getState().design.rows).toHaveLength(1);
    editor.undo();
    expect(editor.getState().design.rows).toHaveLength(0);
  });

  it('saves, lists, inserts and deletes saved rows', async () => {
    const rows = memoryRowsStore();
    const editor = makeEditor({ savedRowStore: rows });
    const row = editor.addRow(2);
    const col = row.columns[0]!;
    editor.addBlock('text', { rowId: row.id, columnId: col.id });
    const saved = await editor.saveRow('Hero');
    expect(saved.name).toBe('Hero');
    editor.removeRow(row.id);
    expect(editor.getState().design.rows).toHaveLength(0);
    const listed = await editor.listSavedRows();
    expect(listed).toHaveLength(1);
    const inserted = await editor.insertSavedRow(saved.id);
    expect(inserted.columns).toHaveLength(2);
    expect(inserted.columns[0]!.blocks[0]).toMatchObject({ type: 'text' });
    expect(inserted.id).not.toBe(saved.row.id);
    expect(editor.getState().design.rows).toHaveLength(1);
    await editor.deleteSavedRow(saved.id);
    expect(await editor.listSavedRows()).toHaveLength(0);
  });

  it('lists starter and custom templates and loads one', async () => {
    const templates = memoryTemplateStore();
    const editor = makeEditor({ templateStore: templates });
    const starter = await editor.listTemplates();
    expect(starter.length).toBeGreaterThanOrEqual(2);
    editor.addRow(1);
    await editor.saveTemplate('My template');
    const all = await editor.listTemplates();
    expect(all.some((t) => t.name === 'My template')).toBe(true);
    const template = all.find((t) => t.name === 'My template')!;
    await editor.loadTemplate(template.id);
    expect(editor.getState().design.rows.length).toBeGreaterThan(0);
    await editor.deleteTemplate(template.id);
    expect((await editor.listTemplates()).some((t) => t.id === template.id)).toBe(false);
  });

  it('uploads images through the image uploader port', async () => {
    const uploader: ImageUploadPort = {
      upload: vi.fn(async () => ({ url: 'data:image/png;base64,abc' })),
    };
    const editor = makeEditor({ imageUploader: uploader });
    const file = new Blob(['x'], { type: 'image/png' });
    const result = await editor.uploadImage(file);
    expect(result.url).toBe('data:image/png;base64,abc');
    expect(uploader.upload).toHaveBeenCalledWith(file);
  });

  it('registers custom tools and renders them through custom renderers', () => {
    const editor = makeEditor();
    editor.registerTool({
      name: 'promo',
      label: 'Promo code',
      create: (id) => ({
        id,
        type: 'custom',
        name: 'promo',
        label: 'Promo code',
        html: '<div class="promo">SAVE10</div>',
        data: { code: 'SAVE10' },
      }),
      render: (block) => `<div class="promo">${String(block.data.code)}</div>`,
    });
    expect(editor.listTools().some((t) => t.name === 'promo')).toBe(true);
    const row = editor.addRow(1);
    const block = editor.addBlock('custom:promo', { rowId: row.id, columnId: row.columns[0]!.id });
    expect(block.type).toBe('custom');
    expect(editor.exportHtml()).toContain('<div class="promo">SAVE10</div>');
    expect(() => editor.registerTool({
      name: 'promo',
      label: 'Duplicate',
      create: (id) => ({ id, type: 'custom', name: 'promo', label: 'Dup', html: '', data: {} }),
    })).toThrow();
  });

  it('resets selection when selected block is deleted by another action', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.select({ kind: 'block', id: block.id });
    editor.removeRow(row.id);
    expect(editor.getState().selected).toBeNull();
  });

  it('replaces design and resets history', () => {
    const editor = makeEditor();
    editor.addRow(1);
    editor.setDesign(createEmptyDesign());
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(editor.getState().canUndo).toBe(false);
  });

  it('creates blocks exposed via createBlock and createRow exports', () => {
    expect(createBlock('divider', 'x').id).toBe('x');
    expect(createRow('r', 1).columns).toHaveLength(1);
  });
});
