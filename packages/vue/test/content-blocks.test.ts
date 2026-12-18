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

describe('heading toolbar and menu/table blocks', () => {
  it('formats text with H3 through H6 from the inline toolbar', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('Headline');
    await nextTick();
    await wrapper.find('[data-block-type="text"] .omb-text-content').trigger('click');
    await nextTick();
    await nextTick();
    await wrapper.find('[data-testid="inline-block-type"]').setValue('h3');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: '<h3>Headline</h3>',
    });
    await nextTick();
    await wrapper.find('[data-testid="inline-block-type"]').setValue('h6');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: '<h6>Headline</h6>',
    });
    wrapper.unmount();
  });

  it('adds and edits menu blocks', async () => {
    const { wrapper, editor } = setup();
    expect(wrapper.find('[data-testid="palette-menu"]').exists()).toBe(true);
    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    const preview = wrapper.find('[data-block-type="menu"]');
    expect(preview.exists()).toBe(true);
    expect(preview.text()).toContain('Home');
    expect(preview.find('a').attributes('href')).toBe('https://example.com');

    await wrapper.find('[data-testid="prop-menu-label-0"]').setValue('Start');
    await wrapper.find('[data-testid="prop-menu-href-0"]').setValue('https://acme.test/start');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({ type: 'menu' });
    expect((block as { items: unknown[] }).items[0]).toMatchObject({
      label: 'Start',
      href: 'https://acme.test/start',
    });
    expect(wrapper.find('[data-block-type="menu"]').text()).toContain('Start');
    expect(wrapper.find('[data-block-type="menu"] a').attributes('href')).toBe(
      'https://acme.test/start',
    );

    const initial = (block as { items: unknown[] }).items.length;
    await wrapper.find('[data-testid="menu-add-item"]').trigger('click');
    expect(
      (editor.getState().design.rows[0]!.columns[0]!.blocks[0] as { items: unknown[] }).items,
    ).toHaveLength(initial + 1);
    await wrapper.find('[data-testid="menu-remove-item-0"]').trigger('click');
    expect(
      (editor.getState().design.rows[0]!.columns[0]!.blocks[0] as { items: unknown[] }).items,
    ).toHaveLength(initial);
    wrapper.unmount();
  });

  it('adds and edits table blocks', async () => {
    const { wrapper, editor } = setup();
    expect(wrapper.find('[data-testid="palette-table"]').exists()).toBe(true);
    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    const preview = wrapper.find('[data-block-type="table"]');
    expect(preview.exists()).toBe(true);
    expect(preview.find('table').exists()).toBe(true);
    expect(preview.text()).toContain('Plan');
    expect(preview.text()).toContain('Starter');

    await wrapper.find('[data-testid="prop-table-header-0"]').setValue('Tier');
    await wrapper.find('[data-testid="prop-table-cell-0-0"]').setValue('Basic');
    await nextTick();
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block).toMatchObject({
      type: 'table',
      headers: ['Tier', 'Price'],
      rows: [['Basic', '$0'], ['Pro', '$9']],
    });
    expect(wrapper.find('[data-block-type="table"]').text()).toContain('Tier');
    expect(wrapper.find('[data-block-type="table"]').text()).toContain('Basic');

    await wrapper.find('[data-testid="table-add-row"]').trigger('click');
    await wrapper.find('[data-testid="table-add-column"]').trigger('click');
    const updated = editor.getState().design.rows[0]!.columns[0]!.blocks[0] as {
      headers: string[];
      rows: string[][];
    };
    expect(updated.headers).toHaveLength(3);
    expect(updated.rows).toHaveLength(3);
    expect(updated.rows[2]).toHaveLength(3);

    await wrapper.find('[data-testid="table-remove-row-2"]').trigger('click');
    await wrapper.find('[data-testid="table-remove-column-2"]').trigger('click');
    const trimmed = editor.getState().design.rows[0]!.columns[0]!.blocks[0] as {
      headers: string[];
      rows: string[][];
    };
    expect(trimmed.headers).toHaveLength(2);
    expect(trimmed.rows).toHaveLength(2);
    expect(trimmed.rows[0]).toHaveLength(2);
    wrapper.unmount();
  });
});
