import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  EmailEditor,
  LocalStorageDesignStore,
  LocalStorageVersionHistoryStore,
  MemoryStorage,
  createBrowserEditor,
} from '../src/index.js';

function setup() {
  let n = 0;
  const storage = new MemoryStorage();
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 5000,
    designStore: new LocalStorageDesignStore(storage),
    versionStore: new LocalStorageVersionHistoryStore(storage),
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('version history UI', () => {
  it('saves, previews, renames, searches, restores with auto-snapshot and deletes versions', async () => {
    const { wrapper, editor } = setup();
    const created: string[] = [];
    const restored: string[] = [];
    editor.on('versionCreate', (event) => created.push(event.version.name));
    editor.on('versionRestore', (event) => restored.push(event.version.name));

    await wrapper.find('[data-testid="history-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="history-empty"]').exists()).toBe(true);

    editor.setDesignName('Launch draft');
    await wrapper.find('[data-testid="version-name"]').setValue('First snapshot');
    await wrapper.find('[data-testid="save-version-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-item-0"]').text()).toContain('First snapshot');
    expect(await editor.listVersions()).toHaveLength(1);
    expect(created).toEqual(['First snapshot']);

    editor.setDesignName('Changed after snapshot');
    await wrapper.find('[data-testid="restore-version-0"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.name).toBe('Launch draft');
    expect(restored).toEqual(['First snapshot']);
    expect(wrapper.find('[data-testid="toast"]').text()).toContain('Version restored');

    // Restoring auto-snapshots the design that was open before the restore.
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="history-item-"]')).toHaveLength(2);
    expect(wrapper.find('[data-testid="history-item-1"]').text()).toContain('Auto-snapshot');
    expect(wrapper.find('[data-testid="history-item-1"] [data-testid="version-auto-badge"]').exists()).toBe(true);
    expect(created.some((name) => name.includes('Auto-snapshot'))).toBe(true);

    // Undo brings back the pre-restore design.
    editor.undo();
    expect(editor.getState().design.name).toBe('Changed after snapshot');

    // Preview shows the saved version in a sandboxed frame.
    await wrapper.find('[data-testid="preview-version-1"]').trigger('click');
    await flushPromises();
    const frame = wrapper.find('[data-testid="version-preview-frame"]');
    expect(frame.exists()).toBe(true);
    expect(frame.attributes('srcdoc')).toContain('Changed after snapshot');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);

    // Rename shows validation and persists valid names.
    const itemIndex = (text: string) =>
      wrapper.findAll('[data-testid^="history-item-"]').findIndex((item) => item.text().includes(text));
    let index = itemIndex('First snapshot');
    expect(index).toBeGreaterThanOrEqual(0);
    await wrapper.find(`[data-testid="rename-version-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="rename-version-input-${index}"]`).setValue('   ');
    await wrapper.find(`[data-testid="rename-version-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-error"]').exists()).toBe(false);
    index = itemIndex('Untitled version');
    expect(index).toBeGreaterThanOrEqual(0);
    await wrapper.find(`[data-testid="rename-version-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="rename-version-input-${index}"]`).setValue('Launch candidate');
    await wrapper.find(`[data-testid="rename-version-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(itemIndex('Launch candidate')).toBeGreaterThanOrEqual(0);
    expect((await editor.listVersions()).find((version) => !version.auto)?.name).toBe(
      'Launch candidate',
    );

    // Search filters versions by name or design name.
    index = itemIndex('Launch candidate');
    await wrapper.find(`[data-testid="rename-version-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="rename-version-cancel-${index}"]`).trigger('click');
    await wrapper.find('[data-testid="version-search"]').setValue('Changed');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="history-item-"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="history-item-0"]').text()).toContain('Auto-snapshot');
    await wrapper.find('[data-testid="version-search"]').setValue('missing');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-empty"]').text()).toContain('No versions match');
    await wrapper.find('[data-testid="version-search"]').setValue('');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="history-item-"]')).toHaveLength(2);

    await wrapper.find('[data-testid="delete-version-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="history-item-"]')).toHaveLength(1);
    await wrapper.find('[data-testid="delete-version-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-empty"]').exists()).toBe(true);
    expect(await editor.listVersions()).toEqual([]);
    wrapper.unmount();
  });

  it('shows history errors when renaming or loading fails', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="history-tab"]').trigger('click');
    await flushPromises();
    editor.setDesignName('Named');
    await wrapper.find('[data-testid="save-version-btn"]').trigger('click');
    await flushPromises();
    const renameSpy = vi.spyOn(editor, 'renameVersion');
    renameSpy.mockRejectedValueOnce(new Error('Storage full'));
    await wrapper.find('[data-testid="rename-version-0"]').trigger('click');
    await wrapper.find('[data-testid="rename-version-input-0"]').setValue('New name');
    await wrapper.find('[data-testid="rename-version-save-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-error"]').text()).toContain('Storage full');
    wrapper.unmount();
  });
});
