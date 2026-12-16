import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  applyMergeTags,
  collectMergeTags,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailHtml,
  renderEmailText,
  setMergeTags,
  updateBlock,
} from '../src/index.js';

describe('merge tags', () => {
  it('replaces known tags with HTML-escaped values and keeps unknown or empty values', () => {
    expect(applyMergeTags('Hi {{first_name}} from {{company}}', { first_name: '<Alex>', company: 'A & B' })).toBe(
      'Hi &lt;Alex&gt; from A &amp; B',
    );
    expect(applyMergeTags('Hi {{ first_name }}', { first_name: 'Alex' })).toBe('Hi Alex');
    expect(applyMergeTags('Hi {{missing}}', { first_name: 'Alex' })).toBe('Hi {{missing}}');
    expect(applyMergeTags('Hi {{missing}}')).toBe('Hi {{missing}}');
    expect(applyMergeTags('Hi {{first_name}}', { first_name: null })).toBe('Hi {{first_name}}');
  });

  it('collects declared and embedded tags without duplicates', () => {
    let design = createEmptyDesign();
    design = setMergeTags(design, ['company', 'first_name']);
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, createBlock('text', 't1'));
    design = updateBlock(design, 't1', {
      content: '<p>Hi {{ first_name }} at {{company}}. {{custom_tag}}</p>',
    });
    design = addBlock(design, { rowId: 'r1', columnId }, {
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<div>{{promo_code}}</div>',
      data: { fallback: '{{custom_tag}}' },
    });
    expect(collectMergeTags(design)).toEqual(['company', 'first_name', 'custom_tag', 'promo_code']);
  });

  it('substitutes merge data only in email HTML when requested', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, createBlock('text', 't1'));
    design = updateBlock(design, 't1', { content: '<p>Hello {{first_name}}</p>' });
    expect(renderEmailHtml(design)).toContain('{{first_name}}');
    const rendered = renderEmailHtml(design, { mergeData: { first_name: 'Sam & Co' } });
    expect(rendered).toContain('Hello Sam &amp; Co');
    expect(rendered).not.toContain('{{first_name}}');
  });

  it('substitutes merge data in plain text without HTML escaping', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(design, { rowId: 'r1', columnId }, createBlock('text', 't1'));
    design = updateBlock(design, 't1', { content: '<p>Hello {{first_name}}</p>' });
    expect(renderEmailText(design)).toBe('Hello {{first_name}}');
    expect(renderEmailText(design, { mergeData: { first_name: 'Sam & Co' } })).toBe('Hello Sam & Co');
  });
});
