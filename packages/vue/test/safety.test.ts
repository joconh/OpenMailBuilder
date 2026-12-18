import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  LocalStorageTemplateStore,
  MemoryStorage,
  createBrowserEditor,
} from '../src/index.js';

function makeEditor() {
  let n = 0;
  return createBrowserEditor({ idGenerator: (prefix) => `${prefix}-${++n}` });
}

describe('safety and recovery UI', () => {
  it('shows the autosave error banner with retry and emits status changes', async () => {
    const editor = makeEditor();
    const saveSpy = vi.spyOn(editor, 'saveDesign');
    saveSpy.mockRejectedValueOnce(new Error('Storage full'));
    const statuses: Array<{ state: string; error: string | null }> = [];
    const wrapper = mount(EmailEditor, {
      props: {
        editor,
        autosaveDelay: 10,
        onAutosaveChange: (status: { state: string; error: string | null }) => statuses.push(status),
      },
      attachTo: document.body,
    });

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 35));
    await flushPromises();
    expect(wrapper.find('[data-testid="autosave-error"]').text()).toContain('Storage full');
    expect(statuses).toContainEqual({ state: 'error', error: 'Storage full' });

    saveSpy.mockResolvedValueOnce();
    await wrapper.find('[data-testid="autosave-retry"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="autosave-error"]').exists()).toBe(false);
    expect(statuses.at(-1)).toEqual({ state: 'saved', error: null });
    wrapper.unmount();
  });

  it('guards beforeunload when autosave is off and changes are unsaved', async () => {
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    const beforeUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);

    await wrapper.find('[data-testid="save-btn"]').trigger('click');
    await flushPromises();
    const cleanBeforeUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanBeforeUnload);
    expect(cleanBeforeUnload.defaultPrevented).toBe(false);
    wrapper.unmount();
  });

  it('warns before discarding pasted import JSON and respects closeOnBackdrop', async () => {
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    await wrapper.find('[data-testid="import-json-input"]').setValue('{"schemaVersion":1}');
    await wrapper.find('.omb-modal-backdrop').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="confirm-dialog"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(true);
    await wrapper.find('[data-testid="confirm-cancel"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(true);
    expect((wrapper.find('[data-testid="import-json-input"]').element as HTMLTextAreaElement).value).toBe(
      '{"schemaVersion":1}',
    );

    await wrapper.find('.omb-modal-backdrop').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="confirm-accept"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
    wrapper.unmount();

    const noBackdrop = mount(EmailEditor, {
      props: { editor, autosave: false, closeOnBackdrop: false },
      attachTo: document.body,
    });
    await noBackdrop.find('[data-testid="import-json-btn"]').trigger('click');
    await noBackdrop.find('.omb-modal-backdrop').trigger('click');
    await flushPromises();
    expect(noBackdrop.find('[data-testid="confirm-dialog"]').exists()).toBe(false);
    expect(noBackdrop.find('[data-testid="modal"]').exists()).toBe(true);
    noBackdrop.unmount();
  });

  it('closes the inline link popover on Escape and outside pointer events', async () => {
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-block-type="text"] .omb-text-content').trigger('click');
    await nextTick();
    await nextTick();
    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(false);

    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await nextTick();
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('shows an Undo toast after deleting a block and restores it', async () => {
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    await wrapper.find(`[data-testid="delete-block-${block.id}"]`).trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    expect(wrapper.find('[data-testid="toast"]').text()).toContain('Block deleted');
    expect(wrapper.find('[data-testid="toast-action"]').text()).toContain('Undo');
    await wrapper.find('[data-testid="toast-action"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(1);
    wrapper.unmount();
  });

  it('confirms deletion of saved templates', async () => {
    const editor = createBrowserEditor({
      templateStore: new LocalStorageTemplateStore(new MemoryStorage()),
    });
    await editor.saveTemplate('Custom template');
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="templates-tab"]').trigger('click');
    await flushPromises();
    const customCard = wrapper.find('.omb-template-card:has(.omb-icon-btn.omb-danger)');
    expect(customCard.exists()).toBe(true);
    const deleteButton = customCard.find('.omb-icon-btn.omb-danger');
    await deleteButton.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="confirm-dialog"]').exists()).toBe(true);
    await wrapper.find('[data-testid="confirm-cancel"]').trigger('click');
    await flushPromises();
    expect((await editor.listTemplates()).some((t) => t.name === 'Custom template')).toBe(true);

    await deleteButton.trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="confirm-accept"]').trigger('click');
    await flushPromises();
    expect((await editor.listTemplates()).some((t) => t.name === 'Custom template')).toBe(false);
    wrapper.unmount();
  });
});
