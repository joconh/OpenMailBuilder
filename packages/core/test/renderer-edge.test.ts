import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  escapeAttr,
  escapeHtml,
  renderBlockHtml,
  renderEmailHtml,
  sanitizeRichHtml,
  updateBlock,
  updateBody,
  updateRow,
  type Block,
} from '../src/index.js';

describe('renderer edge cases', () => {
  it('escapes HTML and attribute entities', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
    expect(escapeAttr('line1\nline2')).toBe('line1&#10;line2');
  });

  it('sanitizes paired and standalone dangerous tags, handlers and URLs', () => {
    const input =
      '<iframe src="x">bad</iframe><embed src="x"><form>f</form><meta charset="x"><link rel="x">' +
      '<div onload="x()" onclick=\'y()\' onmouseover=z()>ok</div>' +
      '<a href="javascript:alert(1)">a</a><img src="javascript:alert(1)"><a href=" javascript:x">b</a>';
    const clean = sanitizeRichHtml(input);
    expect(clean).not.toMatch(/iframe|embed|form|meta|link/i);
    expect(clean).not.toMatch(/\son[a-z]+=/i);
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<div>ok</div>');
    expect(clean).toContain('href="#"');
    expect(clean).toContain('src="#"');
  });

  it('uses custom document title and omits empty/transparent background styles', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { backgroundColor: '' });
    design = addRow(design, createRow('r1', 1));
    design = updateRow(design, 'r1', { backgroundColor: '' });
    const columnId = design.rows[0]!.columns[0]!.id;
    design = updateBlock(
      addBlock(design, { rowId: 'r1', columnId }, createBlock('image', 'i1')),
      'i1',
      { borderRadius: 12 },
    );
    const html = renderEmailHtml(design, { title: '<Campaign & "friends">' });
    expect(html).toContain('<title>&lt;Campaign &amp; &quot;friends&quot;&gt;</title>');
    expect(html).toContain('border-radius:12px');
    expect(html).not.toContain('background-color:transparent');
  });

  it('sanitizes custom renderer output and falls back to unknown block text', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, {
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<div>safe</div>',
      data: {},
    });
    const html = renderEmailHtml(design, {
      customRenderers: { promo: () => '<script>bad()</script><span onclick="x()">ok</span>' },
    });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
    expect(html).toContain('<span>ok</span>');
    const unknown = { id: 'x', type: 'future' } as unknown as Block;
    expect(renderBlockHtml(unknown, design)).toBe('[object Object]');
  });
});
