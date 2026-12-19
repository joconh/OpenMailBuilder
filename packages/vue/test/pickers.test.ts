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

describe('merge tag and condition pickers', () => {
  it('inserts merge tags at the active text selection instead of the end', async () => {
    const { editor, wrapper } = setup();
    editor.setMergeTags(['first_name']);
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.updateBlock(block.id, { content: '<p>Hello world</p>' });
    await nextTick();
    editor.select({ kind: 'design' });
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    await content.trigger('click', { clientX: 10, clientY: 10 });
    await nextTick();
    await nextTick();
    selectText(content.element as HTMLElement, 6, 11);
    await wrapper.find('.omb-tag-btn').trigger('click');
    await nextTick();
    const updated = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(updated).toMatchObject({ content: '<p>Hello {{first_name}}</p>' });
    wrapper.unmount();
  });

  it('appends merge tags to HTML blocks at the end', async () => {
    const { editor, wrapper } = setup();
    editor.setMergeTags(['first_name']);
    await wrapper.find('[data-testid="palette-html"]').trigger('click');
    await wrapper.find('[data-testid="prop-html-content"]').setValue('<p>Hello</p>');
    await nextTick();
    await wrapper.find('.omb-tag-btn').trigger('click');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ content: '<p>Hello</p>{{first_name}}' });
    wrapper.unmount();
  });

  it('suggests merge tags and existing condition fields in the condition picker', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.setMergeTags(['tier']);
    editor.select({ kind: 'block', id: block.id });
    await nextTick();
    await wrapper.find('[data-testid="condition-add"]').trigger('click');
    await nextTick();
    const input = wrapper.find('[data-testid="prop-condition-field"]');
    expect(input.attributes('list')).toBe('omb-condition-field-options');
    const options = () =>
      wrapper
        .findAll('#omb-condition-field-options option')
        .map((option) => option.attributes('value'));
    expect(options()).toEqual(expect.arrayContaining(['first_name', 'email', 'tier']));
    await input.setValue('plan');
    await nextTick();
    expect(options()).toContain('plan');
    wrapper.unmount();
  });
});
