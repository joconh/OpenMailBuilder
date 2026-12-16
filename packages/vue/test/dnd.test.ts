import { describe, expect, it } from 'vitest';
import {
  createBrowserEditor,
  DataUrlImageUploader,
  LocalStorageDesignStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  MemoryStorage,
} from '../src/index.js';
import { applyDrop, resolveDropTarget } from '../src/dnd.js';

function makeEditor() {
  let n = 0;
  return createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    designStore: new LocalStorageDesignStore(new MemoryStorage()),
    savedRowStore: new LocalStorageSavedRowStore(new MemoryStorage()),
    templateStore: new LocalStorageTemplateStore(new MemoryStorage()),
    imageUploader: new DataUrlImageUploader(),
  });
}

describe('dnd helpers', () => {
  it('applies block, new-block and row drops', () => {
    const editor = makeEditor();
    editor.addRow(2);
    editor.addRow(1);
    const firstRow = editor.getState().design.rows[0]!;
    const secondRow = editor.getState().design.rows[1]!;
    const text = editor.addBlock('text', {
      rowId: firstRow.id,
      columnId: firstRow.columns[0]!.id,
    });

    expect(
      applyDrop(editor, { kind: 'new-block', blockType: 'divider' }, {
        kind: 'block',
        rowId: firstRow.id,
        rowIndex: 0,
        columnId: firstRow.columns[0]!.id,
        index: 0,
      }),
    ).toBe(true);
    expect(
      editor.getState().design.rows[0]!.columns[0]!.blocks.map((block) => block.type),
    ).toEqual(['divider', 'text']);

    expect(
      applyDrop(editor, { kind: 'block', blockId: text.id }, {
        kind: 'column',
        rowId: firstRow.id,
        rowIndex: 0,
        columnId: firstRow.columns[1]!.id,
      }),
    ).toBe(true);
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks[0]!.id).toBe(text.id);

    expect(
      applyDrop(editor, { kind: 'row', rowId: secondRow.id }, {
        kind: 'row',
        rowId: firstRow.id,
        rowIndex: 0,
      }),
    ).toBe(true);
    expect(editor.getState().design.rows.map((row) => row.id)).toEqual([secondRow.id, firstRow.id]);

    // Dropping an item onto itself is a no-op and invalid targets are ignored.
    expect(
      applyDrop(editor, { kind: 'row', rowId: secondRow.id }, {
        kind: 'row',
        rowId: secondRow.id,
        rowIndex: 0,
      }),
    ).toBe(false);
    expect(
      applyDrop(editor, { kind: 'block', blockId: text.id }, {
        kind: 'block',
        rowId: firstRow.id,
        rowIndex: 1,
        columnId: firstRow.columns[1]!.id,
        index: 0,
      }),
    ).toBe(false);
    expect(applyDrop(editor, null, null)).toBe(false);
    expect(
      applyDrop(editor, { kind: 'block', blockId: text.id }, {
        kind: 'block',
        rowId: firstRow.id,
        rowIndex: 1,
        columnId: 'missing',
        index: 0,
      }),
    ).toBe(false);
    expect(
      applyDrop(editor, { kind: 'block', blockId: text.id }, {
        kind: 'row',
        rowId: firstRow.id,
        rowIndex: 1,
      }),
    ).toBe(false);
    expect(
      applyDrop(editor, { kind: 'new-block', blockType: 'text' }, {
        kind: 'column',
        rowId: firstRow.id,
        rowIndex: 1,
        columnId: firstRow.columns[0]!.id,
      }),
    ).toBe(true);
  });

  it('resolves the innermost drop target from DOM attributes', () => {
    document.body.innerHTML = `
      <div data-drop-row-id="r1" data-drop-row-index="0">
        <div data-drop-row-id="r1" data-drop-row-index="0" data-drop-column-id="c1">
          <div data-drop-row-id="r1" data-drop-row-index="0" data-drop-column-id="c1" data-drop-block-index="1">
            <span id="inner"></span>
          </div>
        </div>
      </div>
    `;
    const inner = document.getElementById('inner');
    expect(resolveDropTarget(inner)).toEqual({
      kind: 'block',
      rowId: 'r1',
      rowIndex: 0,
      columnId: 'c1',
      index: 1,
    });
    expect(resolveDropTarget(document.querySelector('[data-drop-column-id]'))).toEqual({
      kind: 'column',
      rowId: 'r1',
      rowIndex: 0,
      columnId: 'c1',
    });
    expect(resolveDropTarget(document.querySelector('[data-drop-row-index]'))).toEqual({
      kind: 'row',
      rowId: 'r1',
      rowIndex: 0,
    });
    expect(resolveDropTarget(document.body)).toBeNull();
    expect(resolveDropTarget(null)).toBeNull();
    document.body.innerHTML = '<div data-drop-block-index="x" data-drop-row-id="r" data-drop-column-id="c"></div>';
    expect(resolveDropTarget(document.body.firstElementChild)).toBeNull();
  });
});
