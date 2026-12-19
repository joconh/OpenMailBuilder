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

describe('layers outline tree', () => {
  it('renders rows, columns and blocks in an ARIA tree and selects items', async () => {
    const { editor, wrapper } = setup();
    const row = editor.addRow(2);
    const column = row.columns[0]!;
    const text = editor.addBlock('text', { rowId: row.id, columnId: column.id });
    const image = editor.addBlock('image', { rowId: row.id, columnId: column.id });
    editor.updateBlock(text.id, { content: '<p>Hello layer</p>' });
    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    await nextTick();

    const tree = wrapper.find('[data-testid="layers-tree"]');
    expect(tree.exists()).toBe(true);
    expect(tree.attributes('role')).toBe('tree');
    expect(tree.attributes('aria-label')).toBe('Email layers');
    const items = tree.findAll('[role="treeitem"]');
    expect(items).toHaveLength(5);
    expect(items.map((item) => item.attributes('aria-level'))).toEqual(['1', '2', '3', '3', '2']);
    expect(wrapper.find(`[data-testid="layer-row-${row.id}"]`).attributes('aria-label')).toContain(
      'Row 1, 2 columns, 2 blocks',
    );
    expect(wrapper.find(`[data-testid="layer-block-${text.id}"]`).text()).toContain('Hello layer');
    expect(wrapper.find(`[data-testid="layer-block-${image.id}"]`).text()).toContain('Image');

    await wrapper.find(`[data-testid="layer-block-${image.id}"]`).trigger('click');
    expect(editor.getState().selected).toEqual({ kind: 'block', id: image.id });
    expect(wrapper.find(`[data-testid="layer-block-${image.id}"]`).attributes('aria-selected')).toBe(
      'true',
    );

    await wrapper.find(`[data-testid="layer-column-${column.id}"]`).trigger('click');
    expect(editor.getState().selected).toEqual({ kind: 'column', id: column.id });
    wrapper.unmount();
  });

  it('expands and collapses branches with the toggle and arrow keys', async () => {
    const { editor, wrapper } = setup();
    const row = editor.addRow(1);
    const column = row.columns[0]!;
    const block = editor.addBlock('button', { rowId: row.id, columnId: column.id });
    editor.updateBlock(block.id, { text: 'Buy now' });
    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    await nextTick();

    const rowSelector = `[data-testid="layer-row-${row.id}"]`;
    const columnSelector = `[data-testid="layer-column-${column.id}"]`;
    const blockSelector = `[data-testid="layer-block-${block.id}"]`;
    expect(wrapper.find(rowSelector).attributes('aria-expanded')).toBe('true');
    expect(wrapper.find(blockSelector).text()).toContain('Buy now');

    await wrapper.find(`[data-testid="layer-toggle-${row.id}"]`).trigger('click');
    expect(wrapper.find(rowSelector).attributes('aria-expanded')).toBe('false');
    expect(wrapper.find(columnSelector).exists()).toBe(false);
    await wrapper.find(`[data-testid="layer-toggle-${row.id}"]`).trigger('click');
    expect(wrapper.find(columnSelector).exists()).toBe(true);

    ;(wrapper.find(rowSelector).element as HTMLElement).focus();
    await wrapper.find(rowSelector).trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    expect((document.activeElement as HTMLElement).dataset.testid).toBe(`layer-column-${column.id}`);

    await wrapper.find(columnSelector).trigger('keydown', { key: 'ArrowDown' });
    await nextTick();
    expect((document.activeElement as HTMLElement).dataset.testid).toBe(`layer-block-${block.id}`);
    await wrapper.find(blockSelector).trigger('keydown', { key: 'Enter' });
    expect(editor.getState().selected).toEqual({ kind: 'block', id: block.id });

    await wrapper.find(blockSelector).trigger('keydown', { key: 'ArrowLeft' });
    await nextTick();
    expect((document.activeElement as HTMLElement).dataset.testid).toBe(`layer-column-${column.id}`);
    await wrapper.find(columnSelector).trigger('keydown', { key: 'ArrowLeft' });
    await nextTick();
    expect(wrapper.find(columnSelector).attributes('aria-expanded')).toBe('false');
    expect(wrapper.find(blockSelector).exists()).toBe(false);
    await wrapper.find(columnSelector).trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    expect(wrapper.find(blockSelector).exists()).toBe(true);
    wrapper.unmount();
  });

  it('reorders and deletes rows from the layers panel with undo feedback', async () => {
    const { editor, wrapper } = setup();
    const first = editor.addRow(1);
    const second = editor.addRow(1);
    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    await nextTick();

    await wrapper.find(`[data-testid="layer-row-down-${first.id}"]`).trigger('click');
    expect(editor.getState().design.rows.map((row) => row.id)).toEqual([second.id, first.id]);
    await wrapper.find(`[data-testid="layer-row-up-${first.id}"]`).trigger('click');
    expect(editor.getState().design.rows.map((row) => row.id)).toEqual([first.id, second.id]);

    await wrapper.find(`[data-testid="layer-row-delete-${second.id}"]`).trigger('click');
    expect(editor.getState().design.rows.map((row) => row.id)).toEqual([first.id]);
    expect(wrapper.find('[data-testid="toast"]').text()).toContain('Row deleted');
    wrapper.unmount();
  });
});
