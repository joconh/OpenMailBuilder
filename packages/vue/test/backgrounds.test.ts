import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  createBrowserEditor,
  type MediaLibraryPort,
} from '../src/index.js';

function setup(mediaLibrary?: MediaLibraryPort) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    mediaLibrary,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('component backgrounds and transparent canvas', () => {
  it('edits a background for every built-in block', async () => {
    const { editor, wrapper } = setup();
    const blocks: Array<[string, string]> = [
      ['text', 'prop-text-bg'],
      ['image', 'prop-image-bg'],
      ['button', 'prop-button-bg'],
      ['divider', 'prop-divider-bg'],
      ['spacer', 'prop-spacer-bg'],
      ['html', 'prop-html-bg'],
      ['menu', 'prop-menu-bg'],
      ['table', 'prop-table-bg'],
      ['countdown', 'prop-countdown-bg'],
      ['cards', 'prop-cards-bg'],
      ['social', 'prop-social-bg'],
      ['video', 'prop-video-bg'],
    ];
    for (const [type, testId] of blocks) {
      await wrapper.find('[data-testid="new-btn"]').trigger('click');
      await wrapper.find(`[data-testid="palette-${type}"]`).trigger('click');
      const field = wrapper.find(`[data-testid="${testId}"]`);
      expect(field.exists(), type).toBe(true);
      await field.setValue('#334455');
      await nextTick();
      const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
      expect(block.backgroundColor, type).toBe('#334455');
      expect(wrapper.find(`[data-block-type="${type}"]`).html(), type).toContain('#334455');
      expect(editor.exportHtml(), type).toContain('background-color:#334455');
    }
    wrapper.unmount();
  });

  it('uses the email background for the canvas and exported container', async () => {
    const { editor, wrapper } = setup();
    editor.updateBody({ backgroundColor: '#dbeafe' });
    await nextTick();
    const emailCanvas = wrapper.find('[data-testid="email-canvas"]');
    expect(emailCanvas.attributes('style')).toContain('#dbeafe');
    expect(emailCanvas.attributes('style')).not.toContain('#ffffff');

    await wrapper.find('[data-testid="add-row-1"]').trigger('click');
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const row = wrapper.find('.omb-row');
    expect(row.attributes('style')).toContain('transparent');
    expect(row.attributes('style')).toContain('padding: 12px');
    const block = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(block.attributes('style') ?? '').not.toContain('background-color');

    const html = editor.exportHtml();
    expect(html).toContain('style="width:100%;max-width:640px;background-color:#dbeafe;border-collapse:separate;border-spacing:0;"');
    expect(html).not.toContain('background-color:#ffffff');
    expect(html).not.toContain('background-color:transparent');
    wrapper.unmount();
  });

describe('background image and gradient inspector', () => {
  it('edits body background images, gradients and preview state', async () => {
    const { editor, wrapper } = setup();
    const url = wrapper.find('[data-testid="body-image-url"]');
    expect(url.exists()).toBe(true);
    await url.setValue('https://example.com/bg image.png');
    await nextTick();
    expect(editor.getState().design.body.backgroundImage).toEqual({
      url: 'https://example.com/bg image.png',
    });
    expect(wrapper.find('[data-testid="email-canvas"]').attributes('style')).toContain(
      'https://example.com/bg%20image.png',
    );
    const exported = editor.exportHtml();
    expect(exported).toContain('background-image:url(https://example.com/bg%20image.png)');
    expect(exported).toContain('background="https://example.com/bg%20image.png"');

    await wrapper.find('[data-testid="body-image-size"]').setValue('contain');
    await wrapper.find('[data-testid="body-image-repeat"]').setValue('repeat-y');
    await wrapper.find('[data-testid="body-image-position"]').setValue('bottom left');
    await nextTick();
    expect(editor.getState().design.body.backgroundImage).toEqual({
      url: 'https://example.com/bg image.png',
      size: 'contain',
      repeat: 'repeat-y',
      position: 'bottom left',
    });
    const styled = editor.exportHtml();
    expect(styled).toContain('background-size:contain;');
    expect(styled).toContain('background-repeat:repeat-y;');
    expect(styled).toContain('background-position:bottom left;');

    await wrapper.find('[data-testid="body-gradient-add"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient).toEqual({
      type: 'linear',
      angle: 180,
      stops: [{ color: '#0f766e' }, { color: '#1e293b' }],
    });
    expect(wrapper.find('[data-testid="body-preview"]').attributes('style')).toContain(
      'linear-gradient(180deg, #0f766e, #1e293b)',
    );
    expect(editor.exportHtml()).toContain(
      'background-image:linear-gradient(180deg, #0f766e, #1e293b), url(https://example.com/bg%20image.png);',
    );

    await wrapper.find('[data-testid="body-gradient-type"]').setValue('radial');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient?.type).toBe('radial');
    expect(wrapper.find('[data-testid="body-gradient-angle"]').exists()).toBe(false);
    expect(editor.exportHtml()).toContain('radial-gradient(circle, #0f766e, #1e293b)');

    await wrapper.find('[data-testid="body-gradient-type"]').setValue('linear');
    await nextTick();
    await wrapper.find('[data-testid="body-gradient-angle"]').setValue('45');
    await wrapper.find('[data-testid="body-gradient-stop-0-color"]').setValue('#ffffff');
    await wrapper.find('[data-testid="body-gradient-stop-0-position"]').setValue('10');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient).toEqual({
      type: 'linear',
      angle: 45,
      stops: [{ color: '#ffffff', position: 10 }, { color: '#1e293b' }],
    });
    expect(wrapper.find('[data-testid="body-preview"]').attributes('style')).toContain(
      'linear-gradient(45deg, #ffffff 10%, #1e293b)',
    );

    await wrapper.find('[data-testid="body-gradient-stop-add"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient?.stops).toHaveLength(3);
    await wrapper.find('[data-testid="body-gradient-stop-remove-2"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient?.stops).toEqual([
      { color: '#ffffff', position: 10 },
      { color: '#1e293b' },
    ]);
    expect(wrapper.find('[data-testid="body-gradient-stop-remove-0"]').exists()).toBe(false);
    for (let index = 0; index < 6; index += 1) {
      await wrapper.find('[data-testid="body-gradient-stop-add"]').trigger('click');
    }
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient?.stops).toHaveLength(8);
    expect(wrapper.find('[data-testid="body-gradient-stop-add"]').exists()).toBe(false);

    await wrapper.find('[data-testid="body-gradient-remove"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundGradient).toBeUndefined();
    expect(wrapper.find('[data-testid="body-preview"]').exists()).toBe(true);

    await wrapper.find('[data-testid="body-image-remove"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundImage).toBeUndefined();
    expect(wrapper.find('[data-testid="body-preview"]').exists()).toBe(false);
    expect((wrapper.find('[data-testid="body-image-url"]').element as HTMLInputElement).value).toBe('');
    wrapper.unmount();
  });

  it('edits row and column backgrounds on the canvas and in export', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    await nextTick();
    const row = editor.getState().design.rows[0]!;
    await wrapper.find('.omb-row').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="row-bg-editor"]').exists()).toBe(true);
    await wrapper.find('[data-testid="row-image-url"]').setValue('https://example.com/row.png');
    await nextTick();
    expect(editor.getState().design.rows[0]!.backgroundImage).toEqual({
      url: 'https://example.com/row.png',
    });
    expect(wrapper.find('.omb-row').attributes('style')).toContain(
      'https://example.com/row.png',
    );
    await wrapper.find('[data-testid="row-gradient-add"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.backgroundGradient).toMatchObject({ type: 'linear' });
    expect(editor.exportHtml()).toContain(
      'background-image:linear-gradient(180deg, #0f766e, #1e293b), url(https://example.com/row.png);',
    );

    await wrapper.find('.omb-col').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="column-bg-editor"]').exists()).toBe(true);
    await wrapper.find('[data-testid="column-image-url"]').setValue('https://example.com/col.png');
    await wrapper.find('[data-testid="column-image-size"]').setValue('auto');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.backgroundImage).toEqual({
      url: 'https://example.com/col.png',
      size: 'auto',
    });
    expect(wrapper.find('.omb-col').attributes('style')).toContain(
      'https://example.com/col.png',
    );
    const html = editor.exportHtml();
    expect(html).toContain('background="https://example.com/col.png"');
    expect(html).toContain('background-image:url(https://example.com/col.png);background-size:auto;');
    expect(row.id).toBeTruthy();
    wrapper.unmount();
  });

  it('edits background layers for every built-in block in the shared appearance section', async () => {
    const { editor, wrapper } = setup();
    const types = [
      'text',
      'image',
      'button',
      'divider',
      'spacer',
      'html',
      'menu',
      'table',
      'countdown',
      'cards',
      'social',
      'video',
    ];
    for (const type of types) {
      await wrapper.find('[data-testid="new-btn"]').trigger('click');
      await wrapper.find(`[data-testid="palette-${type}"]`).trigger('click');
      await nextTick();
      const prefix = `prop-${type}`;
      expect(wrapper.find(`[data-testid="${prefix}-bg-editor"]`).exists(), type).toBe(true);
      expect(wrapper.find('[data-testid="section-block-appearance"]').exists(), type).toBe(true);
      await wrapper.find(`[data-testid="${prefix}-image-url"]`).setValue(
        `https://example.com/${type}.png`,
      );
      await wrapper.find(`[data-testid="${prefix}-gradient-add"]`).trigger('click');
      await nextTick();
      const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
      expect(block.backgroundImage, type).toEqual({ url: `https://example.com/${type}.png` });
      expect(block.backgroundGradient, type).toMatchObject({ type: 'linear' });
      expect(wrapper.find(`[data-block-type="${type}"]`).html(), type).toContain(
        `https://example.com/${type}.png`,
      );
      const html = editor.exportHtml();
      expect(html, type).toContain(`background-image:linear-gradient(180deg, #0f766e, #1e293b), url(https://example.com/${type}.png);`);
    }
    wrapper.unmount();
  });

  it('selects a background image from the media library and preserves image settings', async () => {
    const port: MediaLibraryPort = {
      async list() {
        return [
          {
            id: 'a1',
            url: 'data:image/png;base64,HERO',
            name: 'Hero.png',
            alt: 'Hero',
          },
        ];
      },
      async upload() {
        throw new Error('not used');
      },
      async remove() {},
    };
    const { editor, wrapper } = setup(port);
    await wrapper.find('[data-testid="body-image-url"]').setValue('https://example.com/old.png');
    await wrapper.find('[data-testid="body-image-size"]').setValue('contain');
    await wrapper.find('[data-testid="body-image-repeat"]').setValue('repeat-x');
    await wrapper.find('[data-testid="body-image-position"]').setValue('bottom right');
    await nextTick();
    expect(wrapper.find('[data-testid="body-image-library"]').exists()).toBe(true);
    await wrapper.find('[data-testid="body-image-library"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(true);
    await wrapper.find('[data-testid="media-asset-a1"]').trigger('click');
    await wrapper.find('[data-testid="media-use-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundImage).toEqual({
      url: 'data:image/png;base64,HERO',
      size: 'contain',
      repeat: 'repeat-x',
      position: 'bottom right',
    });
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('localizes background controls and remains usable in RTL and dark theme', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { localization: { locale: 'es', direction: 'rtl' }, theme: 'dark' },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.attributes('dir')).toBe('rtl');
    expect(shell.classes()).toContain('is-theme-dark');
    expect(wrapper.find('[data-testid="body-bg-editor"]').text()).toContain('Imagen de fondo');
    expect(wrapper.find('[data-testid="body-bg-editor"]').text()).toContain('Degradado de fondo');
    expect(
      wrapper.find('[data-testid="body-image-url"]').attributes('aria-label'),
    ).toBe('URL de la imagen de fondo');
    await wrapper.find('[data-testid="body-gradient-add"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="body-gradient-remove"]').attributes('type')).toBe('button');
    expect(wrapper.find('[data-testid="body-gradient-remove"]').text()).toContain(
      'Quitar degradado',
    );
    wrapper.unmount();
  });
});
});
