import { describe, expect, it } from 'vitest';
import { DesignValidationError, Editor, addRow, createBlock, createEmptyDesign, createRow } from '../src/index.js';

function open() {
  const row = createRow('r1', 1);
  row.columns[0]!.blocks = [createBlock('text', 'b1')];
  const editor = new Editor({ initialDesign: addRow(createEmptyDesign(), row) });
  return { editor, columnId: row.columns[0]!.id };
}

describe('edits that would make a design unloadable', () => {
  it('are refused and leave the design and undo history alone', () => {
    const { editor, columnId } = open();
    const before = editor.exportJson();
    for (const edit of [
      () => editor.updateBlock('b1', { borderWidth: -1 }),
      () => editor.updateRow('r1', { borderWidth: -1 }),
      () => editor.updateColumn('r1', columnId, { borderWidth: -1 }),
      () => editor.updateBody({ contentWidth: -1 }),
    ]) {
      expect(edit).toThrow(DesignValidationError);
    }
    expect(editor.exportJson()).toBe(before);
    expect(editor.getState().canUndo).toBe(false);
  });

  it('still applies valid ones', () => {
    const { editor } = open();
    editor.updateBlock('b1', { borderWidth: 2 });
    expect(editor.getState().canUndo).toBe(true);
  });
});
