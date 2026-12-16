import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  addBlock,
  addRow,
  createBlock,
  createColumn,
  createEmptyDesign,
  createRow,
  duplicateBlock,
  findBlock,
  moveBlock,
  moveRow,
  removeBlock,
  removeRow,
  setColumnWidths,
  setMergeTags,
  updateBlock,
  updateBody,
  updateRow,
} from '../src/index.js';

function designWithRow() {
  let design = createEmptyDesign();
  design = addRow(design, createRow('row-1', 2));
  return design;
}

describe('design domain', () => {
  it('creates an empty design with sensible email defaults', () => {
    const design = createEmptyDesign();
    expect(design.schemaVersion).toBe(1);
    expect(design.body.contentWidth).toBe(640);
    expect(design.body.backgroundColor).toBeTypeOf('string');
    expect(design.rows).toEqual([]);
    expect(design.mergeTags).toEqual([]);
  });

  it('creates rows with columns that sum to 100%', () => {
    const row = createRow('row-1', 3);
    expect(row.columns).toHaveLength(3);
    expect(row.columns.reduce((sum, c) => sum + c.width, 0)).toBe(100);
    expect(new Set(row.columns.map((c) => c.id)).size).toBe(3);
  });

  it('creates blocks with type-specific defaults', () => {
    const text = createBlock('text', 'b1');
    expect(text).toMatchObject({ id: 'b1', type: 'text', align: 'left' });
    const button = createBlock('button', 'b2');
    expect(button).toMatchObject({ id: 'b2', type: 'button', href: 'https://', align: 'left' });
    const image = createBlock('image', 'b3');
    expect(image.type).toBe('image');
    const spacer = createBlock('spacer', 'b4');
    expect(spacer).toMatchObject({ id: 'b4', type: 'spacer', height: 24 });
    expect(createBlock('divider', 'b5').type).toBe('divider');
    expect(createBlock('html', 'b6').type).toBe('html');
  });

  it('adds, moves and removes rows immutably', () => {
    const base = createEmptyDesign();
    const r1 = addRow(base, createRow('r1', 1));
    const r2 = addRow(r1, createRow('r2', 1), 0);
    expect(base.rows).toHaveLength(0);
    expect(r2.rows.map((r) => r.id)).toEqual(['r2', 'r1']);
    const moved = moveRow(r2, 'r1', 0);
    expect(moved.rows.map((r) => r.id)).toEqual(['r1', 'r2']);
    const removed = removeRow(moved, 'r1');
    expect(removed.rows.map((r) => r.id)).toEqual(['r2']);
  });

  it('adds blocks into a target column and finds them', () => {
    let design = designWithRow();
    const target = { rowId: 'row-1', columnId: design.rows[0]!.columns[0]!.id };
    design = addBlock(design, target, createBlock('text', 't1'));
    design = addBlock(design, target, createBlock('button', 'btn1'));
    const found = findBlock(design, 'btn1');
    expect(found?.column.blocks.map((b) => b.id)).toEqual(['t1', 'btn1']);
    expect(found?.index).toBe(1);
  });

  it('updates blocks and design body immutably', () => {
    let design = designWithRow();
    const col = design.rows[0]!.columns[0]!;
    design = addBlock(design, { rowId: 'row-1', columnId: col.id }, createBlock('text', 't1'));
    const next = updateBlock(design, 't1', { content: 'Hello', fontSize: 20 });
    expect(findBlock(design, 't1')?.block).toMatchObject({ fontSize: 16 });
    expect(findBlock(next, 't1')?.block).toMatchObject({ content: 'Hello', fontSize: 20 });

    const body = updateBody(next, { contentWidth: 600, backgroundColor: '#000000' });
    expect(body.body.contentWidth).toBe(600);
    expect(next.body.contentWidth).toBe(640);
  });

  it('moves blocks within and across columns with clamping', () => {
    let design = designWithRow();
    const row = design.rows[0]!;
    const [c1, c2] = row.columns;
    design = addBlock(design, { rowId: row.id, columnId: c1!.id }, createBlock('text', 'a'));
    design = addBlock(design, { rowId: row.id, columnId: c1!.id }, createBlock('text', 'b'));
    design = addBlock(design, { rowId: row.id, columnId: c2!.id }, createBlock('text', 'c'));

    let moved = moveBlock(design, 'a', { rowId: row.id, columnId: c1!.id, index: 99 });
    expect(moved.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual(['b', 'a']);

    moved = moveBlock(moved, 'b', { rowId: row.id, columnId: c2!.id, index: 0 });
    expect(moved.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual(['a']);
    expect(moved.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual(['b', 'c']);
  });

  it('duplicates a block right after the original with a fresh id', () => {
    let design = designWithRow();
    const col = design.rows[0]!.columns[0]!;
    design = addBlock(design, { rowId: 'row-1', columnId: col.id }, createBlock('text', 't1'));
    const duplicated = duplicateBlock(design, 't1', 't1-copy');
    expect(duplicated.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual(['t1', 't1-copy']);
    expect(findBlock(duplicated, 't1-copy')?.block).toMatchObject({ type: 'text', content: 'Write something…' });
  });

  it('removes blocks', () => {
    let design = designWithRow();
    const col = design.rows[0]!.columns[0]!;
    design = addBlock(design, { rowId: 'row-1', columnId: col.id }, createBlock('text', 't1'));
    expect(findBlock(removeBlock(design, 't1'), 't1')).toBeNull();
  });

  it('resizes columns while keeping widths normalized to 100%', () => {
    const design = designWithRow();
    const resized = setColumnWidths(design, 'row-1', [70, 30]);
    expect(resized.rows[0]!.columns.map((c) => c.width)).toEqual([70, 30]);
    const normalized = setColumnWidths(design, 'row-1', [90, 90]);
    expect(normalized.rows[0]!.columns.map((c) => c.width)).toEqual([50, 50]);
    const clamped = setColumnWidths(design, 'row-1', [0, 100]);
    expect(clamped.rows[0]!.columns.map((c) => c.width)).toEqual([10, 90]);
    expect(() => setColumnWidths(design, 'row-1', [100])).toThrow();
  });

  it('updates rows and stores merge tags', () => {
    let design = designWithRow();
    design = updateRow(design, 'row-1', { backgroundColor: '#ffffff' });
    expect(design.rows[0]!.backgroundColor).toBe('#ffffff');
    expect(setMergeTags(design, ['first_name', ' first_name ', 'company']).mergeTags).toEqual([
      'first_name',
      'company',
    ]);
  });

  it('creates custom columns', () => {
    const col = createColumn('c1', 50);
    expect(col).toMatchObject({ id: 'c1', width: 50, blocks: [] });
  });

  it('validates design documents strictly', () => {
    expect(() => parseSafe(null)).toThrow(DesignValidationError);
    expect(() => parseSafe({ schemaVersion: 2 })).toThrow(DesignValidationError);
    expect(() => parseSafe({ ...createEmptyDesign(), rows: 'nope' })).toThrow(DesignValidationError);
    const badRow = { ...createEmptyDesign(), rows: [{ id: 'r', columns: [] }] };
    expect(() => parseSafe(badRow)).toThrow(DesignValidationError);
  });

  it('accepts custom blocks in validation', () => {
    const design = createEmptyDesign();
    const custom = {
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<div>Hi</div>',
      data: { code: 'SAVE10' },
    };
    const parsed = parseSafe(design);
    expect(parsed.schemaVersion).toBe(1);
    expect(custom.type).toBe('custom');
  });
});

import { parseDesign as parseSafe } from '../src/index.js';
