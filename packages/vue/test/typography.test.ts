import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { parseDesignJson, type EditorConfiguration } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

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

function selectedBlock(editor: ReturnType<typeof createBrowserEditor>) {
  const state = editor.getState();
  if (state.selected?.kind === 'block') {
    const selectedId = state.selected.id;
    for (const row of state.design.rows) {
      for (const column of row.columns) {
        const block = column.blocks.find((item) => item.id === selectedId);
        if (block) return block;
      }
    }
  }
  return state.design.rows[0]!.columns[0]!.blocks[0]!;
}

describe('advanced typography and RTL direction controls', () => {
  it('edits body and text direction, advanced typography and inline direction', async () => {
    const { editor, wrapper } = setup();
    const bodyDirection = wrapper.find('[data-testid="prop-body-direction"]');
    expect(bodyDirection.exists()).toBe(true);
    await bodyDirection.setValue('rtl');
    await nextTick();
    expect(editor.getState().design.body.direction).toBe('rtl');
    expect(wrapper.find('[data-testid="email-canvas"]').attributes('dir')).toBe('rtl');
    expect(wrapper.find('[data-testid="email-canvas"]').attributes('style')).toContain(
      'direction: rtl',
    );

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>مرحبا</p>');
    await wrapper.find('[data-testid="prop-text-font"]').setValue('Georgia, "Times New Roman", serif');
    await wrapper.find('[data-testid="prop-text-font-weight"]').setValue('600');
    await wrapper.find('[data-testid="prop-text-font-style"]').setValue('italic');
    await wrapper.find('[data-testid="prop-text-text-transform"]').setValue('uppercase');
    await wrapper.find('[data-testid="prop-text-direction"]').setValue('auto');
    await nextTick();

    expect(selectedBlock(editor)).toMatchObject({
      type: 'text',
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontWeight: 600,
      fontStyle: 'italic',
      textTransform: 'uppercase',
      direction: 'auto',
    });
    let content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('dir')).toBe('auto');
    expect(content.attributes('style')).toContain('font-weight: 600');
    expect(content.attributes('style')).toContain('font-style: italic');
    expect(content.attributes('style')).toContain('text-transform: uppercase');
    expect(content.attributes('style')).toContain('text-align: start');

    const inlineDirection = wrapper.find('[data-testid="inline-direction"]');
    expect(inlineDirection.exists()).toBe(true);
    await inlineDirection.setValue('rtl');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({ direction: 'rtl' });
    content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('dir')).toBe('rtl');
    expect(content.attributes('style')).toContain('direction: rtl');
    expect(content.attributes('style')).toContain('text-align: right');

    const html = editor.exportHtml();
    expect(html).toContain(
      '<html lang="en" xmlns="http://www.w3.org/1999/xhtml" dir="rtl">',
    );
    expect(html).toContain('direction:rtl;word-break:break-word;"');
    expect(html).toContain('<div dir="rtl" style="');
    expect(html).toContain('font-family:Georgia, &quot;Times New Roman&quot;, serif;');
    expect(html).toContain('font-weight:600;');
    expect(html).toContain('font-style:italic;');
    expect(html).toContain('text-transform:uppercase;');
    expect(html).toContain('text-align:right;');
    expect(editor.audit()).toEqual([]);

    const roundTrip = parseDesignJson(editor.exportJson());
    expect(roundTrip.body.direction).toBe('rtl');
    expect(roundTrip.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'text',
      fontWeight: 600,
      fontStyle: 'italic',
      textTransform: 'uppercase',
      direction: 'rtl',
    });
    wrapper.unmount();
  });

  it('edits advanced typography on buttons, menus, tables and social blocks', async () => {
    const { editor, wrapper } = setup();

    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-button-href"]').setValue('https://example.com');
    await wrapper.find('[data-testid="prop-button-font-family"]').setValue(
      'Verdana, Geneva, sans-serif',
    );
    await wrapper.find('[data-testid="prop-button-line-height"]').setValue('22');
    await wrapper.find('[data-testid="prop-button-font-style"]').setValue('italic');
    await wrapper.find('[data-testid="prop-button-direction"]').setValue('rtl');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'button',
      fontFamily: 'Verdana, Geneva, sans-serif',
      lineHeight: 22,
      fontStyle: 'italic',
      direction: 'rtl',
    });
    const buttonWrap = wrapper.find('[data-block-type="button"] .omb-el-button');
    expect(buttonWrap.attributes('dir')).toBe('rtl');
    expect(buttonWrap.attributes('style')).toContain('text-align: right');
    const button = wrapper.find('[data-block-type="button"] a');
    expect(button.attributes('style')).toContain('font-family: Verdana, Geneva, sans-serif');
    expect(button.attributes('style')).toContain('line-height: 22px');
    expect(button.attributes('style')).toContain('font-style: italic');
    expect(button.attributes('style')).toContain('direction: rtl');

    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-menu-line-height"]').setValue('30');
    await wrapper.find('[data-testid="prop-menu-text-transform"]').setValue('uppercase');
    await wrapper.find('[data-testid="prop-menu-font-style"]').setValue('italic');
    await wrapper.find('[data-testid="prop-menu-direction"]').setValue('rtl');
    await wrapper.find('[data-testid="prop-menu-font"]').setValue('Georgia, "Times New Roman", serif');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'menu',
      lineHeight: 30,
      textTransform: 'uppercase',
      fontStyle: 'italic',
      direction: 'rtl',
      fontFamily: 'Georgia, "Times New Roman", serif',
    });
    const menuNav = wrapper.find('[data-block-type="menu"] nav');
    expect(menuNav.attributes('style')).toContain('line-height: 30px');
    expect(menuNav.attributes('style')).toContain('font-style: italic');
    expect(menuNav.attributes('style')).toContain('text-transform: uppercase');
    expect(menuNav.attributes('style')).toContain('direction: rtl');

    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-table-font-family"]').setValue(
      'Trebuchet MS, Helvetica, sans-serif',
    );
    await wrapper.find('[data-testid="prop-table-line-height"]').setValue('21');
    await wrapper.find('[data-testid="prop-table-letter-spacing"]').setValue('0.75');
    await wrapper.find('[data-testid="prop-table-font-weight"]').setValue('500');
    await wrapper.find('[data-testid="prop-table-header-font-weight"]').setValue('800');
    await wrapper.find('[data-testid="prop-table-text-transform"]').setValue('uppercase');
    await wrapper.find('[data-testid="prop-table-direction"]').setValue('rtl');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'table',
      fontFamily: 'Trebuchet MS, Helvetica, sans-serif',
      lineHeight: 21,
      letterSpacing: 0.75,
      fontWeight: 500,
      headerFontWeight: 800,
      textTransform: 'uppercase',
      direction: 'rtl',
    });
    const table = wrapper.find('[data-block-type="table"] table');
    expect(table.attributes('style')).toContain('Trebuchet MS');
    expect(table.attributes('style')).toContain('Helvetica, sans-serif');
    expect(table.attributes('style')).toContain('line-height: 21px');
    expect(table.attributes('style')).toContain('letter-spacing: 0.75px');
    expect(table.attributes('style')).toContain('direction: rtl');
    const headerCell = wrapper.find('[data-block-type="table"] th');
    expect(headerCell.attributes('style')).toContain('font-weight: 800');
    expect(headerCell.attributes('style')).toContain('text-align: right');
    const cell = wrapper.find('[data-block-type="table"] td');
    expect(cell.attributes('style')).toContain('font-weight: 500');

    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-social-font-family"]').setValue('Tahoma, Verdana, Segoe UI, sans-serif');
    await wrapper.find('[data-testid="prop-social-line-height"]').setValue('20');
    await wrapper.find('[data-testid="prop-social-font-weight"]').setValue('500');
    await wrapper.find('[data-testid="prop-social-letter-spacing"]').setValue('1');
    await wrapper.find('[data-testid="prop-social-text-transform"]').setValue('lowercase');
    await wrapper.find('[data-testid="prop-social-direction"]').setValue('rtl');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'social',
      fontFamily: 'Tahoma, Verdana, Segoe UI, sans-serif',
      lineHeight: 20,
      fontWeight: 500,
      letterSpacing: 1,
      textTransform: 'lowercase',
      direction: 'rtl',
    });
    const socialLink = wrapper.find('[data-block-type="social"] a');
    expect(socialLink.attributes('style')).toContain('font-family: Tahoma, Verdana');
    expect(socialLink.attributes('style')).toContain('Segoe UI');
    expect(socialLink.attributes('style')).toContain('line-height: 20px');
    expect(socialLink.attributes('style')).toContain('font-weight: 500');
    expect(socialLink.attributes('style')).toContain('letter-spacing: 1px');
    expect(socialLink.attributes('style')).toContain('text-transform: lowercase');
    expect(socialLink.attributes('style')).toContain('direction: rtl');

    const html = editor.exportHtml();
    expect(html).toContain('font-family:Verdana, Geneva, sans-serif;');
    expect(html).toContain('line-height:22px;');
    expect(html).toContain('line-height:30px;');
    expect(html).toContain('font-family:Trebuchet MS, Helvetica, sans-serif;');
    expect(html).toContain('font-weight:800;');
    expect(html).toContain('font-family:Tahoma, Verdana, Segoe UI, sans-serif;');
    expect(html).toContain('line-height:20px;');
    const typographyIssueCodes = editor
      .audit()
      .map((issue) => issue.code)
      .filter((code) =>
        ['direction', 'font', 'text-transform', 'line-height', 'letter-spacing'].some((part) =>
          code.includes(part),
        ),
      );
    expect(typographyIssueCodes).toEqual([]);
    wrapper.unmount();
  });

  it('localizes typography controls, supports dark/RTL shells and sanitizes unsafe fonts', async () => {
    const { editor, wrapper } = setup({
      localization: { locale: 'es', direction: 'rtl' },
      theme: 'dark',
    });
    const shell = wrapper.find('[data-testid="email-editor"]');
    expect(shell.attributes('dir')).toBe('rtl');
    expect(shell.classes()).toContain('is-theme-dark');

    const bodyDirection = wrapper.find('[data-testid="prop-body-direction"]');
    expect(bodyDirection.element.closest('label')?.textContent).toContain(
      'Dirección del texto',
    );
    expect(bodyDirection.findAll('option').map((option) => option.text())).toContain(
      'De derecha a izquierda',
    );
    expect(bodyDirection.findAll('option').map((option) => option.text())).toContain(
      'Automático',
    );

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    const textDirection = wrapper.find('[data-testid="prop-text-direction"]');
    expect(textDirection.element.closest('label')?.textContent).toContain('Dirección del texto');
    const fontStyle = wrapper.find('[data-testid="prop-text-font-style"]');
    expect(fontStyle.element.closest('label')?.textContent).toContain('Estilo de fuente');
    expect(fontStyle.findAll('option').map((option) => option.text())).toContain('Cursiva');
    expect(wrapper.find('[data-testid="inline-direction"]').attributes('aria-label')).toBe(
      'Dirección del texto',
    );

    const block = selectedBlock(editor);
    editor.updateBlock(block.id, {
      fontFamily: 'Arial; background:url(javascript:alert(1))',
    });
    editor.updateBody({ fontFamily: 'Arial; color:red' });
    await nextTick();
    const content = wrapper.find('[data-block-type="text"] .omb-text-content');
    expect(content.attributes('style')).toContain(
      'font-family: Arial, Helvetica, sans-serif',
    );
    expect(content.attributes('style')).not.toContain('javascript');
    const html = editor.exportHtml();
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Arial;');
    expect(html).toContain('font-family:Arial, Helvetica, sans-serif;');
    expect(editor.audit().map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['unsafe-font-family']),
    );
    wrapper.unmount();
  });
});
