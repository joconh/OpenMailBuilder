import { describe, expect, it } from 'vitest';
import {
  Editor,
  countdownDeadlineText,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  resolveCountdownImageUrl,
  type CountdownBlock,
} from '../src/index.js';

const NOW = '2030-01-01T00:00:00Z';
function designWith(patch: Partial<CountdownBlock> = {}) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [
    { ...createBlock('countdown', 'c1'), targetDate: '2030-12-31T23:59:00Z', ...patch } as CountdownBlock,
  ];
  return design;
}
const TEMPLATE = 'https://timer.test/c.gif?t={target}&u={units}&c={color}&l={labelColor}&b={background}';

describe('countdown in email', () => {
  it('shows the deadline instead of digits that would go stale', () => {
    const html = renderEmailHtml(designWith(), { now: NOW });
    expect(html).toContain('Ends Dec 31, 2030, 23:59 UTC');
    expect(html).not.toContain('>364<');
    expect(renderEmailText(designWith(), { now: NOW })).toContain('Ends Dec 31, 2030, 23:59 UTC');
  });

  it('formats in the email language with custom text, escaped', () => {
    const design = designWith({ deadlineText: 'Hasta <el> {date}' });
    design.body.lang = 'es';
    expect(renderEmailHtml(design, { now: NOW })).toMatch(/Hasta &lt;el&gt; 31 dic 2030, 23:59 UTC/);
    design.body.lang = 'not a language';
    expect(renderEmailHtml(design, { now: NOW })).toContain('Dec 31, 2030');
  });

  it('uses the live image when a timer URL is configured', () => {
    const design = designWith({ color: '#0f766e', units: ['days', 'hours'] });
    const html = renderEmailHtml(design, { now: NOW, countdownImageUrl: TEMPLATE });
    expect(html).toContain(
      'src="https://timer.test/c.gif?t=2030-12-31T23%3A59%3A00.000Z&amp;u=days%2Chours&amp;c=%230f766e',
    );
    expect(html).toContain('alt="Ends Dec 31, 2030, 23:59 UTC"');
    const editor = new Editor({ config: { countdownImageUrl: TEMPLATE }, initialDesign: design });
    expect(editor.exportHtml({ now: NOW })).toContain('https://timer.test/c.gif');
  });

  it('accepts only https or local timer addresses', () => {
    expect(resolveCountdownImageUrl(TEMPLATE)).toBe(TEMPLATE);
    expect(resolveCountdownImageUrl('http://127.0.0.1:8788/c.gif?t={target}')).toContain('127.0.0.1');
    for (const bad of ['javascript:alert(1)', 'http://timer.test/c.gif', 'data:image/gif;base64,AA', '  ']) {
      expect(resolveCountdownImageUrl(bad)).toBe('');
    }
  });

  it('keeps the completed message once expired, even with a timer', () => {
    const html = renderEmailHtml(designWith({ completedText: 'Over' }), {
      now: '2031-01-01T00:00:00Z',
      countdownImageUrl: TEMPLATE,
    });
    expect(html).toContain('Over');
    expect(html).not.toContain('timer.test');
  });

  it('validates the deadline text and returns nothing for a bad date', () => {
    expect(countdownDeadlineText({ targetDate: 'soon' })).toBe('');
    expect(() => parseDesign(designWith({ deadlineText: 4 as never }))).toThrow('deadlineText must be a string');
  });

  it('can show a static timer in the block style instead of the line', () => {
    const design = designWith({
      emailDisplay: 'timer',
      units: ['days', 'hours'],
      daysLabel: 'Días',
      completedText: 'Over',
    });
    const html = renderEmailHtml(design, { now: NOW });
    expect(html).toContain('role="timer"');
    expect(html).toContain('>364</div>');
    expect(html).toContain('>Días</div>');
    expect(html).toContain('background-color:#f1f5f9');
    expect(html).not.toContain('Ends ');
    expect(renderEmailText(design, { now: NOW })).toBe('364 Días, 23 Hours');
    expect(renderEmailHtml(design, { now: '2031-01-01T00:00:00Z' })).toContain('Over');
    expect(() => parseDesign(designWith({ emailDisplay: 'gif' as never }))).toThrow('emailDisplay');
  });

  it('sends the whole block style, labels and messages to the timer', () => {
    const design = designWith({
      emailDisplay: 'timer',
      daysLabel: 'Días',
      completedText: 'Se acabó & "fin"',
      cellBorderRadius: 12,
      fontSize: 34,
      padding: { top: 0, right: 20, bottom: 0, left: 20 },
    });
    design.rows[0]!.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    design.rows[0]!.columns[0]!.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    design.rows[0]!.backgroundColor = '#fef3c7';
    const html = renderEmailHtml(design, { now: NOW, countdownImageUrl: 'https://t.test/c.gif?s={style}' });
    const style = JSON.parse(decodeURIComponent(/c\.gif\?s=([^"]+)/.exec(html)![1]!));
    expect(style).toMatchObject({
      width: 600,
      align: 'center',
      backdrop: '#fef3c7',
      labels: ['Días', 'Hours', 'Minutes', 'Seconds'],
      showLabels: true,
      completedText: 'Se acabó & "fin"',
      color: '#0f766e',
      cellBorderRadius: 12,
      fontSize: 34,
      cellPadding: 10,
      cellGap: 8,
      fontWeight: 700,
      labelFontSize: 12,
    });
    expect(style.fontFamily).toContain('Arial');
    // The image is as wide as the block, and shrinks on phones.
    expect(html).toContain('width="600"');
    expect(html).toContain('max-width:600px');
  });
});

describe('countdown time zone', () => {
  it('writes the deadline in the block zone, falling back to UTC', () => {
    const block = { targetDate: '2031-01-01T04:59:00Z', timeZone: 'America/Lima' };
    expect(countdownDeadlineText(block)).toBe('Ends Dec 31, 2030, 23:59 GMT-5');
    expect(countdownDeadlineText({ ...block, timeZone: 'Not/AZone' })).toBe('Ends Jan 1, 2031, 04:59 UTC');
    expect(() => parseDesign(designWith({ timeZone: 5 as never }))).toThrow('timeZone must be a string');
  });
});
