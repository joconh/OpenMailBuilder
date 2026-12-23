import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

const UPLOADED = 'https://cdn.test/uploaded.png';

const cases = [
  { type: 'image', input: 'prop-image-file', field: 'src' },
  { type: 'video', input: 'prop-video-thumbnail-file', field: 'thumbnailSrc' },
] as const;

async function startUpload(type: 'image' | 'video', inputId: string) {
  let n = 0;
  const editor = createBrowserEditor({ idGenerator: (prefix) => `${prefix}-${++n}` });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  let finish!: (value: { url: string }) => void;
  vi.spyOn(editor, 'uploadImage').mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await wrapper.find(`[data-testid="palette-${type}"]`).trigger('click');
  await nextTick();
  const input = wrapper.find(`[data-testid="${inputId}"]`);
  Object.defineProperty(input.element, 'files', {
    value: [new File(['x'], 'a.png', { type: 'image/png' })],
  });
  await input.trigger('change');
  const blocks = () => editor.getState().design.rows.flatMap((row) => row.columns[0]!.blocks);
  return { editor, wrapper, finish, blocks, id: blocks()[0]!.id };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe.each(cases)('slow $type upload', ({ type, input, field }) => {
  it('writes to the block it was started on after the selection moves', async () => {
    const { wrapper, finish, blocks, id } = await startUpload(type, input);
    await wrapper.find(`[data-testid="palette-${type}"]`).trigger('click');
    await nextTick();
    finish({ url: UPLOADED });
    await flushPromises();
    for (const block of blocks()) {
      expect((block as unknown as Record<string, unknown>)[field] === UPLOADED).toBe(block.id === id);
    }
    wrapper.unmount();
  });

  it('does nothing when that block was deleted', async () => {
    const { editor, wrapper, finish, blocks, id } = await startUpload(type, input);
    editor.removeBlock(id);
    await nextTick();
    finish({ url: UPLOADED });
    await flushPromises();
    expect(blocks()).toHaveLength(0);
    expect(wrapper.find('.omb-error').exists()).toBe(false);
    wrapper.unmount();
  });
});
