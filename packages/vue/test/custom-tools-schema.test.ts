import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { CustomBlock, CustomToolDefinition } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function pricingTool(): CustomToolDefinition {
  return {
    name: 'pricing',
    label: 'Pricing card',
    supportedDisplayModes: ['email'],
    groups: [
      {
        title: 'Content',
        position: 1,
        fields: [
          { key: 'title', label: 'Title', type: 'text', defaultValue: 'Pro plan', required: true },
          { key: 'price', label: 'Price', type: 'number', defaultValue: 19, min: 0 },
          { key: 'showBadge', label: 'Show badge', type: 'boolean', defaultValue: true },
          { key: 'notes', label: 'Notes', type: 'textarea', defaultValue: 'Details' },
        ],
      },
      {
        title: 'Style',
        position: 0,
        collapsed: true,
        fields: [
          {
            key: 'theme',
            label: 'Theme',
            type: 'select',
            defaultValue: 'light',
            options: [
              { label: 'Light', value: 'light' },
              { label: 'Dark', value: 'dark' },
            ],
          },
          { key: 'accent', label: 'Accent', type: 'color', defaultValue: '#0f766e' },
        ],
      },
    ],
    create: (id) => ({
      id,
      type: 'custom',
      name: 'pricing',
      label: 'Pricing card',
      html: '<div>Fallback</div>',
      data: {},
    }),
    render: (block) => `<div>${String(block.data.title)} - $${String(block.data.price)}</div>`,
    validator: (block) =>
      Number(block.data.price) > 500
        ? [{ code: 'price-high', severity: 'warning', message: 'Price is high' }]
        : null,
  };
}

describe('schema-driven custom tools UI', () => {
  it('renders property groups and updates typed custom field values', async () => {
    let n = 0;
    const editor = createBrowserEditor({ idGenerator: (prefix) => `${prefix}-${++n}` });
    const wrapper = mount(EmailEditor, {
      props: { editor, customTools: [pricingTool()], autosave: false },
      attachTo: document.body,
    });

    await wrapper.find('[data-testid="palette-custom-pricing"]').trigger('click');
    const groups = wrapper.findAll('.omb-custom-group');
    expect(groups.map((group) => group.attributes('data-testid'))).toEqual([
      'custom-group-Style',
      'custom-group-Content',
    ]);
    expect(wrapper.find('[data-testid="custom-group-Style"]').attributes('open')).toBeUndefined();
    expect(wrapper.find('[data-testid="custom-group-Content"]').attributes('open')).toBeDefined();

    const title = wrapper.find('[data-testid="prop-custom-title"]');
    const price = wrapper.find('[data-testid="prop-custom-price"]');
    const showBadge = wrapper.find('[data-testid="prop-custom-showBadge"]');
    const notes = wrapper.find('[data-testid="prop-custom-notes"]');
    const theme = wrapper.find('[data-testid="prop-custom-theme"]');
    const accent = wrapper.find('[data-testid="prop-custom-accent"]');
    expect((title.element as HTMLInputElement).value).toBe('Pro plan');
    expect((price.element as HTMLInputElement).value).toBe('19');
    expect((showBadge.element as HTMLInputElement).checked).toBe(true);
    expect((notes.element as HTMLTextAreaElement).value).toBe('Details');
    expect((theme.element as HTMLSelectElement).value).toBe('light');
    expect((accent.element as HTMLInputElement).value).toBe('#0f766e');

    await title.setValue('Team plan');
    await price.setValue('700');
    await showBadge.setValue(false);
    await notes.setValue('Billed yearly');
    await theme.setValue('dark');
    await accent.setValue('#000000');

    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]! as CustomBlock;
    expect(block.data).toEqual({
      title: 'Team plan',
      price: 700,
      showBadge: false,
      notes: 'Billed yearly',
      theme: 'dark',
      accent: '#000000',
    });
    expect(wrapper.find('[data-block-type="custom"]').text()).toContain('Team plan - $700');

    await wrapper.find('[data-testid="audit-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="audit-panel"]').text()).toContain('Price is high');
    wrapper.unmount();
  });

  it('filters the palette by display mode', () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      displayMode: 'web',
    });
    const webOnly = {
      ...pricingTool(),
      name: 'webpromo',
      label: 'Web promo',
      supportedDisplayModes: ['web'] as const,
    };
    const emailOnly = {
      ...pricingTool(),
      name: 'emailpromo',
      label: 'Email promo',
      supportedDisplayModes: ['email'] as const,
    };
    const wrapper = mount(EmailEditor, {
      props: {
        editor,
        customTools: [
          { ...webOnly, supportedDisplayModes: [...webOnly.supportedDisplayModes] },
          { ...emailOnly, supportedDisplayModes: [...emailOnly.supportedDisplayModes] },
        ],
        autosave: false,
      },
      attachTo: document.body,
    });
    expect(wrapper.find('[data-testid="palette-custom-webpromo"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-custom-emailpromo"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
