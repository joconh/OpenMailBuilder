import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailHtml,
  updateBlock,
} from '../src/index.js';

function campaignDesign() {
  let design = createEmptyDesign();
  design.name = 'Campaign';
  design = addRow(design, createRow('r1', 2));
  const row = design.rows[0]!;
  const [left, right] = row.columns;
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('text', 't1'));
  design = updateBlock(design, 't1', { content: '<h1>Hello {{first_name}}</h1><p>Welcome</p>' });
  design = addBlock(design, { rowId: 'r1', columnId: left!.id }, createBlock('button', 'b1'));
  design = updateBlock(design, 'b1', { text: 'Open', href: 'https://example.com/?a=1&b=2' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('image', 'i1'));
  design = updateBlock(design, 'i1', { src: 'https://example.com/a.png', alt: 'Hero', href: 'https://example.com' });
  design = addBlock(design, { rowId: 'r1', columnId: right!.id }, createBlock('html', 'h1'));
  design = updateBlock(design, 'h1', { content: '<table><tr><td>Raw</td></tr></table><script>x()</script>' });
  return design;
}

describe('email client compatibility constraints', () => {
  it('emits a complete, table-based, inline-styled email document', () => {
    const html = renderEmailHtml(campaignDesign());
    expect(html).toMatchSnapshot();
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<html lang="en" xmlns="http://www.w3.org/1999/xhtml">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('name="viewport"');
    expect(html).toContain('name="x-apple-disable-message-reformatting"');
    expect(html).toContain('name="color-scheme" content="light dark"');
    expect(html).toContain('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"');
    expect(html).toContain('width="640"');
    expect(html).toContain('style="width:100%;max-width:640px;');
  });

  it('avoids modern layout features that email clients do not support', () => {
    const html = renderEmailHtml(campaignDesign());
    const body = html.slice(html.indexOf('<body'));
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<style[^>]*>[^]*display:\s*(flex|grid)/i);
    expect(body).not.toContain('display:flex');
    expect(body).not.toContain('display:grid');
    expect(body).not.toContain('position:fixed');
    expect(body).not.toContain('position:sticky');
    expect(body).not.toContain('onclick=');
  });

  it('stacks columns responsively and preserves merge tags', () => {
    const html = renderEmailHtml(campaignDesign());
    expect(html).toContain('@media (max-width: 600px){.omb-col{display:block!important;width:100%!important;}}');
    expect(html).toContain('Hello {{first_name}}');
    expect(html).toContain('width="50%"');
  });

  it('renders plain text snapshot alongside HTML', async () => {
    const { renderEmailText } = await import('../src/index.js');
    expect(renderEmailText(campaignDesign())).toMatchSnapshot();
  });
});
