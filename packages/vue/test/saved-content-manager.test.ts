import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  EmailEditor,
  LocalStorageDesignStore,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  MemoryStorage,
  createBrowserEditor,
  type ConfirmActionHandler,
} from '../src/index.js';

function setup(options: { confirmAction?: ConfirmActionHandler } = {}) {
  let n = 0;
  const storage = new MemoryStorage();
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 5000,
    designStore: new LocalStorageDesignStore(storage),
    savedRowStore: new LocalStorageSavedRowStore(storage),
    savedBlockStore: new LocalStorageSavedBlockStore(storage),
    templateStore: new LocalStorageTemplateStore(storage),
  });
  const confirmations: string[] = [];
  const confirmAction: ConfirmActionHandler =
    options.confirmAction ??
    ((request) => {
      confirmations.push(request.title);
      return true;
    });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction },
    attachTo: document.body,
  });
  return { editor, wrapper, confirmations };
}

describe('saved content manager', () => {
  it('previews, searches, filters, renames, duplicates and deletes saved blocks and rows', async () => {
    const { editor, wrapper, confirmations } = setup();
    const row = editor.addRow(2);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.updateBlock(block.id, { content: '<p>Reusable promo</p>' });
    await editor.saveBlock('Promo block', block.id);
    await editor.saveRow('Hero row', row.id);
    editor.select({ kind: 'block', id: block.id });

    await wrapper.find('[data-testid="saved-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-blocks-list"]').text()).toContain('Promo block');
    expect(wrapper.find('[data-testid="saved-rows-list"]').text()).toContain('Hero row');
    expect(wrapper.find('[data-testid="saved-block-preview-0"]').attributes('srcdoc')).toContain(
      'Reusable promo',
    );
    expect(wrapper.find('[data-testid="saved-row-preview-0"]').attributes('srcdoc')).toContain(
      'Reusable promo',
    );

    // Search and type filters narrow each list independently.
    await wrapper.find('[data-testid="saved-search"]').setValue('Hero');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-blocks-no-match"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="saved-row-item-0"]').text()).toContain('Hero row');
    await wrapper.find('[data-testid="saved-search"]').setValue('missing');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-rows-no-match"]').exists()).toBe(true);
    await wrapper.find('[data-testid="saved-search"]').setValue('');
    await wrapper.find('[data-testid="saved-filter-rows"]').trigger('click');
    expect(wrapper.find('[data-testid="saved-block-item-0"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="saved-row-item-0"]').exists()).toBe(true);
    await wrapper.find('[data-testid="saved-filter-blocks"]').trigger('click');
    expect(wrapper.find('[data-testid="saved-block-item-0"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="saved-row-item-0"]').exists()).toBe(false);
    await wrapper.find('[data-testid="saved-filter-all"]').trigger('click');

    // Inline rename validates and persists both kinds.
    await wrapper.find('[data-testid="rename-saved-block-0"]').trigger('click');
    await wrapper.find('[data-testid="rename-saved-block-input-0"]').setValue('   ');
    await wrapper.find('[data-testid="rename-saved-block-save-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="rename-saved-block-error-0"]').text()).toContain(
      'Block name is required',
    );
    await wrapper.find('[data-testid="rename-saved-block-input-0"]').setValue('Renamed block');
    await wrapper.find('[data-testid="rename-saved-block-save-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-block-item-0"]').text()).toContain('Renamed block');

    await wrapper.find('[data-testid="rename-saved-row-0"]').trigger('click');
    await wrapper.find('[data-testid="rename-saved-row-input-0"]').setValue('Renamed row');
    await wrapper.find('[data-testid="rename-saved-row-save-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-row-item-0"]').text()).toContain('Renamed row');

    // Cancel closes the rename form without changing the name.
    await wrapper.find('[data-testid="rename-saved-row-0"]').trigger('click');
    await wrapper.find('[data-testid="rename-saved-row-cancel-0"]').trigger('click');
    expect(wrapper.find('[data-testid="rename-saved-row-input-0"]').exists()).toBe(false);

    // Duplicate creates copies in each section.
    await wrapper.find('[data-testid="duplicate-saved-block-0"]').trigger('click');
    await wrapper.find('[data-testid="duplicate-saved-row-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="saved-block-item-"]')).toHaveLength(2);
    expect(wrapper.findAll('[data-testid^="saved-row-item-"]')).toHaveLength(2);
    expect(wrapper.find('[data-testid="saved-blocks-list"]').text()).toContain('Renamed block (copy)');
    expect(wrapper.find('[data-testid="saved-rows-list"]').text()).toContain('Renamed row (copy)');

    // Deletion is confirmed and removes the item.
    await wrapper.find('[data-testid="delete-saved-block-0"]').trigger('click');
    await wrapper.find('[data-testid="delete-saved-row-0"]').trigger('click');
    await flushPromises();
    expect(confirmations).toEqual([
      'Delete saved block?',
      'Delete saved row?',
    ]);
    expect(wrapper.findAll('[data-testid^="saved-block-item-"]')).toHaveLength(1);
    expect(wrapper.findAll('[data-testid^="saved-row-item-"]')).toHaveLength(1);

    // Save form reports validation errors.
    await wrapper.find('[data-testid="save-block-name"]').setValue('x'.repeat(121));
    await wrapper.find('[data-testid="saved-blocks-panel"] form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-action-error"]').text()).toContain(
      'Block name must be 120 characters or fewer',
    );
    wrapper.unmount();
  });

  it('shows loading, error and retry states for saved content', async () => {
    const { editor, wrapper } = setup();
    await flushPromises();

    let resolveBlocks!: (value: never[]) => void;
    const pendingBlocks = new Promise<never[]>((resolve) => {
      resolveBlocks = resolve;
    });
    const blocksSpy = vi.spyOn(editor, 'listSavedBlocks').mockReturnValueOnce(pendingBlocks);
    await wrapper.find('[data-testid="saved-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="saved-loading"]').exists()).toBe(true);
    resolveBlocks([]);
    await flushPromises();
    expect(blocksSpy).toHaveBeenCalled();
    expect(wrapper.find('[data-testid="saved-loading"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="saved-blocks-empty"]').exists()).toBe(true);

    vi.spyOn(editor, 'listSavedRows').mockRejectedValueOnce(new Error('Rows unavailable'));
    await wrapper.find('[data-testid="saved-refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-error"]').text()).toContain('Rows unavailable');
    await wrapper.find('[data-testid="saved-retry"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-error"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="saved-blocks-empty"]').exists()).toBe(true);
    wrapper.unmount();
  });
});

describe('template manager', () => {
  it('previews, searches, filters, renames, duplicates, saves and deletes templates', async () => {
    const { editor, wrapper, confirmations } = setup();
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.updateBlock(block.id, { content: '<p>Custom layout content</p>' });
    await editor.saveTemplate('Custom layout');

    await wrapper.find('[data-testid="templates-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(4);
    expect(wrapper.find('[data-testid="template-preview-0"]').attributes('srcdoc')).toContain(
      'Welcome',
    );
    const customIndex = wrapper
      .findAll('.omb-template-card')
      .findIndex((card) => card.text().includes('Custom layout'));
    expect(customIndex).toBeGreaterThanOrEqual(0);
    expect(wrapper.find(`[data-testid="template-preview-${customIndex}"]`).attributes('srcdoc')).toContain(
      'Custom layout content',
    );

    // Search matches names and descriptions; filter narrows starters/custom.
    await wrapper.find('[data-testid="template-search"]').setValue('onboarding');
    await flushPromises();
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(1);
    expect(wrapper.find('.omb-template-card').text()).toContain('Welcome email');
    await wrapper.find('[data-testid="template-search"]').setValue('missing');
    await flushPromises();
    expect(wrapper.find('[data-testid="templates-empty"]').text()).toContain(
      'No templates match your search or filter',
    );
    await wrapper.find('[data-testid="template-search"]').setValue('');
    await wrapper.find('[data-testid="template-filter-starters"]').trigger('click');
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(3);
    await wrapper.find('[data-testid="template-filter-custom"]').trigger('click');
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(1);
    await wrapper.find('[data-testid="template-filter-all"]').trigger('click');

    // Inline rename validates and persists custom templates.
    let index = wrapper
      .findAll('.omb-template-card')
      .findIndex((card) => card.text().includes('Custom layout'));
    await wrapper.find(`[data-testid="rename-template-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="rename-template-input-${index}"]`).setValue('');
    await wrapper.find(`[data-testid="rename-template-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(wrapper.find(`[data-testid="rename-template-error-${index}"]`).text()).toContain(
      'Template name is required',
    );
    await wrapper.find(`[data-testid="rename-template-input-${index}"]`).setValue('Client layout');
    await wrapper.find(`[data-testid="rename-template-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.omb-template-card').some((card) => card.text().includes('Client layout'))).toBe(true);

    // Duplicate a starter into a custom copy and delete a custom template with confirmation.
    await wrapper.find('[data-testid="duplicate-template-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(5);
    expect(wrapper.find('.omb-template-list').text()).toContain('Welcome email (copy)');
    index = wrapper
      .findAll('.omb-template-card')
      .findIndex((card) => card.text().includes('Client layout'));
    await wrapper.find(`[data-testid="delete-template-${index}"]`).trigger('click');
    await flushPromises();
    expect(confirmations).toEqual(['Delete template?']);
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(4);
    expect(wrapper.find('.omb-template-list').text()).not.toContain('Client layout');

    // Save validation is shown inline.
    await wrapper.find('[data-testid="save-template-name"]').setValue('x'.repeat(121));
    await wrapper.find('[data-testid="save-template-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="template-save-error"]').text()).toContain(
      'Template name must be 120 characters or fewer',
    );
    await wrapper.find('[data-testid="save-template-name"]').setValue('Saved layout');
    await wrapper.find('[data-testid="save-template-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="template-save-error"]').exists()).toBe(false);
    expect(wrapper.find('.omb-template-list').text()).toContain('Saved layout');

    // Using a template with changes asks for confirmation and is undoable.
    await wrapper.find('[data-testid="use-template-0"]').trigger('click');
    await flushPromises();
    expect(confirmations).toEqual(['Delete template?', 'Use this template?']);
    expect(editor.getState().design.rows.length).toBeGreaterThan(0);
    expect(wrapper.find('[data-testid="blocks-tab"]').attributes('aria-selected')).toBe('true');
    wrapper.unmount();
  });

  it('shows loading, error and retry states for templates', async () => {
    const { editor, wrapper } = setup();
    await flushPromises();
    let resolveTemplates!: (value: never[]) => void;
    const pending = new Promise<never[]>((resolve) => {
      resolveTemplates = resolve;
    });
    vi.spyOn(editor, 'listTemplates').mockReturnValueOnce(pending);
    await wrapper.find('[data-testid="templates-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="templates-loading"]').exists()).toBe(true);
    resolveTemplates([]);
    await flushPromises();
    expect(wrapper.find('[data-testid="templates-loading"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="templates-empty"]').exists()).toBe(true);

    vi.spyOn(editor, 'listTemplates').mockRejectedValueOnce(new Error('Templates unavailable'));
    await wrapper.find('[data-testid="templates-refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="templates-error"]').text()).toContain(
      'Templates unavailable',
    );
    await wrapper.find('[data-testid="templates-retry"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="templates-error"]').exists()).toBe(false);
    expect(wrapper.findAll('.omb-template-card')).toHaveLength(3);
    wrapper.unmount();
  });
});
