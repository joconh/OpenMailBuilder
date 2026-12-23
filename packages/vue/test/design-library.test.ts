import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  LocalStorageDesignLibrary,
  LocalStorageDesignStore,
  MemoryStorage,
  createBrowserEditor,
  type ConfirmActionHandler,
} from '../src/index.js';
import type { DesignLibraryPort } from '@openmailbuilder/core';

function setup(
  options: {
    autosave?: boolean;
    library?: DesignLibraryPort;
    confirmAction?: ConfirmActionHandler;
  } = {},
) {
  let n = 0;
  const storage = new MemoryStorage();
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 5000,
    designStore: new LocalStorageDesignStore(storage),
    designLibrary: options.library ?? new LocalStorageDesignLibrary(storage, 'test:ui-designs'),
  });
  const wrapper = mount(EmailEditor, {
    props: {
      editor,
      autosave: options.autosave ?? false,
      autosaveDelay: 50,
      confirmAction: options.confirmAction ?? (() => true),
    },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('design drafts UI', () => {
  it('creates, saves, searches, opens, renames, duplicates and deletes drafts', async () => {
    const confirmations: string[] = [];
    const { wrapper, editor } = setup({
      confirmAction: (request) => {
        confirmations.push(request.title);
        return true;
      },
    });
    await wrapper.find('[data-testid="designs-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="designs-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="designs-empty"]').text()).toContain('No drafts yet');

    // Create a blank draft from the name field.
    await wrapper.find('[data-testid="draft-name-input"]').setValue('Spring launch');
    await wrapper.find('[data-testid="create-draft-btn"]').trigger('click');
    await flushPromises();
    expect(confirmations).toEqual([]);
    expect(editor.getState().design.name).toBe('Spring launch');
    expect(editor.getActiveDesignId()).not.toBeNull();
    expect(wrapper.find('[data-testid="draft-item-0"]').text()).toContain('Spring launch');
    expect(wrapper.find('[data-testid="draft-current-badge"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Manual save');
    expect(wrapper.find('[data-testid="open-draft-0"]').attributes('disabled')).toBeDefined();

    // Saving edits marks the active draft dirty, then manual save creates a new copy.
    editor.addRow(1);
    await flushPromises();
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Unsaved changes');
    await wrapper.find('[data-testid="draft-name-input"]').setValue('Summer sale');
    await wrapper.find('[data-testid="save-as-draft-btn"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.name).toBe('Summer sale');
    expect(wrapper.findAll('[data-testid^="draft-item-"]')).toHaveLength(2);
    expect(wrapper.find('[data-testid="draft-item-0"]').text()).toContain('Summer sale');
    expect(wrapper.find('[data-testid="draft-item-0"]').text()).toContain('1 row');
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Manual save');

    // Search filters the draft list.
    await wrapper.find('[data-testid="draft-search"]').setValue('Spring');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="draft-item-"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="draft-item-0"]').text()).toContain('Spring launch');
    await wrapper.find('[data-testid="draft-search"]').setValue('missing');
    await flushPromises();
    expect(wrapper.find('[data-testid="designs-empty"]').text()).toContain('No drafts match');
    await wrapper.find('[data-testid="draft-search"]').setValue('');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="draft-item-"]')).toHaveLength(2);

    // Opening another draft switches the canvas without a destructive confirm.
    await wrapper.find('[data-testid="open-draft-1"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.name).toBe('Spring launch');
    expect(wrapper.find('[data-testid="draft-item-1"]').text()).toContain('Current');
    expect(confirmations).toEqual([]);

    // Inline rename validates empty names and persists valid ones.
    const indexOf = (text: string) =>
      wrapper
        .findAll('[data-testid^="draft-item-"]')
        .findIndex((item) => item.text().includes(text));
    let index = indexOf('Spring launch');
    await wrapper.find(`[data-testid="rename-draft-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="draft-rename-input-${index}"]`).setValue('   ');
    await wrapper.find(`[data-testid="draft-rename-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(
      wrapper.find(`[data-testid="draft-rename-error-${index}"]`).text(),
    ).toContain('Design name is required');
    await wrapper.find(`[data-testid="draft-rename-input-${index}"]`).setValue('Autumn launch');
    await wrapper.find(`[data-testid="draft-rename-save-${index}"]`).trigger('click');
    await flushPromises();
    expect(editor.getState().design.name).toBe('Autumn launch');
    expect(indexOf('Autumn launch')).toBeGreaterThanOrEqual(0);

    // Cancel rename resets the inline form.
    index = indexOf('Autumn launch');
    await wrapper.find(`[data-testid="rename-draft-${index}"]`).trigger('click');
    await wrapper.find(`[data-testid="draft-rename-cancel-${index}"]`).trigger('click');
    expect(wrapper.find('[data-testid="draft-rename-input-0"]').exists()).toBe(false);

    // Duplicating creates a copy; deleting asks for confirmation and unlinks the active draft.
    index = indexOf('Summer sale');
    await wrapper.find(`[data-testid="duplicate-draft-${index}"]`).trigger('click');
    await flushPromises();
    expect(wrapper.findAll('[data-testid^="draft-item-"]')).toHaveLength(3);
    expect(wrapper.find('[data-testid="draft-item-0"]').text()).toContain('Summer sale (copy)');
    index = indexOf('Autumn launch');
    await wrapper.find(`[data-testid="delete-draft-${index}"]`).trigger('click');
    await flushPromises();
    expect(confirmations).toContain('Delete draft?');
    expect(wrapper.findAll('[data-testid^="draft-item-"]')).toHaveLength(2);
    expect(editor.getActiveDesignId()).toBeNull();
    expect(wrapper.find('[data-testid="toast"]').text()).toContain('Canvas unlinked');
    expect(editor.getState().design.name).toBe('Autumn launch');

    // A detached canvas with work asks before opening a draft.
    editor.addRow(1);
    await flushPromises();
    index = indexOf('Summer sale (copy)');
    await wrapper.find(`[data-testid="open-draft-${index}"]`).trigger('click');
    await flushPromises();
    expect(confirmations).toContain('Open “Summer sale (copy)”?');
    expect(editor.getActiveDesignId()).not.toBeNull();
    wrapper.unmount();
  });

  it('tracks per-draft autosave status and flushes dirty drafts before switching', async () => {
    const { wrapper, editor } = setup({ autosave: true });
    await wrapper.find('[data-testid="designs-tab"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="draft-name-input"]').setValue('Autosaved');
    await wrapper.find('[data-testid="create-draft-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Saved');

    editor.addRow(1);
    await nextTick();
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Unsaved changes');
    await new Promise((resolve) => setTimeout(resolve, 80));
    await flushPromises();
    expect(wrapper.find('[data-testid="draft-status-0"]').text()).toContain('Saved');
    expect((await editor.listDesigns())[0]).toMatchObject({ name: 'Autosaved', rowCount: 1 });

    // Creating another draft flushes edits and switches to a blank canvas.
    editor.addRow(1);
    await flushPromises();
    await wrapper.find('[data-testid="draft-name-input"]').setValue('Second');
    await wrapper.find('[data-testid="create-draft-btn"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(editor.getState().design.name).toBe('Second');
    expect((await editor.listDesigns()).find((item) => item.name === 'Autosaved')?.rowCount).toBe(2);

    // Failed autosave blocks switching and surfaces an error.
    // Persistent, so an autosave that runs before the click cannot use up the failure.
    const saveSpy = vi.spyOn(editor, 'saveDesign').mockRejectedValue(new Error('Disk full'));
    editor.addRow(1);
    await flushPromises();
    await wrapper.find('[data-testid="open-draft-1"]').trigger('click');
    await flushPromises();
    expect(saveSpy).toHaveBeenCalled();
    expect(wrapper.find('[data-testid="drafts-error"]').text()).toContain('Disk full');
    expect(editor.getState().design.name).toBe('Second');
    wrapper.unmount();
  });

  it('shows loading, error, retry and no-library states', async () => {
    let rejectList = false;
    let releaseList: () => void = () => {};
    const pending = new Promise<void>((resolve) => {
      releaseList = resolve;
    });
    let listCalls = 0;
    const baseLibrary = new LocalStorageDesignLibrary(new MemoryStorage(), 'test:errors');
    const library: DesignLibraryPort = {
      list: async (query) => {
        if (rejectList) throw new Error('Library unavailable');
        if (listCalls++ === 0) await pending;
        return baseLibrary.list(query);
      },
      create: (name, design) => baseLibrary.create(name, design),
      rename: (id, name) => baseLibrary.rename(id, name),
      duplicate: (id, name) => baseLibrary.duplicate(id, name),
      remove: (id) => baseLibrary.remove(id),
      load: (id) => baseLibrary.load(id),
      save: (id, design) => baseLibrary.save(id, design),
    };
    const { wrapper } = setup({ library });
    await wrapper.find('[data-testid="designs-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="designs-loading"]').exists()).toBe(true);
    releaseList();
    await flushPromises();
    expect(wrapper.find('[data-testid="designs-loading"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="designs-empty"]').exists()).toBe(true);

    rejectList = true;
    await wrapper.find('[data-testid="designs-refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="designs-error"]').text()).toContain('Library unavailable');
    rejectList = false;
    await wrapper.find('[data-testid="designs-retry"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="designs-empty"]').exists()).toBe(true);
    wrapper.unmount();

    const storage = new MemoryStorage();
    const editor = createBrowserEditor({
      idGenerator: () => 'x',
      designStore: new LocalStorageDesignStore(storage),
    });
    const noLibrary = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction: () => true },
      attachTo: document.body,
    });
    await noLibrary.find('[data-testid="designs-tab"]').trigger('click');
    await flushPromises();
    expect(noLibrary.find('[data-testid="designs-panel"]').exists()).toBe(true);
    noLibrary.unmount();
  });

  it('reports create and rename failures from the host library', async () => {
    const storage = new MemoryStorage();
    const base = new LocalStorageDesignLibrary(storage, 'test:failing');
    const library: DesignLibraryPort = {
      list: (query) => base.list(query),
      create: async () => {
        throw new Error('Quota exceeded');
      },
      rename: async () => {
        throw new Error('Rename failed');
      },
      duplicate: async () => {
        throw new Error('Duplicate failed');
      },
      remove: async () => {
        throw new Error('Delete failed');
      },
      load: (id) => base.load(id),
      save: (id, design) => base.save(id, design),
    };
    const { wrapper, editor } = setup({ library });
    await wrapper.find('[data-testid="designs-tab"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="create-draft-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="drafts-error"]').text()).toContain('Quota exceeded');
    await wrapper.find('[data-testid="save-as-draft-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="drafts-error"]').text()).toContain('Quota exceeded');

    // Seed a draft directly through the adapter so rename/duplicate/delete errors are reachable.
    await base.create('Seeded', editor.createDefaultDesign());
    await wrapper.find('[data-testid="designs-refresh"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="rename-draft-0"]').trigger('click');
    await wrapper.find('[data-testid="draft-rename-input-0"]').setValue('New');
    await wrapper.find('[data-testid="draft-rename-save-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="draft-rename-error-0"]').text()).toContain('Rename failed');
    await wrapper.find('[data-testid="duplicate-draft-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="drafts-error"]').text()).toContain('Duplicate failed');
    await wrapper.find('[data-testid="delete-draft-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="drafts-error"]').text()).toContain('Delete failed');
    wrapper.unmount();
  });
});
