import { describe, expect, it, vi } from 'vitest';
import {
  COUNTDOWN_UNITS,
  DEFAULT_BRAND_KIT,
  DEFAULT_COUNTDOWN_COMPLETED_TEXT,
  DEFAULT_COUNTDOWN_LABELS,
  DEFAULT_COUNTDOWN_TARGET_DATE,
  DesignValidationError,
  Editor,
  addBlock,
  addRow,
  applyBrandToBlock,
  auditDesign,
  calculateCountdown,
  countdownBlockState,
  countdownLabelField,
  countdownUnitLabel,
  createBlock,
  createEmptyDesign,
  createRow,
  formatCountdownValue,
  isValidCountdownTarget,
  parseCountdownTarget,
  parseDesign,
  parseDesignJson,
  propagateBrandChange,
  renderEmailHtml,
  renderEmailText,
  resolveCountdownCompletedText,
  resolveCountdownNow,
  resolveCountdownUnits,
  validateCountdownUnits,
  type CountdownBlock,
  type Design,
} from '../src/index.js';

const NOW = '2030-01-01T00:00:00Z';
const FUTURE = '2030-01-02T01:02:03Z';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

function firstBlock(design: Design): CountdownBlock {
  const block = design.rows[0]!.columns[0]!.blocks[0]!;
  if (block.type !== 'countdown') throw new Error('expected countdown block');
  return block;
}

function countdownCodes(
  patch: Partial<CountdownBlock> & Record<string, unknown>,
): string[] {
  const design = designWithBlock({ ...createBlock('countdown', 'c1'), ...patch } as CountdownBlock);
  return auditDesign(design)
    .filter((issue) => issue.blockId === 'c1')
    .map((issue) => issue.code);
}

describe('countdown parsing and calculation', () => {
  it('parses ISO 8601 date-only, datetime and offset values as deterministic UTC', () => {
    expect(parseCountdownTarget('2030-01-02')!.toISOString()).toBe('2030-01-02T00:00:00.000Z');
    expect(parseCountdownTarget('2030-01-02T03:04:05Z')!.toISOString()).toBe(
      '2030-01-02T03:04:05.000Z',
    );
    expect(parseCountdownTarget('2030-01-02T03:04')!.toISOString()).toBe(
      '2030-01-02T03:04:00.000Z',
    );
    expect(parseCountdownTarget('2030-01-02T03:04:05.5+02:00')!.toISOString()).toBe(
      '2030-01-02T01:04:05.500Z',
    );
    expect(parseCountdownTarget('2030-01-01T20:00:00-05:30')!.toISOString()).toBe(
      '2030-01-02T01:30:00.000Z',
    );
    expect(parseCountdownTarget('  2032-02-29  ')!.toISOString()).toBe(
      '2032-02-29T00:00:00.000Z',
    );
    expect(isValidCountdownTarget('2030-01-02')).toBe(true);
    expect(isValidCountdownTarget('2030-01-02T03:04:05+0200')).toBe(true);
  });

  it('rejects malformed, out-of-range and non-string targets', () => {
    for (const value of [
      '',
      'not-a-date',
      '2030-02-30',
      '2031-02-29',
      '2030-13-01',
      '2030-00-01',
      '2030-01-01T24:00:00Z',
      '2030-01-01T00:60:00Z',
      '2030-01-01T00:00:00+25:00',
      '2030-01-01T00:00:00+02:60',
      '2030-01-01 00:00:00',
      42,
      null,
      undefined,
    ]) {
      expect(parseCountdownTarget(value), String(value)).toBeNull();
      expect(isValidCountdownTarget(value), String(value)).toBe(false);
    }
  });

  it('calculates floored remaining segments and expires at the target instant', () => {
    expect(calculateCountdown(FUTURE, NOW)).toEqual({
      expired: false,
      totalSeconds: 90123,
      days: 1,
      hours: 1,
      minutes: 2,
      seconds: 3,
    });
    const target = Date.parse(FUTURE);
    expect(calculateCountdown(target, target - 500)).toEqual({
      expired: false,
      totalSeconds: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
    expect(calculateCountdown(target, new Date(target - 1000))).toMatchObject({
      expired: false,
      seconds: 1,
    });
    expect(calculateCountdown(target, target)).toEqual({
      expired: true,
      totalSeconds: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
    expect(calculateCountdown(target, target + 1).expired).toBe(true);
    expect(calculateCountdown('bad-target', NOW).expired).toBe(true);
  });

  it('resolves render reference times with a deterministic fallback', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    try {
      expect(resolveCountdownNow(new Date(NOW))).toBe(Date.parse(NOW));
      expect(resolveCountdownNow(1234)).toBe(1234);
      expect(resolveCountdownNow(NOW)).toBe(Date.parse(NOW));
      expect(resolveCountdownNow('2030-01-02T03:04:05+02:00')).toBe(
        Date.parse('2030-01-02T01:04:05Z'),
      );
      expect(resolveCountdownNow()).toBe(1_700_000_000_000);
      expect(resolveCountdownNow(Number.NaN)).toBe(1_700_000_000_000);
      expect(resolveCountdownNow('garbage')).toBe(1_700_000_000_000);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('countdown state helpers', () => {
  it('exposes canonical units, labels and fallbacks', () => {
    expect(COUNTDOWN_UNITS).toEqual(['days', 'hours', 'minutes', 'seconds']);
    expect(DEFAULT_COUNTDOWN_LABELS).toEqual({
      days: 'Days',
      hours: 'Hours',
      minutes: 'Minutes',
      seconds: 'Seconds',
    });
    expect(resolveCountdownUnits()).toEqual([...COUNTDOWN_UNITS]);
    expect(resolveCountdownUnits(['seconds', 'days', 'seconds', 'weeks'])).toEqual([
      'days',
      'seconds',
    ]);
    expect(resolveCountdownUnits([])).toEqual([]);
    expect(resolveCountdownUnits(null)).toEqual([...COUNTDOWN_UNITS]);

    expect(countdownLabelField('minutes')).toBe('minutesLabel');
    expect(countdownUnitLabel({}, 'days')).toBe('Days');
    expect(countdownUnitLabel({ daysLabel: '  Tage  ' }, 'days')).toBe('Tage');
    expect(countdownUnitLabel({ daysLabel: '   ' }, 'days')).toBe('Days');

    expect(formatCountdownValue(5)).toBe('05');
    expect(formatCountdownValue(123)).toBe('123');
    expect(formatCountdownValue(-1)).toBe('00');
    expect(formatCountdownValue(Number.NaN)).toBe('00');

    expect(resolveCountdownCompletedText()).toBe(DEFAULT_COUNTDOWN_COMPLETED_TEXT);
    expect(resolveCountdownCompletedText({ completedText: '  Bye  ' })).toBe('Bye');
    expect(resolveCountdownCompletedText({ completedText: '   ' })).toBe(
      DEFAULT_COUNTDOWN_COMPLETED_TEXT,
    );
  });

  it('builds active and expired countdown states in canonical order', () => {
    const block = {
      ...createBlock('countdown', 'c1'),
      targetDate: FUTURE,
      units: ['seconds', 'days'] as CountdownBlock['units'],
      daysLabel: 'Tage',
      completedText: 'Ended <now>',
    };
    const active = countdownBlockState(block, NOW);
    expect(active.expired).toBe(false);
    expect(active.segments).toEqual([
      { unit: 'days', numeric: 1, value: '01', label: 'Tage' },
      { unit: 'seconds', numeric: 3, value: '03', label: 'Seconds' },
    ]);
    expect(active.text).toBe('01 Tage, 03 Seconds');
    expect(active.completedText).toBe('Ended <now>');

    expect(countdownBlockState(block, '2030-01-03T00:00:00Z')).toEqual({
      expired: true,
      segments: [],
      text: 'Ended <now>',
      completedText: 'Ended <now>',
    });
    expect(
      countdownBlockState({ ...block, completedText: '   ' }, '2030-01-03T00:00:00Z').text,
    ).toBe(DEFAULT_COUNTDOWN_COMPLETED_TEXT);
  });
});

describe('countdown block creation, validation and exports', () => {
  it('creates a countdown block with accessible defaults', () => {
    const block = createBlock('countdown', 'c1');
    expect(block).toMatchObject({
      id: 'c1',
      type: 'countdown',
      targetDate: DEFAULT_COUNTDOWN_TARGET_DATE,
      units: [...COUNTDOWN_UNITS],
      showLabels: true,
      completedText: DEFAULT_COUNTDOWN_COMPLETED_TEXT,
      align: 'center',
      color: '#0f766e',
      labelColor: '#475569',
      backgroundColor: 'transparent',
      cellBackgroundColor: '#f1f5f9',
      cellBorderColor: '#cbd5e1',
      cellBorderRadius: 8,
      cellPadding: 10,
      cellGap: 8,
      fontSize: 28,
      labelFontSize: 12,
      fontWeight: 700,
      labelFontWeight: 600,
      padding: { top: 8, right: 8, bottom: 8, left: 8 },
    });
    expect(block.backgroundImage).toBeUndefined();
    expect(block.backgroundGradient).toBeUndefined();
  });

  it('validates countdown units and preserves all options through JSON round-trips', () => {
    expect(() => validateCountdownUnits([], 'custom.units')).not.toThrow();
    expect(() => validateCountdownUnits('days', 'custom.units')).toThrow(
      'custom.units must be an array',
    );
    expect(() => validateCountdownUnits(['weeks'], 'custom.units')).toThrow(
      'custom.units[0] is not supported: weeks',
    );
    expect(() => validateCountdownUnits(['days', 'days'], 'custom.units')).toThrow(
      'custom.units contains duplicate unit: days',
    );

    const design = designWithBlock({
      ...createBlock('countdown', 'c1'),
      targetDate: FUTURE,
      units: ['hours', 'days'],
      showLabels: false,
      daysLabel: 'Tage',
      hoursLabel: 'Stunden',
      minutesLabel: 'Minuten',
      secondsLabel: 'Sekunden',
      completedText: 'Over <now>',
      align: 'left',
      color: '#111111',
      labelColor: '#222222',
      backgroundColor: '#333333',
      backgroundImage: { url: 'https://example.com/countdown.png' },
      backgroundGradient: { type: 'linear', stops: [{ color: '#ffffff' }, { color: '#000000' }] },
      cellBackgroundColor: '#444444',
      cellBorderColor: '#555555',
      cellBorderRadius: 4,
      cellPadding: 6,
      cellGap: 12,
      fontSize: 20,
      labelFontSize: 10,
      fontFamily: 'Georgia, serif',
      fontWeight: 800,
      labelFontWeight: 500,
      letterSpacing: 1.5,
      lineHeight: 28,
      direction: 'rtl',
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: '#666666',
      borderRadius: 10,
      padding: { top: 1, right: 2, bottom: 3, left: 4 },
    });
    const parsed = parseDesignJson(JSON.stringify(design));
    const block = firstBlock(parsed);
    expect(block).toEqual(firstBlock(design));
    expect(block.units).toEqual(['hours', 'days']);
    expect(block.backgroundImage).toEqual({ url: 'https://example.com/countdown.png' });
  });

  it('rejects malformed countdown fields with targeted validation errors', () => {
    const design = designWithBlock(createBlock('countdown', 'c1'));
    const row = design.rows[0]!;
    const column = row.columns[0]!;
    const block = column.blocks[0]!;
    const withPatch = (patch: Record<string, unknown>) =>
      parseDesign({
        ...design,
        rows: [{ ...row, columns: [{ ...column, blocks: [{ ...block, ...patch }] }] }],
      });

    expect(() => withPatch({ targetDate: 42 })).toThrow('targetDate must be a string');
    expect(() => withPatch({ units: 'days' })).toThrow('units must be an array');
    expect(() => withPatch({ units: ['weeks'] })).toThrow('units[0] is not supported: weeks');
    expect(() => withPatch({ units: ['days', 'days'] })).toThrow('duplicate unit: days');
    expect(() => withPatch({ showLabels: 'yes' })).toThrow('showLabels must be a boolean');
    expect(() => withPatch({ daysLabel: 1 })).toThrow('daysLabel must be a string');
    expect(() => withPatch({ hoursLabel: 1 })).toThrow('hoursLabel must be a string');
    expect(() => withPatch({ minutesLabel: 1 })).toThrow('minutesLabel must be a string');
    expect(() => withPatch({ secondsLabel: 1 })).toThrow('secondsLabel must be a string');
    expect(() => withPatch({ completedText: 1 })).toThrow('completedText must be a string');
    expect(() => withPatch({ align: 'justify' })).toThrow('align must be left, center or right');
    expect(() => withPatch({ color: 1 })).toThrow('color must be a string');
    expect(() => withPatch({ labelColor: 1 })).toThrow('labelColor must be a string');
    expect(() => withPatch({ cellBackgroundColor: 1 })).toThrow(
      'cellBackgroundColor must be a string',
    );
    expect(() => withPatch({ cellBorderColor: 1 })).toThrow('cellBorderColor must be a string');
    expect(() => withPatch({ cellBorderRadius: -1 })).toThrow(
      'cellBorderRadius must be non-negative',
    );
    expect(() => withPatch({ cellPadding: -1 })).toThrow('cellPadding must be non-negative');
    expect(() => withPatch({ cellGap: -1 })).toThrow('cellGap must be non-negative');
    expect(() => withPatch({ fontSize: 0 })).toThrow('fontSize must be positive');
    expect(() => withPatch({ labelFontSize: 0 })).toThrow('labelFontSize must be positive');
    expect(() => withPatch({ fontWeight: 0 })).toThrow(
      'fontWeight must be a finite number between 1 and 1000',
    );
    expect(() => withPatch({ labelFontWeight: 1001 })).toThrow(
      'labelFontWeight must be a finite number between 1 and 1000',
    );
    expect(() => withPatch({ lineHeight: 0 })).toThrow(
      'lineHeight must be a positive finite number',
    );
    expect(() => withPatch({ direction: 'up' })).toThrow('direction must be ltr, rtl or auto');
    expect(() => withPatch({ padding: null })).toThrow('padding must be an object');
    expect(() => withPatch({ fontSize: '28' })).toThrow(DesignValidationError);
  });
});

describe('countdown rendering, plain text and audit', () => {
  it('renders active countdown markup with deterministic values and escaped labels', () => {
    const design = designWithBlock({
      ...createBlock('countdown', 'c1'),
      targetDate: FUTURE,
      daysLabel: 'Tage <b>',
      hoursLabel: 'Stunden',
      minutesLabel: 'Minuten',
      secondsLabel: 'Sekunden',
    });
    const html = renderEmailHtml(design, { now: NOW });
    expect(html).toContain(`data-omb-countdown="${FUTURE}"`);
    expect(html).toContain('data-omb-countdown-state="active"');
    expect(html).toContain('data-omb-countdown-units="days,hours,minutes,seconds"');
    expect(html).toContain('role="timer"');
    expect(html).toContain('aria-label="01 Tage &lt;b&gt;, 01 Stunden, 02 Minuten, 03 Sekunden"');
    expect(html).toContain('>01</div>');
    expect(html).toContain('>02</div>');
    expect(html).toContain('>03</div>');
    expect(html).toContain('>Tage &lt;b&gt;</div>');
    expect(html).toContain('background-color:#f1f5f9');
    expect(html).toContain('bgcolor="#f1f5f9"');
    expect(html).toContain('border:1px solid #cbd5e1');
    expect(html).toContain('border-radius:8px');
    expect(html).toContain('padding:10px 14px');
  });

  it('renders countdown styles, direction, hidden labels and sanitized inputs', () => {
    const design = designWithBlock({
      ...createBlock('countdown', 'c2'),
      targetDate: FUTURE,
      units: ['seconds', 'days'],
      showLabels: false,
      align: 'left',
      direction: 'rtl',
      color: '#111111',
      labelColor: '#222222',
      backgroundColor: '#f8fafc',
      cellBackgroundColor: '#333333',
      cellBorderColor: '#444444',
      cellBorderRadius: 0,
      cellGap: 12,
      cellPadding: 6,
      fontSize: 20,
      labelFontSize: 10,
      fontWeight: 800,
      labelFontWeight: 500,
      lineHeight: 28,
      letterSpacing: 1.5,
      fontFamily: 'Georgia, serif',
    });
    const html = renderEmailHtml(design, { now: NOW });
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('text-align:right');
    expect(html).toContain('direction:rtl;');
    expect(html).toContain('letter-spacing:1.5px');
    expect(html).toContain('background-color:#f8fafc');
    expect(html).toContain('background-color:#333333');
    expect(html).toContain('border:1px solid #444444');
    expect(html).toContain('padding:6px 10px');
    expect(html).toContain('padding:0 6px');
    expect(html).toContain('font-size:20px');
    expect(html).toContain('font-weight:800');
    expect(html).toContain('line-height:28px');
    expect(html).toContain('font-family:Georgia, serif');
    expect(html).toContain('aria-label="01 Days, 03 Seconds"');
    expect(html).not.toContain('>Days</div>');
    expect(html).not.toContain('padding-top:4px');
    expect(html).not.toContain('border-radius:8px');

    const unsafe = renderEmailHtml(
      designWithBlock({
        ...createBlock('countdown', 'c3'),
        targetDate: FUTURE,
        color: 'red;background:url(x)',
        labelColor: 'bad;color',
        cellBackgroundColor: 'bad;color',
        cellBorderColor: 'bad;color',
        fontFamily: 'Arial; color:red',
      }),
      { now: NOW },
    );
    expect(unsafe).not.toContain('bad;color');
    expect(unsafe).not.toContain('red;background');
    expect(unsafe).not.toContain('url(x)');
    expect(unsafe).toContain('color:#1e293b');
    expect(unsafe).toContain('font-family:Arial, Helvetica, sans-serif');
  });

  it('renders the expired completed message as a status and falls back locally', () => {
    const design = designWithBlock({
      ...createBlock('countdown', 'c1'),
      targetDate: NOW,
      completedText: 'Sale <ended> & done',
      fontSize: 18,
      color: '#111111',
    });
    const html = renderEmailHtml(design, { now: NOW });
    expect(html).toContain('data-omb-countdown-state="expired"');
    expect(html).toContain('role="status"');
    expect(html).toContain('Sale &lt;ended&gt; &amp; done');
    expect(html).toContain('aria-label="Sale &lt;ended&gt; &amp; done"');
    expect(html).toContain('font-size:18px');
    expect(html).not.toContain('role="timer"');
    expect(html).not.toContain('data-omb-countdown-units');

    const fallback = renderEmailHtml(
      designWithBlock({
        ...createBlock('countdown', 'c2'),
        targetDate: NOW,
        completedText: '   ',
      }),
      { now: NOW },
    );
    expect(fallback).toContain(DEFAULT_COUNTDOWN_COMPLETED_TEXT);
  });

  it('exports deterministic plain text and forwards the render reference through the editor', () => {
    const design = designWithBlock({
      ...createBlock('countdown', 'c1'),
      targetDate: FUTURE,
      units: ['days', 'seconds'],
      daysLabel: 'Tage',
      completedText: 'Expired!',
    });
    expect(renderEmailText(design, { now: NOW })).toBe('01 Tage, 03 Seconds');
    expect(renderEmailText(design, { now: '2030-02-01T00:00:00Z' })).toBe('Expired!');

    const editor = new Editor({ idGenerator: (prefix) => `${prefix}-1` });
    const row = editor.addRow(1);
    const block = editor.addBlock('countdown', { rowId: row.id, columnId: row.columns[0]!.id });
    editor.updateBlock(block.id, {
      targetDate: FUTURE,
      units: ['days', 'seconds'],
      daysLabel: 'Tage',
      completedText: 'Expired!',
    });
    expect(editor.exportHtml({ now: NOW })).toContain('role="timer"');
    expect(editor.exportHtml({ now: NOW })).toContain('aria-label="01 Tage, 03 Seconds"');
    expect(editor.exportHtml({ now: NOW })).toContain('data-omb-countdown-state="active"');
    expect(editor.exportHtml({ now: FUTURE })).toContain('role="status"');
    expect(editor.exportText({ now: NOW })).toBe('01 Tage, 03 Seconds');
    expect(editor.exportText({ now: FUTURE })).toBe('Expired!');

    const json = editor.exportJson();
    expect(json).toContain('"type": "countdown"');
    const imported = new Editor();
    imported.importJson(json);
    expect(imported.getState().design.rows[0]!.columns[0]!.blocks[0]).toEqual(firstBlock(editor.getState().design));
  });

  it('audits countdown targets, units, labels, colors, alignment and typography', () => {
    expect(countdownCodes({})).toEqual([]);
    expect(countdownCodes({ targetDate: '   ' })).toContain('countdown-missing-target');
    expect(countdownCodes({ targetDate: '2030-02-30' })).toContain('countdown-invalid-target');
    expect(countdownCodes({ units: 'days' as unknown as CountdownBlock['units'] })).toContain(
      'invalid-countdown-units',
    );
    expect(countdownCodes({ units: [] })).toContain('countdown-empty-units');
    expect(countdownCodes({ units: ['weeks'] as unknown as CountdownBlock['units'] })).toContain(
      'invalid-countdown-unit',
    );
    expect(countdownCodes({ units: ['days', 'days'] })).toContain('duplicate-countdown-unit');
    expect(countdownCodes({ daysLabel: 1 as unknown as string })).toContain(
      'invalid-countdown-label',
    );
    expect(countdownCodes({ showLabels: 'yes' as unknown as boolean })).toContain(
      'invalid-countdown-show-labels',
    );
    expect(countdownCodes({ completedText: 5 as unknown as string })).toContain(
      'invalid-countdown-completed-text',
    );
    expect(countdownCodes({ daysLabel: 'Time', hoursLabel: 'time' })).toContain(
      'duplicate-countdown-label',
    );
    expect(countdownCodes({ daysLabel: 'Time', hoursLabel: 'time', showLabels: false })).not.toContain(
      'duplicate-countdown-label',
    );
    expect(countdownCodes({ color: 'bad;color' })).toContain('unsafe-countdown-color');
    expect(countdownCodes({ cellBorderColor: 'bad;color' })).toContain('unsafe-countdown-color');
    expect(countdownCodes({ align: 'justify' as never })).toContain('invalid-countdown-align');
    expect(countdownCodes({ cellBorderRadius: -1 })).toContain('invalid-countdown-style');
    expect(countdownCodes({ cellPadding: -1 })).toContain('invalid-countdown-style');
    expect(countdownCodes({ cellGap: Number.NaN })).toContain('invalid-countdown-style');
    expect(countdownCodes({ fontSize: 0 })).toContain('invalid-countdown-style');
    expect(countdownCodes({ labelFontSize: 0 })).toContain('invalid-countdown-style');
    expect(
      countdownCodes({ direction: 'up' as never, fontWeight: 0, lineHeight: 0 }),
    ).toEqual(expect.arrayContaining(['invalid-text-direction', 'invalid-font-weight', 'invalid-line-height']));

    const contextDesign = designWithBlock({
      ...createBlock('countdown', 'c1'),
      color: 'bad;color',
    });
    expect(auditDesign(contextDesign)).toContainEqual(
      expect.objectContaining({
        code: 'unsafe-countdown-color',
        severity: 'error',
        rowId: 'r1',
        columnId: contextDesign.rows[0]!.columns[0]!.id,
        blockId: 'c1',
      }),
    );
  });
});

describe('countdown brand integration', () => {
  it('applies brand defaults to new countdown blocks', () => {
    const applied = applyBrandToBlock(createBlock('countdown', 'c1'), {
      ...DEFAULT_BRAND_KIT,
      primaryColor: '#ef4444',
      textColor: '#334155',
      secondaryColor: '#64748b',
      fontFamily: 'Georgia, serif',
      blockPadding: 14,
    }) as CountdownBlock;
    expect(applied).toMatchObject({
      color: '#ef4444',
      labelColor: '#334155',
      cellBorderColor: '#64748b',
      fontFamily: 'Georgia, serif',
      padding: { top: 14, right: 14, bottom: 14, left: 14 },
    });

    const editor = new Editor({
      config: {
        brandKit: {
          primaryColor: '#dc2626',
          secondaryColor: '#94a3b8',
          textColor: '#111827',
          fontFamily: 'Georgia, serif',
          blockPadding: 10,
        },
      },
    });
    const row = editor.addRow(1);
    const block = editor.addBlock('countdown', {
      rowId: row.id,
      columnId: row.columns[0]!.id,
    });
    expect(block).toMatchObject({
      color: '#dc2626',
      labelColor: '#111827',
      cellBorderColor: '#94a3b8',
      fontFamily: 'Georgia, serif',
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
  });

  it('propagates brand changes to inherited countdown styles while preserving overrides', () => {
    const oldBrand = { ...DEFAULT_BRAND_KIT };
    const newBrand = {
      ...DEFAULT_BRAND_KIT,
      primaryColor: '#ef4444',
      textColor: '#334155',
      secondaryColor: '#64748b',
      fontFamily: 'Georgia, serif',
    };
    const inherited = designWithBlock({
      ...createBlock('countdown', 'c1'),
      color: oldBrand.primaryColor,
      labelColor: oldBrand.textColor,
      cellBorderColor: oldBrand.secondaryColor,
      fontFamily: oldBrand.fontFamily,
    });
    const updated = propagateBrandChange(inherited, oldBrand, newBrand);
    expect(firstBlock(updated)).toMatchObject({
      color: '#ef4444',
      labelColor: '#334155',
      cellBorderColor: '#64748b',
      fontFamily: 'Georgia, serif',
    });

    const overridden = designWithBlock({
      ...createBlock('countdown', 'c2'),
      color: '#123456',
      labelColor: '#abcdef',
      cellBorderColor: '#fedcba',
      fontFamily: 'Verdana, sans-serif',
    });
    expect(firstBlock(propagateBrandChange(overridden, oldBrand, newBrand))).toMatchObject({
      color: '#123456',
      labelColor: '#abcdef',
      cellBorderColor: '#fedcba',
      fontFamily: 'Verdana, sans-serif',
    });

    const editor = new Editor({
      config: {
        brandKit: {
          primaryColor: '#dc2626',
          secondaryColor: '#94a3b8',
          textColor: '#111827',
          fontFamily: 'Georgia, serif',
        },
      },
    });
    const row = editor.addRow(1);
    const block = editor.addBlock('countdown', {
      rowId: row.id,
      columnId: row.columns[0]!.id,
    });
    editor.updateBlock(block.id, { color: '#7c3aed' });
    editor.updateBrandKit({
      primaryColor: '#ef4444',
      textColor: '#334155',
      secondaryColor: '#64748b',
      fontFamily: 'Inter, sans-serif',
    });
    expect(
      editor.getState().design.rows[0]!.columns[0]!.blocks[0]!,
    ).toMatchObject({
      color: '#7c3aed',
      labelColor: '#334155',
      cellBorderColor: '#64748b',
      fontFamily: 'Inter, sans-serif',
    });
  });
});
