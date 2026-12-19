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

function firstBlock(editor: ReturnType<typeof createBrowserEditor>) {
  return editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
}

describe('unified inline editing', () => {
  it('selects on first click and edits button labels on double-click, Enter and Undo', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();
    const block = firstBlock(editor);
    expect(block.type).toBe('button');
    const original = block.type === 'button' ? block.text : '';

    const label = wrapper.find('[data-testid="inline-button-label"]');
    expect(label.attributes('contenteditable')).toBe('false');
    expect(label.attributes('aria-readonly')).toBe('true');

    await label.trigger('click');
    await nextTick();
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });
    expect(label.attributes('contenteditable')).toBe('false');

    await label.trigger('dblclick');
    await nextTick();
    await nextTick();
    expect(label.attributes('contenteditable')).toBe('true');
    expect(label.attributes('aria-readonly')).toBe('false');
    expect(document.activeElement).toBe(label.element);
    expect(window.getSelection()?.toString()).toBe(original);

    label.element.textContent = 'Buy now';
    await label.trigger('keydown', { key: 'Enter' });
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ text: 'Buy now' });
    expect(label.attributes('contenteditable')).toBe('false');

    editor.undo();
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ text: original });
    expect(label.text()).toBe(original);
    wrapper.unmount();
  });

  it('commits image captions on blur, cancels on Escape and supports keyboard entry', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await nextTick();
    const block = firstBlock(editor);
    editor.updateBlock(block.id, { caption: 'Original caption' });
    await nextTick();

    const caption = wrapper.find('[data-testid="inline-image-caption"]');
    expect(caption.exists()).toBe(true);
    (caption.element as HTMLElement).focus();
    await caption.trigger('keydown', { key: 'Enter' });
    await nextTick();
    await nextTick();
    expect(caption.attributes('contenteditable')).toBe('true');
    expect(window.getSelection()?.toString()).toBe('Original caption');

    caption.element.textContent = 'Updated caption';
    await caption.trigger('blur');
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ caption: 'Updated caption' });
    expect(caption.attributes('contenteditable')).toBe('false');

    await caption.trigger('dblclick');
    await nextTick();
    await nextTick();
    caption.element.textContent = 'Discarded caption';
    await caption.trigger('keydown', { key: 'Escape' });
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ caption: 'Updated caption' });
    expect(caption.text()).toBe('Updated caption');
    expect(caption.attributes('contenteditable')).toBe('false');
    wrapper.unmount();
  });

  it('edits menu item labels inline and commits with Enter', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    await nextTick();
    const label = wrapper.find('[data-testid="inline-menu-label-0"]');
    const original = label.text();

    await label.trigger('dblclick');
    await nextTick();
    await nextTick();
    expect(label.attributes('contenteditable')).toBe('true');
    label.element.textContent = 'Start here';
    await label.trigger('keydown', { key: 'Enter' });
    await nextTick();

    const block = firstBlock(editor);
    expect(block).toMatchObject({ type: 'menu' });
    expect(block.type === 'menu' ? block.items[0]?.label : '').toBe('Start here');
    expect(wrapper.find('[data-testid="inline-menu-label-0"]').text()).toBe('Start here');

    editor.undo();
    await nextTick();
    expect(wrapper.find('[data-testid="inline-menu-label-0"]').text()).toBe(original);
    wrapper.unmount();
  });

  it('edits table headers and cells inline', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    await nextTick();

    const header = wrapper.find('[data-testid="inline-table-header-0"]');
    await header.trigger('dblclick');
    await nextTick();
    await nextTick();
    header.element.textContent = 'Tier';
    await header.trigger('keydown', { key: 'Enter' });
    await nextTick();

    const cell = wrapper.find('[data-testid="inline-table-cell-0-0"]');
    await cell.trigger('dblclick');
    await nextTick();
    await nextTick();
    cell.element.textContent = 'Basic plan';
    await cell.trigger('blur');
    await nextTick();

    expect(firstBlock(editor)).toMatchObject({
      type: 'table',
      headers: expect.arrayContaining(['Tier']),
    });
    const block = firstBlock(editor);
    expect(block.type === 'table' ? block.headers[0] : '').toBe('Tier');
    expect(block.type === 'table' ? block.rows[0]?.[0] : '').toBe('Basic plan');
    wrapper.unmount();
  });

  it('cancels rich text edits with Escape without writing to history', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('contenteditable')).toBe('true');
    const original = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    const originalContent = original.type === 'text' ? original.content : '';

    (content.element as HTMLElement).innerHTML = '<p>Baseline</p>';
    await content.trigger('blur');
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ type: 'text', content: '<p>Baseline</p>' });

    await content.trigger('click');
    await nextTick();
    await nextTick();
    expect(content.attributes('contenteditable')).toBe('true');
    (content.element as HTMLElement).innerHTML = '<p>Unsaved draft</p>';
    await content.trigger('keydown', { key: 'Escape' });
    await nextTick();
    expect(content.attributes('contenteditable')).toBe('false');
    expect((content.element as HTMLElement).innerHTML).toBe('<p>Baseline</p>');

    editor.undo();
    await nextTick();
    expect(firstBlock(editor)).toMatchObject({ type: 'text', content: originalContent });
    wrapper.unmount();
  });
});
