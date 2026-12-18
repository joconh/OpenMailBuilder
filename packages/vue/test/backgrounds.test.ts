import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup() {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('component backgrounds and transparent canvas', () => {
  it('edits a background for every built-in block', async () => {
    const { editor, wrapper } = setup();
    const blocks: Array<[string, string]> = [
      ['text', 'prop-text-bg'],
      ['image', 'prop-image-bg'],
      ['button', 'prop-button-bg'],
      ['divider', 'prop-divider-bg'],
      ['spacer', 'prop-spacer-bg'],
      ['html', 'prop-html-bg'],
      ['menu', 'prop-menu-bg'],
      ['table', 'prop-table-bg'],
      ['social', 'prop-social-bg'],
      ['video', 'prop-video-bg'],
    ];
    for (const [type, testId] of blocks) {
      await wrapper.find('[data-testid="new-btn"]').trigger('click');
      await wrapper.find(`[data-testid="palette-${type}"]`).trigger('click');
      const field = wrapper.find(`[data-testid="${testId}"]`);
      expect(field.exists(), type).toBe(true);
      await field.setValue('#334455');
      await nextTick();
      const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
      expect(block.backgroundColor, type).toBe('#334455');
      expect(wrapper.find(`[data-block-type="${type}"]`).html(), type).toContain('#334455');
      expect(editor.exportHtml(), type).toContain('background-color:#334455');
    }
    wrapper.unmount();
  });

  it('uses the email background for the canvas and exported container', async () => {
    const { editor, wrapper } = setup();
    editor.updateBody({ backgroundColor: '#dbeafe' });
    await nextTick();
    const emailCanvas = wrapper.find('[data-testid="email-canvas"]');
    expect(emailCanvas.attributes('style')).toContain('#dbeafe');
    expect(emailCanvas.attributes('style')).not.toContain('#ffffff');

    await wrapper.find('[data-testid="add-row-1"]').trigger('click');
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const row = wrapper.find('.omb-row');
    expect(row.attributes('style')).toContain('transparent');
    const block = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(block.attributes('style') ?? '').not.toContain('background-color');

    const html = editor.exportHtml();
    expect(html).toContain('style="width:100%;max-width:640px;background-color:#dbeafe;"');
    expect(html).not.toContain('background-color:#ffffff');
    expect(html).not.toContain('background-color:transparent');
    wrapper.unmount();
  });
});
