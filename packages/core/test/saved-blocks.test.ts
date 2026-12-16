import { describe, expect, it } from 'vitest';
import {
  Editor,
  type SavedBlock,
  type SavedBlockStorePort,
} from '../src/index.js';

function blocksStore(): SavedBlockStorePort & { blocks: SavedBlock[] } {
  const blocks: SavedBlock[] = [];
  return {
    blocks,
    async list() {
      return [...blocks];
    },
    async save(block) {
      blocks.splice(
        blocks.findIndex((item) => item.id === block.id) >= 0
          ? blocks.findIndex((item) => item.id === block.id)
          : blocks.length,
        1,
        block,
      );
    },
    async remove(id) {
      const index = blocks.findIndex((item) => item.id === id);
      if (index !== -1) blocks.splice(index, 1);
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

describe('saved blocks', () => {
  it('saves a selected block as a deep-cloned reusable entity', async () => {
    const store = blocksStore();
    const editor = makeEditor({ savedBlockStore: store });
    const row = editor.addRow(1);
    const column = row.columns[0]!;
    const block = editor.addBlock('text', { rowId: row.id, columnId: column.id });
    editor.updateBlock(block.id, { content: '<p>Reusable promo</p>' });
    editor.select({ kind: 'block', id: block.id });

    const saved = await editor.saveBlock('  Promo block  ');
    expect(saved).toMatchObject({
      name: 'Promo block',
      createdAt: 5000,
      block: { id: block.id, type: 'text', content: '<p>Reusable promo</p>' },
    });
    expect(saved.id).not.toBe(block.id);
    expect(await editor.listSavedBlocks()).toHaveLength(1);

    editor.updateBlock(block.id, { content: '<p>Changed</p>' });
    expect(saved.block).toMatchObject({ content: '<p>Reusable promo</p>' });
    expect(store.blocks[0]!.block).toMatchObject({ content: '<p>Reusable promo</p>' });

    const fallback = await editor.saveBlock('   ', block.id);
    expect(fallback.name).toBe('Untitled block');
  });

  it('inserts saved blocks into an explicit target with fresh ids', async () => {
    const editor = makeEditor({ savedBlockStore: blocksStore() });
    const firstRow = editor.addRow(1);
    const firstColumn = firstRow.columns[0]!;
    const original = editor.addBlock('button', {
      rowId: firstRow.id,
      columnId: firstColumn.id,
    });
    editor.updateBlock(original.id, { text: 'Buy now' });
    const saved = await editor.saveBlock('CTA', original.id);

    const secondRow = editor.addRow(1);
    const secondColumn = secondRow.columns[0]!;
    const inserted = await editor.insertSavedBlock(saved.id, {
      rowId: secondRow.id,
      columnId: secondColumn.id,
      index: 0,
    });
    expect(inserted.id).not.toBe(original.id);
    expect(inserted).toMatchObject({ type: 'button', text: 'Buy now' });
    expect(editor.getState().selected).toEqual({ kind: 'block', id: inserted.id });
    expect(editor.getState().design.rows[1]!.columns[0]!.blocks[0]!.id).toBe(inserted.id);
  });

  it('inserts after a selected block, into a selected row, or into a new row', async () => {
    const editor = makeEditor({ savedBlockStore: blocksStore() });
    const row = editor.addRow(1);
    const column = row.columns[0]!;
    const first = editor.addBlock('text', { rowId: row.id, columnId: column.id });
    const saved = await editor.saveBlock('Text', first.id);

    editor.select({ kind: 'block', id: first.id });
    const after = await editor.insertSavedBlock(saved.id);
    expect(after.id).not.toBe(first.id);
    expect(
      editor.getState().design.rows[0]!.columns[0]!.blocks.map((block) => block.type),
    ).toEqual(['text', 'text']);

    editor.select({ kind: 'row', id: row.id });
    const inRow = await editor.insertSavedBlock(saved.id);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(3);
    expect(inRow.id).not.toBe(after.id);

    editor.select({ kind: 'design' });
    const newRow = await editor.insertSavedBlock(saved.id);
    expect(editor.getState().design.rows).toHaveLength(2);
    expect(editor.getState().design.rows[1]!.columns[0]!.blocks[0]!.id).toBe(newRow.id);
    expect(editor.getState().selected).toEqual({ kind: 'block', id: newRow.id });
  });

  it('lists, deletes and reports missing saved blocks or ports', async () => {
    const editor = makeEditor();
    expect(await editor.listSavedBlocks()).toEqual([]);
    await expect(editor.saveBlock('x')).rejects.toThrow('Select a block to save');
    const noStoreRow = editor.addRow(1);
    const noStoreBlock = editor.addBlock('text', {
      rowId: noStoreRow.id,
      columnId: noStoreRow.columns[0]!.id,
    });
    await expect(editor.saveBlock('x', noStoreBlock.id)).rejects.toThrow(
      'No saved block store configured',
    );
    await expect(editor.insertSavedBlock('x')).rejects.toThrow('No saved block store configured');
    await expect(editor.deleteSavedBlock('x')).rejects.toThrow('No saved block store configured');

    const store = blocksStore();
    const withStore = makeEditor({ savedBlockStore: store });
    await expect(withStore.saveBlock('x')).rejects.toThrow('Select a block to save');
    const row = withStore.addRow(1);
    const block = withStore.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    await expect(withStore.saveBlock('x', 'missing-block')).rejects.toThrow('Block not found');
    const saved = await withStore.saveBlock('Keep', block.id);
    await expect(withStore.insertSavedBlock('missing-saved')).rejects.toThrow(
      'Saved block not found',
    );
    await withStore.deleteSavedBlock(saved.id);
    expect(await withStore.listSavedBlocks()).toEqual([]);
  });
});
