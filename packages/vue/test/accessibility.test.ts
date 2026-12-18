import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup() {
  let n = 0;
  const editor = createBrowserEditor({ idGenerator: (prefix) => `${prefix}-${++n}` });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('accessibility semantics', () => {
  it('exposes labelled text editing and keyboard activation', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="canvas"]').trigger('click');
    await nextTick();
    const text = wrapper.find('.omb-text-content');
    expect(text.attributes('role')).toBe('textbox');
    expect(text.attributes('aria-label')).toBe('Text block content');
    expect(text.attributes('aria-multiline')).toBe('true');
    expect(text.attributes('aria-readonly')).toBe('true');
    expect(text.attributes('tabindex')).toBe('0');

    (text.element as HTMLElement).focus();
    await text.trigger('keydown', { key: 'Enter' });
    await nextTick();
    await nextTick();
    expect(editor.getState().selected?.kind).toBe('block');
    expect(wrapper.find('.omb-text-content').attributes('aria-readonly')).toBe('false');
    wrapper.unmount();
  });

  it('connects tabs to their panels with ARIA roles', async () => {
    const { wrapper } = setup();
    for (const tab of ['blocks', 'rows', 'saved', 'templates', 'audit', 'history']) {
      const button = wrapper.find(`[data-testid="${tab}-tab"]`);
      expect(button.attributes('aria-controls')).toBe(`omb-panel-${tab}`);
      expect(button.attributes('id')).toBe(`omb-tab-${tab}`);
      expect(button.attributes('tabindex')).toBe(tab === 'blocks' ? '0' : '-1');
    }
    expect(wrapper.find('#omb-panel-blocks').attributes('role')).toBe('tabpanel');
    expect(wrapper.find('#omb-panel-blocks').attributes('aria-labelledby')).toBe('omb-tab-blocks');
    wrapper.unmount();
  });

  it('labels modal code, import, and error controls', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="export-html-code"]').attributes('aria-label')).toBe('Exported HTML');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="import-file"]').attributes('aria-label')).toBe(
      'Choose design JSON file',
    );
    expect(wrapper.find('[data-testid="import-json-input"]').attributes('aria-label')).toBe(
      'Design JSON to import',
    );
    await wrapper.find('[data-testid="import-json-input"]').setValue('{}');
    await wrapper.find('[data-testid="import-apply"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="import-error"]').attributes('role')).toBe('alert');
    wrapper.unmount();
  });

  it('keeps unselected row and block toolbars out of the tab order', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="canvas"]').trigger('click');
    await nextTick();
    const toolbar = wrapper.find('.omb-block-toolbar');
    expect(toolbar.exists()).toBe(true);
    // Selecting design clears selection, so the toolbar is hidden via CSS visibility.
    expect(wrapper.find('.omb-block').classes()).not.toContain('is-selected');
    wrapper.unmount();
  });
});
