import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  parseDesignJson,
  renderEmailHtml,
  updateBlock,
  updateBody,
  updateRow,
  updateColumn,
  auditDesign,
  backgroundCss,
  backgroundImageAttr,
  isValidBackgroundGradient,
  renderBackgroundGradient,
  renderEmailText,
  resolveBackgroundStyle,
  sanitizeBackgroundImageUrl,
  sanitizeCssColor,
  type BackgroundGradient,
  type BackgroundImage,
  type BackgroundStyle,
  type Block,
  type BuiltInBlockType,
  type Design,
} from '../src/index.js';

const BUILT_IN_TYPES: BuiltInBlockType[] = [
  'text',
  'image',
  'button',
  'divider',
  'spacer',
  'html',
  'social',
  'video',
  'menu',
  'table',
  'countdown',
  'cards',
];

function designWithBlock(block: Block) {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

describe('component backgrounds', () => {
  it('gives every built-in block a background color property', () => {
    for (const type of BUILT_IN_TYPES) {
      const block = createBlock(type, `b-${type}`);
      expect(typeof block.backgroundColor, type).toBe('string');
    }
  });

  it('validates optional block backgrounds and stays backward compatible', () => {
    const legacy = createBlock('text', 't1');
    delete legacy.backgroundColor;
    const design = designWithBlock(legacy);
    expect(parseDesign(design).rows[0]!.columns[0]!.blocks[0]!.backgroundColor).toBeUndefined();

    const custom = designWithBlock({
      id: 'c1',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<p>Hi</p>',
      data: {},
    });
    expect(parseDesign(custom).rows[0]!.columns[0]!.blocks[0]!.backgroundColor).toBeUndefined();
    expect(() => parseDesign({
      ...custom,
      rows: [{ ...custom.rows[0]!, columns: [{ ...custom.rows[0]!.columns[0]!, blocks: [{ ...custom.rows[0]!.columns[0]!.blocks[0]!, backgroundColor: 1 }] }] }],
    })).toThrow(DesignValidationError);

    const text = designWithBlock(createBlock('text', 't2'));
    const patched = {
      ...text,
      rows: [{ ...text.rows[0]!, columns: [{ ...text.rows[0]!.columns[0]!, blocks: [{ ...text.rows[0]!.columns[0]!.blocks[0]!, backgroundColor: {} }] }] }],
    };
    expect(() => parseDesign(patched)).toThrow('rows[0].columns[0].blocks[0].backgroundColor must be a string');
  });

  it('renders backgrounds for text, image, divider, spacer, html, menu, table, countdown, cards, video and custom blocks', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    const target = { rowId: 'r1', columnId };
    const backgrounds: Array<[BuiltInBlockType, string]> = [
      ['text', '#111111'],
      ['image', '#222222'],
      ['divider', '#333333'],
      ['spacer', '#444444'],
      ['html', '#555555'],
      ['menu', '#666666'],
      ['table', '#777777'],
      ['countdown', '#7a7a7a'],
      ['cards', '#7b7b7b'],
      ['video', '#888888'],
    ];
    for (const [type, color] of backgrounds) {
      design = addBlock(design, target, { ...createBlock(type, `b-${type}`), backgroundColor: color });
    }
    design = addBlock(design, target, {
      id: 'b-custom',
      type: 'custom',
      name: 'promo',
      label: 'Promo',
      html: '<p>Promo</p>',
      data: {},
      backgroundColor: '#999999',
    });

    const html = renderEmailHtml(design);
    for (const [, color] of backgrounds) {
      expect(html).toContain(`background-color:${color}`);
    }
    expect(html).toContain('background-color:#999999');
    expect(html).not.toContain('background-color:transparent');
  });

  it('uses the email body background behind transparent rows, columns and blocks', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { backgroundColor: '#dbeafe' });
    design = addRow(design, createRow('r1', 2));
    const row = design.rows[0]!;
    design = addBlock(
      design,
      { rowId: row.id, columnId: row.columns[0]!.id },
      createBlock('text', 't1'),
    );
    design = updateBlock(design, 't1', { content: '<p>Transparent row</p>' });
    const html = renderEmailHtml(design);
    expect(html).toContain('style="width:100%;max-width:640px;background-color:#dbeafe;border-collapse:separate;border-spacing:0;"');
    expect(html).not.toContain('background-color:#ffffff');
    expect(html).not.toContain('background-color:transparent');
    expect(html).not.toMatch(/style="width:100%;"[^>]*background-color/);
  });

describe('background layers', () => {
  const image: BackgroundImage = {
    url: 'https://example.com/hero image.png',
    size: 'contain',
    repeat: 'repeat-x',
    position: 'top right',
  };
  const gradient: BackgroundGradient = {
    type: 'linear',
    angle: 45,
    stops: [
      { color: '#ffffff', position: 0 },
      { color: 'rgba(15, 23, 42, 0.8)', position: 100 },
    ],
  };

  it('sanitizes CSS colors, image URLs and gradients', () => {
    expect(sanitizeCssColor(' #0F766E ')).toBe('#0F766E');
    expect(sanitizeCssColor('rgba(15, 118, 110, 0.5)')).toBe('rgba(15, 118, 110, 0.5)');
    expect(sanitizeCssColor('transparent')).toBe('transparent');
    expect(sanitizeCssColor('red;background:url(x)')).toBe('');
    expect(sanitizeCssColor('url(javascript:alert(1))')).toBe('');
    expect(sanitizeCssColor(42)).toBe('');

    expect(sanitizeBackgroundImageUrl('https://example.com/a b.png')).toBe(
      'https://example.com/a%20b.png',
    );
    expect(sanitizeBackgroundImageUrl('https://example.com/a).png')).toBe(
      'https://example.com/a%29.png',
    );
    expect(sanitizeBackgroundImageUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeBackgroundImageUrl('//evil.example/a.png')).toBe('');
    expect(sanitizeBackgroundImageUrl('data:text/html;base64,abc')).toBe('');

    expect(renderBackgroundGradient({ type: 'linear', stops: [{ color: '#fff' }, { color: '#000' }] }))
      .toBe('linear-gradient(180deg, #fff, #000)');
    expect(renderBackgroundGradient({ type: 'linear', angle: 405, stops: [{ color: '#fff', position: 0 }, { color: '#000', position: 100 }] }))
      .toBe('linear-gradient(45deg, #fff 0%, #000 100%)');
    expect(renderBackgroundGradient({ type: 'radial', stops: [{ color: '#fff' }, { color: '#000' }] }))
      .toBe('radial-gradient(circle, #fff, #000)');
    expect(renderBackgroundGradient({ type: 'linear', stops: [{ color: '#fff' }] })).toBe('');
    expect(renderBackgroundGradient({ type: 'linear', stops: Array.from({ length: 9 }, () => ({ color: '#fff' })) })).toBe('');
    expect(renderBackgroundGradient({ type: 'linear', stops: [{ color: 'bad;color' }, { color: '#000' }] })).toBe('');
    expect(renderBackgroundGradient({ type: 'conic' as BackgroundGradient['type'], stops: [{ color: '#fff' }, { color: '#000' }] })).toBe('');

    expect(isValidBackgroundGradient(gradient)).toBe(true);
    expect(isValidBackgroundGradient({ type: 'linear', stops: [{ color: '#fff' }] })).toBe(false);
    expect(isValidBackgroundGradient({ type: 'linear', stops: [{ color: 'bad;color' }, { color: '#000' }] })).toBe(false);
  });

  it('resolves gradient, image and color layers without breaking transparent colors', () => {
    expect(resolveBackgroundStyle('transparent', { backgroundImage: image, backgroundGradient: gradient })).toEqual({
      backgroundImage: 'linear-gradient(45deg, #ffffff 0%, rgba(15, 23, 42, 0.8) 100%), url(https://example.com/hero%20image.png)',
      backgroundSize: '100% 100%, contain',
      backgroundRepeat: 'no-repeat, repeat-x',
      backgroundPosition: 'center, top right',
    });
    expect(resolveBackgroundStyle('#0f766e', { backgroundGradient: gradient })).toEqual({
      backgroundColor: '#0f766e',
      backgroundImage: 'linear-gradient(45deg, #ffffff 0%, rgba(15, 23, 42, 0.8) 100%)',
    });
    expect(resolveBackgroundStyle('#0f766e', { backgroundImage: { url: 'javascript:alert(1)' } })).toEqual({
      backgroundColor: '#0f766e',
    });
    expect(backgroundCss('#fff', { backgroundImage: image })).toBe(
      'background-color:#fff;background-image:url(https://example.com/hero%20image.png);background-size:contain;background-repeat:repeat-x;background-position:top right;',
    );
    expect(backgroundImageAttr({ backgroundImage: image })).toBe(
      ' background="https://example.com/hero%20image.png"',
    );
    expect(backgroundImageAttr({ backgroundGradient: gradient })).toBe('');
  });

  it('validates background layers on the body, rows, columns, built-in blocks and custom blocks', () => {
    const layers: BackgroundStyle = { backgroundImage: image, backgroundGradient: gradient };
    let design: Design = { ...createEmptyDesign(), body: { ...createEmptyDesign().body, ...layers } };
    design = addRow(design, createRow('r1', 2));
    const row = design.rows[0]!;
    design = updateRow(design, row.id, layers);
    design = updateColumn(design, row.id, row.columns[0]!.id, layers);
    for (const type of BUILT_IN_TYPES) {
      design = addBlock(design, { rowId: row.id, columnId: row.columns[1]!.id }, {
        ...createBlock(type, `b-${type}`),
        ...layers,
      });
    }
    const parsed = parseDesignJson(JSON.stringify(design));
    expect(parsed.body.backgroundImage).toEqual(image);
    expect(parsed.body.backgroundGradient).toEqual(gradient);
    expect(parsed.rows[0]!.backgroundGradient).toEqual(gradient);
    expect(parsed.rows[0]!.columns[0]!.backgroundImage).toEqual(image);
    expect(parsed.rows[0]!.columns[1]!.blocks[0]!.backgroundImage?.url).toBe(image.url);

    const withCustom: Design = {
      ...design,
      rows: [{
        ...row,
        columns: [
          row.columns[0]!,
          {
            ...row.columns[1]!,
            blocks: [{
              id: 'custom-1',
              type: 'custom',
              name: 'promo',
              label: 'Promo',
              html: '<p>Hi</p>',
              data: {},
              ...layers,
            }],
          },
        ],
      }],
    };
    expect(parseDesign(withCustom).rows[0]!.columns[1]!.blocks[0]!.backgroundGradient).toEqual(gradient);

    // Legacy designs without layers still parse.
    const legacy = createEmptyDesign();
    expect(parseDesign(legacy).body.backgroundImage).toBeUndefined();
  });

  it('rejects invalid background image, gradient and stop values with path-aware errors', () => {
    const base = createEmptyDesign();
    const withBody = (patch: Record<string, unknown>) => ({ ...base, body: { ...base.body, ...patch } });
    expect(() => parseDesign(withBody({ backgroundImage: 'bad' }))).toThrow('body.backgroundImage must be an object');
    expect(() => parseDesign(withBody({ backgroundImage: { url: 1 } }))).toThrow('body.backgroundImage.url must be a string');
    expect(() => parseDesign(withBody({ backgroundImage: { url: 'https://example.com/a.png', size: 'stretch' } }))).toThrow('body.backgroundImage.size must be cover, contain or auto');
    expect(() => parseDesign(withBody({ backgroundImage: { url: 'https://example.com/a.png', repeat: 'round' } }))).toThrow('body.backgroundImage.repeat must be no-repeat, repeat, repeat-x or repeat-y');
    expect(() => parseDesign(withBody({ backgroundImage: { url: 'https://example.com/a.png', position: 'middle' } }))).toThrow('body.backgroundImage.position is not supported');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'conic', stops: [{ color: '#fff' }, { color: '#000' }] } }))).toThrow('body.backgroundGradient.type must be linear or radial');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', angle: Number.NaN, stops: [{ color: '#fff' }, { color: '#000' }] } }))).toThrow('body.backgroundGradient.angle must be a finite number');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', stops: [{ color: '#fff' }] } }))).toThrow('body.backgroundGradient.stops must contain between 2 and 8 stops');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', stops: Array.from({ length: 9 }, () => ({ color: '#fff' })) } }))).toThrow('body.backgroundGradient.stops must contain between 2 and 8 stops');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', stops: [{ color: 'bad;color' }, { color: '#000' }] } }))).toThrow('body.backgroundGradient.stops[0].color must be a valid CSS color');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', stops: [{ color: '#fff', position: 120 }, { color: '#000' }] } }))).toThrow('body.backgroundGradient.stops[0].position must be between 0 and 100');
    expect(() => parseDesign(withBody({ backgroundGradient: { type: 'linear', stops: [null, { color: '#000' }] } }))).toThrow('body.backgroundGradient.stops[0] must be an object');

    const rowDesign = { ...base, rows: [{ ...createRow('r1', 1), backgroundImage: { url: 1 } }] };
    expect(() => parseDesign(rowDesign)).toThrow('rows[0].backgroundImage.url must be a string');
    const columnDesign = {
      ...base,
      rows: [{ ...createRow('r1', 1), columns: [{ ...createRow('r1', 1).columns[0]!, backgroundGradient: { type: 'bogus', stops: [] } }] }],
    };
    expect(() => parseDesign(columnDesign)).toThrow('rows[0].columns[0].backgroundGradient.type must be linear or radial');
  });

  it('renders body layers with a transparent content table and legacy background attributes', () => {
    let design: Design = {
      ...createEmptyDesign(),
      body: { ...createEmptyDesign().body, backgroundColor: '#dbeafe', ...{ backgroundImage: image, backgroundGradient: gradient } },
    };
    design = addRow(design, createRow('r1', 1));
    const html = renderEmailHtml(design);
    const escaped = 'linear-gradient(45deg, #ffffff 0%, rgba(15, 23, 42, 0.8) 100%), url(https://example.com/hero%20image.png)';
    expect(html).toContain(`background-image:${escaped};`);
    expect(html).toContain('background-size:100% 100%, contain;');
    expect(html).toContain('background-repeat:no-repeat, repeat-x;');
    expect(html).toContain('background-position:center, top right;');
    expect(html).toContain('background-color:#dbeafe;');
    expect(html).toContain('background="https://example.com/hero%20image.png"');
    expect(html).toContain('style="width:100%;max-width:640px;background-color:transparent;border-collapse:separate;border-spacing:0;"');
    expect(html).not.toContain('style="width:100%;max-width:640px;background-color:#dbeafe;border-collapse:separate;border-spacing:0;"');
  });

  it('renders layers for rows, columns and every built-in block including gradient-over-image ordering', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 2));
    const row = design.rows[0]!;
    design = updateRow(design, row.id, { backgroundColor: '#111111', ...{ backgroundImage: image, backgroundGradient: gradient } });
    design = updateColumn(design, row.id, row.columns[0]!.id, { backgroundColor: 'transparent', backgroundImage: image });
    const blocks: Block[] = BUILT_IN_TYPES.map((type) => ({
      ...createBlock(type, `b-${type}`),
      backgroundImage: { url: `https://example.com/${type}.png` },
    }));
    for (const block of blocks) {
      design = addBlock(design, { rowId: row.id, columnId: row.columns[1]!.id }, block);
    }
    const html = renderEmailHtml(design);
    expect(html).toContain('background-image:linear-gradient(45deg, #ffffff 0%, rgba(15, 23, 42, 0.8) 100%), url(https://example.com/hero%20image.png);');
    expect(html).toContain('background="https://example.com/hero%20image.png"');
    expect(html).toContain('background-image:url(https://example.com/hero%20image.png);background-size:contain;background-repeat:repeat-x;background-position:top right;');
    for (const block of blocks) {
      expect(html, block.type).toContain(`background-image:url(https://example.com/${block.type}.png);`);
    }
    expect(html).not.toContain('background-color:transparent');
  });

  it('omits unsafe images and invalid gradients while preserving valid layers', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const row = design.rows[0]!;
    design = updateBody(design, {
      backgroundImage: { url: 'javascript:alert(1)' },
      backgroundGradient: { type: 'linear', stops: [{ color: '#fff' }, { color: '#000' }] },
    });
    design = addBlock(design, { rowId: row.id, columnId: row.columns[0]!.id }, {
      ...createBlock('text', 't1'),
      backgroundGradient: { type: 'linear', stops: [{ color: 'bad;color' }, { color: '#000' }] } as unknown as BackgroundGradient,
      backgroundImage: { url: 'https://example.com/safe.png' },
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('background-image:linear-gradient(180deg, #fff, #000);');
    expect(html).toContain('background-image:url(https://example.com/safe.png);');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('bad;color');
    expect(html).toContain('style="width:100%;max-width:640px;background-color:transparent;border-collapse:separate;border-spacing:0;"');
  });

  it('translates gradient colors for dark mode while preserving background URLs', () => {
    let design = createEmptyDesign();
    design = updateBody(design, {
      backgroundColor: '#ffffff',
      backgroundImage: { url: 'https://example.com/hero.png' },
      backgroundGradient: {
        type: 'linear',
        stops: [{ color: '#ffffff' }, { color: '#f8fafc' }],
      },
    });
    const dark = renderEmailHtml(design, { colorScheme: 'dark' });
    expect(dark).toContain('background-image:linear-gradient(180deg, #111827, #1b2937), url(https://example.com/hero.png);');
    expect(dark).not.toContain('#ffffff');
    expect(dark).not.toContain('%20');
  });

  it('keeps plain text, export and import round-tripping unaffected by background layers', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { backgroundImage: image, backgroundGradient: gradient });
    design = addRow(design, createRow('r1', 1));
    design = addBlock(design, { rowId: 'r1', columnId: design.rows[0]!.columns[0]!.id }, {
      ...createBlock('text', 't1'),
      content: '<p>Hello layered world</p>',
      backgroundImage: image,
    });
    expect(renderEmailText(design)).toBe('Hello layered world');
    const roundTrip = parseDesignJson(JSON.stringify(design));
    expect(roundTrip.body.backgroundImage).toEqual(image);
    expect(roundTrip.rows[0]!.columns[0]!.blocks[0]!.backgroundGradient).toBeUndefined();
    expect(renderEmailHtml(roundTrip, { includePlainText: true })).toContain('Hello layered world');
  });

  it('audits missing, unsafe and invalid background layers on every entity', () => {
    let design = createEmptyDesign();
    design = {
      ...design,
      body: { ...design.body, backgroundImage: { url: '   ' } },
    };
    design = addRow(design, createRow('r1', 2));
    const row = design.rows[0]!;
    design = updateRow(design, row.id, { backgroundImage: { url: 'javascript:alert(1)' } });
    design = updateColumn(design, row.id, row.columns[0]!.id, {
      backgroundGradient: {
        type: 'linear',
        stops: [{ color: 'bad;color' }, { color: '#000' }],
      } as unknown as BackgroundGradient,
    });
    design = addBlock(design, { rowId: row.id, columnId: row.columns[1]!.id }, {
      ...createBlock('text', 't1'),
      backgroundImage: { url: '' },
    });
    const issues = auditDesign(design);
    const bodyIssue = issues.find((issue) => issue.code === 'background-image-missing-url' && !issue.rowId);
    expect(bodyIssue).toMatchObject({ severity: 'warning', message: 'Background image is missing a URL' });
    expect(issues).toContainEqual(expect.objectContaining({
      code: 'unsafe-background-image',
      severity: 'error',
      rowId: row.id,
    }));
    expect(issues).toContainEqual(expect.objectContaining({
      code: 'invalid-background-gradient',
      severity: 'error',
      rowId: row.id,
      columnId: row.columns[0]!.id,
    }));
    expect(issues).toContainEqual(expect.objectContaining({
      code: 'background-image-missing-url',
      rowId: row.id,
      columnId: row.columns[1]!.id,
      blockId: 't1',
    }));
    expect(auditDesign({
      ...design,
      body: { ...design.body, backgroundImage: undefined },
      rows: [{
        ...row,
        backgroundImage: undefined,
        columns: [
          { ...row.columns[0]!, backgroundGradient: gradient },
          { ...row.columns[1]!, blocks: [{ ...row.columns[1]!.blocks[0]!, backgroundImage: undefined }] },
        ],
      }],
    }).filter((issue) => issue.code.startsWith('background-') || issue.code === 'invalid-background-gradient' || issue.code === 'unsafe-background-image')).toEqual([]);
  });
});
});
