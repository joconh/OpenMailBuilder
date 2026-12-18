import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  Editor,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  setRowColumnCount,
} from '../src/index.js';

function editorWithRow(count: number) {
  let n = 0;
  const editor = new Editor({ idGenerator: (prefix) => `${prefix}-${++n}` });
  const row = editor.addRow(count);
  return { editor, row };
}

describe('row column count and presets', () => {
  it('reduces columns while moving blocks into the last remaining column', () => {
    let design = addRow(createEmptyDesign(), createRow('r1', 4));
    const row = design.rows[0]!;
    for (const [column, id] of row.columns.map((column, index) => [column, `b${index + 1}`] as const)) {
      design = addBlock(
        design,
        { rowId: row.id, columnId: column.id },
        createBlock('text', id),
      );
    }

    const reduced = setRowColumnCount(design, row.id, 2);
    expect(reduced.rows[0]!.columns.map((column) => column.id)).toEqual([
      'r1-col-1',
      'r1-col-2',
    ]);
    expect(reduced.rows[0]!.columns.map((column) => column.width)).toEqual([50, 50]);
    expect(reduced.rows[0]!.columns[0]!.blocks.map((block) => block.id)).toEqual(['b1']);
    expect(reduced.rows[0]!.columns[1]!.blocks.map((block) => block.id)).toEqual([
      'b2',
      'b3',
      'b4',
    ]);

    // Input design is untouched.
    expect(design.rows[0]!.columns).toHaveLength(4);
    expect(design.rows[0]!.columns[1]!.blocks.map((block) => block.id)).toEqual(['b2']);

    const single = setRowColumnCount(reduced, row.id, 1);
    expect(single.rows[0]!.columns[0]!.width).toBe(100);
    expect(single.rows[0]!.columns[0]!.blocks.map((block) => block.id)).toEqual([
      'b1',
      'b2',
      'b3',
      'b4',
    ]);
  });

  it('adds columns with equal widths or supplied preset widths', () => {
    let design = addRow(createEmptyDesign(), createRow('r1', 1));
    const row = design.rows[0]!;
    design = addBlock(
      design,
      { rowId: row.id, columnId: row.columns[0]!.id },
      createBlock('text', 'b1'),
    );

    const three = setRowColumnCount(design, row.id, 3, undefined, ['r1-col-1', 'c2', 'c3']);
    expect(three.rows[0]!.columns.map((column) => column.id)).toEqual([
      'r1-col-1',
      'c2',
      'c3',
    ]);
    expect(three.rows[0]!.columns.map((column) => column.width)).toEqual([34, 33, 33]);
    expect(three.rows[0]!.columns[0]!.blocks.map((block) => block.id)).toEqual(['b1']);

    const preset = setRowColumnCount(design, row.id, 4, [20, 20, 30, 30]);
    expect(preset.rows[0]!.columns.map((column) => column.width)).toEqual([20, 20, 30, 30]);

    const custom = setRowColumnCount(design, row.id, 2, [33, 67]);
    expect(setRowColumnCount(custom, row.id, 2).rows[0]!.columns.map((column) => column.width))
      .toEqual([33, 67]);
    expect(() => setRowColumnCount(design, 'missing', 2)).toThrow('Row not found');
  });

  it('clamps column counts and handles missing rows', () => {
    const { editor, row } = editorWithRow(2);
    expect(() => editor.setRowColumnCount('missing', 2)).toThrow('Row not found');

    const before = editor.getState().design;
    editor.setRowColumnCount(row.id, 2);
    expect(editor.getState().design).toBe(before);

    editor.setRowColumnCount(row.id, 99);
    expect(editor.getState().design.rows[0]!.columns).toHaveLength(4);
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([
      25, 25, 25, 25,
    ]);
    editor.setRowColumnCount(row.id, 0);
    expect(editor.getState().design.rows[0]!.columns).toHaveLength(1);
  });

  it('keeps block placement, updates selection and supports undo/redo', () => {
    const { editor, row } = editorWithRow(4);
    for (const [index, column] of row.columns.entries()) {
      editor.addBlock('text', { rowId: row.id, columnId: column.id }, index);
    }
    editor.select({ kind: 'column', id: row.columns[3]!.id });
    editor.setRowColumnCount(row.id, 2);

    let state = editor.getState();
    expect(state.selected).toEqual({ kind: 'row', id: row.id });
    expect(state.design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([1, 3]);

    editor.undo();
    state = editor.getState();
    expect(state.design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([
      1, 1, 1, 1,
    ]);

    editor.redo();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([
      1, 3,
    ]);

    const kept = editor.getState().design.rows[0]!.columns[0]!.id;
    editor.select({ kind: 'column', id: kept });
    editor.setRowColumnCount(row.id, 1);
    expect(editor.getState().selected).toEqual({ kind: 'column', id: kept });
  });

  it('adds a block to the selected column and coalesces column updates', () => {
    let now = 1000;
    let n = 0;
    const editor = new Editor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      now: () => now,
    });
    const row = editor.addRow(2);
    editor.select({ kind: 'column', id: row.columns[1]!.id });
    const block = editor.addBlock('text');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toEqual([]);
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual([block.id]);
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });

    editor.updateColumn(row.id, row.columns[0]!.id, { backgroundColor: '#111111' }, { coalesceKey: 'bg' });
    now += 100;
    editor.updateColumn(row.id, row.columns[0]!.id, { backgroundColor: '#222222' }, { coalesceKey: 'bg' });
    expect(editor.getState().design.rows[0]!.columns[0]!.backgroundColor).toBe('#222222');
    editor.undo();
    expect(editor.getState().design.rows[0]!.columns[0]!.backgroundColor).toBe('transparent');
    expect(editor.select({ kind: 'column', id: 'missing' })).toBeUndefined();
    editor.select({ kind: 'column', id: 'missing' });
    expect(editor.getState().selected).toBeNull();
  });
});

describe('column property model and rendering', () => {
  it('validates optional column properties and stays backward compatible', () => {
    const base = addRow(createEmptyDesign(), createRow('r1', 1));
    expect(parseDesign(base).rows[0]!.columns[0]!.hideOnDesktop).toBeUndefined();

    const row = base.rows[0]!;
    const column = row.columns[0]!;
    const decorated = {
      ...base,
      rows: [
        {
          ...row,
          columns: [
            {
              ...column,
              borderWidth: 2,
              borderColor: 'rgba(15, 118, 110, 0.5)',
              borderStyle: 'dashed' as const,
              borderRadius: 8,
              hideOnDesktop: true,
              hideOnMobile: false,
            },
          ],
        },
      ],
    };
    expect(parseDesign(decorated).rows[0]!.columns[0]).toMatchObject({
      borderWidth: 2,
      borderStyle: 'dashed',
      borderRadius: 8,
      hideOnDesktop: true,
      hideOnMobile: false,
    });

    const withColumn = (patch: Record<string, unknown>) => ({
      ...base,
      rows: [{ ...row, columns: [{ ...column, ...patch }] }],
    });
    expect(() => parseDesign(withColumn({ borderWidth: '2' }))).toThrow(DesignValidationError);
    expect(() => parseDesign(withColumn({ borderWidth: -1 }))).toThrow('must be non-negative');
    expect(() => parseDesign(withColumn({ borderColor: 1 }))).toThrow('borderColor must be a string');
    expect(() => parseDesign(withColumn({ borderStyle: 'double' }))).toThrow(
      'borderStyle must be solid, dashed or dotted',
    );
    expect(() => parseDesign(withColumn({ borderRadius: '8' }))).toThrow(
      'borderRadius must be a finite number',
    );
    expect(() => parseDesign(withColumn({ borderRadius: -1 }))).toThrow('must be non-negative');
    expect(() => parseDesign(withColumn({ hideOnDesktop: 'yes' }))).toThrow(
      'hideOnDesktop must be a boolean',
    );
    expect(() => parseDesign(withColumn({ hideOnMobile: 1 }))).toThrow(
      'hideOnMobile must be a boolean',
    );
  });

  it('renders column borders, radius, translucent backgrounds and responsive hide classes', () => {
    const design = addRow(createEmptyDesign(), createRow('r1', 2));
    const row = design.rows[0]!;
    const [first, second] = row.columns;
    const decorated = {
      ...design,
      rows: [
        {
          ...row,
          columns: [
            {
              ...first!,
              backgroundColor: 'rgba(15, 118, 110, 0.5)',
              borderWidth: 2,
              borderStyle: 'dashed' as const,
              borderColor: '#0f172a',
              borderRadius: 8,
              hideOnDesktop: true,
              hideOnMobile: true,
            },
            second!,
          ],
        },
      ],
    };
    const html = renderEmailHtml(decorated);
    expect(html).toContain('@media (min-width: 601px){.omb-col-hide-desktop,.omb-hide-desktop{display:none!important;}}');
    expect(html).toContain('@media (max-width: 600px){.omb-col-hide-mobile,.omb-hide-mobile{display:none!important;}}');
    expect(html).toContain('class="omb-col omb-col-hide-desktop omb-col-hide-mobile"');
    expect(html).toContain(
      'background-color:rgba(15, 118, 110, 0.5);border:2px dashed #0f172a;border-radius:8px;',
    );
    expect(html).toContain('class="omb-col" width="50%"');
  });
});
