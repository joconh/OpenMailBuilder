import {
  Editor,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailHtml,
} from '../packages/core/dist/index.js';

function largeDesign(rows = 12, columns = 2, blocksPerColumn = 5) {
  let design = createEmptyDesign();
  for (let r = 0; r < rows; r++) {
    const row = createRow(`row-${r}`, columns);
    design = addRow(design, row);
    for (const column of row.columns) {
      for (let b = 0; b < blocksPerColumn; b++) {
        const type = ['text', 'button', 'image', 'divider', 'spacer'][b % 5];
        const block = createBlock(type, `${column.id}-block-${b}`);
        design = addBlock(design, { rowId: row.id, columnId: column.id }, block);
      }
    }
  }
  return design;
}

function measure(label, fn, iterations) {
  for (let i = 0; i < Math.min(iterations, 200); i++) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const elapsed = performance.now() - start;
  const mean = elapsed / iterations;
  return { label, mean, iterations };
}

const design = largeDesign();
const blockCount = design.rows.reduce(
  (sum, row) => sum + row.columns.reduce((s, col) => s + col.blocks.length, 0),
  0,
);

const editor = new Editor({ idGenerator: (prefix) => `${prefix}-bench` });
const row = editor.addRow(2);
const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0].id });

const results = [
  measure(`renderEmailHtml (${blockCount} blocks)`, () => renderEmailHtml(design), 1000),
  measure(
    'updateBlock with history coalescing',
    () => editor.updateBlock(block.id, { content: 'Fast edit' }, { coalesceKey: `bench:${block.id}` }),
    20000,
  ),
  measure('undo / redo cycle', () => {
    editor.undo();
    editor.redo();
  }, 50000),
];

console.log('OpenMailBuilder core benchmarks (mean per operation):');
for (const result of results) {
  console.log(`  ${result.label}: ${(result.mean * 1000).toFixed(2)} µs (${result.iterations} iterations)`);
}

const renderResult = results[0];
const updateResult = results[1];
let failed = false;
if (renderResult.mean > 5) {
  console.error(`FAIL: render mean ${renderResult.mean.toFixed(3)} ms exceeds 5 ms budget`);
  failed = true;
}
if (updateResult.mean > 2) {
  console.error(`FAIL: update mean ${updateResult.mean.toFixed(3)} ms exceeds 2 ms budget`);
  failed = true;
}
if (failed) process.exit(1);
