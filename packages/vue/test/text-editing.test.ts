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

function pointAt(element: HTMLElement, offset: number) {
  const walker = document.createTreeWalker(element, 4);
  let remaining = offset;
  let node = walker.nextNode() as Text | null;
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
    node = walker.nextNode() as Text | null;
  }
  throw new Error(`Offset ${offset} out of range`);
}

function selectText(element: HTMLElement, start: number, end: number) {
  const from = pointAt(element, start);
  const to = pointAt(element, end);
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
}

async function setColorPicker(wrapper: ReturnType<typeof mount>, baseId: string, value: string) {
  const pickerId = `${baseId}-picker`;
  if (!wrapper.find(`[data-testid="${pickerId}"]`).exists()) {
    await wrapper.find(`[data-testid="${baseId}-swatch"]`).trigger('click');
  }
  await wrapper.find(`[data-testid="${pickerId}"]`).setValue(value);
}

function firstTextContent(editor: ReturnType<typeof createBrowserEditor>) {
  const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
  return block.type === 'text' ? block.content : '';
}

describe('inline text editing and Unlayer-style formatting', () => {
  it('focuses and selects placeholder text when inserting a text block', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('contenteditable')).toBe('true');
    expect(content.classes()).toContain('omb-editing');
    expect(document.activeElement).toBe(content.element);
    expect(window.getSelection()?.toString()).toBe('Write something…');
    expect(wrapper.find('[data-testid="inline-text-toolbar"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-block-type"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-font-size"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-bold"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-italic"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-underline"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-strikethrough"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-superscript"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-subscript"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-color-swatch"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-highlight-swatch"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-align-center"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-list-ul"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-format-link"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="inline-clear-format"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('enters edit mode on a single click and focuses the text', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await nextTick();
    editor.select({ kind: 'design' });
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('contenteditable')).toBe('false');
    expect(wrapper.find('[data-testid="inline-text-toolbar"]').exists()).toBe(false);

    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    expect(content.attributes('contenteditable')).toBe('true');
    expect(document.activeElement).toBe(content.element);
    expect(wrapper.find('[data-testid="inline-text-toolbar"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('formats only the selected text and keeps sidebar active state in sync', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello world</p>');
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();

    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain(
      '<p>Hello <strong>world</strong></p>',
    );
    await nextTick();
    expect(wrapper.find('[data-testid="inline-format-bold"]').classes()).toContain('active');

    await wrapper.find('[data-testid="inline-format-italic"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<em>');
    expect(firstTextContent(editor)).toContain('<strong>');
    wrapper.unmount();
  });

  it('supports headings, alignment, lists, font size, colors, links and clear formatting', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello world</p>');
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);

    await wrapper.find('[data-testid="inline-block-type"]').setValue('h2');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<h2>');
    await nextTick();

    (content.element as HTMLElement).innerHTML = '<h2>Hello world</h2>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-font-size"]').setValue('24');
    await nextTick();
    expect(firstTextContent(editor)).toContain('font-size: 24px');
    await nextTick();

    (content.element as HTMLElement).innerHTML = '<h2>Hello world</h2>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    await wrapper.find('[data-testid="inline-link-input"]').setValue('https://example.com');
    await wrapper.find('[data-testid="inline-link-apply"]').trigger('submit');
    await nextTick();
    expect(firstTextContent(editor)).toContain(
      'href="https://example.com"',
    );
    await nextTick();

    (content.element as HTMLElement).innerHTML = '<h2>Hello <strong>world</strong></h2>';
    selectText(content.element as HTMLElement, 0, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-list-ul"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<ul><li>');
    await nextTick();

    await wrapper.find('[data-testid="inline-clear-format"]').trigger('click');
    await nextTick();
    const cleared = firstTextContent(editor);
    expect(cleared).not.toContain('<strong>');
    expect(cleared).not.toContain('<h2>');
    expect(cleared).toContain('Hello world');
    wrapper.unmount();
  });

  it('applies text background, color, decoration and alignment only to the selection', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello world</p>');
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();

    await setColorPicker(wrapper, 'inline-color', '#ff0000');
    await nextTick();
    expect(firstTextContent(editor)).toMatch(/color:/);

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await setColorPicker(wrapper, 'inline-highlight', '#ffff00');
    await nextTick();
    expect(firstTextContent(editor)).toMatch(/background-color:/);

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-align-center"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('text-align: center');

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-underline"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<u>world</u>');

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-strikethrough"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<s>world</s>');

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-subscript"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toContain('<sub>world</sub>');
    wrapper.unmount();
  });
});

describe('Word-like duplicate-free inline formatting', () => {
  async function setupEditing(html: string) {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-content"]').setValue(html);
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    (content.element as HTMLElement).innerHTML = html;
    return { editor, wrapper, content };
  }

  it('does not nest strong when extending an already bold selection', async () => {
    const { editor, wrapper, content } = await setupEditing('<p>Hello world again</p>');
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p>Hello <strong>world</strong> again</p>');

    selectText(content.element as HTMLElement, 6, 17);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p>Hello <strong>world again</strong></p>');
    expect(firstTextContent(editor).match(/<strong>/g)).toHaveLength(1);

    selectText(content.element as HTMLElement, 6, 17);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p>Hello world again</p>');
    wrapper.unmount();
  });

  it('toggles mixed selections to all formatted or all unformatted while keeping other styles', async () => {
    const { editor, wrapper, content } = await setupEditing(
      '<p>Hello <strong><em>world</em></strong> again</p>',
    );
    selectText(content.element as HTMLElement, 0, 17);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p><strong>Hello <em>world</em> again</strong></p>');

    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe(
      '<p><strong>Hello </strong><em>world</em><strong> again</strong></p>',
    );
    expect(firstTextContent(editor)).toContain('<em>world</em>');
    wrapper.unmount();
  });

  it('normalizes alias and nested legacy tags when formatting', async () => {
    const { editor, wrapper, content } = await setupEditing(
      '<p><b><strong>Hello</strong></b> world</p>',
    );
    selectText(content.element as HTMLElement, 0, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p><strong>Hello world</strong></p>');

    (content.element as HTMLElement).innerHTML = '<p><b><strong>Hello</strong></b> world</p>';
    selectText(content.element as HTMLElement, 0, 5);
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).toBe('<p>Hello world</p>');
    wrapper.unmount();
  });

  it('replaces style spans without nesting for color, background and font size', async () => {
    const { editor, wrapper, content } = await setupEditing(
      '<p>Hello <span style="color: red">world</span></p>',
    );
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await setColorPicker(wrapper, 'inline-color', '#0000ff');
    await nextTick();
    const colored = firstTextContent(editor);
    expect(colored.match(/<span/g)).toHaveLength(1);
    expect(colored).toContain('color:');

    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-font-size"]').setValue('24');
    await nextTick();
    expect(firstTextContent(editor).match(/<span/g)).toHaveLength(1);

    await nextTick();
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await wrapper.find('[data-testid="inline-font-size"]').setValue('30');
    await nextTick();
    expect(firstTextContent(editor).match(/<span/g)).toHaveLength(1);
    expect(firstTextContent(editor)).toContain('30px');

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await setColorPicker(wrapper, 'inline-highlight', '#ffff00');
    await nextTick();
    const highlighted = firstTextContent(editor);
    expect(highlighted.match(/<span/g)).toHaveLength(1);
    expect(highlighted).toContain('background-color:');

    await nextTick();
    (content.element as HTMLElement).innerHTML = '<p>Hello world</p>';
    selectText(content.element as HTMLElement, 6, 11);
    await nextTick();
    await setColorPicker(wrapper, 'inline-color', '#0000ff');
    await nextTick();
    await nextTick();
    selectText(content.element as HTMLElement, 0, 11);
    await nextTick();
    await setColorPicker(wrapper, 'inline-color', '#0000ff');
    await nextTick();
    expect(firstTextContent(editor).match(/<span/g)).toHaveLength(1);
    wrapper.unmount();
  });
});

describe('text block sidebar deduplication', () => {
  it('removes duplicated formatting controls while keeping unique text settings', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const panel = wrapper.find('[data-testid="properties-panel"]');
    for (const id of [
      'format-bold',
      'format-italic',
      'format-underline',
      'format-strikethrough',
      'format-superscript',
      'format-subscript',
      'format-clear',
      'format-h1',
      'format-h2',
      'format-h3',
      'format-h4',
      'format-h5',
      'format-h6',
      'format-paragraph',
      'prop-font-size',
      'prop-text-color',
      'prop-align',
    ]) {
      expect(panel.find(`[data-testid="${id}"]`).exists(), id).toBe(false);
    }
    for (const id of [
      'prop-content',
      'prop-text-bg',
      'format-link-input',
      'format-link-btn',
      'prop-link-utm-source',
      'prop-link-utm-medium',
      'prop-link-utm-campaign',
      'prop-text-font',
    ]) {
      expect(panel.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
    expect(panel.text()).toContain('Line height');
    editor.setMergeTags(['first_name']);
    await nextTick();
    expect(panel.find('.omb-tag-btn').exists()).toBe(true);
    wrapper.unmount();
  });

  it('still applies palette colors to the selection or block', async () => {
    let n = 0;
    const editor = createBrowserEditor({
      idGenerator: (prefix) => `${prefix}-${++n}`,
      config: { colorGroups: [{ name: 'Brand', colors: ['#ef4444'] }] },
    });
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="color-swatch-Brand-0"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      color: '#ef4444',
    });
    wrapper.unmount();
  });
});
