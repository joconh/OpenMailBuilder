import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  DataUrlImageUploader,
  EmailEditor,
  LocalStorageDesignStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  MemoryStorage,
  createBrowserEditor,
} from '../src/index.js';

function makeEditor() {
  let n = 0;
  return createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    designStore: new LocalStorageDesignStore(new MemoryStorage()),
    savedRowStore: new LocalStorageSavedRowStore(new MemoryStorage()),
    templateStore: new LocalStorageTemplateStore(new MemoryStorage()),
    imageUploader: new DataUrlImageUploader(),
  });
}

function setup() {
  const editor = makeEditor();
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('new feature blocks', () => {
  it('adds social and video blocks from the palette and renders previews', async () => {
    const { wrapper } = setup();
    expect(wrapper.find('[data-testid="palette-social"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-video"]').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    const social = wrapper.find('[data-block-type="social"]');
    expect(social.exists()).toBe(true);
    expect(social.text()).toContain('Website');
    expect(social.text()).toContain('X');
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Social settings');
    expect(wrapper.find('[data-testid="prop-social-link-url-0"]').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-video"]').trigger('click');
    const video = wrapper.find('[data-block-type="video"]');
    expect(video.exists()).toBe(true);
    expect(video.find('img').attributes('src')).toMatch(/^https:\/\//);
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Video settings');
    expect(wrapper.find('[data-testid="prop-video-href"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('edits social links, networks and link list actions', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-social"]').trigger('click');

    await wrapper.find('[data-testid="prop-social-link-url-0"]').setValue('https://acme.test');
    await nextTick();
    let block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'social' });
    expect((block as { links: unknown[] }).links[0]).toMatchObject({
      network: 'website',
      url: 'https://acme.test',
    });
    expect(wrapper.find('[data-block-type="social"]').html()).toContain('https://acme.test');

    await wrapper.find('[data-testid="prop-social-link-network-0"]').setValue('linkedin');
    await nextTick();
    block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'social' });
    expect((block as { links: unknown[] }).links[0]).toMatchObject({ network: 'linkedin' });
    expect(wrapper.find('[data-block-type="social"]').text()).toContain('LinkedIn');

    const initialCount = (block as { links: unknown[] }).links.length;
    await wrapper.find('[data-testid="social-add-link"]').trigger('click');
    block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect((block as { links: unknown[] }).links).toHaveLength(initialCount + 1);

    await wrapper.find('[data-testid="social-remove-link-0"]').trigger('click');
    block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect((block as { links: unknown[] }).links).toHaveLength(initialCount);
    wrapper.unmount();
  });

  it('edits video thumbnails, alt text, links and width safely', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-video"]').trigger('click');

    await wrapper.find('[data-testid="prop-video-thumbnail-src"]').setValue('https://example.com/thumb.png');
    await wrapper.find('[data-testid="prop-video-thumbnail-alt"]').setValue('Product tour');
    await wrapper.find('[data-testid="prop-video-href"]').setValue('https://example.com/watch');
    await wrapper.find('[data-testid="prop-video-width"]').setValue('60');
    await nextTick();

    let block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({
      type: 'video',
      thumbnailSrc: 'https://example.com/thumb.png',
      thumbnailAlt: 'Product tour',
      href: 'https://example.com/watch',
      width: 60,
    });
    const view = wrapper.find('[data-block-type="video"]');
    expect(view.find('img').attributes('src')).toBe('https://example.com/thumb.png');
    expect(view.find('img').attributes('alt')).toBe('Product tour');
    expect(view.find('a').attributes('href')).toBe('https://example.com/watch');

    await wrapper.find('[data-testid="prop-video-href"]').setValue('javascript:alert(1)');
    await nextTick();
    block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'video', href: 'javascript:alert(1)' });
    expect(wrapper.find('[data-block-type="video"]').html()).not.toContain('javascript:');
    wrapper.unmount();
  });

  it('edits image captions, button borders/weights and divider line styles', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await wrapper.find('[data-testid="prop-image-caption"]').setValue('Limited <offer>');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'image',
      caption: 'Limited <offer>',
    });
    const imageView = wrapper.find('[data-block-type="image"]');
    expect(imageView.text()).toContain('Limited <offer>');
    expect(imageView.find('.omb-image-caption').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await wrapper.find('[data-testid="prop-button-border-color"]').setValue('#0f172a');
    await wrapper.find('[data-testid="prop-button-border-width"]').setValue('2');
    await wrapper.find('[data-testid="prop-button-font-weight"]').setValue('600');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[1]).toMatchObject({
      type: 'button',
      borderColor: '#0f172a',
      borderWidth: 2,
      fontWeight: 600,
    });
    const buttonStyle = wrapper.find('[data-block-type="button"] a').attributes('style');
    expect(buttonStyle).toContain('border: 2px solid');
    expect(buttonStyle).toContain('font-weight: 600');

    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await wrapper.find('[data-testid="prop-divider-linestyle"]').setValue('dashed');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[2]).toMatchObject({
      type: 'divider',
      lineStyle: 'dashed',
    });
    expect(
      wrapper.find('[data-block-type="divider"] .omb-el-divider > div').attributes('style'),
    ).toContain('dashed');
    wrapper.unmount();
  });

  it('sets a body link color that applies to exported content links', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p><a href="https://example.com">Link</a></p>');
    await wrapper.find('[data-testid="canvas"]').trigger('click');
    await nextTick();

    const input = wrapper.find('[data-testid="prop-body-link-color"]');
    expect(input.exists()).toBe(true);
    await input.setValue('#0f766e');
    await nextTick();
    expect(editor.getState().design.body.linkColor).toBe('#0f766e');
    expect(editor.exportHtml()).toMatch(/<a[^>]*color:#0f766e[^>]*>Link<\/a>/);
    wrapper.unmount();
  });
});
