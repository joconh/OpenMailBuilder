import { describe, expect, it } from 'vitest';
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
  it('saves, restores and deletes versions from the History tab', async () => {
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

    await wrapper.find('[data-testid="delete-version-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="history-empty"]').exists()).toBe(true);
    expect(await editor.listVersions()).toEqual([]);
    wrapper.unmount();
  });
});
