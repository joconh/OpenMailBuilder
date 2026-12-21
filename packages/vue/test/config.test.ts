import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import type { CustomToolDefinition } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function promo(): CustomToolDefinition {
  return {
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
  };
}

describe('editor configuration UI', () => {
  it('applies theme, branding, custom fonts, color groups and localization', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: {
        theme: 'dark',
        branding: {
          name: 'Acme Mail',
          logoUrl: 'https://example.com/logo.png',
          accentColor: '#ef4444',
          showBrand: true,
        },
        fonts: [{ name: 'Brand Sans', family: '"Brand Sans", Arial, sans-serif' }],
        colorGroups: [{ name: 'Brand', colors: ['#111111', '#ef4444'] }],
        localization: {
          locale: 'es',
          messages: { preview: 'Vista personalizada' },
        },
      },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.classes()).toContain('is-theme-dark');
    expect(shell.attributes('data-theme')).toBe('dark');
    expect(shell.attributes('style')).toContain('--omb-accent: #ef4444');
    expect(wrapper.find('[data-testid="brand-name"]').text()).toBe('Acme Mail');
    expect(wrapper.find('[data-testid="brand-logo"]').attributes('src')).toBe(
      'https://example.com/logo.png',
    );
    expect(wrapper.find('[data-testid="blocks-tab"]').text()).toContain('Bloques');
    expect(wrapper.find('[data-testid="preview-btn"]').text()).toContain('Vista personalizada');

    await wrapper.find('[data-testid="color-swatch-Brand-1"]').trigger('click');
    expect(editor.getState().design.body.textColor).toBe('#ef4444');

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    const fontSelect = wrapper.find('[data-testid="prop-text-font"]');
    expect(fontSelect.text()).toContain('Brand Sans');
    await fontSelect.setValue('"Brand Sans", Arial, sans-serif');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      fontFamily: '"Brand Sans", Arial, sans-serif',
    });
    await wrapper.find('[data-testid="color-swatch-Brand-0"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      color: '#111111',
    });
    wrapper.unmount();
  });

  it('applies text direction and language for RTL and pseudo-locales', async () => {
    let n = 0;
    const rtlEditor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { localization: { locale: 'ar' } },
    });
    const rtl = mount(EmailEditor, {
      props: { editor: rtlEditor, autosave: false },
      attachTo: document.body,
    });
    const rtlShell = rtl.find('[data-testid="email-editor"]');
    expect(rtlShell.attributes('dir')).toBe('rtl');
    expect(rtlShell.attributes('lang')).toBe('ar');
    expect(rtlShell.attributes('data-direction')).toBe('rtl');
    expect(rtl.find('[data-testid="export-html-btn"]').text()).toContain('Export HTML');
    rtl.unmount();

    const pseudoEditor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { localization: { locale: 'en-XA' } },
    });
    const pseudo = mount(EmailEditor, {
      props: { editor: pseudoEditor, autosave: false },
      attachTo: document.body,
    });
    expect(pseudo.find('[data-testid="email-editor"]').attributes('dir')).toBe('ltr');
    expect(pseudo.find('[data-testid="export-html-btn"]').text()).toContain('⟦Éxpórt');
    pseudo.unmount();

    const spanishEditor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { localization: { locale: 'es', direction: 'rtl' } },
    });
    const spanish = mount(EmailEditor, {
      props: { editor: spanishEditor, autosave: false },
      attachTo: document.body,
    });
    expect(spanish.find('[data-testid="email-editor"]').attributes('dir')).toBe('rtl');
    expect(spanish.find('[data-testid="email-editor"]').attributes('lang')).toBe('es');
    spanish.unmount();
  });

  it('localizes link types, condition operators and social networks', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { localization: { locale: 'es' } },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    const linkTypes = wrapper
      .findAll('[data-testid="button-link-type"] option')
      .map((option) => option.text());
    expect(linkTypes).toContain('Correo');
    expect(linkTypes).toContain('Teléfono');

    await wrapper.find('[data-testid="condition-add"]').trigger('click');
    const operators = wrapper
      .findAll('[data-testid="prop-condition-operator"] option')
      .map((option) => option.text());
    expect(operators).toContain('Igual a');
    expect(operators).toContain('Existe');
    expect(wrapper.find('[data-testid="block-condition-badge"]').attributes('title')).toBe(
      'Condición: first_name Existe',
    );

    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    expect(wrapper.find('[data-block-type="social"]').text()).toContain('Sitio web');
    const networks = wrapper
      .findAll('[data-testid="prop-social-link-network-0"] option')
      .map((option) => option.text());
    expect(networks[0]).toBe('Sitio web');
    expect(networks).toContain('LinkedIn');
    wrapper.unmount();
  });

  it('applies configured defaults and enforces block, row and tool restrictions', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: {
        defaults: {
          body: { backgroundColor: '#112233' },
          blocks: { button: { text: 'Configured CTA' } },
        },
        restrictions: {
          allowedBlocks: ['text', 'button'],
          maxRows: 1,
          allowCustomTools: false,
        },
      },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, customTools: [promo()], autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    expect((wrapper.find('[data-testid="prop-body-bg"]').element as HTMLInputElement).value).toBe(
      '#112233',
    );
    expect(wrapper.find('[data-testid="palette-text"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-button"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-image"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="palette-divider"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="palette-custom-promo"]').exists()).toBe(false);

    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    expect(wrapper.find('[data-block-type="button"]').text()).toContain('Configured CTA');
    expect(wrapper.find('[data-testid="add-row-1"]').attributes('disabled')).toBeDefined();
    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(editor.getState().design.body.backgroundColor).toBe('#112233');
    wrapper.unmount();
  });

  it('hides image upload controls when image uploads are restricted', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { restrictions: { allowImageUpload: false } },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-image-src"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-file"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
