import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { parseDesignJson, type EditorConfiguration, type ImageBlock } from '@openmailbuilder/core';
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

function selectedImage(editor: ReturnType<typeof createBrowserEditor>): ImageBlock {
  const state = editor.getState();
  const selected = state.selected;
  const blocks = state.design.rows.flatMap((row) =>
    row.columns.flatMap((column) => column.blocks),
  );
  const block =
    selected?.kind === 'block'
      ? blocks.find((candidate) => candidate.id === selected.id)
      : blocks[0];
  if (!block || block.type !== 'image') throw new Error('expected image block');
  return block;
}

describe('image crop and focal point controls', () => {
  it('edits crop mode, aspect ratio, zoom and focal point with canvas and export output', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await nextTick();

    expect(wrapper.find('[data-testid="prop-image-crop-fit"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-crop-ratio"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-crop-zoom"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-crop-ratio-custom"]').exists()).toBe(false);

    await wrapper.find('[data-testid="prop-image-crop-fit"]').setValue('contain');
    await wrapper
      .find('[data-testid="prop-image-crop-ratio"]')
      .setValue(String(16 / 9));
    await wrapper.find('[data-testid="prop-image-crop-zoom"]').setValue('2');
    await wrapper.find('[data-testid="prop-image-crop-focal-x"]').setValue('25');
    await wrapper.find('[data-testid="prop-image-crop-focal-y"]').setValue('75');
    await nextTick();

    expect(selectedImage(editor).crop).toEqual({
      fit: 'contain',
      aspectRatio: 16 / 9,
      zoom: 2,
      focalX: 25,
      focalY: 75,
    });

    const frame = wrapper.find('.omb-image-frame');
    expect(frame.attributes('style')).toContain('overflow: hidden');
    expect(frame.attributes('style')).toContain('aspect-ratio');
    const image = wrapper.find('[data-block-type="image"] img');
    expect(image.attributes('style')).toContain('object-fit: contain');
    expect(image.attributes('style')).toContain('object-position: 25% 75%');
    expect(image.attributes('style')).toContain('transform: scale(2)');
    expect(image.attributes('style')).toContain('transform-origin: 25% 75%');
    expect(image.attributes('style')).toContain('height: 100%');

    const html = editor.exportHtml();
    expect(html).toContain('class="omb-image-crop"');
    expect(html).toContain('aspect-ratio:1.7778;');
    expect(html).toContain('object-fit:contain;object-position:25% 75%;');
    expect(html).toContain('transform:scale(2);transform-origin:25% 75%;');
    expect(editor.audit().map((issue) => issue.code).filter((code) => code.includes('image-crop'))).toEqual(
      ['image-crop-not-saved'],
    );

    const roundTrip = parseDesignJson(editor.exportJson());
    const imageBlock = roundTrip.rows[0]!.columns[0]!.blocks[0] as ImageBlock;
    expect(imageBlock.crop).toEqual(selectedImage(editor).crop);

    await wrapper.find('[data-testid="prop-image-crop-reset"]').trigger('click');
    await nextTick();
    expect(selectedImage(editor).crop).toBeUndefined();
    expect(wrapper.find('.omb-image-frame').attributes('style')).not.toContain('overflow: hidden');
    expect(wrapper.find('[data-block-type="image"] img').attributes('style')).not.toContain(
      'object-position',
    );
    expect(editor.exportHtml()).not.toContain('omb-image-crop');
    wrapper.unmount();
  });

  it('supports custom aspect ratios, clears individual fields and starts focal controls at defaults', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await nextTick();

    expect(wrapper.find('[data-testid="prop-image-crop-zoom"]').element).toHaveProperty('value', '1');
    expect(wrapper.find('[data-testid="prop-image-crop-focal-x"]').element).toHaveProperty(
      'value',
      '50',
    );
    expect(wrapper.find('[data-testid="prop-image-crop-focal-y"]').element).toHaveProperty(
      'value',
      '50',
    );

    await wrapper.find('[data-testid="prop-image-crop-ratio"]').setValue('custom');
    await nextTick();
    expect(selectedImage(editor).crop).toEqual({ aspectRatio: 1 });
    const custom = wrapper.find('[data-testid="prop-image-crop-ratio-custom"]');
    expect(custom.exists()).toBe(true);
    await custom.setValue('2.5');
    await nextTick();
    expect(selectedImage(editor).crop).toEqual({ aspectRatio: 2.5 });

    await custom.setValue('99');
    await nextTick();
    expect(selectedImage(editor).crop?.aspectRatio).toBe(10);
    await custom.setValue('0.01');
    await nextTick();
    expect(selectedImage(editor).crop?.aspectRatio).toBe(0.1);

    await wrapper.find('[data-testid="prop-image-crop-ratio"]').setValue('');
    await nextTick();
    expect(selectedImage(editor).crop).toBeUndefined();
    expect(wrapper.find('[data-testid="prop-image-crop-ratio-custom"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('localizes crop controls and supports dark and RTL editor shells', async () => {
    const { editor, wrapper } = setup({
      localization: { locale: 'es', direction: 'rtl' },
      theme: 'dark',
    });
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await nextTick();
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.attributes('dir')).toBe('rtl');
    expect(shell.classes()).toContain('is-theme-dark');

    const fit = wrapper.find('[data-testid="prop-image-crop-fit"]');
    expect(fit.element.closest('label')?.textContent).toContain('Modo de recorte');
    expect(fit.findAll('option').map((option) => option.text())).toEqual([
      'Recortar para rellenar',
      'Ajustar imagen',
    ]);
    const ratio = wrapper.find('[data-testid="prop-image-crop-ratio"]');
    expect(ratio.findAll('option').map((option) => option.text())).toEqual(
      expect.arrayContaining(['Original', '1:1', '16:9', 'Relación personalizada']),
    );
    expect(wrapper.find('[data-testid="prop-image-crop-reset"]').text()).toBe(
      'Restablecer recorte',
    );
    expect(selectedImage(editor).crop).toBeUndefined();
    wrapper.unmount();
  });
});
