import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup() {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    auditValidators: [
      () => [{ code: 'brand-rule', severity: 'info' as const, message: 'Brand check passed' }],
    ],
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('audit panel', () => {
  it('shows built-in and custom audit issues with severity labels', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    editor.updateBlock('block-1', { src: '', alt: '' });
    await wrapper.find('[data-testid="audit-tab"]').trigger('click');
    const panel = wrapper.find('[data-testid="audit-panel"]');
    expect(panel.exists()).toBe(true);
    expect(panel.text()).toContain('Brand check passed');
    expect(panel.text()).toContain('Image block has no source');
    expect(panel.text()).toContain('Image is missing alt text');
    wrapper.unmount();
  });

  it('summarizes severities and filters issues with accessible controls', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    editor.updateBlock('block-1', { src: '', alt: '' });
    await wrapper.find('[data-testid="audit-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="audit-count-all"]').text()).toBe('3');
    expect(wrapper.find('[data-testid="audit-count-error"]').text()).toBe('1');
    expect(wrapper.find('[data-testid="audit-count-warning"]').text()).toBe('1');
    expect(wrapper.find('[data-testid="audit-count-info"]').text()).toBe('1');

    const errorFilter = wrapper.find('[data-testid="audit-filter-error"]');
    await errorFilter.trigger('click');
    expect(errorFilter.attributes('aria-pressed')).toBe('true');
    expect(wrapper.findAll('[data-testid^="audit-issue-"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="audit-issue-0"]').text()).toContain('Image block has no source');
    expect(wrapper.find('[data-testid="audit-issue-0"]').attributes('aria-label')).toContain(
      'Error: Image block has no source',
    );

    await wrapper.find('[data-testid="audit-filter-info"]').trigger('click');
    expect(wrapper.find('[data-testid="audit-issue-0"]').text()).toContain('Brand check passed');

    await wrapper.find('[data-testid="audit-filter-warning"]').trigger('click');
    expect(wrapper.find('[data-testid="audit-issue-0"]').text()).toContain('missing alt text');

    editor.updateBlock('block-1', { alt: 'Product' });
    await wrapper.find('[data-testid="audit-filter-warning"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="audit-filter-empty"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('selects the offending block when an issue is clicked', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    editor.updateBlock('block-1', { text: '' });
    await wrapper.find('[data-testid="audit-tab"]').trigger('click');
    await wrapper.find('[data-testid="audit-issue-0"]').trigger('click');
    expect(editor.getState().selected).toEqual({ kind: 'block', id: 'block-1' });
    wrapper.unmount();
  });
});
