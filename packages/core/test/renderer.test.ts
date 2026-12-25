import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  updateRow,
  renderEmailHtml,
  setMergeTags,
  updateBlock,
} from '../src/index.js';

function buildDesign() {
  let design = createEmptyDesign();
  design = setMergeTags(design, ['first_name']);
  design = addRow(design, createRow('r1', 2));
  const row = design.rows[0]!;
  const [left, right] = row.columns;
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('text', 't1'));
  design = updateBlock(design, 't1', { content: '<h1>Hi {{first_name}}</h1>' });
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('button', 'b1'));
  design = updateBlock(design, 'b1', { text: 'Buy "now"', href: 'https://example.com/?a=1&b=2' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('image', 'i1'));
  design = updateBlock(design, 'i1', { src: 'https://example.com/a.png', alt: 'A "cat" & dog' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('divider', 'd1'));
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('spacer', 's1'));
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('html', 'h1'));
  design = updateBlock(design, 'h1', { content: '<table><tr><td>Raw</td></tr></table>' });
  return design;
}

describe('email HTML renderer', () => {
  it('renders a complete table-based email document with inline styles', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<table role="presentation"');
    expect(html).toContain('cellpadding="0"');
    expect(html).toContain('cellspacing="0"');
    expect(html).toContain('width="640"');
    expect(html).toContain('@media (max-width: 600px)');
    expect(html).toContain('class="omb-col"');
  });

  it('uses a fluid container capped at the configured content width', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html).toContain('width="640"');
    expect(html).toContain('style="width:100%;max-width:640px;background-color:#f1f5f9;border-collapse:separate;border-spacing:0;"');
    expect(html).not.toContain('style="width:640px;max-width:100%;');
    expect(html).toContain('word-break:break-word;');
  });

  it('renders text with merge tags and inline typography', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html).toContain('Hi {{first_name}}');
    expect(html).toContain('font-size:16px');
    expect(html).toContain('line-height:24px');
  });

  it('renders a table-based button with an escaped link', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html).toContain('Buy &quot;now&quot;');
    expect(html).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(html).toContain('border-radius');
  });

  it('escapes image attributes and wraps linked images', () => {
    let design = buildDesign();
    design = updateBlock(design, 'i1', { href: 'https://example.com' });
    const html = renderEmailHtml(design);
    expect(html).toContain('alt="A &quot;cat&quot; &amp; dog"');
    expect(html).toContain('max-width:100%');
    expect(html).toContain('href="https://example.com"');
  });

  it('renders divider, spacer and raw HTML blocks', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html).toContain('border-top:');
    expect(html).toContain('height:24px');
    expect(html).toContain('<table><tr><td>Raw</td></tr></table>');
  });

  it('sanitizes scripts and event handlers from text and html content', () => {
    let design = buildDesign();
    design = updateBlock(design, 't1', {
      content: '<p onclick="alert(1)">Safe</p><script>alert(1)</script><a href="javascript:alert(1)">x</a>',
    });
    design = updateBlock(design, 'h1', { content: '<div onmouseover="x()">Raw</div><script>x()</script>' });
    const html = renderEmailHtml(design);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('onmouseover');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('Safe');
    expect(html).toContain('Raw');
  });

  it('renders custom blocks through registered renderers and falls back gracefully', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const col = design.rows[0]!.columns[0]!;
    design = addBlock(design, { rowId: 'r1', columnId: col.id }, {
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<div>fallback</div>',
      data: {},
    });
    const rendered = renderEmailHtml(design, {
      customRenderers: { promo: (block) => `<div class="promo">${block.data.code ?? ''}</div>` },
    });
    expect(rendered).toContain('<div class="promo"></div>');
    const fallback = renderEmailHtml(design);
    expect(fallback).toContain('<div>fallback</div>');
  });

  it('does not include editing chrome, data attributes or scripts', () => {
    const html = renderEmailHtml(buildDesign());
    expect(html).not.toContain('data-block-id');
    expect(html).not.toContain('contenteditable');
    expect(html).not.toContain('<script');
  });

  it('keeps row padding inside the row, so adjacent rows touch', () => {
    let design = createEmptyDesign();
    for (const [id, color] of [['r1', '#111111'], ['r2', '#222222']] as const) {
      design = addRow(design, createRow(id, 1));
      design = updateRow(design, id, {
        backgroundColor: color,
        borderWidth: 2,
        borderColor: '#333333',
        borderRadius: 8,
        backgroundImage: { url: `https://example.com/${id}.png` },
      });
    }
    const html = renderEmailHtml(design);
    for (const [id, color] of [['r1', '#111111'], ['r2', '#222222']]) {
      const cell = html.match(new RegExp(`<tr><td background="https://example.com/${id}.png" style="([^"]*)">`))?.[1];
      expect(cell).toContain('padding:12px 12px 12px 12px;');
      expect(cell).toContain(`background-color:${color};`);
      expect(cell).toContain('border:2px solid #333333;border-radius:8px;');
    }
    expect(html).toContain('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr>');
    expect(html).toContain('border-collapse:separate;border-spacing:0;">');
  });
});
