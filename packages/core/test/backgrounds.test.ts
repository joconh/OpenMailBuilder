import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  updateBlock,
  updateBody,
  type Block,
  type BuiltInBlockType,
} from '../src/index.js';

const BUILT_IN_TYPES: BuiltInBlockType[] = [
  'text',
  'image',
  'button',
  'divider',
  'spacer',
  'html',
  'social',
  'video',
  'menu',
  'table',
];

function designWithBlock(block: Block) {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

describe('component backgrounds', () => {
  it('gives every built-in block a background color property', () => {
    for (const type of BUILT_IN_TYPES) {
      const block = createBlock(type, `b-${type}`);
      expect(typeof block.backgroundColor, type).toBe('string');
    }
  });

  it('validates optional block backgrounds and stays backward compatible', () => {
    const legacy = createBlock('text', 't1');
    delete legacy.backgroundColor;
    const design = designWithBlock(legacy);
    expect(parseDesign(design).rows[0]!.columns[0]!.blocks[0]!.backgroundColor).toBeUndefined();

    const custom = designWithBlock({
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<p>Hi</p>',
      data: {},
    });
    expect(parseDesign(custom).rows[0]!.columns[0]!.blocks[0]!.backgroundColor).toBeUndefined();
    expect(() => parseDesign({
      ...custom,
      rows: [{ ...custom.rows[0]!, columns: [{ ...custom.rows[0]!.columns[0]!, blocks: [{ ...custom.rows[0]!.columns[0]!.blocks[0]!, backgroundColor: 1 }] }] }],
    })).toThrow(DesignValidationError);

    const text = designWithBlock(createBlock('text', 't2'));
    const patched = {
      ...text,
      rows: [{ ...text.rows[0]!, columns: [{ ...text.rows[0]!.columns[0]!, blocks: [{ ...text.rows[0]!.columns[0]!.blocks[0]!, backgroundColor: {} }] }] }],
    };
    expect(() => parseDesign(patched)).toThrow('rows[0].columns[0].blocks[0].backgroundColor must be a string');
  });

  it('renders backgrounds for text, image, divider, spacer, html, menu, table, video and custom blocks', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    const target = { rowId: 'r1', columnId };
    const backgrounds: Array<[BuiltInBlockType, string]> = [
      ['text', '#111111'],
      ['image', '#222222'],
      ['divider', '#333333'],
      ['spacer', '#444444'],
      ['html', '#555555'],
      ['menu', '#666666'],
      ['table', '#777777'],
      ['video', '#888888'],
    ];
    for (const [type, color] of backgrounds) {
      design = addBlock(design, target, { ...createBlock(type, `b-${type}`), backgroundColor: color });
    }
    design = addBlock(design, target, {
      id: 'b-custom',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<p>Promo</p>',
      data: {},
      backgroundColor: '#999999',
    });

    const html = renderEmailHtml(design);
    for (const [, color] of backgrounds) {
      expect(html).toContain(`background-color:${color}`);
    }
    expect(html).toContain('background-color:#999999');
    expect(html).not.toContain('background-color:transparent');
  });

  it('uses the email body background behind transparent rows, columns and blocks', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { backgroundColor: '#dbeafe' });
    design = addRow(design, createRow('r1', 2));
    const row = design.rows[0]!;
    design = addBlock(
      design,
      { rowId: row.id, columnId: row.columns[0]!.id },
      createBlock('text', 't1'),
    );
    design = updateBlock(design, 't1', { content: '<p>Transparent row</p>' });
    const html = renderEmailHtml(design);
    expect(html).toContain('style="width:100%;max-width:640px;background-color:#dbeafe;"');
    expect(html).not.toContain('background-color:#ffffff');
    expect(html).not.toContain('background-color:transparent');
    expect(html).not.toMatch(/style="width:100%;"[^>]*background-color/);
  });
});
