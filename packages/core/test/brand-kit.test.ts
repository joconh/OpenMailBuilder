import { describe, expect, it } from 'vitest';
import {
  BRAND_KIT_KEYS,
  DEFAULT_BRAND_KIT,
  DesignValidationError,
  Editor,
  createEmptyDesign,
  applyBrandToDesign,
  parseDesign,
  resolveBrandKit,
  validateBrandKitInput,
  type BrandKit,
  type Design,
} from '../src/index.js';

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...extra,
  });
}

describe('brand kit core', () => {
  it('resolves read-only brand styles from defaults, defaults.brandKit and brandKit', () => {
    const editor = makeEditor({
      config: {
        defaults: { brandKit: { primaryColor: '#111111', rowPadding: 18 } },
        brandKit: { primaryColor: '#ef4444', fontFamily: 'Georgia, serif' },
      },
    });
    const config = editor.getConfig();
    expect(Object.isFrozen(config.brandKit)).toBe(true);
    expect(config.brandKit.primaryColor).toBe('#ef4444');
    expect(config.brandKit.rowPadding).toBe(18);
    expect(config.brandKit.fontFamily).toBe('Georgia, serif');
    expect(config.brandKit.textColor).toBe(DEFAULT_BRAND_KIT.textColor);
    expect(editor.getDefaultBrandKit()).toBe(config.brandKit);
    expect(editor.getBrandKit()).toEqual(config.brandKit);
    expect(Object.isFrozen(editor.getBrandKit())).toBe(true);

    const resolved = resolveBrandKit({ primaryColor: '#000000' }, { buttonFontSize: 18 });
    expect(Object.isFrozen(resolved)).toBe(true);
    expect(resolved.primaryColor).toBe('#000000');
    expect(resolved.buttonFontSize).toBe(18);
    expect(resolved.contentWidth).toBe(640);
  });

  it('applies brand defaults to new designs, rows, columns and blocks while honoring explicit defaults', () => {
    const editor = makeEditor({
      config: {
        brandKit: {
          primaryColor: '#dc2626',
          secondaryColor: '#94a3b8',
          backgroundColor: '#fef2f2',
          textColor: '#111827',
          linkColor: '#b91c1c',
          fontFamily: 'Georgia, serif',
          buttonTextColor: '#fefce8',
          buttonBorderRadius: 12,
          buttonFontSize: 18,
          buttonFontWeight: 600,
          contentWidth: 600,
          rowPadding: 20,
          columnPadding: 6,
          blockPadding: 10,
        },
        defaults: {
          blocks: { text: { content: 'Explicit content' } },
          body: { preheader: 'Configured preheader' },
        },
      },
    });

    const initial = editor.getState().design;
    expect(initial.body).toMatchObject({
      backgroundColor: '#fef2f2',
      contentWidth: 600,
      fontFamily: 'Georgia, serif',
      textColor: '#111827',
      linkColor: '#b91c1c',
      preheader: 'Configured preheader',
    });

    const row = editor.addRow(2);
    expect(row.padding).toEqual({ top: 20, right: 20, bottom: 20, left: 20 });
    expect(row.columns.every((column) => column.padding.top === 6)).toBe(true);
    const target = { rowId: row.id, columnId: row.columns[0]!.id };

    const text = editor.addBlock('text', target);
    expect(text).toMatchObject({
      content: 'Explicit content',
      color: '#111827',
      fontFamily: 'Georgia, serif',
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    const button = editor.addBlock('button', target);
    expect(button).toMatchObject({
      backgroundColor: '#dc2626',
      color: '#fefce8',
      borderRadius: 12,
      fontSize: 18,
      fontWeight: 600,
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    const divider = editor.addBlock('divider', target);
    expect(divider).toMatchObject({ color: '#94a3b8' });
    const menu = editor.addBlock('menu', target);
    expect(menu).toMatchObject({ color: '#dc2626', fontFamily: 'Georgia, serif' });
    const table = editor.addBlock('table', target);
    expect(table).toMatchObject({
      headerBackgroundColor: '#dc2626',
      headerColor: '#fefce8',
      borderColor: '#94a3b8',
      cellColor: '#111827',
    });
    const social = editor.addBlock('social', target);
    expect(social).toMatchObject({ backgroundColor: '#dc2626', color: '#fefce8' });
    const image = editor.addBlock('image', target);
    expect(image).toMatchObject({ padding: { top: 10, right: 10, bottom: 10, left: 10 } });

    // New columns created when changing row width inherit brand column padding.
    editor.setRowColumnCount(row.id, 3);
    const updatedRow = editor.getState().design.rows.find((item) => item.id === row.id)!;
    expect(updatedRow.columns.every((column) => column.padding.top === 6)).toBe(true);

    // Custom blocks keep their own padding contract.
    editor.registerTool({
      name: 'promo',
      label: 'Promo',
      create: (id) => ({
        id,
        type: 'custom',
        name: 'promo',
        label: 'Promo',
        html: '<b>Promo</b>',
        data: {},
      }),
    });
    const custom = editor.addBlock('custom:promo', { rowId: row.id, columnId: updatedRow.columns[0]!.id });
    expect(custom).toMatchObject({ padding: { top: 0, right: 0, bottom: 0, left: 0 } });
  });

  it('propagates brand updates to inherited values while preserving overrides and supporting reset', () => {
    const editor = makeEditor({
      config: { brandKit: { primaryColor: '#0f766e', rowPadding: 12, columnPadding: 0, blockPadding: 8 } },
    });
    const row = editor.addRow(2);
    const target = { rowId: row.id, columnId: row.columns[0]!.id };
    const text = editor.addBlock('text', target);
    const button = editor.addBlock('button', target);
    editor.addBlock('image', target);
    editor.addBlock('divider', target);
    editor.addBlock('social', target);
    editor.addBlock('menu', target);
    editor.addBlock('table', target);
    editor.addBlock('video', target);
    editor.addBlock('html', target);
    editor.addBlock('spacer', target);

    // Create explicit overrides on the button background and block padding.
    editor.updateBlock(button.id, { backgroundColor: '#2563eb' });
    editor.updateBlock(text.id, { color: '#7c3aed' });

    editor.updateBrandKit({
      primaryColor: '#ef4444',
      textColor: '#334155',
      secondaryColor: '#64748b',
      backgroundColor: '#f8fafc',
      linkColor: '#be123c',
      fontFamily: 'Georgia, serif',
      buttonTextColor: '#111827',
      buttonBorderRadius: 10,
      buttonFontSize: 20,
      buttonFontWeight: 500,
      contentWidth: 680,
      rowPadding: 16,
      columnPadding: 4,
      blockPadding: 14,
    });

    const design = editor.getState().design;
    const updatedRow = design.rows[0]!;
    const updatedText = updatedRow.columns[0]!.blocks[0]!;
    const updatedButton = updatedRow.columns[0]!.blocks[1]!;
    const updatedImage = updatedRow.columns[0]!.blocks[2]!;
    const updatedDivider = updatedRow.columns[0]!.blocks[3]!;
    const updatedSocial = updatedRow.columns[0]!.blocks[4]!;
    const updatedMenu = updatedRow.columns[0]!.blocks[5]!;
    const updatedTable = updatedRow.columns[0]!.blocks[6]!;

    expect(design.brand).toMatchObject({ primaryColor: '#ef4444', contentWidth: 680 });
    expect(design.body).toMatchObject({
      backgroundColor: '#f8fafc',
      textColor: '#334155',
      fontFamily: 'Georgia, serif',
      linkColor: '#be123c',
      contentWidth: 680,
    });
    expect(updatedRow.padding).toEqual({ top: 16, right: 16, bottom: 16, left: 16 });
    expect(updatedRow.columns.every((column) => column.padding.top === 4)).toBe(true);
    expect(updatedText).toMatchObject({ color: '#7c3aed', fontFamily: 'Georgia, serif' });
    expect(updatedButton).toMatchObject({
      backgroundColor: '#2563eb',
      color: '#111827',
      fontSize: 20,
      borderRadius: 10,
      fontWeight: 500,
      padding: { top: 14, right: 14, bottom: 14, left: 14 },
    });
    expect(updatedImage).toMatchObject({ padding: { top: 14, right: 14, bottom: 14, left: 14 } });
    expect(updatedDivider).toMatchObject({ color: '#64748b' });
    expect(updatedSocial).toMatchObject({ backgroundColor: '#ef4444', color: '#111827' });
    expect(updatedMenu).toMatchObject({ color: '#ef4444', fontFamily: 'Georgia, serif' });
    expect(updatedTable).toMatchObject({
      headerBackgroundColor: '#ef4444',
      headerColor: '#111827',
      borderColor: '#64748b',
      cellColor: '#334155',
    });

    // Export stays inline-style based and reflects the brand/override values.
    const html = editor.exportHtml();
    expect(html).toContain('font-family:Georgia, serif');
    expect(html).toContain('background-color:#2563eb');
    expect(html).toContain('color:#7c3aed');
    expect(html).toContain('padding:14px 14px 14px 14px');
    expect(html).toContain('color:#111827');

    // Reset restores only the selected brand field; resetting all clears overrides.
    const beforeReset = editor.getBrandKit();
    expect(beforeReset.primaryColor).toBe('#ef4444');
    editor.resetBrandKit('primaryColor');
    expect(editor.getBrandKit().primaryColor).toBe('#0f766e');
    expect(editor.getState().design.brand?.primaryColor).toBeUndefined();
    // The overridden button stays blue; inherited values moved to the config default.
    const afterFieldReset = editor.getState().design.rows[0]!.columns[0]!.blocks[1]!;
    expect(afterFieldReset).toMatchObject({ backgroundColor: '#2563eb', fontSize: 20 });

    editor.resetBrandKit();
    expect(editor.getState().design.brand).toBeUndefined();
    expect(editor.getBrandKit().buttonFontSize).toBe(16);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[1]!).toMatchObject({
      backgroundColor: '#2563eb',
      fontSize: 16,
      borderRadius: 6,
      fontWeight: 700,
    });

    // Undo restores the previous brand override and propagated values.
    editor.undo();
    expect(editor.getState().design.brand?.buttonFontSize).toBe(20);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[1]!).toMatchObject({
      fontSize: 20,
    });
  });

  it('round-trips design brand overrides through JSON and validates brand fields', () => {
    const editor = makeEditor();
    editor.addRow(1);
    editor.updateBrandKit({ primaryColor: '#db2777', blockPadding: 12 });
    const json = editor.exportJson();
    expect(json).toContain('"brand"');
    expect(json).toContain('"primaryColor": "#db2777"');

    const restored = makeEditor();
    restored.importJson(json);
    expect(restored.getBrandKit().primaryColor).toBe('#db2777');
    expect(restored.getState().design.brand).toEqual({ primaryColor: '#db2777', blockPadding: 12 });

    const withBrand: Design = { ...createEmptyDesign(), brand: { primaryColor: '#000000' } };
    expect(parseDesign(withBrand).brand).toEqual({ primaryColor: '#000000' });
    expect(() => parseDesign({ ...withBrand, brand: 'nope' })).toThrow(DesignValidationError);
    expect(() => parseDesign({ ...withBrand, brand: { primaryColor: 1 } })).toThrow(
      'brand.primaryColor must be a string',
    );
    expect(() => parseDesign({ ...withBrand, brand: { contentWidth: 100 } })).toThrow(
      'brand.contentWidth must be between 320 and 1200',
    );
    expect(() => parseDesign({ ...withBrand, brand: { unknown: true } })).toThrow(
      'brand.unknown is not supported',
    );
    expect(() => editor.updateBrandKit({ buttonBorderRadius: -1 })).toThrow(
      'brand.buttonBorderRadius must be non-negative',
    );
    expect(() => editor.updateBrandKit({ rowPadding: Number.NaN })).toThrow(
      'brand.rowPadding must be a finite number',
    );
    expect(() => editor.resetBrandKit('nope' as keyof BrandKit)).toThrow(
      'Unknown brand field: nope',
    );
    expect(BRAND_KIT_KEYS).toHaveLength(14);
  });

  it('validates brand input and safely ignores invalid resolved entries', () => {
    expect(() => validateBrandKitInput(null)).toThrow('brand must be an object');
    expect(() => validateBrandKitInput([])).toThrow('brand must be an object');
    expect(() => validateBrandKitInput({ primaryColor: 1 })).toThrow(
      'brand.primaryColor must be a string',
    );
    expect(() => validateBrandKitInput({ buttonFontSize: '16' })).toThrow(
      'brand.buttonFontSize must be a finite number',
    );
    expect(() => validateBrandKitInput({ buttonFontWeight: 50 })).toThrow(
      'brand.buttonFontWeight must be between 100 and 900',
    );
    expect(() => validateBrandKitInput({ buttonFontWeight: 1000 })).toThrow(
      'brand.buttonFontWeight must be between 100 and 900',
    );
    expect(() => validateBrandKitInput({ contentWidth: 1300 })).toThrow(
      'brand.contentWidth must be between 320 and 1200',
    );
    expect(validateBrandKitInput({ primaryColor: undefined, rowPadding: 10 })).toEqual({
      rowPadding: 10,
    });

    const resolved = resolveBrandKit(
      { primaryColor: 123 as unknown as string, buttonFontSize: Number.NaN, rowPadding: 10 },
      undefined,
    );
    expect(resolved.primaryColor).toBe(DEFAULT_BRAND_KIT.primaryColor);
    expect(resolved.buttonFontSize).toBe(DEFAULT_BRAND_KIT.buttonFontSize);
    expect(resolved.rowPadding).toBe(10);

    const empty = createEmptyDesign();
    const withLink: Design = { ...empty, body: { ...empty.body, linkColor: '#123456' } };
    const cleared = applyBrandToDesign(withLink, DEFAULT_BRAND_KIT);
    expect(cleared.body.linkColor).toBeUndefined();
  });

  it('coalesces rapid brand updates and can be replaced by undo-safe design changes', () => {
    const editor = makeEditor();
    const row = editor.addRow(1);
    const target = { rowId: row.id, columnId: row.columns[0]!.id };
    editor.addBlock('text', target);
    const undoBefore = editor.getState().canUndo;
    editor.updateBrandKit({ primaryColor: '#111111' }, { coalesceKey: 'brand:primary' });
    editor.updateBrandKit({ primaryColor: '#222222' }, { coalesceKey: 'brand:primary' });
    expect(editor.getState().canUndo).toBe(undoBefore);
    expect(editor.getState().design.brand?.primaryColor).toBe('#222222');
    // Setting a value equal to the configured default clears the override.
    editor.updateBrandKit({ primaryColor: DEFAULT_BRAND_KIT.primaryColor });
    expect(editor.getState().design.brand).toBeUndefined();
    // Reset without overrides is a no-op.
    const designBefore = editor.getState().design;
    editor.resetBrandKit();
    expect(editor.getState().design).toBe(designBefore);
  });
});
