import { describe, expect, it } from 'vitest';
import {
  BUTTON_ICON_MAX_GAP,
  BUTTON_ICON_MAX_SIZE,
  BUTTON_ICON_MIN_SIZE,
  BUTTON_ICON_NAMES,
  DEFAULT_BUTTON_ICON_GAP,
  DEFAULT_BUTTON_ICON_SIZE,
  DesignValidationError,
  addBlock,
  addRow,
  auditDesign,
  buttonIconDataUrl,
  createBlock,
  createEmptyDesign,
  createRow,
  isButtonIconName,
  isValidButtonIcon,
  parseDesign,
  parseDesignJson,
  renderEmailHtml,
  renderEmailText,
  resolveButtonIcon,
  updateBlock,
  type Block,
  type ButtonBlock,
  type Design,
} from '../src/index.js';

function designWithButton(patch: Partial<ButtonBlock> = {}): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const column = design.rows[0]!.columns[0]!;
  return addBlock(
    design,
    { rowId: 'r1', columnId: column.id },
    { ...(createBlock('button', 'b1') as ButtonBlock), ...patch },
  );
}

function buttonOf(design: Design): ButtonBlock {
  const block = design.rows[0]!.columns[0]!.blocks[0]!;
  if (block.type !== 'button') throw new Error('expected button block');
  return block;
}

describe('button icons', () => {
  it('exposes built-in presets and converts each to a valid SVG data URL', () => {
    expect(BUTTON_ICON_NAMES.length).toBeGreaterThanOrEqual(16);
    expect(new Set(BUTTON_ICON_NAMES).size).toBe(BUTTON_ICON_NAMES.length);
    expect(isButtonIconName('arrow-right')).toBe(true);
    expect(isButtonIconName('not-an-icon')).toBe(false);
    expect(isButtonIconName(1)).toBe(false);

    for (const name of BUTTON_ICON_NAMES) {
      const url = buttonIconDataUrl(name, '#fde047');
      expect(url, name).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
      const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1));
      expect(svg, name).toContain('<svg');
      expect(svg, name).toContain('stroke="#fde047"');
      expect(svg, name).toContain('<path');
    }
    expect(buttonIconDataUrl('arrow-right', '#fde047')).toBe(
      buttonIconDataUrl('arrow-right', '#fde047'),
    );
  });

  it('sanitizes built-in icon colors and falls back to white', () => {
    const injected = decodeURIComponent(
      buttonIconDataUrl('star', 'red" onload="alert(1)').split(',').slice(1).join(','),
    );
    expect(injected).not.toContain('onload');
    expect(injected).toContain('stroke="#ffffff"');

    const unsafe = decodeURIComponent(
      buttonIconDataUrl('star', 'url(javascript:alert(1))').split(',').slice(1).join(','),
    );
    expect(unsafe).not.toContain('javascript:');
    expect(unsafe).toContain('stroke="#ffffff"');
  });

  it('resolves presets, custom sources, positions, sizes, gaps and colors', () => {
    expect(resolveButtonIcon(undefined)).toBeUndefined();

    const preset = resolveButtonIcon({ name: 'arrow-right' });
    expect(preset).toMatchObject({
      position: 'left',
      size: DEFAULT_BUTTON_ICON_SIZE,
      gap: DEFAULT_BUTTON_ICON_GAP,
    });
    expect(preset?.url).toBe(buttonIconDataUrl('arrow-right', '#ffffff'));

    const configured = resolveButtonIcon(
      { name: 'check', position: 'right', size: 24, gap: 12, color: '#000000' },
      '#0f766e',
    );
    expect(configured).toMatchObject({ position: 'right', size: 24, gap: 12 });
    expect(decodeURIComponent(configured?.url.split(',').slice(1).join(',') ?? '')).toContain(
      'stroke="#000000"',
    );

    const inherited = resolveButtonIcon({ name: 'check' }, '#0f766e');
    expect(decodeURIComponent(inherited?.url.split(',').slice(1).join(',') ?? '')).toContain(
      'stroke="#0f766e"',
    );

    expect(resolveButtonIcon({ src: 'https://example.com/icon.png', name: 'check' })).toMatchObject({
      url: 'https://example.com/icon.png',
      position: 'left',
    });
    expect(resolveButtonIcon({ src: 'javascript:alert(1)' })).toBeUndefined();
    expect(resolveButtonIcon({ src: 'javascript:alert(1)', name: 'check' })?.url).toBe(
      buttonIconDataUrl('check', '#ffffff'),
    );
    expect(resolveButtonIcon({ name: 'nope' as never })).toBeUndefined();

    expect(resolveButtonIcon({ name: 'star', size: 1, gap: -5 })).toMatchObject({ size: 8, gap: 0 });
    expect(resolveButtonIcon({ name: 'star', size: 999, gap: 99 })).toMatchObject({
      size: 64,
      gap: 32,
    });
  });

  it('validates stored icon settings and keeps legacy buttons backward compatible', () => {
    const icon = {
      name: 'arrow-right' as const,
      src: 'https://example.com/icon.png',
      position: 'right' as const,
      size: 20,
      gap: 6,
      color: '#0f172a',
    };
    const design = designWithButton({ icon });
    expect(parseDesign(design).rows[0]!.columns[0]!.blocks[0]).toMatchObject({ icon });
    expect(parseDesignJson(JSON.stringify(design)).rows[0]!.columns[0]!.blocks[0]).toMatchObject({ icon });
    expect(buttonOf(parseDesign(designWithButton())).icon).toBeUndefined();
    expect(isValidButtonIcon(icon)).toBe(true);
    expect(isValidButtonIcon({ src: 'https://example.com/icon.png' })).toBe(true);
    expect(isValidButtonIcon({})).toBe(false);
    expect(isValidButtonIcon({ name: 'nope' })).toBe(false);
    expect(isValidButtonIcon({ name: 'star', size: BUTTON_ICON_MIN_SIZE - 1 })).toBe(false);
    expect(isValidButtonIcon({ name: 'star', size: BUTTON_ICON_MAX_SIZE + 1 })).toBe(false);
    expect(isValidButtonIcon({ name: 'star', gap: BUTTON_ICON_MAX_GAP + 1 })).toBe(false);
    expect(isValidButtonIcon({ name: 'star', color: 1 })).toBe(false);

    const withIcon = (iconValue: unknown) => {
      const base = designWithButton();
      const block = { ...base.rows[0]!.columns[0]!.blocks[0]!, icon: iconValue };
      return {
        ...base,
        rows: [
          {
            ...base.rows[0]!,
            columns: [{ ...base.rows[0]!.columns[0]!, blocks: [block] }],
          },
        ],
      };
    };
    const path = 'rows[0].columns[0].blocks[0].icon';
    expect(() => parseDesign(withIcon('arrow'))).toThrow(`${path} must be an object`);
    expect(() => parseDesign(withIcon(null))).toThrow(`${path} must be an object`);
    expect(() => parseDesign(withIcon({}))).toThrow(`${path} must include a name or src`);
    expect(() => parseDesign(withIcon({ name: 'nope' }))).toThrow(`${path}.name is not supported`);
    expect(() => parseDesign(withIcon({ src: 1 }))).toThrow(`${path}.src must be a string`);
    expect(() => parseDesign(withIcon({ src: 'https://x.test', position: 'top' }))).toThrow(
      `${path}.position must be left or right`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', size: '16' }))).toThrow(
      `${path}.size must be a finite number`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', size: Number.NaN }))).toThrow(
      `${path}.size must be a finite number`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', size: 7 }))).toThrow(
      `${path}.size must be between 8 and 64`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', size: 65 }))).toThrow(
      `${path}.size must be between 8 and 64`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', gap: Number.POSITIVE_INFINITY }))).toThrow(
      `${path}.gap must be a finite number`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', gap: -1 }))).toThrow(
      `${path}.gap must be between 0 and 32`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', gap: 33 }))).toThrow(
      `${path}.gap must be between 0 and 32`,
    );
    expect(() => parseDesign(withIcon({ name: 'star', color: 1 }))).toThrow(
      `${path}.color must be a string`,
    );
    expect(() => parseDesign(withIcon('arrow'))).toThrow(DesignValidationError);
  });

  it('renders preset and custom icons before or after the label in email-safe markup', () => {
    const preset = renderEmailHtml(designWithButton({ icon: { name: 'arrow-right' } }));
    const presetUrl = buttonIconDataUrl('arrow-right', '#ffffff');
    expect(preset).toContain(
      `<img src="${presetUrl}" alt="" width="16" height="16" style="display:inline-block;vertical-align:middle;width:16px;height:16px;border:0;outline:none;text-decoration:none;margin-right:8px;" />Click me</a>`,
    );

    const right = renderEmailHtml(
      designWithButton({
        text: 'Shop now',
        icon: {
          src: 'https://example.com/icon.png?a=1&b=2',
          position: 'right',
          size: 22,
          gap: 4,
        },
      }),
    );
    expect(right).toContain(
      `>Shop now<img src="https://example.com/icon.png?a=1&amp;b=2" alt="" width="22" height="22" style="display:inline-block;vertical-align:middle;width:22px;height:22px;border:0;outline:none;text-decoration:none;margin-left:4px;" /></a>`,
    );

    const colored = renderEmailHtml(
      designWithButton({
        color: '#0f766e',
        icon: { name: 'check', color: '#fde047' },
      }),
    );
    expect(colored).toContain(buttonIconDataUrl('check', '#fde047'));

    const unsafeCustom = renderEmailHtml(
      designWithButton({ icon: { src: 'javascript:alert(1)' } }),
    );
    expect(unsafeCustom).not.toContain('javascript:');
    expect(unsafeCustom).not.toContain('<img');

    const fallback = renderEmailHtml(
      designWithButton({ icon: { src: 'javascript:alert(1)', name: 'check' } }),
    );
    expect(fallback).not.toContain('javascript:');
    expect(fallback).toContain(buttonIconDataUrl('check', '#ffffff'));

    const unsafeColor = renderEmailHtml(
      designWithButton({ icon: { name: 'star', color: 'red" onload="alert(1)' } }),
    );
    expect(unsafeColor).not.toContain('onload');
    expect(unsafeColor).toContain(buttonIconDataUrl('star', '#ffffff'));
  });

  it('keeps plain text, dark preview and exports consistent with icons', () => {
    const design = designWithButton({
      text: 'Get started',
      href: 'https://example.com/start',
      icon: { name: 'arrow-right' },
    });
    expect(renderEmailText(design)).toBe('Get started (https://example.com/start)');
    const dark = renderEmailHtml(design, { colorScheme: 'dark' });
    expect(dark).toContain(buttonIconDataUrl('arrow-right', '#ffffff'));
    expect(dark).toContain('Get started');
    const exported = renderEmailHtml(design, { inlineStyles: false });
    expect(exported).not.toContain(' style="');
    expect(exported).toContain(buttonIconDataUrl('arrow-right', '#ffffff'));
    expect(exported).toContain('Get started');
  });

  it('audits missing, unsafe and invalid button icons', () => {
    const base = designWithButton({
      icon: { name: 'check', position: 'right', size: 20, gap: 6, color: '#000000' },
    });
    expect(auditDesign(base).filter((issue) => issue.code.includes('button-icon'))).toEqual([]);

    const codesFor = (icon: unknown) =>
      auditDesign(designWithButton({ icon: icon as ButtonBlock['icon'] }))
        .filter((issue) => issue.blockId === 'b1' && issue.code.includes('icon'))
        .map((issue) => `${issue.code}:${issue.severity}`);

    expect(codesFor({ src: '' })).toEqual(['button-icon-missing-source:warning']);
    expect(codesFor({ src: 'javascript:alert(1)' })).toEqual(['unsafe-button-icon:error']);
    expect(codesFor({ name: 'nope' })).toEqual(['invalid-button-icon:error']);
    expect(codesFor({ name: 'check', size: 200 })).toEqual(['invalid-button-icon:error']);
    expect(codesFor({ src: 'javascript:alert(1)', name: 'check', size: 200 })).toEqual([
      'unsafe-button-icon:error',
      'invalid-button-icon:error',
    ]);
    expect(
      auditDesign(designWithButton()).filter((issue) => issue.code.includes('icon')),
    ).toEqual([]);
  });

  it('supports direct block edits and custom block handling without icon regressions', () => {
    const design = designWithButton();
    const updated = updateBlock(design, 'b1', { icon: { name: 'play', position: 'right' } });
    expect(buttonOf(updated).icon).toEqual({ name: 'play', position: 'right' });
    expect(renderEmailHtml(updated)).toContain(buttonIconDataUrl('play', '#ffffff'));

    const blocks: Block[] = [buttonOf(updated)];
    expect(blocks.every((block) => block.type === 'button')).toBe(true);
  });
});
