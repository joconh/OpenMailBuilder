import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, LinkEditor, createBrowserEditor } from '../src/index.js';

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

function firstTextContent(editor: ReturnType<typeof createBrowserEditor>) {
  const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
  return block.type === 'text' ? block.content : '';
}

async function openTextEditing(editor: ReturnType<typeof createBrowserEditor>, wrapper: ReturnType<typeof mount>, html: string) {
  await wrapper.find('[data-testid="palette-text"]').trigger('click');
  await nextTick();
  const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
  editor.updateBlock(block.id, { content: html });
  await nextTick();
  editor.select({ kind: 'design' });
  await nextTick();
  const content = wrapper.find('[data-block-type="text"] .omb-text-content');
  await content.trigger('click', { clientX: 10, clientY: 10 });
  await nextTick();
  await nextTick();
  return content;
}

describe('link editing UX', () => {
  it('validates URLs before applying and blocks unsafe schemes', async () => {
    const { editor, wrapper } = setup();
    const content = await openTextEditing(editor, wrapper, '<p>Hello world</p>');
    selectText(content.element as HTMLElement, 6, 11);
    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    const input = wrapper.find('[data-testid="inline-link-input"]');
    await input.setValue('javascript:alert(1)');
    await wrapper.find('[data-testid="inline-link-apply"]').trigger('submit');
    await nextTick();
    const error = wrapper.find('[data-testid="inline-link-error"]');
    expect(error.exists()).toBe(true);
    expect(error.attributes('role')).toBe('alert');
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe('inline-link-error');
    expect(firstTextContent(editor)).not.toContain('<a');

    await input.setValue('example.com');
    await wrapper.find('[data-testid="inline-link-apply"]').trigger('submit');
    await nextTick();
    expect(firstTextContent(editor)).toContain('href="https://example.com"');
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('prefills existing links, exposes their UTM values and removes links', async () => {
    const { editor, wrapper } = setup();
    const content = await openTextEditing(
      editor,
      wrapper,
      '<p>Visit <a href="https://example.com/path?utm_source=newsletter&amp;utm_medium=email#top" target="_self" rel="nofollow">site</a> now</p>',
    );
    selectText(content.element as HTMLElement, 7, 9);
    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    expect((wrapper.find('[data-testid="inline-link-input"]').element as HTMLInputElement).value).toBe(
      'https://example.com/path#top',
    );
    expect((wrapper.find('[data-testid="inline-link-utm-source"]').element as HTMLInputElement).value).toBe(
      'newsletter',
    );
    expect((wrapper.find('[data-testid="inline-link-utm-medium"]').element as HTMLInputElement).value).toBe(
      'email',
    );
    expect((wrapper.find('[data-testid="inline-link-target"]').element as HTMLSelectElement).value).toBe(
      '_self',
    );
    expect((wrapper.find('[data-testid="inline-link-nofollow"]').element as HTMLInputElement).checked).toBe(
      true,
    );

    await wrapper.find('[data-testid="inline-link-remove"]').trigger('click');
    await nextTick();
    expect(firstTextContent(editor)).not.toContain('<a');
    expect(firstTextContent(editor)).toContain('Visit site now');
    expect(wrapper.find('[data-testid="inline-link-popover"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('updates existing UTM parameters instead of duplicating them', async () => {
    const { editor, wrapper } = setup();
    const content = await openTextEditing(
      editor,
      wrapper,
      '<p>Read <a href="https://example.com/docs?utm_source=old&amp;utm_campaign=launch">docs</a></p>',
    );
    selectText(content.element as HTMLElement, 5, 9);
    await wrapper.find('[data-testid="inline-format-link"]').trigger('click');
    await wrapper.find('[data-testid="inline-link-utm-source"]').setValue('updated');
    await wrapper.find('[data-testid="inline-link-apply"]').trigger('submit');
    await nextTick();
    const html = firstTextContent(editor);
    expect(html).toContain('utm_source=updated');
    expect(html).toContain('utm_campaign=launch');
    expect(html).not.toContain('utm_source=old');
    expect(html.match(/utm_source=/g)).toHaveLength(1);
    wrapper.unmount();
  });

  it('uses type-specific placeholders and emits remove actions', async () => {
    const wrapper = mount(LinkEditor, {
      props: {
        modelValue: 'https://example.com',
        showAction: true,
        showRemove: true,
        testIdPrefix: 'demo-link',
      },
    });
    const input = wrapper.find('[data-testid="demo-link-url"]');
    expect(input.attributes('placeholder')).toBe('https://example.com');
    await wrapper.find('[data-testid="demo-link-type"]').setValue('email');
    await nextTick();
    expect(input.attributes('placeholder')).toBe('name@example.com');
    await wrapper.find('[data-testid="demo-link-remove"]').trigger('click');
    expect(wrapper.emitted('remove')).toHaveLength(1);
    wrapper.unmount();
  });
});
