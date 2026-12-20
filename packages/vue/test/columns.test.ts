import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';
import ColorField from '../src/components/ColorField.vue';
import { colorToHex, formatCssColor, parseCssColor } from '../src/color.js';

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

describe('vertical sidebar tabs and 1-4 column layouts', () => {
  it('renders a vertical tab menu and 1-4 column layout buttons', async () => {
    const { editor, wrapper } = setup();
    const tabs = wrapper.findAll('.omb-tabs [role="tab"]');
    expect(tabs).toHaveLength(7);
    expect(tabs.map((tab) => tab.attributes('data-testid'))).toEqual([
      'blocks-tab',
      'rows-tab',
      'saved-tab',
      'designs-tab',
      'templates-tab',
      'audit-tab',
      'history-tab',
    ]);
    for (const count of [1, 2, 3, 4]) {
      expect(wrapper.find(`[data-testid="add-row-${count}"]`).exists()).toBe(true);
    }

    await wrapper.find('[data-testid="add-row-4"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([
      25, 25, 25, 25,
    ]);
    expect(wrapper.findAll('.omb-col')).toHaveLength(4);

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    expect(wrapper.find('[data-testid="rows-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="rows-add-row-4"]').exists()).toBe(true);
    await wrapper.find('[data-testid="rows-add-row-4"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns).toHaveLength(4);
    wrapper.unmount();
  });

  it('changes column count, applies presets and custom widths, preserves blocks and supports undo', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="add-row-4"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    for (let index = 0; index < row.columns.length; index++) {
      editor.addBlock('text', { rowId: row.id, columnId: row.columns[index]!.id });
    }
    editor.select({ kind: 'row', id: row.id });
    await nextTick();

    expect(wrapper.find('[data-testid="row-column-count-4"]').classes()).toContain('active');
    await wrapper.find('[data-testid="row-column-count-2"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([50, 50]);
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([
      1, 3,
    ]);

    await wrapper.find('[data-testid="undo-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([
      1, 1, 1, 1,
    ]);
    await wrapper.find('[data-testid="redo-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.blocks.length)).toEqual([
      1, 3,
    ]);

    await wrapper.find('[data-testid="row-preset-2-33-67"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([33, 67]);
    await wrapper.find('[data-testid="row-preset-2-67-33"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([67, 33]);
    await wrapper.find('[data-testid="row-preset-2-50-50"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([50, 50]);

    await wrapper.find('[data-testid="row-column-count-3"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([34, 33, 33]);
    expect(wrapper.find('[data-testid="row-preset-3-25-50-25"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="row-preset-3-50-25-25"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="row-preset-3-25-25-50"]').exists()).toBe(true);
    await wrapper.find('[data-testid="row-preset-3-25-50-25"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([25, 50, 25]);

    await wrapper.find('[data-testid="row-column-count-4"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([
      25, 25, 25, 25,
    ]);
    await wrapper.find('[data-testid="row-preset-4-20-20-30-30"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([
      20, 20, 30, 30,
    ]);

    await wrapper.find('[data-testid="row-column-count-2"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="column-width-0"]').setValue('70');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns.map((column) => column.width)).toEqual([70, 30]);

    await wrapper.find('[data-testid="row-column-1"]').trigger('click');
    await nextTick();
    expect(editor.getState().selected?.kind).toBe('column');
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Column settings');
    wrapper.unmount();
  });
});

describe('column inspector and responsive visibility', () => {
  it('selects a column on canvas and edits background, padding, border, radius and visibility', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    const second = row.columns[1]!;

    await wrapper.findAll('.omb-col')[1]!.trigger('click');
    expect(editor.getState().selected).toEqual({ kind: 'column', id: second.id });
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Column settings');
    expect(wrapper.find('[data-testid="column-back-to-row"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="condition-editor"]').exists()).toBe(true);

    const bg = wrapper.find('[data-testid="column-bg"]');
    await bg.setValue('#0f766e');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[1]!.backgroundColor).toBe('#0f766e');
    expect(wrapper.find('[data-testid="column-bg-alpha"]').exists()).toBe(false);
    await wrapper.find('[data-testid="column-bg-swatch"]').trigger('click');
    expect(wrapper.find('[data-testid="column-bg-alpha"]').exists()).toBe(true);
    await wrapper.find('[data-testid="column-bg-alpha"]').setValue('50');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[1]!.backgroundColor).toBe(
      'rgba(15, 118, 110, 0.5)',
    );
    await wrapper.find('[data-testid="column-bg-alpha"]').setValue('100');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[1]!.backgroundColor).toBe('#0f766e');

    await wrapper.find('[data-testid="column-padding-top"]').setValue('20');
    await wrapper.find('[data-testid="column-padding-bottom"]').setValue('10');
    await wrapper.find('[data-testid="column-border-width"]').setValue('2');
    await wrapper.find('[data-testid="column-border-style"]').setValue('dashed');
    await wrapper.find('[data-testid="column-border-color"]').setValue('#0f172a');
    await wrapper.find('[data-testid="column-border-radius"]').setValue('8');
    await wrapper.find('[data-testid="column-hide-desktop"]').setValue(true);
    await wrapper.find('[data-testid="column-hide-mobile"]').setValue(true);
    await nextTick();

    const updated = editor.getState().design.rows[0]!.columns[1]!;
    expect(updated).toMatchObject({
      backgroundColor: '#0f766e',
      padding: { top: 20, bottom: 10 },
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: '#0f172a',
      borderRadius: 8,
      hideOnDesktop: true,
      hideOnMobile: true,
    });
    const canvasColumn = wrapper.findAll('.omb-col')[1]!;
    expect(canvasColumn.classes()).toContain('is-hide-desktop');
    expect(canvasColumn.classes()).toContain('is-hide-mobile');
    expect(canvasColumn.attributes('style')).toContain('border: 2px dashed #0f172a');
    expect(canvasColumn.attributes('style')).toContain('border-radius: 8px');
    expect(canvasColumn.attributes('style')).toContain('background-color: #0f766e');

    const html = editor.exportHtml();
    expect(html).toContain('class="omb-col omb-col-hide-desktop omb-col-hide-mobile"');
    expect(html).toContain('@media (min-width: 601px){.omb-col-hide-desktop,.omb-hide-desktop{display:none!important;}}');
    expect(html).toContain('@media (max-width: 600px){.omb-col-hide-mobile,.omb-hide-mobile{display:none!important;}}');
    expect(html).toContain('border:2px dashed #0f172a;border-radius:8px;');

    await wrapper.find('[data-testid="column-back-to-row"]').trigger('click');
    await nextTick();
    expect(editor.getState().selected).toEqual({ kind: 'row', id: row.id });
    expect(wrapper.find('[data-testid="row-column-1"]').text()).toContain('Desktop hidden');
    expect(wrapper.find('[data-testid="row-column-1"]').text()).toContain('Mobile hidden');

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    await wrapper.findAll('.omb-col')[1]!.trigger('click');
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const design = editor.getState().design;
    expect(design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    expect(design.rows[0]!.columns[1]!.blocks).toHaveLength(1);
    wrapper.unmount();
  });
});

describe('alpha color picker coverage', () => {
  it('renders a color swatch with picker and alpha slider inside a popover for every color control', async () => {
    const { wrapper } = setup();
    const expectControls = async (ids: string[]) => {
      for (const id of ids) {
        expect(wrapper.find(`[data-testid="${id}-swatch"]`).exists(), id).toBe(true);
        expect(wrapper.find(`[data-testid="${id}-popover"]`).exists(), id).toBe(false);
        expect(wrapper.find(`[data-testid="${id}-alpha"]`).exists(), id).toBe(false);
        await wrapper.find(`[data-testid="${id}-swatch"]`).trigger('click');
        expect(wrapper.find(`[data-testid="${id}-popover"]`).exists(), id).toBe(true);
        expect(wrapper.find(`[data-testid="${id}-picker"]`).exists(), id).toBe(true);
        expect(wrapper.find(`[data-testid="${id}-alpha"]`).exists(), id).toBe(true);
        await wrapper.find(`[data-testid="${id}-swatch"]`).trigger('click');
        expect(wrapper.find(`[data-testid="${id}-alpha"]`).exists(), id).toBe(false);
      }
    };
    await expectControls(['prop-body-bg', 'prop-body-text-color', 'prop-body-link-color']);

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await expectControls(['prop-text-bg']);
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await expectControls(['prop-button-bg', 'prop-button-color', 'prop-button-border-color']);
    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    await expectControls([
      'prop-table-bg',
      'prop-table-header-bg',
      'prop-table-header-color',
      'prop-table-border-color',
      'prop-table-cell-color',
    ]);
    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    await expectControls(['row-bg']);

    const controls = wrapper.findAll('.omb-color-control');
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(control.find('input[type="range"]').exists()).toBe(false);
      expect(control.find('.omb-color-popover').exists()).toBe(false);
    }
    wrapper.unmount();
  });

  it('updates colors via alpha slider, picker and text input inside the popover', async () => {
    const wrapper = mount(ColorField, {
      props: { modelValue: '#0f766e', label: 'Accent', testId: 'accent' },
      attachTo: document.body,
    });
    expect((wrapper.find('[data-testid="accent"]').element as HTMLInputElement).value).toBe('#0f766e');
    expect(wrapper.find('[data-testid="accent-picker"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="accent-alpha"]').exists()).toBe(false);

    await wrapper.find('[data-testid="accent-swatch"]').trigger('click');
    expect((wrapper.find('[data-testid="accent-picker"]').element as HTMLInputElement).value).toBe('#0f766e');
    expect((wrapper.find('[data-testid="accent-alpha"]').element as HTMLInputElement).value).toBe('100');

    await wrapper.find('[data-testid="accent-alpha"]').setValue('50');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['rgba(15, 118, 110, 0.5)']);

    await wrapper.setProps({ modelValue: 'rgba(15, 118, 110, 0.5)' });
    expect((wrapper.find('[data-testid="accent-alpha"]').element as HTMLInputElement).value).toBe('50');
    await wrapper.find('[data-testid="accent-picker"]').setValue('#ff0000');
    const picked = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as string;
    expect(picked).toBe('rgba(255, 0, 0, 0.5)');
    await wrapper.setProps({ modelValue: picked });
    await wrapper.find('[data-testid="accent-alpha"]').setValue('100');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['#ff0000']);

    await wrapper.find('[data-testid="accent"]').setValue('#123456');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['#123456']);

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(wrapper.find('[data-testid="accent-alpha"]').exists()).toBe(false);

    await wrapper.find('[data-testid="accent-swatch"]').trigger('click');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    expect(wrapper.find('[data-testid="accent-alpha"]').exists()).toBe(false);

    expect(parseCssColor('transparent')).toEqual({ r: 255, g: 255, b: 255, a: 0 });
    expect(parseCssColor('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parseCssColor('#abcd')).toMatchObject({ r: 170, g: 187, b: 204 });
    expect(parseCssColor('#aabbcc80').a).toBeCloseTo(128 / 255);
    expect(parseCssColor('rgba(10 20 30 / 50%)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseCssColor('rgb(300, -5, 12.6)')).toEqual({ r: 255, g: 0, b: 12.6, a: 1 });
    expect(parseCssColor('not-a-color')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor(undefined)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(colorToHex({ r: 15, g: 118, b: 110, a: 1 })).toBe('#0f766e');
    expect(formatCssColor({ r: 15, g: 118, b: 110, a: 1 })).toBe('#0f766e');
    expect(formatCssColor({ r: 15, g: 118, b: 110, a: 0 })).toBe('rgba(15, 118, 110, 0)');
    wrapper.unmount();
  });
});
