import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { EmailEditor, createBrowserEditor, type EditorOptions } from '../src/index.js';

function setup(options: Partial<EditorOptions> = {}) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    ...options,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('insertion affordances', () => {
  it('inserts a text block directly below the selected block', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    const column = row.columns[0]!;
    const original = column.blocks[0]!;
    expect(column.blocks).toHaveLength(1);

    const button = wrapper.find(`[data-testid="insert-block-after-${original.id}"]`);
    expect(button.exists()).toBe(true);
    expect(button.attributes('title')).toBe('Insert text block below');
    await button.trigger('click');

    const blocks = editor.getState().design.rows[0]!.columns[0]!.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[0]!.id).toBe(original.id);
    expect(blocks[1]!.type).toBe('text');
    expect(editor.getState().selected).toEqual({ kind: 'block', id: blocks[1]!.id });
    wrapper.unmount();
  });

  it('inserts a row below the selected row and appends rows from the canvas control', async () => {
    const { editor, wrapper } = setup();
    editor.addRow(1);
    const firstRow = editor.getState().design.rows[0]!;
    editor.select({ kind: 'row', id: firstRow.id });
    await wrapper.vm.$nextTick();

    await wrapper.find('[data-testid="insert-row-after-0"]').trigger('click');
    let rows = editor.getState().design.rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]!.id).toBe(firstRow.id);
    expect(editor.getState().selected).toEqual({ kind: 'row', id: rows[1]!.id });

    await wrapper.find('[data-testid="canvas-add-row"]').trigger('click');
    rows = editor.getState().design.rows;
    expect(rows).toHaveLength(3);
    expect(editor.getState().selected).toEqual({ kind: 'row', id: rows[2]!.id });
    wrapper.unmount();
  });

  it('keeps add controls available but respects maxRows restrictions', async () => {
    const { editor, wrapper } = setup({ config: { restrictions: { maxRows: 1 } } });
    editor.addRow(1);
    await wrapper.vm.$nextTick();
    await wrapper.find('[data-testid="canvas-add-row"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(1);
    wrapper.unmount();
  });
});
