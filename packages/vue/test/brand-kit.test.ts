import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup(config: Record<string, unknown> = {}) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    config,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

function brandState(wrapper: ReturnType<typeof mount>, id: string): string {
  return wrapper.find(`[data-testid="brand-state-${id}"]`).text().trim();
}

function hasReset(wrapper: ReturnType<typeof mount>, id: string): boolean {
  return wrapper.find(`[data-testid="brand-reset-${id}"]`).exists();
}

describe('brand kit inspector', () => {
  it('edits design-level brand styles, propagates to inherited elements, and preserves overrides', async () => {
    const { editor, wrapper } = setup();
    expect(brandState(wrapper, 'primaryColor')).toBe('Default');
    expect(hasReset(wrapper, 'primaryColor')).toBe(false);

    await wrapper.find('[data-testid="brand-primary-color"]').setValue('#ef4444');
    await wrapper.find('[data-testid="brand-text-color"]').setValue('#334155');
    await wrapper.find('[data-testid="brand-font"]').setValue('Georgia, "Times New Roman", serif');
    await wrapper.find('[data-testid="brand-button-radius"]').setValue('12');
    await wrapper.find('[data-testid="brand-button-font-size"]').setValue('18');
    await wrapper.find('[data-testid="brand-row-padding"]').setValue('20');
    await wrapper.find('[data-testid="brand-column-padding"]').setValue('4');
    await wrapper.find('[data-testid="brand-block-padding"]').setValue('10');
    await wrapper.find('[data-testid="brand-content-width"]').setValue('680');
    await nextTick();

    expect(editor.getState().design.body).toMatchObject({
      backgroundColor: '#f1f5f9',
      textColor: '#334155',
      fontFamily: 'Georgia, "Times New Roman", serif',
      contentWidth: 680,
    });
    expect(editor.getBrandKit()).toMatchObject({
      primaryColor: '#ef4444',
      textColor: '#334155',
      fontFamily: 'Georgia, "Times New Roman", serif',
      buttonBorderRadius: 12,
      buttonFontSize: 18,
      rowPadding: 20,
      columnPadding: 4,
      blockPadding: 10,
      contentWidth: 680,
    });
    expect(brandState(wrapper, 'primaryColor')).toBe('Customized');
    expect(hasReset(wrapper, 'primaryColor')).toBe(true);

    // New blocks inherit the brand defaults.
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();
    const button = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(button).toMatchObject({
      type: 'button',
      backgroundColor: '#ef4444',
      borderRadius: 12,
      fontSize: 18,
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    expect(brandState(wrapper, 'button-bg')).toBe('Inherited');
    expect(hasReset(wrapper, 'button-bg')).toBe(false);
    const buttonEl = wrapper.find('.omb-el-button a');
    expect(buttonEl.attributes('style')).toContain('background-color');
    expect(editor.exportHtml()).toContain('background-color:#ef4444');
    expect(editor.exportHtml()).toContain('border-radius:12px');

    // Canvas and preview use the same brand styles.
    await wrapper.find('[data-testid="preview-btn"]').trigger('click');
    await nextTick();
    const preview = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc') ?? '';
    expect(preview).toContain('#ef4444');
    expect(preview).toContain('font-family:Georgia, &quot;Times New Roman&quot;, serif');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    // Overriding an element marks it as overridden and offers reset.
    await wrapper.find('[data-testid="prop-button-bg"]').setValue('#2563eb');
    await nextTick();
    expect(brandState(wrapper, 'button-bg')).toBe('Overridden');
    expect(hasReset(wrapper, 'button-bg')).toBe(true);

    // Changing the brand again follows inherited values but not overrides.
    editor.select({ kind: 'design' });
    await nextTick();
    await wrapper.find('[data-testid="brand-primary-color"]').setValue('#db2777');
    await wrapper.find('[data-testid="brand-button-font-size"]').setValue('20');
    await nextTick();
    const updated = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(updated).toMatchObject({
      backgroundColor: '#2563eb',
      fontSize: 20,
    });

    // Reset the element override to the latest brand value.
    editor.select({ kind: 'block', id: button.id });
    await nextTick();
    expect(brandState(wrapper, 'button-bg')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-button-bg"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!).toMatchObject({
      backgroundColor: '#db2777',
    });
    expect(brandState(wrapper, 'button-bg')).toBe('Inherited');
    expect(hasReset(wrapper, 'button-bg')).toBe(false);

    // Resetting a single brand field returns to the configured default.
    editor.select({ kind: 'design' });
    await nextTick();
    await wrapper.find('[data-testid="brand-reset-primaryColor"]').trigger('click');
    await nextTick();
    expect(editor.getBrandKit().primaryColor).toBe('#0f766e');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!).toMatchObject({
      backgroundColor: '#0f766e',
    });
    expect(brandState(wrapper, 'primaryColor')).toBe('Default');

    // Resetting all brand styles clears design-level brand overrides.
    await wrapper.find('[data-testid="brand-reset-all"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.brand).toBeUndefined();
    expect(editor.getBrandKit().fontFamily).toBe('Arial, Helvetica, sans-serif');
    expect(editor.getState().design.body.contentWidth).toBe(640);
    expect(wrapper.find('[data-testid="brand-reset-all"]').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('resets design brand overrides back to configured brand defaults', async () => {
    const { editor, wrapper } = setup({
      brandKit: {
        primaryColor: '#111111',
        fontFamily: 'Georgia, "Times New Roman", serif',
        buttonBorderRadius: 8,
      },
    });
    expect((wrapper.find('[data-testid="brand-primary-color"]').element as HTMLInputElement).value).toBe(
      '#111111',
    );
    expect(editor.getConfig().brandKit.primaryColor).toBe('#111111');
    expect(Object.isFrozen(editor.getDefaultBrandKit())).toBe(true);

    await wrapper.find('[data-testid="brand-primary-color"]').setValue('#222222');
    await nextTick();
    expect(brandState(wrapper, 'primaryColor')).toBe('Customized');
    await wrapper.find('[data-testid="brand-reset-primaryColor"]').trigger('click');
    await nextTick();
    expect(editor.getBrandKit().primaryColor).toBe('#111111');
    expect(editor.getState().design.brand?.primaryColor).toBeUndefined();
    expect((wrapper.find('[data-testid="brand-primary-color"]').element as HTMLInputElement).value).toBe(
      '#111111',
    );
    wrapper.unmount();
  });

  it('shows inherited/overridden indicators and reset for body, row, column, text, divider, social, menu and table brand styles', async () => {
    const { editor, wrapper } = setup({
      colorGroups: [{ name: 'Brand', colors: ['#ff0000'] }],
    });

    // Body fields
    expect(brandState(wrapper, 'body-bg')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-body-bg"]').setValue('#112233');
    await nextTick();
    expect(brandState(wrapper, 'body-bg')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-body-bg"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.backgroundColor).toBe('#f1f5f9');
    expect(brandState(wrapper, 'body-bg')).toBe('Inherited');

    await wrapper.find('[data-testid="prop-content-width"]').setValue('700');
    await nextTick();
    expect(brandState(wrapper, 'body-width')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-body-width"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.contentWidth).toBe(640);

    await wrapper.find('[data-testid="prop-body-link-color"]').setValue('#123456');
    await nextTick();
    expect(brandState(wrapper, 'body-link')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-body-link"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.body.linkColor).toBeUndefined();
    expect(brandState(wrapper, 'body-link')).toBe('Inherited');

    // Row and column spacing
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'row-padding')).toBe('Inherited');
    await wrapper.find('[data-testid="row-padding-top"]').setValue('25');
    await nextTick();
    expect(brandState(wrapper, 'row-padding')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-row-padding"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.padding).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 12,
    });
    expect(brandState(wrapper, 'row-padding')).toBe('Inherited');

    const row = editor.getState().design.rows[0]!;
    editor.select({ kind: 'column', id: row.columns[0]!.id });
    await nextTick();
    expect(brandState(wrapper, 'column-padding')).toBe('Inherited');
    await wrapper.find('[data-testid="column-padding-left"]').setValue('8');
    await nextTick();
    expect(brandState(wrapper, 'column-padding')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-column-padding"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.padding).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });

    // Text block color/font and block padding
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'text-color')).toBe('Inherited');
    expect(brandState(wrapper, 'text-font')).toBe('Inherited');
    expect(brandState(wrapper, 'block-padding')).toBe('Inherited');
    await wrapper.find('[data-testid="color-swatch-Brand-0"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'text-color')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-text-color"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!).toMatchObject({
      color: '#1e293b',
    });
    expect(brandState(wrapper, 'text-color')).toBe('Inherited');
    const textBlock = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.updateBlock(textBlock.id, { padding: { top: 3, right: 8, bottom: 8, left: 8 } });
    await nextTick();
    expect(brandState(wrapper, 'block-padding')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-block-padding"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!).toMatchObject({
      padding: { top: 8, right: 8, bottom: 8, left: 8 },
    });
    expect(brandState(wrapper, 'block-padding')).toBe('Inherited');

    // Divider
    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'divider-color')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-divider-color"]').setValue('#333333');
    await nextTick();
    expect(brandState(wrapper, 'divider-color')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-divider-color"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[1]!).toMatchObject({
      color: '#cbd5e1',
    });

    // Social
    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'social-bg')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-social-bg"]').setValue('#444444');
    await nextTick();
    expect(brandState(wrapper, 'social-bg')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-social-bg"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[2]!).toMatchObject({
      backgroundColor: '#0f766e',
    });

    // Menu
    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'menu-color')).toBe('Inherited');
    expect(brandState(wrapper, 'menu-font')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-menu-color"]').setValue('#555555');
    await nextTick();
    expect(brandState(wrapper, 'menu-color')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-menu-color"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[3]!).toMatchObject({
      color: '#0f766e',
    });

    // Table
    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'table-header-bg')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-table-header-bg"]').setValue('#666666');
    await nextTick();
    expect(brandState(wrapper, 'table-header-bg')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-table-header-bg"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[4]!).toMatchObject({
      headerBackgroundColor: '#0f766e',
    });

    // Countdown
    await wrapper.find('[data-testid="palette-countdown"]').trigger('click');
    await nextTick();
    expect(brandState(wrapper, 'countdown-color')).toBe('Inherited');
    expect(brandState(wrapper, 'countdown-label-color')).toBe('Inherited');
    expect(brandState(wrapper, 'countdown-border')).toBe('Inherited');
    expect(brandState(wrapper, 'countdown-font')).toBe('Inherited');
    await wrapper.find('[data-testid="prop-countdown-color"]').setValue('#666666');
    await nextTick();
    expect(brandState(wrapper, 'countdown-color')).toBe('Overridden');
    expect(hasReset(wrapper, 'countdown-color')).toBe(true);
    await wrapper.find('[data-testid="brand-reset-countdown-color"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[5]!).toMatchObject({
      color: '#0f766e',
    });
    await wrapper.find('[data-testid="prop-countdown-label-color"]').setValue('#555555');
    await wrapper.find('[data-testid="prop-countdown-cell-border"]').setValue('#444444');
    await wrapper.find('[data-testid="prop-countdown-font-family"]').setValue(
      'Georgia, "Times New Roman", serif',
    );
    await nextTick();
    expect(brandState(wrapper, 'countdown-label-color')).toBe('Overridden');
    expect(brandState(wrapper, 'countdown-border')).toBe('Overridden');
    expect(brandState(wrapper, 'countdown-font')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-countdown-label-color"]').trigger('click');
    await wrapper.find('[data-testid="brand-reset-countdown-border"]').trigger('click');
    await wrapper.find('[data-testid="brand-reset-countdown-font"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[5]!).toMatchObject({
      labelColor: '#1e293b',
      cellBorderColor: '#cbd5e1',
      fontFamily: 'Arial, Helvetica, sans-serif',
    });

    // Cards
    await wrapper.find('[data-testid="palette-cards"]').trigger('click');
    await nextTick();
    for (const field of ['titleColor', 'priceColor', 'cardBorderColor', 'buttonColor', 'fontFamily']) {
      expect(brandState(wrapper, `cards-${field}`), field).toBe('Inherited');
    }
    await wrapper.find('[data-testid="prop-cards-priceColor"]').setValue('#666666');
    await nextTick();
    expect(brandState(wrapper, 'cards-priceColor')).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-cards-priceColor"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[6]!).toMatchObject({
      priceColor: '#0f766e',
    });
    wrapper.unmount();
  });
});
