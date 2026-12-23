import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { Editor, createBlock, createEmptyDesign, createRow, type CountdownBlock } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor } from '../src/index.js';
import { instantFromParts, partsInZone } from '../src/zonedTime.js';

describe('wall-clock time in a zone', () => {
  it('converts both ways, including across daylight saving', () => {
    const parts = { year: 2030, month: 12, day: 31, hour: 23, minute: 59 };
    expect(instantFromParts(parts, 'America/Lima')).toBe('2031-01-01T04:59:00Z');
    expect(partsInZone('2031-01-01T04:59:00Z', 'America/Lima')).toEqual(parts);
    expect(instantFromParts({ ...parts, month: 7, day: 1 }, 'Europe/Madrid')).toBe('2030-07-01T21:59:00Z');
    expect(instantFromParts(parts, 'UTC')).toBe('2030-12-31T23:59:00Z');
    // 02:30 does not exist on the night clocks jump forward.
    expect(instantFromParts({ year: 2030, month: 3, day: 31, hour: 2, minute: 30 }, 'Europe/Madrid')).toBe('2030-03-31T01:30:00Z');
    expect(instantFromParts(parts, 'Not/AZone')).toBe('2030-12-31T23:59:00Z');
    expect(partsInZone('soon', 'UTC')).toBeNull();
  });
});

async function setup(patch: Partial<CountdownBlock> = {}) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [
    { ...createBlock('countdown', 'c1'), targetDate: '2030-12-31T23:59:00Z', ...patch } as CountdownBlock,
  ];
  const editor = new Editor({ initialDesign: design });
  const wrapper = mount(EmailEditor, { props: { editor }, attachTo: document.body });
  editor.select({ kind: 'block', id: 'c1' });
  await flushPromises();
  const find = (id: string) => wrapper.find(`[data-testid="${id}"]`);
  const block = () => editor.getState().design.rows[0]!.columns[0]!.blocks[0] as CountdownBlock;
  return { editor, wrapper, find, block };
}

describe('countdown date picker', () => {
  it('shows a formatted date and opens a calendar on that month', async () => {
    const { find, wrapper } = await setup();
    expect(find('prop-countdown-target').text()).toContain('Dec 31, 2030');
    expect(find('picker-calendar').exists()).toBe(false);
    await find('prop-countdown-target').trigger('click');
    expect((find('picker-month').element as HTMLSelectElement).value).toBe('12');
    expect((find('picker-year').element as HTMLInputElement).value).toBe('2030');
    expect(find('picker-day-2030-12-31').attributes('aria-selected')).toBe('true');
    wrapper.unmount();
  });

  it('picks day, hour and minute', async () => {
    const { find, block, wrapper } = await setup();
    await find('prop-countdown-target').trigger('click');
    await find('picker-next').trigger('click');
    await find('picker-day-2031-01-15').trigger('click');
    await find('picker-hour').setValue('8');
    await find('picker-minute').setValue('5');
    expect(block().targetDate).toBe('2031-01-15T08:05:00Z');
    await find('picker-year').setValue('2020');
    await find('picker-month').setValue('3');
    await find('picker-day-2020-03-02').trigger('click');
    expect(block().targetDate).toBe('2020-03-02T08:05:00Z');
    wrapper.unmount();
  });

  it('keeps the clock time when the zone changes, and writes it in the email', async () => {
    const { editor, find, block, wrapper } = await setup();
    await find('prop-countdown-timezone').setValue('America/Lima');
    expect(block()).toMatchObject({ targetDate: '2031-01-01T04:59:00Z', timeZone: 'America/Lima' });
    expect(find('prop-countdown-target').text()).toContain('Dec 31, 2030');
    expect(editor.exportHtml()).toContain('Ends Dec 31, 2030, 23:59 GMT-5');
    wrapper.unmount();
  });

  it('moves with the keyboard and closes with Escape', async () => {
    const { find, block, wrapper } = await setup();
    await find('prop-countdown-target').trigger('click');
    await flushPromises();
    await find('picker-day-2030-12-31').trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(document.activeElement?.getAttribute('data-testid')).toBe('picker-day-2031-01-01');
    await find('picker-day-2031-01-01').trigger('keydown', { key: 'ArrowDown' });
    await find('picker-day-2031-01-08').trigger('click');
    expect(block().targetDate).toBe('2031-01-08T23:59:00Z');
    await find('picker-day-2031-01-08').trigger('keydown', { key: 'Escape' });
    expect(find('picker-calendar').exists()).toBe(false);
    wrapper.unmount();
  });

  it('offers to choose a date when the stored one is unreadable', async () => {
    const { find, wrapper } = await setup({ targetDate: 'soon' });
    expect(find('prop-countdown-target').text()).toContain('Choose a date');
    wrapper.unmount();
  });

  it('starts new countdowns in the computer time zone', () => {
    const editor = createBrowserEditor();
    const row = editor.addRow(1);
    const added = editor.addBlock('countdown', { rowId: row.id, columnId: row.columns[0]!.id });
    expect((added as CountdownBlock).timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });
});
