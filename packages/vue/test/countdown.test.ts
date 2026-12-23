import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import type { CountdownBlock, EditorConfiguration } from '@openmailbuilder/core';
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

function countdownBlock(editor: ReturnType<typeof createBrowserEditor>): CountdownBlock {
  const block = editor.getState().design.rows[0]?.columns[0]?.blocks[0];
  if (!block || block.type !== 'countdown') throw new Error('expected countdown block');
  return block;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('countdown block UI', () => {
  it('renders a live countdown, ticks every second, expires and cleans up its timer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const { wrapper } = setup();

    expect(wrapper.find('[data-testid="palette-countdown"]').exists()).toBe(true);
    await wrapper.find('[data-testid="palette-countdown"]').trigger('click');
    await nextTick();

    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain(
      'Countdown settings',
    );
    let view = wrapper.find('[data-testid="block-countdown"]');
    expect(view.exists()).toBe(true);
    expect(view.attributes('role')).toBe('timer');
    expect(view.attributes('aria-label')).toMatch(/^Countdown timer: /);
    for (const unit of ['days', 'hours', 'minutes', 'seconds']) {
      expect(wrapper.find(`[data-testid="countdown-${unit}"]`).exists(), unit).toBe(true);
    }
    expect(wrapper.findAll('[data-testid="countdown-label"]').map((node) => node.text())).toEqual([
      'Days',
      'Hours',
      'Minutes',
      'Seconds',
    ]);

    await wrapper.find('[data-testid="prop-countdown-target"]').setValue('2030-01-01T00:01:05Z');
    await nextTick();
    expect(wrapper.find('[data-testid="countdown-days"]').text()).toContain('00');
    expect(wrapper.find('[data-testid="countdown-hours"]').text()).toContain('00');
    expect(wrapper.find('[data-testid="countdown-minutes"]').text()).toContain('01');
    expect(wrapper.find('[data-testid="countdown-seconds"]').text()).toContain('05');
    expect(view.attributes('aria-label')).toBe(
      'Countdown timer: 00 Days, 00 Hours, 01 Minutes, 05 Seconds',
    );

    vi.advanceTimersByTime(1000);
    await nextTick();
    expect(wrapper.find('[data-testid="countdown-seconds"]').text()).toContain('04');

    await wrapper.find('[data-testid="prop-countdown-target"]').setValue('2029-12-31T23:59:59Z');
    await nextTick();
    view = wrapper.find('[data-testid="block-countdown"]');
    expect(view.attributes('role')).toBe('status');
    expect(view.attributes('aria-label')).toBe('Countdown timer: The countdown has ended');
    expect(wrapper.find('[data-testid="countdown-completed"]').text()).toBe(
      'The countdown has ended',
    );

    await wrapper.find('[data-testid="prop-countdown-completed"]').setValue('The offer ended');
    await nextTick();
    expect(wrapper.find('[data-testid="countdown-completed"]').text()).toBe('The offer ended');
    expect(wrapper.find('[data-testid="block-countdown"]').attributes('aria-label')).toBe(
      'Countdown timer: The offer ended',
    );

    wrapper.unmount();
    expect(clearSpy).toHaveBeenCalled();
  });

  it('updates units, labels, completed text, styling, export, preview and layers', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-countdown"]').trigger('click');
    await nextTick();

    expect(wrapper.find('[data-testid="prop-countdown-target"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-countdown-unit-days"]').exists()).toBe(true);
    expect(countdownBlock(editor).units).toEqual(['days', 'hours', 'minutes', 'seconds']);

    await wrapper.find('[data-testid="prop-countdown-unit-days"]').setValue(false);
    await wrapper.find('[data-testid="prop-countdown-unit-seconds"]').setValue(false);
    await nextTick();
    expect(countdownBlock(editor).units).toEqual(['hours', 'minutes']);
    expect(wrapper.find('[data-testid="countdown-days"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="countdown-seconds"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="countdown-hours"]').exists()).toBe(true);

    await wrapper.find('[data-testid="prop-countdown-hours-label"]').setValue('H');
    await wrapper.find('[data-testid="prop-countdown-minutes-label"]').setValue('M');
    await wrapper.find('[data-testid="prop-countdown-days-label"]').setValue('D');
    await nextTick();
    expect(countdownBlock(editor)).toMatchObject({
      hoursLabel: 'H',
      minutesLabel: 'M',
      daysLabel: 'D',
    });
    expect(wrapper.findAll('[data-testid="countdown-label"]').map((node) => node.text())).toEqual([
      'H',
      'M',
    ]);

    await wrapper.find('[data-testid="prop-countdown-show-labels"]').setValue(false);
    await nextTick();
    expect(countdownBlock(editor).showLabels).toBe(false);
    expect(wrapper.findAll('[data-testid="countdown-label"]')).toHaveLength(0);
    expect(wrapper.find('[data-testid="prop-countdown-hours-label"]').exists()).toBe(false);
    await wrapper.find('[data-testid="prop-countdown-show-labels"]').setValue(true);
    await nextTick();
    expect(wrapper.findAll('[data-testid="countdown-label"]')).toHaveLength(2);

    await wrapper.find('[data-testid="prop-countdown-completed"]').setValue('Sale ended');
    await wrapper.find('[data-testid="prop-countdown-align"]').setValue('left');
    await wrapper.find('[data-testid="prop-countdown-direction"]').setValue('rtl');
    await wrapper.find('[data-testid="prop-countdown-font-family"]').setValue(
      'Georgia, "Times New Roman", serif',
    );
    await wrapper.find('[data-testid="prop-countdown-font-size"]').setValue('32');
    await wrapper.find('[data-testid="prop-countdown-font-weight"]').setValue('800');
    await wrapper.find('[data-testid="prop-countdown-line-height"]').setValue('40');
    await wrapper.find('[data-testid="prop-countdown-letter-spacing"]').setValue('1');
    await wrapper.find('[data-testid="prop-countdown-label-size"]').setValue('14');
    await wrapper.find('[data-testid="prop-countdown-label-font-weight"]').setValue('700');
    await wrapper.find('[data-testid="prop-countdown-color"]').setValue('#111111');
    await wrapper.find('[data-testid="prop-countdown-label-color"]').setValue('#222222');
    await wrapper.find('[data-testid="prop-countdown-cell-bg"]').setValue('#f8fafc');
    await wrapper.find('[data-testid="prop-countdown-cell-border"]').setValue('#333333');
    await wrapper.find('[data-testid="prop-countdown-cell-radius"]').setValue('4');
    await wrapper.find('[data-testid="prop-countdown-cell-gap"]').setValue('12');
    await wrapper.find('[data-testid="prop-countdown-cell-padding"]').setValue('6');
    await nextTick();

    expect(countdownBlock(editor)).toMatchObject({
      completedText: 'Sale ended',
      align: 'left',
      direction: 'rtl',
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontSize: 32,
      fontWeight: 800,
      lineHeight: 40,
      letterSpacing: 1,
      labelFontSize: 14,
      labelFontWeight: 700,
      color: '#111111',
      labelColor: '#222222',
      cellBackgroundColor: '#f8fafc',
      cellBorderColor: '#333333',
      cellBorderRadius: 4,
      cellGap: 12,
      cellPadding: 6,
    });

    const view = wrapper.find('[data-testid="block-countdown"]');
    expect(view.attributes('dir')).toBe('rtl');
    expect(view.attributes('style')).toContain('text-align: right');
    expect(view.attributes('style')).toContain('direction: rtl');
    const cells = wrapper.find('.omb-countdown-cells');
    expect(cells.attributes('style')).toContain('justify-content: flex-start');
    expect(cells.attributes('style')).toContain('direction: rtl');
    const cell = wrapper.find('[data-testid="countdown-hours"]');
    expect(cell.attributes('style')).toContain('background-color');
    expect(cell.attributes('style')).toContain('border-radius: 4px');
    expect(cell.attributes('style')).toContain('padding: 6px 10px');
    expect(cell.attributes('style')).toContain('margin: 0px 6px');
    expect(cell.attributes('style')).toContain('Georgia');
    const value = cell.find('[data-testid="countdown-value"]');
    expect(value.attributes('style')).toContain('font-size: 32px');
    expect(value.attributes('style')).toContain('font-weight: 800');
    expect(value.attributes('style')).toContain('line-height: 40px');
    expect(value.attributes('style')).toContain('letter-spacing: 1px');
    const label = cell.find('[data-testid="countdown-label"]');
    expect(label.attributes('style')).toContain('font-size: 14px');
    expect(label.attributes('style')).toContain('font-weight: 700');

    expect(wrapper.find('[data-testid="brand-state-countdown-color"]').text()).toBe('Overridden');
    await wrapper.find('[data-testid="brand-reset-countdown-color"]').trigger('click');
    await nextTick();
    expect(countdownBlock(editor).color).toBe('#0f766e');
    expect(wrapper.find('[data-testid="brand-state-countdown-color"]').text()).toBe('Inherited');

    const html = editor.exportHtml();
    expect(html).toContain('role="timer"');
    expect(html).toContain('data-omb-countdown-units="hours,minutes"');
    expect(html).toContain('>H</div>');
    expect(html).toContain('>M</div>');
    expect(html).toContain('font-weight:800');
    expect(html).toContain('letter-spacing:1px');
    expect(html).toMatch(/\d+ H, \d+ M/);
    expect(editor.exportText()).toMatch(/\d+ H, \d+ M/);

    await wrapper.find('[data-testid="preview-btn"]').trigger('click');
    await nextTick();
    const srcdoc = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc') ?? '';
    expect(srcdoc).toContain('role="timer"');
    expect(srcdoc).toContain('data-omb-countdown-units="hours,minutes"');
    expect(srcdoc).toContain('>H</div>');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    await nextTick();
    const blockId = countdownBlock(editor).id;
    expect(wrapper.find(`[data-testid="layer-block-${blockId}"]`).text()).toContain(
      'Countdown · 2035-01-01T00:00:00Z',
    );
    wrapper.unmount();
  });

  it('localizes countdown controls and keeps them usable in dark, Spanish and RTL shells', async () => {
    const spanish = setup({ theme: 'dark', localization: { locale: 'es' } });
    const shell = spanish.wrapper.find('[data-testid="email-editor"]');
    expect(shell.classes()).toContain('is-theme-dark');
    const palette = spanish.wrapper.find('[data-testid="palette-countdown"]');
    expect(palette.text()).toContain('Cuenta regresiva');
    await palette.trigger('click');
    await nextTick();
    const panel = spanish.wrapper.find('[data-testid="properties-panel"]');
    expect(panel.text()).toContain('Ajustes de Cuenta regresiva');
    expect(
      spanish.wrapper.find('[data-testid="prop-countdown-target"]').element.parentElement!
        .textContent,
    ).toContain('Fecha y hora de destino');
    expect(
      spanish.wrapper.find('[data-testid="prop-countdown-unit-days"]').element.parentElement!
        .textContent,
    ).toContain('Días');
    expect(
      spanish.wrapper.find('[data-testid="prop-countdown-unit-seconds"]').element.parentElement!
        .textContent,
    ).toContain('Segundos');
    expect(
      spanish.wrapper.find('[data-testid="prop-countdown-completed"]').attributes('placeholder'),
    ).toBe('Se muestra después de la fecha de destino');
    const view = spanish.wrapper.find('[data-testid="block-countdown"]');
    expect(view.attributes('aria-label')).toContain('Temporizador de cuenta regresiva:');
    spanish.wrapper.unmount();

    const rtl = setup({ localization: { locale: 'ar' } });
    expect(rtl.wrapper.find('[data-testid="email-editor"]').attributes('dir')).toBe('rtl');
    await rtl.wrapper.find('[data-testid="palette-countdown"]').trigger('click');
    await nextTick();
    expect(rtl.wrapper.find('[data-testid="block-countdown"]').attributes('dir')).toBeUndefined();
    const direction = rtl.wrapper.find('[data-testid="prop-countdown-direction"]');
    await direction.setValue('rtl');
    await nextTick();
    const rtlView = rtl.wrapper.find('[data-testid="block-countdown"]');
    expect(rtlView.attributes('dir')).toBe('rtl');
    expect(rtlView.attributes('style')).toContain('direction: rtl');
    expect(rtl.wrapper.find('.omb-countdown-cells').attributes('style')).toContain(
      'direction: rtl',
    );
    rtl.wrapper.unmount();
  });
});
