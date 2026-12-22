import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  Editor,
  addBlock,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  hasCustomMobileOrder,
  isValidMobileOrder,
  mobileColumnOrderPosition,
  parseDesign,
  parseDesignJson,
  renderEmailHtml,
  renderEmailText,
  sanitizeMobileOrder,
  sanitizeMobileWidth,
  setMobileColumnOrder,
  sortColumnsForMobile,
  type Design,
  type Row,
} from '../src/index.js';

function designWithRow(patch: Partial<Row> = {}): Design {
  const design = createEmptyDesign();
  const row = { ...createRow('r1', 2), ...patch };
  return { ...design, rows: [row] };
}

function designWithContent(): Design {
  let design = createEmptyDesign();
  const row = createRow('r1', 2, ['c1', 'c2']);
  design = { ...design, rows: [row] };
  for (const [columnId, content] of [
    ['c1', 'Left column'],
    ['c2', 'Right column'],
  ] as const) {
    const block = { ...(createBlock('text', `t-${columnId}`) as Extract<ReturnType<typeof createBlock>, { type: 'text' }>), content };
    design = addBlock(design, { rowId: 'r1', columnId }, block);
  }
  return design;
}

describe('mobile column layout helpers', () => {
  it('validates and sanitizes mobile order and width values', () => {
    expect(isValidMobileOrder(0)).toBe(true);
    expect(isValidMobileOrder(99)).toBe(true);
    expect(isValidMobileOrder(-1)).toBe(false);
    expect(isValidMobileOrder(1.5)).toBe(false);
    expect(isValidMobileOrder(100)).toBe(false);
    expect(isValidMobileOrder('1')).toBe(false);
    expect(sanitizeMobileOrder(200, 1)).toBe(99);
    expect(sanitizeMobileOrder(-4, 1)).toBe(0);
    expect(sanitizeMobileOrder(2.7, 1)).toBe(3);
    expect(sanitizeMobileOrder('bad', 2)).toBe(2);
    expect(sanitizeMobileWidth(33.33333)).toBe(33.3333);
    expect(sanitizeMobileWidth(-10)).toBe(0);
    expect(sanitizeMobileWidth(150)).toBe(100);
    expect(sanitizeMobileWidth(Number.NaN)).toBe(0);
  });

  it('sorts columns stably and reports effective mobile positions', () => {
    const row = createRow('r1', 4, ['a', 'b', 'c', 'd']);
    row.columns[0]!.mobileOrder = 2;
    row.columns[1]!.mobileOrder = 0;
    row.columns[2]!.mobileOrder = 2;
    expect(sortColumnsForMobile(row.columns).map((column) => column.id)).toEqual([
      'b',
      'a',
      'c',
      'd',
    ]);
    expect(hasCustomMobileOrder(row)).toBe(true);
    expect(mobileColumnOrderPosition(row, 'a')).toBe(1);
    expect(mobileColumnOrderPosition(row, 'd')).toBe(3);
    expect(mobileColumnOrderPosition(row, 'missing')).toBe(0);

    const natural = createRow('r2', 2, ['a', 'b']);
    expect(hasCustomMobileOrder(natural)).toBe(false);
    natural.columns[0]!.mobileOrder = 0;
    natural.columns[1]!.mobileOrder = 1;
    expect(hasCustomMobileOrder(natural)).toBe(false);
  });
});

describe('mobile column schema and editor API', () => {
  it('validates row mobileStack and column mobileOrder fields', () => {
    const design = designWithRow({ mobileStack: false });
    design.rows[0]!.columns[0]!.mobileOrder = 1;
    design.rows[0]!.columns[1]!.mobileOrder = 0;
    const parsed = parseDesign(design);
    expect(parsed.rows[0]!.mobileStack).toBe(false);
    expect(parsed.rows[0]!.columns.map((column) => column.mobileOrder)).toEqual([1, 0]);
    expect(parseDesignJson(JSON.stringify(design)).rows[0]!.columns[0]!.mobileOrder).toBe(1);

    const legacy = parseDesign(designWithRow());
    expect(legacy.rows[0]!.mobileStack).toBeUndefined();
    expect(legacy.rows[0]!.columns.every((column) => column.mobileOrder === undefined)).toBe(true);

    const badStack = designWithRow();
    (badStack.rows[0] as unknown as Record<string, unknown>).mobileStack = 'yes';
    expect(() => parseDesign(badStack)).toThrow(DesignValidationError);

    for (const value of [-1, 1.5, 100, '1']) {
      const bad = designWithRow();
      (bad.rows[0]!.columns[0] as unknown as Record<string, unknown>).mobileOrder = value;
      expect(() => parseDesign(bad), String(value)).toThrow(/mobileOrder/);
    }
  });

  it('sets, normalizes and clears mobile order with undo support', () => {
    let design = designWithContent();
    design = setMobileColumnOrder(design, 'r1', ['c2', 'c1']);
    expect(design.rows[0]!.columns.map((column) => [column.id, column.mobileOrder])).toEqual([
      ['c1', 1],
      ['c2', 0],
    ]);
    expect(setMobileColumnOrder(design, 'r1', ['c1', 'c2']).rows[0]!.columns.every(
      (column) => column.mobileOrder === undefined,
    )).toBe(true);
    expect(() => setMobileColumnOrder(design, 'missing', ['c1', 'c2'])).toThrow(/Row not found/);
    expect(() => setMobileColumnOrder(design, 'r1', ['c1'])).toThrow(/Expected 2/);
    expect(() => setMobileColumnOrder(design, 'r1', ['c1', 'c1'])).toThrow(/each column/);
    expect(() => setMobileColumnOrder(design, 'r1', ['c1', 'nope'])).toThrow(/each column/);

    let n = 0;
    const editor = new Editor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      initialDesign: designWithContent(),
    });
    const before = editor.getState().design;
    editor.setMobileColumnOrder('r1', ['c2', 'c1']);
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.mobileOrder)).toEqual([
      1, 0,
    ]);
    editor.undo();
    expect(editor.getState().design).toEqual(before);
    editor.redo();
    expect(editor.getState().design.rows[0]!.columns[0]!.mobileOrder).toBe(1);

    editor.updateRow('r1', { mobileStack: false });
    expect(editor.getState().design.rows[0]!.mobileStack).toBe(false);
  });
});

describe('mobile column HTML and plain text export', () => {
  it('keeps the default stacked export unchanged', () => {
    const html = renderEmailHtml(designWithContent());
    expect(html).toContain('@media (max-width: 600px){.omb-col{display:block!important;width:100%!important;}}');
    expect(html).not.toContain('omb-row-no-stack');
    expect(html).not.toContain('omb-row-mobile-order');
  });

  it('emits side-by-side mobile CSS with sanitized column widths', () => {
    const design = designWithRow({ mobileStack: false });
    design.rows[0]!.columns[0]!.width = 33.33333;
    design.rows[0]!.columns[1]!.width = 66.66667;
    design.rows[0]!.columns[1]!.hideOnMobile = true;
    const html = renderEmailHtml(design);

    expect(html).toContain('class="omb-row-no-stack omb-row-no-stack-0"');
    expect(html).toContain(
      '@media (max-width: 600px){.omb-row-no-stack .omb-col:not(.omb-col-hide-mobile){display:table-cell!important;width:auto!important;}}',
    );
    expect(html).toContain(
      '@media (max-width: 600px){.omb-row-no-stack-0 .omb-col:nth-child(1){width:33.3333%!important;}.omb-row-no-stack-0 .omb-col:nth-child(2){width:66.6667%!important;}}',
    );
    expect(html).toContain('width="33.33333%"');
    expect(html).toContain('class="omb-col omb-col-hide-mobile"');

    const inlineFree = renderEmailHtml(design, { inlineStyles: false });
    expect(inlineFree).toContain('.omb-row-no-stack-0 .omb-col:nth-child(1){width:33.3333%!important;}');
  });

  it('reorders stacked columns on mobile via CSS while preserving desktop DOM and plain text order', () => {
    let design = designWithContent();
    design = setMobileColumnOrder(design, 'r1', ['c2', 'c1']);
    const html = renderEmailHtml(design);
    expect(html).toContain('<tr class="omb-row-mobile-order omb-row-mobile-order-0">');
    expect(html).toContain(
      '@media (max-width: 600px){.omb-row-mobile-order{display:flex!important;flex-direction:column!important;}}',
    );
    expect(html).toContain('@media (max-width: 600px){.omb-row-mobile-order-0 .omb-col:nth-child(1){order:1;}.omb-row-mobile-order-0 .omb-col:nth-child(2){order:0;}}');
    expect(html.indexOf('Left column')).toBeLessThan(html.indexOf('Right column'));
    expect(renderEmailHtml(design, { inlineStyles: false })).toContain(
      '.omb-row-mobile-order-0 .omb-col:nth-child(1){order:1;}',
    );

    const text = renderEmailText(design);
    expect(text.indexOf('Left column')).toBeLessThan(text.indexOf('Right column'));
    expect(text).toContain('Left column');
    expect(text).toContain('Right column');
  });

  it('ignores mobile order when columns stay side by side and emits no order rules', () => {
    const design = designWithRow({ mobileStack: false });
    design.rows[0]!.columns[0]!.mobileOrder = 1;
    design.rows[0]!.columns[1]!.mobileOrder = 0;
    const html = renderEmailHtml(design);
    expect(html).toContain('omb-row-no-stack-0');
    expect(html).not.toContain('omb-row-mobile-order');
    expect(html).not.toContain('{order:');
  });

  it('updates mobile CSS when conditional merge data removes a column', () => {
    const design = designWithRow({ mobileStack: false });
    design.rows[0]!.columns[1]!.condition = { field: 'show_right', operator: 'equals', value: 'yes' };
    const filtered = renderEmailHtml(design, { mergeData: { show_right: 'no' } });
    expect(filtered).not.toContain('omb-row-no-stack');
    expect(renderEmailHtml(design, { mergeData: { show_right: 'yes' } })).toContain(
      'omb-row-no-stack-0 .omb-col:nth-child(1){width:50%!important;}',
    );
  });
});

describe('mobile column audit', () => {
  it('reports invalid and duplicate orders, ignored order and crowded side-by-side rows', () => {
    const invalid = designWithRow();
    (invalid.rows[0]!.columns[0] as unknown as Record<string, unknown>).mobileOrder = -2;
    expect(auditDesign(invalid)).toContainEqual(
      expect.objectContaining({
        code: 'invalid-mobile-order',
        severity: 'error',
        rowId: 'r1',
        columnId: invalid.rows[0]!.columns[0]!.id,
      }),
    );

    const duplicate = designWithRow();
    duplicate.rows[0]!.columns[0]!.mobileOrder = 0;
    duplicate.rows[0]!.columns[1]!.mobileOrder = 0;
    expect(auditDesign(duplicate)).toContainEqual(
      expect.objectContaining({
        code: 'duplicate-mobile-order',
        severity: 'warning',
        rowId: 'r1',
        columnId: duplicate.rows[0]!.columns[1]!.id,
      }),
    );

    const ignored = designWithContent();
    ignored.rows[0]!.mobileStack = false;
    ignored.rows[0]!.columns[0]!.mobileOrder = 1;
    ignored.rows[0]!.columns[1]!.mobileOrder = 0;
    expect(auditDesign(ignored)).toContainEqual(
      expect.objectContaining({ code: 'mobile-order-ignored', severity: 'warning', rowId: 'r1' }),
    );

    const crowded = designWithRow({ mobileStack: false });
    crowded.rows[0] = { ...createRow('r1', 4), mobileStack: false };
    expect(auditDesign(crowded)).toContainEqual(
      expect.objectContaining({
        code: 'mobile-columns-side-by-side',
        severity: 'warning',
        rowId: 'r1',
      }),
    );

    const valid = designWithContent();
    valid.rows[0]!.columns[0]!.mobileOrder = 1;
    valid.rows[0]!.columns[1]!.mobileOrder = 0;
    expect(
      auditDesign(valid).filter((issue) => issue.code.includes('mobile')),
    ).toEqual([]);
  });
});
