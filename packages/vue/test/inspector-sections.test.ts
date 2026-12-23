import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, InspectorSection, createBrowserEditor } from '../src/index.js';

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

function sectionTitles(wrapper: ReturnType<typeof setup>['wrapper']): string[] {
  return wrapper.findAll('.omb-inspector-summary .omb-inspector-title').map((node) => node.text());
}

function isOpen(wrapper: ReturnType<typeof setup>['wrapper'], testId: string): boolean {
  return (wrapper.find(`[data-testid="${testId}"]`).element as HTMLDetailsElement).open;
}

describe('inspector sections', () => {
  it('groups email settings into collapsible details sections', async () => {
    const { editor, wrapper } = setup();
    expect(InspectorSection).toBeDefined();
    expect(sectionTitles(wrapper)).toEqual([
      'Details',
      'Layout & typography',
      'Brand styles',
      'Merge tags',
    ]);
    const details = wrapper.find('[data-testid="section-design-details"]');
    expect(details.element.tagName).toBe('DETAILS');
    expect(details.find('summary').text()).toContain('Details');
    expect(isOpen(wrapper, 'section-design-details')).toBe(true);
    expect(isOpen(wrapper, 'section-design-theme')).toBe(true);
    expect(wrapper.find('[data-testid="section-spacing"]').exists()).toBe(false);

    const element = details.element as HTMLDetailsElement;
    element.open = false;
    await details.trigger('toggle');
    await nextTick();
    expect(isOpen(wrapper, 'section-design-details')).toBe(false);

    editor.addRow(2);
    const row = editor.getState().design.rows[0]!;
    editor.select({ kind: 'row', id: row.id });
    await nextTick();
    expect(sectionTitles(wrapper)).toEqual([
      'Appearance',
      'Visibility',
      'Layout',
      'Display condition',
    ]);
    expect(wrapper.find('[data-testid="section-row-layout"]').text()).toContain('2 columns');
    expect(wrapper.find('[data-testid="section-design-details"]').exists()).toBe(false);

    editor.select({ kind: 'column', id: row.columns[0]!.id });
    await nextTick();
    expect(sectionTitles(wrapper)).toEqual(['Appearance', 'Visibility', 'Display condition']);
    expect(wrapper.find('[data-testid="section-design-details"]').exists()).toBe(false);

    editor.select({ kind: 'design' });
    await nextTick();
    expect(isOpen(wrapper, 'section-design-details')).toBe(false);
    expect(isOpen(wrapper, 'section-design-theme')).toBe(true);
    wrapper.unmount();
  });

  it('groups block inspectors and remembers collapsed sections across selections', async () => {
    const { editor, wrapper } = setup();
    const row = editor.addRow(1);
    const column = row.columns[0]!;
    const text = editor.addBlock('text', { rowId: row.id, columnId: column.id });
    editor.updateBlock(text.id, { content: '<p>Hello</p>' });
    await nextTick();
    expect(sectionTitles(wrapper)).toEqual([
      'Content',
      'Link & tracking',
      'Typography',
      'Appearance',
      'Spacing',
      'Visibility',
      'Display condition',
    ]);
    expect(isOpen(wrapper, 'section-content')).toBe(true);
    expect(isOpen(wrapper, 'section-block-appearance')).toBe(true);

    const visibility = wrapper.find('[data-testid="section-visibility"]');
    const visibilityEl = visibility.element as HTMLDetailsElement;
    visibilityEl.open = false;
    await visibility.trigger('toggle');
    await nextTick();
    expect(isOpen(wrapper, 'section-visibility')).toBe(false);

    const image = editor.addBlock('image', { rowId: row.id, columnId: column.id });
    editor.select({ kind: 'block', id: image.id });
    await nextTick();
    expect(sectionTitles(wrapper)).toEqual([
      'Content',
      'Link & tracking',
      'Crop & focal point',
      'Size & alignment',
      'Appearance',
      'Spacing',
      'Visibility',
      'Display condition',
    ]);
    expect(isOpen(wrapper, 'section-visibility')).toBe(false);

    const button = editor.addBlock('button', { rowId: row.id, columnId: column.id });
    editor.select({ kind: 'block', id: button.id });
    await nextTick();
    expect(sectionTitles(wrapper)).toEqual([
      'Content',
      'Link & tracking',
      'Style',
      'Appearance',
      'Spacing',
      'Visibility',
      'Display condition',
    ]);
    wrapper.unmount();
  });

  it('renders each block type with a titled section holding its primary fields', async () => {
    const { editor, wrapper } = setup();
    const row = editor.addRow(1);
    const column = row.columns[0]!;
    const expectations: Array<[string, string, string]> = [
      ['divider', 'section-block-style', 'prop-divider-align'],
      ['menu', 'section-menu-items', 'prop-menu-label-0'],
      ['table', 'section-content', 'prop-table-header-0'],
      ['countdown', 'section-content', 'prop-countdown-target'],
      ['cards', 'section-content', 'prop-card-title-0'],
      ['social', 'section-social-links', 'prop-social-link-url-0'],
      ['video', 'section-video-playback', 'prop-video-provider'],
      ['spacer', 'section-block-size', 'prop-spacer-height'],
      ['html', 'section-content', 'prop-html-content'],
    ];
    for (const [type, section, field] of expectations) {
      const block = editor.addBlock(type as never, { rowId: row.id, columnId: column.id });
      editor.select({ kind: 'block', id: block.id });
      await nextTick();
      expect(wrapper.find(`[data-testid="${section}"]`).exists(), type).toBe(true);
      expect(wrapper.find(`[data-testid="${field}"]`).exists(), type).toBe(true);
      expect(wrapper.find(`[data-testid="${section}"]`).find('summary').exists(), type).toBe(true);
    }
    wrapper.unmount();
  });
});
