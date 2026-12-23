import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import type { CardsBlock, EditorConfiguration } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

type Wrapper = ReturnType<typeof setup>['wrapper'];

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

async function insert(wrapper: Wrapper) {
  await wrapper.find('[data-testid="palette-cards"]').trigger('click');
  await nextTick();
}

function block(editor: ReturnType<typeof createBrowserEditor>): CardsBlock {
  const found = editor.getState().design.rows[0]?.columns[0]?.blocks[0];
  if (!found || found.type !== 'cards') throw new Error('expected cards block');
  return found;
}

const titles = (editor: ReturnType<typeof createBrowserEditor>) =>
  block(editor).items.map((card) => card.title);

const q = (wrapper: Wrapper, id: string) => wrapper.find(`[data-testid="${id}"]`);

async function click(wrapper: Wrapper, id: string) {
  await q(wrapper, id).trigger('click');
  await nextTick();
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('cards block UI', () => {
  it('inserts from the palette and renders the grid and inspector', async () => {
    const { wrapper } = setup();
    await insert(wrapper);
    expect(q(wrapper, 'block-cards').findAll('.omb-card-view')).toHaveLength(2);
    expect(q(wrapper, 'block-cards').attributes('style')).toContain('repeat(2,');
    expect(q(wrapper, 'properties-panel').text()).toContain('Product cards settings');
    wrapper.unmount();
  });

  it('adds, duplicates, reorders and removes cards within limits', async () => {
    const { editor, wrapper } = setup();
    await insert(wrapper);
    await click(wrapper, 'card-add');
    expect(titles(editor)).toEqual(['Product one', 'Product two', 'New card']);
    await click(wrapper, 'card-up-2');
    expect(titles(editor)).toEqual(['Product one', 'New card', 'Product two']);
    expect(document.activeElement?.getAttribute('data-testid')).toBe('card-up-1');
    await click(wrapper, 'card-duplicate-0');
    expect(titles(editor)).toEqual(['Product one', 'Product one', 'New card', 'Product two']);
    await click(wrapper, 'card-remove-0');
    await click(wrapper, 'card-remove-0');
    await click(wrapper, 'card-remove-0');
    expect(titles(editor)).toEqual(['Product two']);
    expect(q(wrapper, 'card-remove-0').attributes('disabled')).toBeDefined();
    for (let i = 0; i < 11; i++) await click(wrapper, 'card-add');
    expect(block(editor).items).toHaveLength(12);
    expect(q(wrapper, 'card-add').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('edits card fields and layout from the inspector', async () => {
    const { editor, wrapper } = setup();
    await insert(wrapper);
    await q(wrapper, 'prop-card-title-1').setValue('Cap');
    await q(wrapper, 'prop-card-badge-1').setValue('New');
    await q(wrapper, 'prop-card-compareAtPrice-1').setValue('$49');
    await q(wrapper, 'prop-card-href-1').setValue('https://shop.test/cap');
    await q(wrapper, 'prop-cards-columns').setValue('3');
    await q(wrapper, 'prop-cards-image-ratio').setValue('1');
    expect(block(editor).items[1]).toMatchObject({
      title: 'Cap',
      badge: 'New',
      compareAtPrice: '$49',
      href: 'https://shop.test/cap',
    });
    expect(block(editor)).toMatchObject({ columns: 3, imageAspectRatio: 1 });
    await q(wrapper, 'prop-card-badge-1').setValue('');
    expect(block(editor).items[1]!.badge).toBeUndefined();
    wrapper.unmount();
  });

  it('edits titles inline with commit, cancel and undo', async () => {
    const { editor, wrapper } = setup();
    await insert(wrapper);
    const title = q(wrapper, 'inline-card-title-0');
    await title.trigger('dblclick');
    await nextTick();
    title.element.textContent = 'Renamed';
    await title.trigger('keydown', { key: 'Enter' });
    expect(titles(editor)[0]).toBe('Renamed');
    editor.undo();
    await nextTick();
    expect(titles(editor)[0]).toBe('Product one');
    await title.trigger('keydown', { key: 'F2' });
    await nextTick();
    title.element.textContent = 'Discarded';
    await title.trigger('keydown', { key: 'Escape' });
    expect(titles(editor)[0]).toBe('Product one');
    wrapper.unmount();
  });

  it('keeps a late upload on the card it was chosen for', async () => {
    const { editor, wrapper } = setup();
    await insert(wrapper);
    let finish!: (value: { url: string }) => void;
    vi.spyOn(editor, 'uploadImage').mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const input = q(wrapper, 'prop-card-file-1');
    Object.defineProperty(input.element, 'files', {
      value: [new File(['x'], 'a.png', { type: 'image/png' })],
    });
    await input.trigger('change');
    await click(wrapper, 'card-up-1');
    editor.select({ kind: 'design' });
    finish({ url: 'https://cdn.test/a.png' });
    await flushPromises();
    expect(block(editor).items[0]).toMatchObject({
      title: 'Product two',
      imageSrc: 'https://cdn.test/a.png',
    });
    expect(block(editor).items[1]!.imageSrc).not.toBe('https://cdn.test/a.png');
    wrapper.unmount();
  });

  it('respects the image upload restriction', async () => {
    const { wrapper } = setup({ restrictions: { allowImageUpload: false } });
    await insert(wrapper);
    expect(q(wrapper, 'prop-card-file-0').exists()).toBe(false);
    wrapper.unmount();
  });

  it('replaces one card image from the media library', async () => {
    const { editor, wrapper } = setup();
    await insert(wrapper);
    expect(editor.hasMediaLibrary()).toBe(true);
    await click(wrapper, 'prop-card-library-1');
    wrapper
      .findComponent({ name: 'MediaLibraryDialog' })
      .vm.$emit('select', { asset: { id: 'a', url: 'https://cdn.test/b.png', name: 'b' }, alt: 'B' });
    await nextTick();
    expect(block(editor).items[1]).toMatchObject({
      imageSrc: 'https://cdn.test/b.png',
      imageAlt: 'B',
    });
    wrapper.unmount();
  });

  it('previews stacking on mobile and localizes in Spanish', async () => {
    const { editor, wrapper } = setup({ localization: { locale: 'es' } });
    await insert(wrapper);
    expect(q(wrapper, 'properties-panel').text()).toContain('Tarjetas por fila');
    editor.setPreviewMode('mobile');
    await nextTick();
    expect(q(wrapper, 'block-cards').attributes('style')).toContain('repeat(1,');
    await q(wrapper, 'prop-cards-stack').setValue(false);
    expect(q(wrapper, 'block-cards').attributes('style')).toContain('repeat(2,');
    wrapper.unmount();
  });
});
