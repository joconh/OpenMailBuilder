import { describe, expect, it, vi } from 'vitest';
import {
  DesignValidationError,
  addBlock,
  addRow,
  cloneRowWithNewIds,
  createBlock,
  createEmptyDesign,
  createRow,
  defaultId,
  duplicateBlock,
  findBlock,
  moveBlock,
  moveRow,
  normalizeWidths,
  parseDesign,
  parseDesignJson,
  removeBlock,
  removeRow,
  setColumnWidths,
  setDesignName,
  updateBlock,
  updateColumn,
  updateRow,
  type Design,
} from '../src/index.js';

function fullDesign(): Design {
  return {
    schemaVersion: 1,
    name: 'All blocks',
    body: {
      backgroundColor: '#ffffff',
      contentWidth: 640,
      fontFamily: 'Arial, sans-serif',
      textColor: '#111111',
    },
    rows: [
      {
        id: 'row-1',
        backgroundColor: 'transparent',
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
        columns: [
          {
            id: 'col-1',
            width: 100,
            backgroundColor: 'transparent',
            padding: { top: 0, right: 0, bottom: 0, left: 0 },
            blocks: [
              {
                id: 'text-1',
                type: 'text',
                content: '<p>Hello</p>',
                color: '#111111',
                fontSize: 16,
                lineHeight: 24,
                align: 'left',
                padding: { top: 1, right: 2, bottom: 3, left: 4 },
              },
              {
                id: 'image-1',
                type: 'image',
                src: 'https://example.com/a.png',
                alt: 'A',
                href: '',
                width: 100,
                align: 'center',
                borderRadius: 8,
                padding: { top: 0, right: 0, bottom: 0, left: 0 },
              },
              {
                id: 'button-1',
                type: 'button',
                text: 'Go',
                href: 'https://example.com',
                backgroundColor: '#0f766e',
                color: '#ffffff',
                fontSize: 16,
                borderRadius: 6,
                align: 'center',
                padding: { top: 0, right: 0, bottom: 0, left: 0 },
              },
              {
                id: 'divider-1',
                type: 'divider',
                color: '#cccccc',
                thickness: 1,
                width: 100,
                padding: { top: 0, right: 0, bottom: 0, left: 0 },
              },
              { id: 'spacer-1', type: 'spacer', height: 24 },
              {
                id: 'html-1',
                type: 'html',
                content: '<p>Raw</p>',
                padding: { top: 0, right: 0, bottom: 0, left: 0 },
              },
              {
                id: 'custom-1',
                type: 'custom',
                name: 'promo',
                label: 'Promo',
                html: '<div>Hi</div>',
                data: { code: 'SAVE10' },
                padding: { top: 4, right: 4, bottom: 4, left: 4 },
              },
            ],
          },
        ],
      },
    ],
    mergeTags: ['first_name'],
  };
}

function designWith(widths: number[], count = widths.length): Design {
  let design = createEmptyDesign();
  const row = createRow('r1', count);
  row.columns.forEach((column, i) => {
    column.width = widths[i] ?? 100 / count;
  });
  design = addRow(design, row);
  return design;
}

describe('design normalization and mutations', () => {
  it('normalizes widths with water-filling, clamping and rounding', () => {
    expect(normalizeWidths([])).toEqual([]);
    expect(normalizeWidths([50, 50])).toEqual([50, 50]);
    expect(normalizeWidths([96, 2, 2])).toEqual([80, 10, 10]);
    expect(normalizeWidths([33.33, 33.33, 33.34])).toEqual([33, 33, 34]);
    expect(normalizeWidths([0, 0, 0])).toEqual([34, 33, 33]);
    expect(normalizeWidths([Number.NaN, -5, 40])).toEqual([10, 10, 80]);
    // Too many columns to fit the 10% minimum fall back to equal widths.
    const many = normalizeWidths(Array.from({ length: 11 }, () => 1));
    expect(many).toHaveLength(11);
    expect(many.reduce((a, b) => a + b, 0)).toBe(100);
    expect(Math.min(...many)).toBeGreaterThanOrEqual(9);
  });

  it('throws on unknown block types at runtime', () => {
    expect(() => createBlock('nope' as never, 'x')).toThrow('Unknown block type');
  });

  it('updates columns and ignores missing targets', () => {
    const design = designWith([50, 50]);
    const columnId = design.rows[0]!.columns[0]!.id;
    const updated = updateColumn(design, 'r1', columnId, { backgroundColor: '#ff0000' });
    expect(updated.rows[0]!.columns[0]!.backgroundColor).toBe('#ff0000');
    expect(design.rows[0]!.columns[0]!.backgroundColor).toBe('transparent');
    expect(updateColumn(design, 'missing', columnId, { backgroundColor: '#000' })).toEqual(design);
    expect(updateColumn(design, 'r1', 'missing', { backgroundColor: '#000' })).toEqual(design);
  });

  it('returns unchanged clones for missing rows, blocks and targets', () => {
    const design = designWith([100]);
    expect(updateRow(design, 'missing', { backgroundColor: '#000' })).toEqual(design);
    expect(moveRow(design, 'missing', 0)).toEqual(design);
    expect(removeRow(design, 'missing')).toEqual(design);
    expect(updateBlock(design, 'missing', { content: 'x' })).toEqual(design);
    expect(removeBlock(design, 'missing')).toEqual(design);
    expect(duplicateBlock(design, 'missing', 'copy')).toEqual(design);
    expect(moveBlock(design, 'missing', { rowId: 'r1', columnId: 'missing' })).toEqual(design);

    const col = design.rows[0]!.columns[0]!;
    const withBlock = addBlock(design, { rowId: 'r1', columnId: col.id }, createBlock('text', 'b1'));
    expect(moveBlock(withBlock, 'b1', { rowId: 'missing', columnId: col.id })).toEqual(withBlock);
    expect(findBlock(withBlock, 'b1')?.block.id).toBe('b1');
  });

  it('inserts a block at an explicit index and clamps it', () => {
    const design = designWith([100]);
    const col = design.rows[0]!.columns[0]!;
    const target = { rowId: 'r1', columnId: col.id };
    let next = addBlock(design, target, createBlock('text', 'a'));
    next = addBlock(next, { ...target, index: 0 }, createBlock('text', 'b'));
    expect(next.rows[0]!.columns[0]!.blocks.map((b) => b.id)).toEqual(['b', 'a']);
    expect(() => addBlock(design, { rowId: 'nope', columnId: col.id }, createBlock('text', 'c'))).toThrow(
      'Target column not found',
    );
  });

  it('renames the design and clones rows with fresh IDs', () => {
    const renamed = setDesignName(designWith([100]), 'Campaign');
    expect(renamed.name).toBe('Campaign');
    let n = 0;
    const row = createRow('row-x', 2);
    row.columns[0] = { ...row.columns[0]!, blocks: [createBlock('text', 'text-x')] };
    const copy = cloneRowWithNewIds(row, (prefix) => `${prefix}-new-${++n}`);
    expect(copy.id).toBe('row-new-1');
    expect(copy.columns.map((c) => c.id)).toEqual(['col-new-2', 'col-new-4']);
    expect(copy.columns[0]!.blocks[0]!.id).toBe('block-new-3');
    expect(row.id).toBe('row-x');
  });

  it('sets column widths for 3 columns and validates input', () => {
    const design = designWith([34, 33, 33], 3);
    const balanced = setColumnWidths(design, 'r1', [96, 2, 2]);
    expect(balanced.rows[0]!.columns.map((c) => c.width)).toEqual([80, 10, 10]);
    expect(() => setColumnWidths(design, 'missing', [50, 50])).toThrow('Row not found');
  });

  it('falls back to a non-UUID id when randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', undefined);
    try {
      expect(defaultId('block')).toMatch(/^block-[a-z0-9]+$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('design validation errors', () => {
  it('parses a full design containing every block type', () => {
    const parsed = parseDesign(fullDesign());
    expect(parsed.rows[0]!.columns[0]!.blocks).toHaveLength(7);
    expect(parsed.mergeTags).toEqual(['first_name']);
  });

  it('defaults missing names and parses valid JSON strings', () => {
    const design = fullDesign() as unknown as Record<string, unknown>;
    delete design.name;
    expect(parseDesign(design).name).toBe('Untitled email');
    expect(parseDesignJson(JSON.stringify(fullDesign())).name).toBe('All blocks');
  });

  it('reports invalid JSON with a helpful message', () => {
    expect(() => parseDesignJson('{nope')).toThrow(DesignValidationError);
    expect(() => parseDesignJson('{nope')).toThrow('Invalid JSON');
  });

  it('rejects invalid top-level design fields', () => {
    expect(() => parseDesign(null)).toThrow('Design must be an object');
    expect(() => parseDesign({ schemaVersion: 2 })).toThrow('Unsupported schemaVersion');
    expect(() => parseDesign({ ...fullDesign(), schemaVersion: 1, name: 42 })).toThrow('name must be a string');
    expect(() => parseDesign({ ...fullDesign(), schemaVersion: 1, body: null })).toThrow('body must be an object');
    expect(() => parseDesign({ ...fullDesign(), schemaVersion: 1, mergeTags: 'x' })).toThrow(
      'mergeTags must be an array',
    );
    expect(() => parseDesign({ ...fullDesign(), schemaVersion: 1, mergeTags: [1] })).toThrow(
      'mergeTags[0] must be a string',
    );
  });

  it('rejects invalid body settings', () => {
    const design = fullDesign();
    expect(() => parseDesign({ ...design, body: { ...design.body, backgroundColor: 1 } })).toThrow(
      'body.backgroundColor must be a string',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, contentWidth: '640' } })).toThrow(
      'body.contentWidth must be a finite number',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, contentWidth: Number.NaN } })).toThrow(
      'body.contentWidth must be a finite number',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, contentWidth: 100 } })).toThrow(
      'body.contentWidth must be between 320 and 1200',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, contentWidth: 2000 } })).toThrow(
      'body.contentWidth must be between 320 and 1200',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, fontFamily: 1 } })).toThrow(
      'body.fontFamily must be a string',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, textColor: null } })).toThrow(
      'body.textColor must be a string',
    );
  });

  it('rejects invalid row and column structures', () => {
    const design = fullDesign();
    expect(() => parseDesign({ ...design, rows: 'nope' })).toThrow('rows must be an array');
    expect(() => parseDesign({ ...design, rows: ['x'] })).toThrow('rows[0] must be an object');
    expect(() => parseDesign({ ...design, rows: [{ ...design.rows[0]!, id: 1 }] })).toThrow(
      'rows[0].id must be a string',
    );
    expect(() => parseDesign({ ...design, rows: [{ ...design.rows[0]!, backgroundColor: 1 }] })).toThrow(
      'rows[0].backgroundColor must be a string',
    );
    expect(() => parseDesign({ ...design, rows: [{ ...design.rows[0]!, padding: null }] })).toThrow(
      'rows[0].padding must be an object',
    );
    expect(() =>
      parseDesign({ ...design, rows: [{ ...design.rows[0]!, padding: { top: 0, right: 0, bottom: 0, left: 'x' } }] }),
    ).toThrow('rows[0].padding.left must be a finite number');
    expect(() => parseDesign({ ...design, rows: [{ ...design.rows[0]!, columns: [] }] })).toThrow(
      'rows[0].columns must be a non-empty array',
    );
    expect(() => parseDesign({ ...design, rows: [{ ...design.rows[0]!, columns: 'x' }] })).toThrow(
      'rows[0].columns must be a non-empty array',
    );
    const row = design.rows[0]!;
    expect(() => parseDesign({ ...design, rows: [{ ...row, columns: ['x'] }] })).toThrow(
      'rows[0].columns[0] must be an object',
    );
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, id: 5 }] }] }),
    ).toThrow('rows[0].columns[0].id must be a string');
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, width: '50' }] }] }),
    ).toThrow('rows[0].columns[0].width must be a finite number');
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, width: 0 }] }] }),
    ).toThrow('rows[0].columns[0].width must be between 0 and 100');
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, width: 101 }] }] }),
    ).toThrow('rows[0].columns[0].width must be between 0 and 100');
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, backgroundColor: 1 }] }] }),
    ).toThrow('rows[0].columns[0].backgroundColor must be a string');
    expect(() =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...row.columns[0]!, blocks: 'x' }] }] }),
    ).toThrow('rows[0].columns[0].blocks must be an array');
  });

  it('rejects duplicate IDs across rows, columns and blocks', () => {
    const design = fullDesign();
    const duplicateRow = { ...design.rows[0]!, columns: design.rows[0]!.columns };
    expect(() => parseDesign({ ...design, rows: [design.rows[0]!, { ...duplicateRow }] })).toThrow('Duplicate id');
    const row = design.rows[0]!;
    const duplicateColumn = { ...row, columns: [{ ...row.columns[0]! }, { ...row.columns[0]!, blocks: [] }] };
    expect(() => parseDesign({ ...design, rows: [duplicateColumn] })).toThrow('Duplicate id');
    const column = row.columns[0]!;
    const duplicateBlock = {
      ...row,
      columns: [{ ...column, blocks: [column.blocks[0]!, column.blocks[0]!] }],
    };
    expect(() => parseDesign({ ...design, rows: [duplicateBlock] })).toThrow('Duplicate id');
  });

  it('rejects malformed blocks of every type', () => {
    const design = fullDesign();
    const row = design.rows[0]!;
    const column = row.columns[0]!;
    const withBlocks = (blocks: unknown[]) =>
      parseDesign({ ...design, rows: [{ ...row, columns: [{ ...column, blocks }] }] });
    const base = column.blocks[0]!;
    expect(() => withBlocks([null])).toThrow('must be an object');
    expect(() => withBlocks([{ ...base, id: 1 }])).toThrow('id must be a string');
    expect(() => withBlocks([{ ...base, type: 1 }])).toThrow('type must be a string');
    expect(() => withBlocks([{ ...base, type: 'unknown' }])).toThrow('type is not supported');

    const text = column.blocks[0]!;
    expect(() => withBlocks([{ ...text, content: 1 }])).toThrow('content must be a string');
    expect(() => withBlocks([{ ...text, color: 1 }])).toThrow('color must be a string');
    expect(() => withBlocks([{ ...text, fontSize: '16' }])).toThrow('fontSize must be a finite number');
    expect(() => withBlocks([{ ...text, lineHeight: null }])).toThrow('lineHeight must be a finite number');
    expect(() => withBlocks([{ ...text, align: 'justify' }])).toThrow('align must be left, center or right');
    expect(() => withBlocks([{ ...text, padding: null }])).toThrow('padding must be an object');

    const image = column.blocks[1]!;
    expect(() => withBlocks([{ ...image, src: 1 }])).toThrow('src must be a string');
    expect(() => withBlocks([{ ...image, alt: 1 }])).toThrow('alt must be a string');
    expect(() => withBlocks([{ ...image, href: 1 }])).toThrow('href must be a string');
    expect(() => withBlocks([{ ...image, width: '100' }])).toThrow('width must be a finite number');
    expect(() => withBlocks([{ ...image, borderRadius: '1' }])).toThrow('borderRadius must be a finite number');

    const button = column.blocks[2]!;
    expect(() => withBlocks([{ ...button, text: 1 }])).toThrow('text must be a string');
    expect(() => withBlocks([{ ...button, href: 1 }])).toThrow('href must be a string');
    expect(() => withBlocks([{ ...button, backgroundColor: 1 }])).toThrow('backgroundColor must be a string');
    expect(() => withBlocks([{ ...button, color: 1 }])).toThrow('color must be a string');
    expect(() => withBlocks([{ ...button, fontSize: '1' }])).toThrow('fontSize must be a finite number');
    expect(() => withBlocks([{ ...button, borderRadius: '1' }])).toThrow('borderRadius must be a finite number');

    const divider = column.blocks[3]!;
    expect(() => withBlocks([{ ...divider, color: 1 }])).toThrow('color must be a string');
    expect(() => withBlocks([{ ...divider, thickness: '1' }])).toThrow('thickness must be a finite number');
    expect(() => withBlocks([{ ...divider, width: '1' }])).toThrow('width must be a finite number');

    const spacer = column.blocks[4]!;
    expect(() => withBlocks([{ ...spacer, height: '24' }])).toThrow('height must be a finite number');

    const html = column.blocks[5]!;
    expect(() => withBlocks([{ ...html, content: 1 }])).toThrow('content must be a string');

    const custom = column.blocks[6]!;
    expect(() => withBlocks([{ ...custom, name: 1 }])).toThrow('name must be a string');
    expect(() => withBlocks([{ ...custom, label: 1 }])).toThrow('label must be a string');
    expect(() => withBlocks([{ ...custom, html: 1 }])).toThrow('html must be a string');
    expect(() => withBlocks([{ ...custom, data: null }])).toThrow('data must be an object');
    expect(() => withBlocks([{ ...custom, padding: 'x' }])).toThrow('padding must be an object');
    expect(parseDesign({ ...design, rows: [{ ...row, columns: [{ ...column, blocks: [{ ...custom, padding: undefined }] }] }] })).toBeTruthy();
  });
});
