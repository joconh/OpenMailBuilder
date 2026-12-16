import { describe, expect, it } from 'vitest';
import {
  Editor,
  addBlock,
  addRow,
  applyTextFormat,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  type Design,
} from '../src/index.js';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

describe('heading formats', () => {
  it('wraps text in H3 through H6 and replaces existing heading wrappers', () => {
    expect(applyTextFormat('Title', 'h3')).toBe('<h3>Title</h3>');
    expect(applyTextFormat('<h2>Title</h2>', 'h4')).toBe('<h4>Title</h4>');
    expect(applyTextFormat('<p>Copy</p>', 'h5')).toBe('<h5>Copy</h5>');
    expect(applyTextFormat('<h5>Copy</h5>', 'h6')).toBe('<h6>Copy</h6>');
    expect(applyTextFormat('<h2>A</h2><h2>B</h2>', 'h3')).toBe('<h3><h2>A</h2><h2>B</h2></h3>');
  });

  it('keeps headings in rendered text blocks', () => {
    const design = designWithBlock({
      ...createBlock('text', 't1'),
      content: applyTextFormat('<h1>Welcome</h1>', 'h3'),
    });
    expect(renderEmailHtml(design)).toContain('<h3>Welcome</h3>');
    expect(renderEmailText(design)).toContain('Welcome');
  });
});

describe('menu block', () => {
  it('creates and renders a safe linked menu', () => {
    const block = createBlock('menu', 'm1');
    expect(block).toMatchObject({ type: 'menu', align: 'center', fontSize: 14 });
    expect(block.items.length).toBeGreaterThanOrEqual(3);

    const design = designWithBlock({
      ...block,
      items: [
        { label: 'Home', href: 'https://example.com' },
        { label: 'Sale <b>now</b>', href: 'https://example.com/sale?a=1&b=2' },
        { label: 'Broken', href: 'javascript:alert(1)' },
        { label: 'No link', href: '' },
      ],
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('Home');
    expect(html).toContain('Sale &lt;b&gt;now&lt;/b&gt;');
    expect(html).toContain('href="https://example.com/sale?a=1&amp;b=2"');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="#"');
    expect(html).toContain('No link');
    expect(html).toContain('text-align:center');
    expect(html).toContain('font-size:14px');
  });

  it('validates menu items and fields', () => {
    const design = designWithBlock(createBlock('menu', 'm1'));
    const parsed = parseDesign(design);
    expect(parsed.rows[0]!.columns[0]!.blocks[0]).toMatchObject({ type: 'menu' });
    const row = design.rows[0]!;
    const column = row.columns[0]!;
    const menu = column.blocks[0]!;
    const withMenu = (patch: Record<string, unknown>) =>
      parseDesign({
        ...design,
        rows: [{ ...row, columns: [{ ...column, blocks: [{ ...menu, ...patch }] }] }],
      });
    expect(() => withMenu({ items: 'nope' })).toThrow('items must be an array');
    expect(() => withMenu({ items: [null] })).toThrow('items[0] must be an object');
    expect(() => withMenu({ items: [{ label: 1, href: 'https://x.test' }] })).toThrow(
      'items[0].label must be a string',
    );
    expect(() => withMenu({ items: [{ label: 'X', href: 1 }] })).toThrow('items[0].href must be a string');
    expect(() => withMenu({ align: 'justify' })).toThrow('align must be left, center or right');
    expect(() => withMenu({ color: 1 })).toThrow('color must be a string');
    expect(() => withMenu({ fontSize: '14' })).toThrow('fontSize must be a finite number');
    expect(() => withMenu({ fontWeight: 'bold' })).toThrow('fontWeight must be a finite number');
    expect(() => withMenu({ padding: null })).toThrow('padding must be an object');
  });

  it('renders menu plain text and audits missing links', () => {
    const design = designWithBlock({
      ...createBlock('menu', 'm1'),
      items: [
        { label: 'Home', href: 'https://example.com' },
        { label: 'About', href: '' },
      ],
    });
    const text = renderEmailText(design);
    expect(text).toContain('Home (https://example.com)');
    expect(text).toContain('About');
    expect(auditDesign(design).map((issue) => issue.code)).toContain('menu-missing-link');

    const empty = designWithBlock({ ...createBlock('menu', 'm1'), items: [] });
    expect(auditDesign(empty).map((issue) => issue.code)).toContain('menu-empty');
  });
});

describe('table block', () => {
  it('creates and renders an inline-styled table', () => {
    const block = createBlock('table', 'tb1');
    expect(block).toMatchObject({
      type: 'table',
      headerBackgroundColor: '#0f766e',
      fontSize: 14,
    });
    expect(block.headers.length).toBeGreaterThan(0);
    expect(block.rows.length).toBeGreaterThan(0);

    const design = designWithBlock({
      ...block,
      headers: ['Plan', 'Price <USD>'],
      rows: [
        ['Starter', '$0'],
        ['Pro & Team', '$9'],
      ],
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('Plan');
    expect(html).toContain('Price &lt;USD&gt;');
    expect(html).toContain('Pro &amp; Team');
    expect(html).toContain('border-collapse:collapse');
    expect(html).toContain('background-color:#0f766e');
    expect(html).toContain('font-size:14px');
  });

  it('handles tables with missing headers or rows', () => {
    const design = designWithBlock({
      ...createBlock('table', 'tb1'),
      headers: [],
      rows: [['A', 'B']],
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('>A<');
    expect(html).toContain('>B<');
    expect(html).not.toContain('<th');
    expect(auditDesign(design).map((issue) => issue.code)).toContain('table-empty');
  });

  it('validates table fields', () => {
    const design = designWithBlock(createBlock('table', 'tb1'));
    const row = design.rows[0]!;
    const column = row.columns[0]!;
    const table = column.blocks[0]!;
    const withTable = (patch: Record<string, unknown>) =>
      parseDesign({
        ...design,
        rows: [{ ...row, columns: [{ ...column, blocks: [{ ...table, ...patch }] }] }],
      });
    expect(() => withTable({ headers: 'nope' })).toThrow('headers must be an array');
    expect(() => withTable({ headers: [1] })).toThrow('headers[0] must be a string');
    expect(() => withTable({ rows: 'nope' })).toThrow('rows must be an array');
    expect(() => withTable({ rows: [null] })).toThrow('rows[0] must be an array');
    expect(() => withTable({ rows: [[1]] })).toThrow('rows[0][0] must be a string');
    expect(() => withTable({ headerBackgroundColor: 1 })).toThrow('headerBackgroundColor must be a string');
    expect(() => withTable({ headerColor: 1 })).toThrow('headerColor must be a string');
    expect(() => withTable({ borderColor: 1 })).toThrow('borderColor must be a string');
    expect(() => withTable({ cellColor: 1 })).toThrow('cellColor must be a string');
    expect(() => withTable({ fontSize: '14' })).toThrow('fontSize must be a finite number');
    expect(() => withTable({ padding: null })).toThrow('padding must be an object');
  });

  it('renders table plain text as aligned rows', () => {
    const design = designWithBlock({
      ...createBlock('table', 'tb1'),
      headers: ['Plan', 'Price'],
      rows: [
        ['Starter', '$0'],
        ['Pro', '$9'],
      ],
    });
    expect(renderEmailText(design)).toBe('Plan | Price\nStarter | $0\nPro | $9');
  });
});

describe('editor support for new content blocks', () => {
  it('adds menu and table blocks and validates exported JSON', () => {
    const editor = new Editor();
    editor.addBlock('menu');
    editor.addBlock('table');
    const blocks = editor.getState().design.rows[0]!.columns[0]!.blocks;
    expect(blocks.map((block) => block.type)).toEqual(['menu', 'table']);
    expect(() => parseDesign(JSON.parse(editor.exportJson()))).not.toThrow();
  });
});
