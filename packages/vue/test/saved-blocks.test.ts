import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  EmailEditor,
  LocalStorageDesignStore,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  MemoryStorage,
  createBrowserEditor,
} from '../src/index.js';

function setup() {
  let n = 0;
  const storage = new MemoryStorage();
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    designStore: new LocalStorageDesignStore(storage),
    savedRowStore: new LocalStorageSavedRowStore(storage),
    savedBlockStore: new LocalStorageSavedBlockStore(storage),
    templateStore: new LocalStorageTemplateStore(storage),
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('saved blocks UI', () => {
  it('saves, inserts and deletes reusable blocks from the Saved tab', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="saved-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="save-block-btn"]').attributes('disabled')).toBeDefined();

    await wrapper.find('[data-testid="blocks-tab"]').trigger('click');
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Reusable promo</p>');
    await wrapper.find('[data-testid="saved-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="saved-blocks-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="save-block-btn"]').attributes('disabled')).toBeUndefined();

    await wrapper.find('[data-testid="save-block-name"]').setValue('Promo block');
    await wrapper.find('[data-testid="save-block-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-blocks-panel"]').text()).toContain('Promo block');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(1);

    await wrapper.find('[data-testid="insert-saved-block-0"]').trigger('click');
    await flushPromises();
    const blocks = editor.getState().design.rows[0]!.columns[0]!.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[1]).toMatchObject({ type: 'text', content: '<p>Reusable promo</p>' });
    expect(blocks[1]!.id).not.toBe(blocks[0]!.id);

    expect(wrapper.find('[data-testid="delete-saved-block-0"]').exists()).toBe(true);
    await wrapper.find('[data-testid="delete-saved-block-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-blocks-empty"]').exists()).toBe(true);
    expect(await editor.listSavedBlocks()).toEqual([]);
    wrapper.unmount();
  });
});
