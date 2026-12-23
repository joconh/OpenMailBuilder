import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EMAIL_FONT_FAMILY,
  DesignValidationError,
  FONT_STYLES,
  TEXT_DIRECTIONS,
  TEXT_TRANSFORMS,
  addBlock,
  addRow,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  directionAttribute,
  directionCss,
  effectiveTextDirection,
  fontStyleCss,
  fontWeightCss,
  isFontStyleValue,
  isSafeFontFamily,
  isTextDirection,
  isTextTransform,
  letterSpacingCss,
  lineHeightCss,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  resolveTextAlign,
  safeFontFamily,
  sanitizeFontFamily,
  textAlignValue,
  textTransformCss,
  updateBlock,
  updateBody,
  type Design,
} from '../src/index.js';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

describe('typography helpers', () => {
  it('exposes supported constants and guards', () => {
    expect(TEXT_DIRECTIONS).toEqual(['ltr', 'rtl', 'auto']);
    expect(FONT_STYLES).toEqual(['normal', 'italic']);
    expect(TEXT_TRANSFORMS).toEqual(['none', 'uppercase', 'lowercase', 'capitalize']);
    expect(isTextDirection('rtl')).toBe(true);
    expect(isTextDirection('up')).toBe(false);
    expect(isFontStyleValue('italic')).toBe(true);
    expect(isFontStyleValue('oblique')).toBe(false);
    expect(isTextTransform('capitalize')).toBe(true);
    expect(isTextTransform('small-caps')).toBe(false);
  });

  it('sanitizes font-family lists while rejecting CSS injection', () => {
    expect(sanitizeFontFamily('Arial, Helvetica, sans-serif')).toBe('Arial, Helvetica, sans-serif');
    expect(sanitizeFontFamily('Georgia, "Times New Roman", serif')).toBe(
      'Georgia, "Times New Roman", serif',
    );
    expect(sanitizeFontFamily("'Segoe UI', Tahoma, sans-serif")).toBe(
      "'Segoe UI', Tahoma, sans-serif",
    );
    expect(sanitizeFontFamily('Arial; background:url(javascript:alert(1))', 'Fallback')).toBe(
      'Fallback',
    );
    expect(sanitizeFontFamily('Arial, "unclosed', 'Fallback')).toBe('Fallback');
    expect(sanitizeFontFamily('   ', 'Fallback')).toBe('Fallback');
    expect(sanitizeFontFamily('Noto Sans Arabic, sans-serif')).toBe('Noto Sans Arabic, sans-serif');
    expect(sanitizeFontFamily('Arial\n; color:red', 'Fallback')).toBe('Fallback');
    expect(sanitizeFontFamily(123, 'Fallback')).toBe('Fallback');
    expect(isSafeFontFamily('Verdana, sans-serif')).toBe(true);
    expect(isSafeFontFamily('Verdana}</style>')).toBe(false);
    expect(safeFontFamily('Georgia, "Times New Roman", serif')).toContain('&quot;Times New Roman&quot;');
    expect(safeFontFamily('Arial; color:red')).toBe(DEFAULT_EMAIL_FONT_FAMILY);
  });

  it('maps alignment for RTL, undo, and auto direction', () => {
    expect(resolveTextAlign('left', 'rtl')).toBe('right');
    expect(resolveTextAlign('right', 'rtl')).toBe('left');
    expect(resolveTextAlign('center', 'rtl')).toBe('center');
    expect(resolveTextAlign('left')).toBe('left');
    expect(resolveTextAlign('left', 'ltr')).toBe('left');
    expect(textAlignValue('left', 'auto')).toBe('start');
    expect(textAlignValue('right', 'auto')).toBe('end');
    expect(textAlignValue('center', 'auto')).toBe('center');
    expect(textAlignValue('left', 'rtl')).toBe('right');
    expect(effectiveTextDirection(undefined, 'rtl')).toBe('rtl');
    expect(effectiveTextDirection('ltr', 'rtl')).toBe('ltr');
    expect(directionAttribute('rtl')).toBe(' dir="rtl"');
    expect(directionAttribute('auto')).toBe(' dir="auto"');
    expect(directionAttribute(undefined)).toBe('');
    expect(directionCss('rtl')).toBe('direction:rtl;');
    expect(directionCss('auto')).toBe('');
  });

  it('builds CSS declarations and preserves legacy defaults', () => {
    expect(fontWeightCss(600)).toBe('font-weight:600;');
    expect(fontWeightCss('bold')).toBe('font-weight:bold;');
    expect(fontWeightCss(undefined)).toBe('');
    expect(fontStyleCss('italic')).toBe('font-style:italic;');
    expect(fontStyleCss('normal')).toBe('font-style:normal;');
    expect(fontStyleCss(undefined)).toBe('');
    expect(textTransformCss('uppercase')).toBe('text-transform:uppercase;');
    expect(textTransformCss('none')).toBe('');
    expect(letterSpacingCss(1.5)).toBe('letter-spacing:1.5px;');
    expect(letterSpacingCss(undefined)).toBe('');
    expect(lineHeightCss(24, 'line-height:1;')).toBe('line-height:24px;');
    expect(lineHeightCss(undefined, 'line-height:1;')).toBe('line-height:1;');
  });
});

describe('advanced typography validation', () => {
  it('parses valid typography and direction settings on body and blocks', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { direction: 'rtl' });
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    const blocks = [
      {
        ...createBlock('text', 't1'),
        fontWeight: 600,
        textTransform: 'uppercase' as const,
        fontStyle: 'italic' as const,
        direction: 'auto' as const,
        fontFamily: 'Georgia, serif',
      },
      {
        ...createBlock('button', 'b1'),
        fontFamily: 'Verdana, sans-serif',
        lineHeight: 22,
        fontStyle: 'italic' as const,
        direction: 'rtl' as const,
      },
      {
        ...createBlock('social', 's1'),
        fontFamily: 'Tahoma, sans-serif',
        fontWeight: 500,
        letterSpacing: 0.5,
        textTransform: 'capitalize' as const,
        lineHeight: 20,
        direction: 'ltr' as const,
      },
      {
        ...createBlock('menu', 'm1'),
        textTransform: 'lowercase' as const,
        lineHeight: 30,
        fontStyle: 'italic' as const,
        direction: 'rtl' as const,
      },
      {
        ...createBlock('table', 'tb1'),
        fontFamily: 'Trebuchet MS, sans-serif',
        lineHeight: 18,
        fontWeight: 500,
        headerFontWeight: 800,
        letterSpacing: 1,
        textTransform: 'uppercase' as const,
        direction: 'rtl' as const,
      },
    ];
    for (const block of blocks) {
      design = addBlock(design, { rowId: 'r1', columnId }, block);
    }
    const parsed = parseDesign(design);
    expect(parsed.body.direction).toBe('rtl');
    expect(parsed.rows[0]!.columns[0]!.blocks).toHaveLength(5);
  });

  it('rejects invalid typography values', () => {
    const base = designWithBlock(createBlock('text', 't1'));
    const row = base.rows[0]!;
    const column = row.columns[0]!;
    const block = column.blocks[0]!;
    const withBlock = (patch: Record<string, unknown>) =>
      parseDesign({
        ...base,
        rows: [{ ...row, columns: [{ ...column, blocks: [{ ...block, ...patch }] }] }],
      });
    expect(() => withBlock({ direction: 'rtl-ish' })).toThrow('direction must be ltr, rtl or auto');
    expect(() => withBlock({ fontStyle: 'oblique' })).toThrow('fontStyle must be normal or italic');
    expect(() => withBlock({ textTransform: 'small-caps' })).toThrow('textTransform is not supported');
    expect(() => withBlock({ fontWeight: 'bold' })).toThrow('fontWeight must be a finite number');
    expect(() => withBlock({ fontFamily: 1 })).toThrow('fontFamily must be a string');
    expect(() => parseDesign({ ...base, body: { ...base.body, direction: 'sideways' } })).toThrow(
      'body.direction must be ltr, rtl or auto',
    );

    const button = designWithBlock(createBlock('button', 'b1'));
    const brow = button.rows[0]!;
    const bcol = brow.columns[0]!;
    const bblock = bcol.blocks[0]!;
    const withButton = (patch: Record<string, unknown>) =>
      parseDesign({
        ...button,
        rows: [{ ...brow, columns: [{ ...bcol, blocks: [{ ...bblock, ...patch }] }] }],
      });
    expect(() => withButton({ lineHeight: '1' })).toThrow('lineHeight must be a positive finite number');
    expect(() => withButton({ lineHeight: 0 })).toThrow('lineHeight must be a positive finite number');
    expect(() => withButton({ fontWeight: 1200 })).toThrow('fontWeight must be a finite number between 1 and 1000');
    expect(() => withButton({ fontStyle: 'slanted' })).toThrow('fontStyle must be normal or italic');
    expect(() => withButton({ direction: 'down' })).toThrow('direction must be ltr, rtl or auto');
    expect(() => withButton({ fontFamily: 1 })).toThrow('fontFamily must be a string');
  });
});

describe('advanced typography rendering', () => {
  it('renders advanced text typography and RTL alignment', () => {
    let design = designWithBlock({
      ...createBlock('text', 't1'),
      content: '<p>مرحبا</p>',
      fontWeight: 600,
      textTransform: 'uppercase',
      fontStyle: 'italic',
      direction: 'rtl',
      align: 'left',
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('font-weight:600;');
    expect(html).toContain('text-transform:uppercase;');
    expect(html).toContain('font-style:italic;');
    expect(html).toContain('direction:rtl;');
    expect(html).toContain('text-align:right;');
    expect(html).toContain('<div dir="rtl" style="');
    expect(html).toContain('مرحبا');

    design = updateBody(design, { direction: 'rtl' });
    const bodyHtml = renderEmailHtml(design);
    expect(bodyHtml).toContain('<html lang="en" xmlns="http://www.w3.org/1999/xhtml" dir="rtl">');
    expect(bodyHtml).toContain('direction:rtl;word-break:break-word;"');
    expect(bodyHtml).toMatch(/<body[^>]*dir="rtl">/);
  });

  it('maps body RTL direction for blocks without their own direction and supports auto', () => {
    let design = designWithBlock({ ...createBlock('text', 't1'), align: 'left' });
    design = updateBody(design, { direction: 'rtl' });
    expect(renderEmailHtml(design)).toContain('text-align:right;');

    const auto = designWithBlock({
      ...createBlock('text', 't2'),
      align: 'left',
      direction: 'auto',
    });
    const autoHtml = renderEmailHtml(auto);
    expect(autoHtml).toContain('<div dir="auto" style="');
    expect(autoHtml).toContain('text-align:start;');
    expect(autoHtml).not.toContain('direction:auto;');
  });

  it('renders button advanced typography while preserving line-height:1 default', () => {
    const legacy = renderEmailHtml(designWithBlock(createBlock('button', 'b1')));
    expect(legacy).toContain('font-family:Arial, Helvetica, sans-serif');
    expect(legacy).toContain('line-height:1;');
    expect(legacy).toContain('font-weight:bold;');

    const design = designWithBlock({
      ...createBlock('button', 'b1'),
      align: 'left',
      fontFamily: 'Verdana, Geneva, sans-serif',
      lineHeight: 22,
      fontStyle: 'italic',
      direction: 'rtl',
      fontWeight: 600,
      letterSpacing: 1,
      textTransform: 'uppercase',
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('text-align:right;');
    expect(html).toContain('<div dir="rtl" style="text-align:right;');
    expect(html).toContain('font-family:Verdana, Geneva, sans-serif;');
    expect(html).toContain('line-height:22px;');
    expect(html).toContain('font-style:italic;');
    expect(html).toContain('direction:rtl;');
    expect(html).toContain('font-weight:600;');
    expect(html).toContain('letter-spacing:1px;');
    expect(html).toContain('text-transform:uppercase;');
  });

  it('renders menu advanced typography and RTL direction', () => {
    const legacy = renderEmailHtml(designWithBlock(createBlock('menu', 'm1')));
    expect(legacy).toContain('line-height:1.4;');
    expect(legacy).toContain('font-weight:600;');
    expect(legacy).not.toContain('font-style:normal;');

    const design = designWithBlock({
      ...createBlock('menu', 'm1'),
      align: 'left',
      lineHeight: 30,
      fontStyle: 'italic',
      direction: 'rtl',
      textTransform: 'uppercase',
      letterSpacing: 1.5,
      fontFamily: 'Georgia, serif',
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('text-align:right;');
    expect(html).toContain('font-family:Georgia, serif;');
    expect(html).toContain('line-height:30px;');
    expect(html).toContain('font-style:italic;');
    expect(html).toContain('direction:rtl;');
    expect(html).toContain('letter-spacing:1.5px;');
    expect(html).toContain('text-transform:uppercase;');
  });

  it('renders table advanced typography, header weights and RTL cells', () => {
    const design = designWithBlock({
      ...createBlock('table', 'tb1'),
      headers: ['Plan', 'Price'],
      rows: [['Starter', '$0']],
      cellAlign: 'left',
      fontFamily: 'Verdana, Geneva, sans-serif',
      lineHeight: 21,
      fontWeight: 500,
      headerFontWeight: 800,
      letterSpacing: 0.75,
      textTransform: 'uppercase',
      direction: 'rtl',
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('<div dir="rtl" style="');
    expect(html).toContain('font-family:Verdana, Geneva, sans-serif;');
    expect(html).toContain('line-height:21px;');
    expect(html).toContain('font-weight:500;');
    expect(html).toContain('letter-spacing:0.75px;');
    expect(html).toContain('text-transform:uppercase;');
    expect(html).toContain('direction:rtl;');
    expect(html).toContain('align="right"');
    expect(html).toContain('text-align:right;');
    expect(html).toContain('font-weight:800;');
    expect(html).toMatch(/<td[^>]*font-size:14px;font-weight:500;/);
  });

  it('renders social advanced typography and RTL alignment', () => {
    const legacy = renderEmailHtml(designWithBlock(createBlock('social', 's1')));
    expect(legacy).toContain('font-weight:bold;');
    expect(legacy).toContain('line-height:1;');

    const design = designWithBlock({
      ...createBlock('social', 's1'),
      align: 'right',
      direction: 'rtl',
      fontFamily: 'Tahoma, Verdana, Segoe UI, sans-serif',
      fontWeight: 500,
      letterSpacing: 1,
      textTransform: 'lowercase',
      lineHeight: 20,
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('text-align:left;');
    expect(html).toContain('font-family:Tahoma, Verdana, Segoe UI, sans-serif;');
    expect(html).toContain('line-height:20px;');
    expect(html).toContain('font-weight:500;');
    expect(html).toContain('letter-spacing:1px;');
    expect(html).toContain('text-transform:lowercase;');
    expect(html).toContain('direction:rtl;');
  });

  it('sanitizes font families in rendered HTML', () => {
    let design = designWithBlock({
      ...createBlock('text', 't1'),
      fontFamily: 'Arial; background:url(javascript:alert(1))',
    });
    design = updateBody(design, { fontFamily: 'Arial; color:red' });
    const html = renderEmailHtml(design);
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Arial;');
    expect(html).toContain(`font-family:${DEFAULT_EMAIL_FONT_FAMILY};`);
  });

  it('keeps plain text independent of typography and direction', () => {
    const plain = designWithBlock({
      ...createBlock('text', 't1'),
      content: '<p>Hello RTL</p>',
      direction: 'rtl',
      fontWeight: 700,
      textTransform: 'uppercase',
      fontStyle: 'italic',
    });
    expect(renderEmailText(plain)).toBe('Hello RTL');
    const rtlButton = designWithBlock({
      ...createBlock('button', 'b1'),
      text: 'Go',
      href: 'https://example.com',
      direction: 'rtl',
    });
    expect(renderEmailText(rtlButton)).toBe('Go (https://example.com)');
  });
});

describe('advanced typography audit and sanitizer', () => {
  it('flags invalid direction and typography settings with context', () => {
    const design = designWithBlock({
      ...createBlock('text', 't1'),
      direction: 'sideways' as never,
      fontStyle: 'oblique' as never,
      textTransform: 'small-caps' as never,
      fontFamily: 'Arial; background:url(x)' as never,
      lineHeight: 0,
      letterSpacing: Number.NaN,
      fontWeight: 0,
    });
    design.body.direction = 'diagonal' as never;
    const issues = auditDesign(design);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'invalid-text-direction',
        'invalid-font-style',
        'invalid-text-transform',
        'unsafe-font-family',
        'invalid-line-height',
        'invalid-letter-spacing',
        'invalid-font-weight',
      ]),
    );
    expect(issues.filter((issue) => issue.code === 'invalid-text-direction')).toHaveLength(2);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'invalid-text-direction', blockId: 't1', rowId: 'r1' }),
      ]),
    );
    expect(
      issues.some(
        (issue) =>
          issue.code === 'invalid-text-direction' &&
          issue.blockId === undefined &&
          issue.rowId === undefined,
      ),
    ).toBe(true);
  });

  it('does not report typography issues for valid advanced settings', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { direction: 'rtl' });
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, {
      ...createBlock('text', 't1'),
      content: '<p>Valid</p>',
      fontFamily: 'Georgia, serif',
      fontWeight: 600,
      textTransform: 'uppercase',
      fontStyle: 'italic',
      direction: 'rtl',
    });
    expect(auditDesign(design)).toEqual([]);
  });

  it('keeps valid direction attributes and drops invalid ones in rich HTML', () => {
    expect(renderEmailHtml(designWithBlock({
      ...createBlock('html', 'h1'),
      content: '<p dir="rtl">RTL</p><p dir="ltr">LTR</p><p dir="auto">Auto</p><p dir="sideways">Bad</p>',
    }))).toMatch(/dir="rtl".*dir="ltr".*dir="auto".*<p>Bad<\/p>/s);
  });

  it('fails parsing with DesignValidationError for unsafe direction types', () => {
    const design = designWithBlock(createBlock('text', 't1'));
    expect(() =>
      parseDesign({ ...design, body: { ...design.body, direction: 1 } }),
    ).toThrow(DesignValidationError);
  });
});

// Keep updateBlock imported and exercised for typography patches.
describe('typography state updates', () => {
  it('updates typography fields without mutating the previous design', () => {
    const design = designWithBlock(createBlock('text', 't1'));
    const next = updateBlock(design, 't1', { direction: 'rtl', fontWeight: 600 });
    const block = next.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ direction: 'rtl', fontWeight: 600 });
    expect(design.rows[0]!.columns[0]!.blocks[0]).not.toHaveProperty('direction');
  });
});
