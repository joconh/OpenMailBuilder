import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  createBrowserEditor,
  parseDesignJson,
  type EditorConfiguration,
} from '../src/index.js';

function setup(config?: EditorConfiguration) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    ...(config ? { config } : {}),
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

async function addTwoColumnRow(
  editor: ReturnType<typeof createBrowserEditor>,
  wrapper: ReturnType<typeof mount>,
) {
  await wrapper.find('[data-testid="add-row-2"]').trigger('click');
  await nextTick();
  const row = editor.getState().design.rows[0]!;
  editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
  editor.addBlock('text', { rowId: row.id, columnId: row.columns[1]!.id });
  const updated = editor.getState().design.rows[0]!;
  editor.updateBlock(updated.columns[0]!.blocks[0]!.id, { content: 'Left column' });
  editor.updateBlock(updated.columns[1]!.blocks[0]!.id, { content: 'Right column' });
  editor.select({ kind: 'row', id: row.id });
  await nextTick();
  return editor.getState().design.rows[0]!;
}

function canvasColumnIds(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper
    .findAll('.omb-col')
    .map((column) => column.attributes('data-column-id') ?? '');
}

function canvasColumnTexts(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper.findAll('.omb-col').map((column) => column.text());
}

describe('mobile column stacking and ordering inspector', () => {
  it('reorders columns for mobile preview without changing desktop order and supports reset and undo', async () => {
    const { editor, wrapper } = setup();
    const row = await addTwoColumnRow(editor, wrapper);
    const firstId = row.columns[0]!.id;
    const secondId = row.columns[1]!.id;

    const layout = wrapper.find('[data-testid="row-mobile-layout"]');
    expect(layout.exists()).toBe(true);
    expect(layout.text()).toContain('Mobile layout');
    const stack = wrapper.find('[data-testid="row-mobile-stack"]');
    expect((stack.element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.find('[data-testid="row-mobile-order"]').attributes('aria-label')).toBe(
      'Mobile column order',
    );
    expect(wrapper.findAll('[data-testid^="mobile-order-item-"]')).toHaveLength(2);
    expect(wrapper.find('[data-testid="mobile-order-item-0"]').text()).toContain('Column 1');
    expect(wrapper.find('[data-testid="mobile-order-item-1"]').text()).toContain('Column 2');
    expect(wrapper.find('[data-testid="mobile-order-up-0"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="mobile-order-down-1"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="mobile-order-reset"]').exists()).toBe(false);

    expect(canvasColumnIds(wrapper)).toEqual([firstId, secondId]);
    await wrapper.find('[data-testid="mobile-order-down-0"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => [column.id, column.mobileOrder])).toEqual([
      [firstId, 1],
      [secondId, 0],
    ]);
    expect(wrapper.find('[data-testid="mobile-order-item-0"]').attributes('data-column-id')).toBe(
      secondId,
    );
    expect(wrapper.find('[data-testid="mobile-order-item-1"]').attributes('data-column-id')).toBe(
      firstId,
    );
    expect(wrapper.find('[data-testid="mobile-order-reset"]').exists()).toBe(true);
    // Desktop preview keeps the original column order and content positions.
    expect(canvasColumnIds(wrapper)).toEqual([firstId, secondId]);
    expect(canvasColumnTexts(wrapper)).toEqual([
      expect.stringContaining('Left column'),
      expect.stringContaining('Right column'),
    ]);

    await wrapper.find('[data-testid="mobile-btn"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="canvas"]').classes()).toContain('is-mobile');
    expect(canvasColumnIds(wrapper)).toEqual([secondId, firstId]);
    expect(canvasColumnTexts(wrapper)).toEqual([
      expect.stringContaining('Right column'),
      expect.stringContaining('Left column'),
    ]);
    const html = editor.exportHtml();
    expect(html).toContain('<tr class="omb-row-mobile-order omb-row-mobile-order-0">');
    expect(html).toContain('.omb-row-mobile-order-0 .omb-col:nth-child(1){order:1;}');
    expect(html).toContain('.omb-row-mobile-order-0 .omb-col:nth-child(2){order:0;}');
    // Plain text keeps desktop column order.
    expect(editor.exportText().indexOf('Left column')).toBeLessThan(
      editor.exportText().indexOf('Right column'),
    );

    await wrapper.find('[data-testid="mobile-order-reset"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.every((column) => column.mobileOrder === undefined)).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="mobile-order-reset"]').exists()).toBe(false);
    expect(canvasColumnIds(wrapper)).toEqual([firstId, secondId]);

    await wrapper.find('[data-testid="mobile-order-down-0"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.mobileOrder).toBe(1);
    await wrapper.find('[data-testid="undo-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.every((column) => column.mobileOrder === undefined)).toBe(
      true,
    );
    await wrapper.find('[data-testid="redo-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.mobileOrder).toBe(1);
    wrapper.unmount();
  });

  it('keeps columns side by side on mobile, hides mobile order and audits ignored order', async () => {
    const { editor, wrapper } = setup();
    const row = await addTwoColumnRow(editor, wrapper);
    const firstId = row.columns[0]!.id;
    const secondId = row.columns[1]!.id;

    await wrapper.find('[data-testid="mobile-order-down-0"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="row-mobile-stack"]').setValue(false);
    await nextTick();
    expect(editor.getState().design.rows[0]!.mobileStack).toBe(false);
    expect(editor.getState().design.rows[0]!.columns[0]!.mobileOrder).toBe(1);
    expect(wrapper.find('[data-testid="row-mobile-order"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="row-mobile-no-stack-hint"]').text()).toContain(
      'Columns stay side by side on mobile',
    );
    expect(wrapper.find('[data-testid="mobile-order-reset"]').exists()).toBe(false);
    expect(editor.audit().map((issue) => issue.code)).toContain('mobile-order-ignored');

    await wrapper.find('[data-testid="mobile-btn"]').trigger('click');
    await nextTick();
    const canvasRow = wrapper.find('.omb-row');
    expect(canvasRow.classes()).toContain('is-mobile-no-stack');
    expect(canvasColumnIds(wrapper)).toEqual([firstId, secondId]);
    const columns = wrapper.findAll('.omb-col');
    for (const column of columns) {
      expect(column.attributes('style')).toContain('flex-grow: 0');
      expect(column.attributes('style')).toContain('flex-shrink: 0');
      expect(column.attributes('style')).toContain('flex-basis: 50%');
    }
    const html = editor.exportHtml();
    expect(html).toContain('class="omb-row-no-stack omb-row-no-stack-0"');
    expect(html).toContain('.omb-row-no-stack-0 .omb-col:nth-child(1){width:50%!important;}');
    expect(html).not.toContain('omb-row-mobile-order-0');

    await wrapper.find('[data-testid="row-mobile-stack"]').setValue(true);
    await nextTick();
    expect(editor.getState().design.rows[0]!.mobileStack).toBeUndefined();
    expect(wrapper.find('[data-testid="row-mobile-order"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="mobile-order-item-0"]').attributes('data-column-id')).toBe(
      secondId,
    );
    expect(wrapper.find('.omb-row').classes()).not.toContain('is-mobile-no-stack');
    expect(editor.exportHtml()).not.toContain('omb-row-no-stack');
    wrapper.unmount();
  });

  it('omits mobile layout controls for single-column rows', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="add-row-1"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    editor.select({ kind: 'row', id: row.id });
    await nextTick();
    expect(wrapper.find('[data-testid="row-mobile-layout"]').exists()).toBe(false);
    expect(editor.exportHtml()).not.toContain('omb-row-no-stack');
    wrapper.unmount();
  });

  it('localizes controls, supports RTL/dark themes and round-trips mobile settings', async () => {
    const { editor, wrapper } = setup({
      localization: { locale: 'es', direction: 'rtl' },
      theme: 'dark',
    });
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.attributes('dir')).toBe('rtl');
    expect(shell.classes()).toContain('is-theme-dark');

    const row = await addTwoColumnRow(editor, wrapper);
    const layout = wrapper.find('[data-testid="row-mobile-layout"]');
    expect(layout.text()).toContain('Diseño móvil');
    expect(layout.text()).toContain('Apilar columnas en móvil');
    expect(layout.text()).toContain('Elige el orden en que aparecen las columnas');
    expect(wrapper.find('[data-testid="mobile-order-down-0"]').attributes('aria-label')).toContain(
      'Bajar Columna 1 en móvil',
    );
    expect(wrapper.find('[data-testid="row-mobile-order"]').attributes('aria-label')).toBe(
      'Orden de columnas en móvil',
    );

    await wrapper.find('[data-testid="mobile-order-down-0"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="mobile-order-reset"]').text()).toContain(
      'Restablecer orden de escritorio',
    );
    await wrapper.find('[data-testid="row-mobile-stack"]').setValue(false);
    await nextTick();
    expect(wrapper.find('[data-testid="row-mobile-no-stack-hint"]').text()).toContain(
      'Las columnas permanecen una al lado de otra en móvil',
    );
    await wrapper.find('[data-testid="row-mobile-stack"]').setValue(true);
    await nextTick();

    const roundTrip = parseDesignJson(editor.exportJson());
    expect(roundTrip.rows[0]!.columns.map((column) => [column.id, column.mobileOrder])).toEqual([
      [row.columns[0]!.id, 1],
      [row.columns[1]!.id, 0],
    ]);
    const html = editor.exportHtml();
    expect(html).toContain('omb-row-mobile-order-0');
    expect(html).toContain('.omb-row-mobile-order-0 .omb-col:nth-child(1){order:1;}');
    wrapper.unmount();
  });
});
