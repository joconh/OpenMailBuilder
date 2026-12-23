import { describe, expect, it } from 'vitest';
import { createBlock, createEmptyDesign, createRow } from '@openmailbuilder/core';
import {
  BLOCK_TYPES,
  DEFAULT_SETTINGS,
  fitDesign,
  parseSettings,
  serializeSettings,
  toConfig,
  toSnippet,
  type PlaygroundSettings,
} from './settings';

const custom: PlaygroundSettings = {
  theme: 'dark',
  locale: 'es',
  direction: 'rtl',
  accentColor: '#ff0000',
  brandName: 'Acme & Co',
  primaryColor: '#123456',
  fontFamily: 'Georgia, serif',
  buttonRadius: 0,
  contentWidth: 600,
  blocks: ['text', 'button'],
  maxRows: 3,
  imageUpload: false,
};

describe('playground settings', () => {
  it('writes nothing for the defaults and round-trips the rest', () => {
    expect(serializeSettings(DEFAULT_SETTINGS)).toBe('');
    expect(parseSettings(serializeSettings(custom))).toEqual(custom);
    expect(parseSettings(`#${serializeSettings(custom)}`)).toEqual(custom);
  });

  it('ignores anything outside the allowed values', () => {
    const hash =
      'theme=neon&locale=xx&direction=up&accent=red&primary=%23ggg&font=Comic&radius=-4' +
      '&width=99999&blocks=nope&rows=0&upload=maybe&__proto__=1';
    expect(parseSettings(hash)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(`name=${'x'.repeat(200)}`).brandName).toHaveLength(40);
  });

  it('treats every block selected as no restriction', () => {
    expect(parseSettings(`blocks=${BLOCK_TYPES.join(',')}`).blocks).toBeNull();
  });

  it('builds only the configuration that differs from the defaults', () => {
    expect(toConfig(DEFAULT_SETTINGS)).toEqual({});
    expect(toConfig(custom)).toEqual({
      theme: 'dark',
      localization: { locale: 'es', direction: 'rtl' },
      branding: { name: 'Acme & Co', accentColor: '#ff0000' },
      brandKit: {
        primaryColor: '#123456',
        fontFamily: 'Georgia, serif',
        buttonBorderRadius: 0,
        contentWidth: 600,
      },
      restrictions: { allowedBlocks: ['text', 'button'], maxRows: 3, allowImageUpload: false },
    });
  });

  it('returns plain data even when the settings are reactive proxies', () => {
    const config = toConfig({ ...custom, blocks: new Proxy(custom.blocks!, {}) });
    expect(() => structuredClone(config)).not.toThrow();
  });

  it('shows matching code and keeps typed text from closing the script', () => {
    expect(toSnippet(DEFAULT_SETTINGS)).toContain('const editor = createBrowserEditor();');
    const snippet = toSnippet({ ...custom, brandName: '</script><b>' });
    expect(snippet).toContain('"allowImageUpload": false');
    expect(snippet.match(/<\/script>/g)).toHaveLength(1);
    expect(snippet).toContain('\\u003c/script>');
  });

  it('removes what the restrictions no longer allow, and counts it', () => {
    const design = createEmptyDesign();
    design.rows = [createRow('r1', 1), createRow('r2', 1)];
    design.rows[0]!.columns[0]!.blocks = [createBlock('text', 't'), createBlock('image', 'i')];
    const fitted = fitDesign(design, { allowedBlocks: ['text'], maxRows: 1 });
    expect(fitted.design.rows).toHaveLength(1);
    expect(fitted.design.rows[0]!.columns[0]!.blocks.map((block) => block.id)).toEqual(['t']);
    expect(fitted.removed).toBe(2);
    expect(design.rows).toHaveLength(2);
    expect(fitDesign(design, {}).removed).toBe(0);
  });
});
