import { describe, expect, it } from 'vitest';
import {
  EDITOR_MESSAGES,
  EDITOR_MESSAGES_EN,
  EDITOR_MESSAGES_ES,
  EDITOR_MESSAGES_PSEUDO,
  Editor,
  PSEUDO_LOCALE,
  createBlock,
  createPseudoMessages,
  isRtlLocale,
  resolveEditorConfiguration,
  resolveEditorDirection,
  createEmptyDesign,
  createRow,
  validateDesignRestrictions,
  type Design,
  type SavedRow,
  type SavedRowStorePort,
} from '../src/index.js';

function rowsStore(rows: SavedRow[] = []): SavedRowStorePort & { rows: SavedRow[] } {
  return {
    rows,
    async list() {
      return [...rows];
    },
    async save(row) {
      rows.push(row);
    },
    async remove(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) rows.splice(index, 1);
    },
  };
}

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...extra,
  });
}

describe('localization catalogs', () => {
  it('ships complete English, Spanish and pseudo-locale catalogs', () => {
    const englishKeys = Object.keys(EDITOR_MESSAGES_EN).sort();
    expect(Object.keys(EDITOR_MESSAGES_ES).sort()).toEqual(englishKeys);
    expect(Object.keys(EDITOR_MESSAGES_PSEUDO).sort()).toEqual(englishKeys);
    expect(Object.keys(EDITOR_MESSAGES).sort()).toEqual(['en', PSEUDO_LOCALE, 'es'].sort());
    for (const key of englishKeys) {
      expect(EDITOR_MESSAGES_EN[key as keyof typeof EDITOR_MESSAGES_EN].trim()).not.toBe('');
      expect(EDITOR_MESSAGES_ES[key as keyof typeof EDITOR_MESSAGES_ES].trim()).not.toBe('');
      expect(EDITOR_MESSAGES_PSEUDO[key as keyof typeof EDITOR_MESSAGES_PSEUDO]).toMatch(/^⟦.+⟧$/);
    }
    expect(EDITOR_MESSAGES_ES.exportHtml).toBe('Exportar HTML');
    expect(EDITOR_MESSAGES_ES.importSchemaGuide).toBe('Guía del esquema');
    expect(EDITOR_MESSAGES_PSEUDO.blocks).not.toBe(EDITOR_MESSAGES_EN.blocks);
    expect(createPseudoMessages({ ...EDITOR_MESSAGES_EN, save: 'Save' } as typeof EDITOR_MESSAGES_EN).save).toBe(
      '⟦Sávé⟧',
    );
  });

  it('resolves locale direction and pseudo-locale messages', () => {
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('ar-EG')).toBe(true);
    expect(isRtlLocale('he')).toBe(true);
    expect(isRtlLocale('fa-IR')).toBe(true);
    expect(isRtlLocale('es')).toBe(false);
    expect(resolveEditorDirection({ locale: 'ar' })).toBe('rtl');
    expect(resolveEditorDirection({ locale: 'en' })).toBe('ltr');
    expect(resolveEditorDirection({ locale: 'ar', direction: 'ltr' })).toBe('ltr');
    expect(resolveEditorDirection({ locale: 'es', direction: 'rtl' })).toBe('rtl');

    const rtl = makeEditor({ config: { localization: { locale: 'ar' } } }).getConfig();
    expect(rtl.locale).toBe('ar');
    expect(rtl.direction).toBe('rtl');
    expect(rtl.messages.preview).toBe('Preview');

    const pseudo = resolveEditorConfiguration({ localization: { locale: PSEUDO_LOCALE } });
    expect(pseudo.messages.exportHtml).toBe(EDITOR_MESSAGES_PSEUDO.exportHtml);
    expect(pseudo.direction).toBe('ltr');

    const spanish = makeEditor({ config: { localization: { locale: 'es' } } }).getConfig();
    expect(spanish.direction).toBe('ltr');
    expect(spanish.messages.exportHtml).toBe('Exportar HTML');
  });
});

describe('editor configuration and branding', () => {
  it('resolves theme, branding, fonts, colors and localization with overrides', () => {
    const editor = makeEditor({
      config: {
        theme: 'dark',
        branding: {
          name: 'Acme Mail',
          logoUrl: 'https://example.com/logo.png',
          accentColor: '#ef4444',
          showBrand: true,
        },
        fonts: [
          { name: 'Brand Sans', family: '"Brand Sans", Arial, sans-serif' },
          'Inter, sans-serif',
        ],
        colorGroups: [{ name: 'Brand', colors: ['#111111', '#ef4444'] }],
        localization: {
          locale: 'es',
          messages: { preview: 'Vista personalizada' },
          dictionaries: { fr: { save: 'Enregistrer' } },
        },
      },
    });
    const config = editor.getConfig();
    expect(config.theme).toBe('dark');
    expect(config.branding).toMatchObject({
      name: 'Acme Mail',
      logoUrl: 'https://example.com/logo.png',
      accentColor: '#ef4444',
      showBrand: true,
    });
    expect(config.fonts[0]).toEqual({ name: 'Brand Sans', family: '"Brand Sans", Arial, sans-serif' });
    expect(config.fonts.some((font) => font.family === 'Inter, sans-serif')).toBe(true);
    expect(config.fonts.some((font) => font.family === 'Arial, Helvetica, sans-serif')).toBe(true);
    expect(config.colorGroups).toEqual([{ name: 'Brand', colors: ['#111111', '#ef4444'] }]);
    expect(config.locale).toBe('es');
    expect(config.messages.blocks).toBe('Bloques');
    expect(config.messages.preview).toBe('Vista personalizada');
    expect(config.messages.undo).toBe('Deshacer');
    expect(config.messages.exportOptions).toBe('Opciones de exportación');
    expect(config.messages.importSchemaGuide).toBe('Guía del esquema');
    expect(config.messages.noMatches).toBe('0 coincidencias');

    const french = makeEditor({
      config: {
        localization: {
          locale: 'fr',
          dictionaries: { fr: { save: 'Enregistrer' } },
        },
      },
    });
    expect(french.getConfig().messages.save).toBe('Enregistrer');
    expect(french.getConfig().messages.preview).toBe('Preview');

    const unknown = makeEditor({ config: { localization: { locale: 'xx' } } });
    expect(unknown.getConfig().messages.preview).toBe('Preview');
    expect(unknown.getConfig().theme).toBe('light');
  });

  it('applies configured defaults to new designs, rows and blocks', () => {
    const editor = makeEditor({
      config: {
        defaults: {
          body: { backgroundColor: '#0b1220', contentWidth: 600, textColor: '#f8fafc' },
          row: { backgroundColor: '#111827', padding: { top: 20, right: 16, bottom: 20, left: 16 } },
          blocks: {
            text: { content: 'Hello {{first_name}}', color: '#e2e8f0' },
            button: { text: 'Act now', backgroundColor: '#ef4444' },
          },
        },
      },
    });
    expect(editor.getState().design.body).toMatchObject({
      backgroundColor: '#0b1220',
      contentWidth: 600,
      textColor: '#f8fafc',
      fontFamily: 'Arial, Helvetica, sans-serif',
    });
    const row = editor.addRow(1);
    expect(row).toMatchObject({
      backgroundColor: '#111827',
      padding: { top: 20, right: 16, bottom: 20, left: 16 },
    });
    const target = { rowId: row.id, columnId: row.columns[0]!.id };
    const text = editor.addBlock('text', target);
    expect(text).toMatchObject({ type: 'text', content: 'Hello {{first_name}}', color: '#e2e8f0' });
    const button = editor.addBlock('button', target);
    expect(button).toMatchObject({ type: 'button', text: 'Act now', backgroundColor: '#ef4444' });
    const fresh = editor.createDefaultDesign();
    expect(fresh).toMatchObject({ name: 'Untitled email', rows: [] });
    expect(fresh.body.backgroundColor).toBe('#0b1220');
  });

  it('enforces content restrictions in editor commands and imported designs', async () => {
    const editor = makeEditor({
      config: {
        restrictions: {
          allowedBlocks: ['text', 'button'],
          maxRows: 1,
          maxBlocksPerColumn: 2,
          allowCustomTools: false,
          allowImageUpload: false,
        },
      },
    });
    const row = editor.addRow(1);
    expect(() => editor.addRow(1)).toThrow('Row limit reached (max 1)');
    const target = { rowId: row.id, columnId: row.columns[0]!.id };
    expect(() => editor.addBlock('image', target)).toThrow('Block type not allowed: image');
    editor.addBlock('text', target);
    editor.addBlock('button', target);
    expect(() => editor.addBlock('text', target)).toThrow('Column block limit reached (max 2)');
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
    const row2 = makeEditor({
      config: { restrictions: { allowedBlocks: ['text', 'custom:promo'], allowCustomTools: false } },
    });
    const r2 = row2.addRow(1);
    const t2 = { rowId: r2.id, columnId: r2.columns[0]!.id };
    row2.registerTool({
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
    expect(() => row2.addBlock('custom:promo', t2)).toThrow('Custom tools are not allowed');
    await expect(editor.uploadImage(new Blob())).rejects.toThrow('Image uploads are disabled');

    let design: Design = createEmptyDesign();
    design = {
      ...design,
      rows: [{ ...createRow('r1', 1), columns: [{ ...createRow('r1', 1).columns[0]!, blocks: [createBlock('text', 't1')] }] }],
    };
    expect(() => editor.setDesign(design)).not.toThrow();
    const withImage: Design = {
      ...createEmptyDesign(),
      rows: [
        {
          ...createRow('r1', 1),
          columns: [
            {
              ...createRow('r1', 1).columns[0]!,
              blocks: [
                {
                  id: 'img',
                  type: 'image',
                  src: 'https://example.com/a.png',
                  alt: 'A',
                  href: '',
                  width: 100,
                  align: 'center',
                  borderRadius: 0,
                  padding: { top: 0, right: 0, bottom: 0, left: 0 },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(() => editor.setDesign(withImage)).toThrow('Block type not allowed: image');
    expect(validateDesignRestrictions(withImage, { allowedBlocks: ['text'] })).toEqual([
      'Block type not allowed: image',
    ]);
    expect(validateDesignRestrictions(withImage, { maxRows: 0 })).toContain('Row limit reached (max 0)');

    const validations = makeEditor({
      savedRowStore: rowsStore([
        { id: 'sr1', name: 'Image row', row: withImage.rows[0]!, createdAt: 1 },
      ]),
      config: { restrictions: { allowedBlocks: ['text'] } },
    });
    await expect(validations.insertSavedRow('sr1')).rejects.toThrow('Block type not allowed: image');
  });
});
