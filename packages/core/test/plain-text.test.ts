import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailText,
  updateBlock,
} from '../src/index.js';

function textDesign() {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 2));
  const row = design.rows[0]!;
  const [left, right] = row.columns;
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('text', 't1'));
  design = updateBlock(design, 't1', {
    content: '<h1>Hello &amp; welcome</h1><p>Line one<br>Line two</p><p onclick="x()">Safe</p>',
  });
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('button', 'b1'));
  design = updateBlock(design, 'b1', { text: 'Buy now', href: 'https://example.com/buy' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('image', 'i1'));
  design = updateBlock(design, 'i1', { alt: 'Product photo', src: 'https://example.com/a.png' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('image', 'i2'));
  design = updateBlock(design, 'i2', { alt: '', src: 'https://example.com/fallback.png' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('divider', 'd1'));
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('spacer', 's1'));
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('html', 'h1'));
  design = updateBlock(design, 'h1', { content: '<ul><li>One</li><li>Two</li></ul>' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, {
    id: 'c1',
    type: 'custom',
    name: 'promo',
    label: 'Promo',
    html: '<div class="promo">SAVE10</div>',
    data: {},
  });
  return design;
}

describe('plain text renderer', () => {
  it('converts blocks into readable plain text', () => {
    const text = renderEmailText(textDesign());
    expect(text).toContain('Hello & welcome');
    expect(text).toContain('Line one\nLine two');
    expect(text).toContain('Safe');
    expect(text).toContain('Buy now (https://example.com/buy)');
    expect(text).toContain('Product photo');
    expect(text).toContain('https://example.com/fallback.png');
    expect(text).toContain('---');
    expect(text).toContain('- One\n- Two');
    expect(text).toContain('SAVE10');
    expect(text).not.toContain('<h1>');
    expect(text).not.toContain('onclick');
  });

  it('uses custom renderers for custom blocks', () => {
    const design = textDesign();
    const text = renderEmailText(design, {
      customRenderers: { promo: (block) => `<strong>${String(block.data.code ?? 'NONE')}</strong>` },
    });
    expect(text).toContain('NONE');
    expect(text).not.toContain('SAVE10');
  });

  it('trims blank lines and handles empty designs', () => {
    expect(renderEmailText(createEmptyDesign())).toBe('');
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, createBlock('spacer', 's1'));
    expect(renderEmailText(design)).toBe('');
  });

  it('decodes common entities and strips scripts from raw html', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, createBlock('html', 'h1'));
    design = updateBlock(design, 'h1', {
      content: '<p>5 &lt; 10 &gt; 2 &nbsp; &#39;ok&#39; &#x26; done</p><script>alert(1)</script>',
    });
    expect(renderEmailText(design)).toBe("5 < 10 > 2 'ok' & done");
  });
});
