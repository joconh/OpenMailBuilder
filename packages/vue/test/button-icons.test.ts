import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  buttonIconDataUrl,
  parseDesignJson,
  type ButtonBlock,
  type ButtonIconName,
  type EditorConfiguration,
} from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup(config?: EditorConfiguration) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    ...(config ? { config } : {}),
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

function selectedButton(editor: ReturnType<typeof createBrowserEditor>): ButtonBlock {
  const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
  if (block.type !== 'button') throw new Error('expected button block');
  return block;
}

describe('button icons', () => {
  it('adds preset icons and edits position, size, gap and color', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();

    const picker = wrapper.find('[data-testid="prop-button-icon"]');
    expect(picker.exists()).toBe(true);
    const options = picker
      .findAll('option')
      .map((option) => option.attributes('value') ?? option.text());
    expect(options).toEqual(
      expect.arrayContaining(['none', 'arrow-right', 'check', 'custom', 'user']),
    );
    expect(wrapper.find('[data-testid="prop-button-icon-src"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="button-icon"]').exists()).toBe(false);

    await picker.setValue('arrow-right');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({ name: 'arrow-right' });
    const icon = wrapper.find('[data-testid="button-icon"]');
    expect(icon.exists()).toBe(true);
    expect(icon.attributes('src')).toBe(buttonIconDataUrl('arrow-right', '#ffffff'));
    expect(icon.attributes('alt')).toBe('');
    expect(icon.attributes('draggable')).toBe('false');
    expect(icon.element.nextElementSibling?.getAttribute('data-testid')).toBe(
      'inline-button-label',
    );
    expect(icon.attributes('style')).toContain('width: 16px');
    expect(icon.attributes('style')).toContain('height: 16px');
    expect(icon.attributes('style')).toContain('margin-right: 8px');
    expect(icon.attributes('style')).toContain('vertical-align: middle');

    await wrapper.find('[data-testid="prop-button-icon-position"]').setValue('right');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({ name: 'arrow-right', position: 'right' });
    expect(wrapper.find('[data-testid="button-icon"]').element.previousElementSibling?.getAttribute('data-testid')).toBe(
      'inline-button-label',
    );
    expect(wrapper.find('[data-testid="button-icon"]').attributes('style')).toContain(
      'margin-left: 8px',
    );

    await wrapper.find('[data-testid="prop-button-icon-size"]').setValue('24');
    await wrapper.find('[data-testid="prop-button-icon-gap"]').setValue('12');
    await nextTick();
    expect(selectedButton(editor).icon).toMatchObject({
      name: 'arrow-right',
      position: 'right',
      size: 24,
      gap: 12,
    });
    const sized = wrapper.find('[data-testid="button-icon"]');
    expect(sized.attributes('style')).toContain('width: 24px');
    expect(sized.attributes('style')).toContain('height: 24px');
    expect(sized.attributes('style')).toContain('margin-left: 12px');

    await wrapper.find('[data-testid="prop-button-icon-color"]').setValue('#fde047');
    await nextTick();
    expect(selectedButton(editor).icon).toMatchObject({ color: '#fde047' });
    expect(wrapper.find('[data-testid="button-icon"]').attributes('src')).toBe(
      buttonIconDataUrl('arrow-right', '#fde047'),
    );

    await wrapper.find('[data-testid="prop-button-icon-color"]').setValue('');
    await nextTick();
    expect(selectedButton(editor).icon?.color).toBeUndefined();
    expect(wrapper.find('[data-testid="button-icon"]').attributes('src')).toBe(
      buttonIconDataUrl('arrow-right', '#ffffff'),
    );

    const html = editor.exportHtml();
    expect(html).toContain('>Click me<img src="');
    expect(html).toContain('width="24" height="24"');
    expect(html).toContain('margin-left:12px;');
    wrapper.unmount();
  });

  it('supports custom icon URLs, removes icons and audits unsafe sources', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();

    await wrapper.find('[data-testid="prop-button-icon"]').setValue('custom');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({ src: '' });
    expect(wrapper.find('[data-testid="prop-button-icon-src"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="button-icon"]').exists()).toBe(false);
    expect(editor.audit().map((issue) => issue.code)).toContain('button-icon-missing-source');

    await wrapper.find('[data-testid="prop-button-icon-src"]').setValue(
      'https://example.com/icon.png?a=1&b=2',
    );
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({
      src: 'https://example.com/icon.png?a=1&b=2',
    });
    expect(wrapper.find('[data-testid="button-icon"]').attributes('src')).toBe(
      'https://example.com/icon.png?a=1&b=2',
    );
    const customHtml = editor.exportHtml();
    expect(customHtml).toContain(
      'src="https://example.com/icon.png?a=1&amp;b=2" alt="" width="16" height="16"',
    );
    expect(customHtml).toContain('margin-right:8px;');

    await wrapper.find('[data-testid="prop-button-icon-position"]').setValue('right');
    await wrapper.find('[data-testid="prop-button-icon-size"]').setValue('20');
    await nextTick();
    await wrapper.find('[data-testid="prop-button-icon"]').setValue('check');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({
      name: 'check',
      position: 'right',
      size: 20,
    });
    expect(wrapper.find('[data-testid="prop-button-icon-src"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="button-icon"]').attributes('src')).toBe(
      buttonIconDataUrl('check', '#ffffff'),
    );

    await wrapper.find('[data-testid="prop-button-icon"]').setValue('custom');
    await nextTick();
    await wrapper.find('[data-testid="prop-button-icon-src"]').setValue('javascript:alert(1)');
    await nextTick();
    expect(wrapper.find('[data-testid="button-icon"]').exists()).toBe(false);
    expect(editor.exportHtml()).not.toContain('javascript:');
    expect(editor.audit().map((issue) => issue.code)).toContain('unsafe-button-icon');

    await wrapper.find('[data-testid="prop-button-icon"]').setValue('none');
    await nextTick();
    expect(selectedButton(editor).icon).toBeUndefined();
    expect(wrapper.find('[data-testid="button-icon"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="prop-button-icon-position"]').exists()).toBe(false);
    expect(editor.audit().map((issue) => issue.code)).not.toContain('unsafe-button-icon');
    wrapper.unmount();
  });

  it('localizes icon controls, supports RTL/dark themes and round-trips icon settings', async () => {
    const { editor, wrapper } = setup({
      localization: { locale: 'es', direction: 'rtl' },
      theme: 'dark',
    });
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.attributes('dir')).toBe('rtl');
    expect(shell.classes()).toContain('is-theme-dark');

    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();
    const picker = wrapper.find('[data-testid="prop-button-icon"]');
    expect(picker.element.closest('label')?.textContent).toContain('Icono del botón');
    const optionLabels = picker.findAll('option').map((option) => option.text());
    expect(optionLabels).toContain('Sin icono');
    expect(optionLabels).toContain('Flecha a la derecha');
    expect(optionLabels).toContain('Imagen personalizada');

    await picker.setValue('send');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({ name: 'send' });
    expect(wrapper.find('[data-testid="prop-button-icon-position"]').element.closest('label')?.textContent).toContain(
      'Posición del icono',
    );
    expect(wrapper.find('[data-testid="prop-button-icon-size"]').element.closest('label')?.textContent).toContain(
      'Tamaño del icono (px)',
    );
    await wrapper.find('[data-testid="prop-button-icon-position"]').setValue('right');
    await nextTick();
    expect(selectedButton(editor).icon).toEqual({ name: 'send', position: 'right' });

    const html = editor.exportHtml();
    expect(html).toContain(buttonIconDataUrl('send', '#ffffff'));
    expect(html).toContain('margin-left:8px;');
    const roundTrip = parseDesignJson(editor.exportJson());
    const block = roundTrip.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'button', icon: { name: 'send' as ButtonIconName, position: 'right' } });
    wrapper.unmount();
  });
});
