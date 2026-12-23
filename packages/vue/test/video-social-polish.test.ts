import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup() {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('video and social polish UI', () => {
  it('auto-fills YouTube thumbnails and toggles the play overlay', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-video"]').trigger('click');
    await wrapper.find('[data-testid="prop-video-href"]').setValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({
      type: 'video',
      thumbnailSrc: 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    });
    const preview = wrapper.find('[data-block-type="video"]');
    expect(preview.find('img').attributes('src')).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    );
    expect(preview.find('.omb-video-play-brand').attributes('src')).toContain('/brand/play-youtube.png');

    await wrapper.find('[data-testid="prop-video-play-icon"]').setValue(false);
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'video',
      showPlayIcon: false,
    });
    expect(wrapper.find('[data-block-type="video"] .omb-video-play-brand').exists()).toBe(false);
    wrapper.unmount();
  });

  it('renders configurable social icons safely in the preview', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    await wrapper.find('[data-testid="prop-social-link-icon-0"]').setValue('https://cdn.test/x.svg');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'social' });
    expect((block as { links: unknown[] }).links[0]).toMatchObject({
      iconSrc: 'https://cdn.test/x.svg',
    });
    expect(wrapper.find('[data-block-type="social"] img').attributes('src')).toBe('https://cdn.test/x.svg');

    await wrapper.find('[data-testid="prop-social-link-icon-0"]').setValue('javascript:alert(1)');
    await nextTick();
    expect(wrapper.find('[data-block-type="social"]').html()).not.toContain('javascript:');
    wrapper.unmount();
  });
});
