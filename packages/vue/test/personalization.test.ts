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
    props: { editor, autosave: false },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('personalization UI', () => {
  it('adds, updates and removes block display conditions', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    expect(wrapper.find('[data-testid="condition-editor"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="condition-add"]').exists()).toBe(true);

    await wrapper.find('[data-testid="condition-add"]').trigger('click');
    await nextTick();
    const block = () => editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block().condition).toEqual({ field: 'first_name', operator: 'exists' });
    expect(wrapper.find('[data-testid="block-condition-badge"]').exists()).toBe(true);

    await wrapper.find('[data-testid="prop-condition-field"]').setValue('tier');
    await wrapper.find('[data-testid="prop-condition-operator"]').setValue('equals');
    await nextTick();
    expect(wrapper.find('[data-testid="prop-condition-value"]').exists()).toBe(true);
    await wrapper.find('[data-testid="prop-condition-value"]').setValue('vip');
    await nextTick();
    expect(block().condition).toEqual({ field: 'tier', operator: 'equals', value: 'vip' });

    await wrapper.find('[data-testid="condition-remove"]').trigger('click');
    await nextTick();
    expect(block().condition).toBeUndefined();
    expect(wrapper.find('[data-testid="block-condition-badge"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('previews row display conditions from sample data', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>VIP offer</p>');
    const row = editor.addRow(1);
    const block = editor.addBlock('text', {
      rowId: row.id,
      columnId: row.columns[0]!.id,
    });
    editor.updateBlock(block.id, { content: '<p>Standard news</p>' });
    await nextTick();

    await wrapper.find('[data-testid="row-0"]').trigger('click');
    await wrapper.find('[data-testid="condition-add"]').trigger('click');
    await wrapper.find('[data-testid="prop-condition-field"]').setValue('tier');
    await wrapper.find('[data-testid="prop-condition-operator"]').setValue('equals');
    await nextTick();
    await wrapper.find('[data-testid="prop-condition-value"]').setValue('vip');
    await nextTick();

    expect(editor.getState().design.rows[0]!.condition).toEqual({
      field: 'tier',
      operator: 'equals',
      value: 'vip',
    });
    expect(wrapper.find('[data-testid="row-condition-badge"]').exists()).toBe(true);

    await wrapper.find('[data-testid="preview-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="preview-data-tier"]').exists()).toBe(true);
    await wrapper.find('[data-testid="preview-data-tier"]').setValue('vip');
    await nextTick();
    let html = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc');
    expect(html).toContain('VIP offer');
    expect(html).toContain('Standard news');

    await wrapper.find('[data-testid="preview-data-tier"]').setValue('standard');
    await nextTick();
    html = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc');
    expect(html).not.toContain('VIP offer');
    expect(html).toContain('Standard news');
    wrapper.unmount();
  });

  it('previews merge-tag modifiers, conditionals and array loops', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue(
      '<p>{{first_name | uppercase}}</p><ul>{{#each products}}<li>{{name}}</li>{{/each}}</ul>{{#if vip}}<p>VIP</p>{{/if}}',
    );
    await wrapper.find('[data-testid="preview-btn"]').trigger('click');
    await wrapper.find('[data-testid="preview-data-first_name"]').setValue('alex');
    await wrapper
      .find('[data-testid="preview-data-products"]')
      .setValue('[{"name":"Tea"},{"name":"Coffee"}]');
    await wrapper.find('[data-testid="preview-data-vip"]').setValue('true');
    await nextTick();
    let html = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc');
    expect(html).toContain('ALEX');
    expect(html).toContain('<li>Tea</li>');
    expect(html).toContain('<li>Coffee</li>');
    expect(html).toContain('<p>VIP</p>');

    await wrapper.find('[data-testid="preview-data-vip"]').setValue('false');
    await nextTick();
    html = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc');
    expect(html).not.toContain('<p>VIP</p>');
    wrapper.unmount();
  });
});
