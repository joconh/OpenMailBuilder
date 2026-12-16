import { bench, describe } from 'vitest';
import {
  Editor,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailHtml,
  type Design,
} from '../src/index.js';

function largeDesign(rows = 12, columns = 2, blocksPerColumn = 5): Design {
  let design = createEmptyDesign();
  for (let r = 0; r < rows; r++) {
    const row = createRow(`row-${r}`, columns);
    design = addRow(design, row);
    for (const column of row.columns) {
      for (let b = 0; b < blocksPerColumn; b++) {
        const type = (['text', 'button', 'image', 'divider', 'spacer'] as const)[b % 5]!;
        const block = createBlock(type, `${column.id}-block-${b}`);
        design = addBlock(design, { rowId: row.id, columnId: column.id }, block);
      }
    }
  }
  return design;
}

const design = largeDesign();
const blockCount = design.rows.reduce(
  (sum, row) => sum + row.columns.reduce((s, col) => s + col.blocks.length, 0),
  0,
);

describe(`email rendering (${blockCount} blocks)`, () => {
  bench('renderEmailHtml', () => {
    renderEmailHtml(design);
  });
});

describe('editing operations', () => {
  const editor = new Editor({ idGenerator: (p) => `${p}-bench` });
  const row = editor.addRow(2);
  const column = row.columns[0]!;
  const block = editor.addBlock('text', { rowId: row.id, columnId: column.id });

  bench('updateBlock with history coalescing', () => {
    editor.updateBlock(block.id, { content: 'Fast edit' }, { coalesceKey: `bench:${block.id}` });
  });

  bench('undo / redo cycle', () => {
    editor.undo();
    editor.redo();
  });
});
