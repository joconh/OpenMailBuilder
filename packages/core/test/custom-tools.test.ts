import { describe, expect, it } from 'vitest';
import {
  Editor,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  customFieldOptions,
  customToolGroups,
  customToolSupportsDisplayMode,
  type CustomBlock,
  type CustomToolDefinition,
  type Design,
} from '../src/index.js';

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...extra,
  });
}

function pricingTool(overrides: Partial<CustomToolDefinition> = {}): CustomToolDefinition {
  return {
    name: 'pricing',
    label: 'Pricing card',
    supportedDisplayModes: ['email'],
    groups: [
      {
        title: 'Content',
        position: 1,
        fields: [
          { key: 'title', label: 'Title', type: 'text', defaultValue: 'Pro plan', required: true },
          { key: 'price', label: 'Price', type: 'number', defaultValue: 19, min: 0, max: 1000 },
          { key: 'showBadge', label: 'Show badge', type: 'boolean', defaultValue: true },
        ],
      },
      {
        title: 'Style',
        position: 0,
        collapsed: true,
        fields: [
          {
            key: 'theme',
            label: 'Theme',
            type: 'select',
            defaultValue: 'light',
            options: [
              { label: 'Light', value: 'light' },
              { label: 'Dark', value: 'dark' },
            ],
          },
          { key: 'accent', label: 'Accent', type: 'color', defaultValue: '#0f766e' },
        ],
      },
    ],
    create: (id) => ({
      id,
      type: 'custom',
      name: 'pricing',
      label: 'Pricing card',
      html: '<div>Fallback</div>',
      data: {},
    }),
    render: (block) =>
      `<div class="pricing" data-theme="${String(block.data.theme)}" style="color:${String(block.data.accent)}">` +
      `${String(block.data.title)} - $${String(block.data.price)}` +
      `${block.data.showBadge ? ' <span>Popular</span>' : ''}</div>`,
    validator: (block) => {
      const issues = [];
      if (Number(block.data.price) > 500) {
        issues.push({ code: 'price-high', severity: 'warning' as const, message: 'Price is high' });
      }
      if (block.data.title === '') issues.push('Title is missing');
      return issues;
    },
    ...overrides,
  };
}

describe('schema-driven custom tools', () => {
  it('applies field defaults, sorts and normalizes property groups and options', () => {
    const editor = makeEditor();
    const tool = pricingTool();
    editor.registerTool(tool);
    const block = editor.addBlock('custom:pricing') as CustomBlock;
    expect(block.data).toEqual({
      title: 'Pro plan',
      price: 19,
      showBadge: true,
      theme: 'light',
      accent: '#0f766e',
    });

    expect(customToolGroups(tool).map((group) => group.title)).toEqual(['Style', 'Content']);
    expect(customFieldOptions({ key: 'x', label: 'X', type: 'select', options: ['a', { label: 'B', value: 'b' }] })).toEqual([
      { label: 'a', value: 'a' },
      { label: 'B', value: 'b' },
    ]);
    expect(customToolSupportsDisplayMode(tool, 'email')).toBe(true);
    expect(customToolSupportsDisplayMode(tool, 'web')).toBe(false);
    expect(customToolSupportsDisplayMode({ ...tool, supportedDisplayModes: undefined }, 'web')).toBe(true);
  });

  it('renders defaults and preserves existing data values', () => {
    const editor = makeEditor();
    editor.registerTool({
      ...pricingTool(),
      create: (id) => ({
        id,
        type: 'custom',
        name: 'pricing',
        label: 'Pricing card',
        html: '',
        data: { title: 'Custom title', showBadge: false },
      }),
    });
    const block = editor.addBlock('custom:pricing') as CustomBlock;
    expect(block.data).toMatchObject({
      title: 'Custom title',
      price: 19,
      showBadge: false,
      theme: 'light',
      accent: '#0f766e',
    });
    const html = editor.exportHtml();
    expect(html).toContain('Custom title - $19');
    expect(html).toContain('style="color:#0f766e"');
    expect(html).not.toContain('Popular');
  });

  it('validates typed fields and runs tool validators in the audit pipeline', () => {
    const editor = makeEditor();
    editor.registerTool(pricingTool());
    const block = editor.addBlock('custom:pricing') as CustomBlock;
    editor.updateBlock(block.id, {
      data: { ...block.data, title: '', price: -5, showBadge: 'yes', theme: 'neon', accent: 12 },
    });
    const issues = editor.audit();
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'custom-field-required',
          severity: 'error',
          blockId: block.id,
          message: 'Title is required',
        }),
        expect.objectContaining({
          code: 'custom-field-invalid',
          severity: 'error',
          blockId: block.id,
          message: 'Price must be at least 0',
        }),
        expect.objectContaining({
          code: 'custom-field-invalid',
          severity: 'error',
          blockId: block.id,
          message: 'Show badge must be true or false',
        }),
        expect.objectContaining({
          code: 'custom-field-invalid',
          severity: 'error',
          blockId: block.id,
          message: 'Theme must be one of the allowed options',
        }),
        expect.objectContaining({
          code: 'custom-field-invalid',
          severity: 'error',
          blockId: block.id,
          message: 'Accent must be a string',
        }),
        expect.objectContaining({
          code: 'custom-invalid',
          severity: 'error',
          blockId: block.id,
          message: 'Title is missing',
        }),
      ]),
    );

    editor.updateBlock(block.id, { data: { ...block.data, title: 'Pro', price: 700 } });
    expect(editor.audit()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'price-high', severity: 'warning' }),
      ]),
    );

    editor.updateBlock(block.id, { data: { ...block.data, title: 'Pro', price: 20, theme: 'light', accent: '#000', showBadge: true } });
    expect(editor.audit().filter((issue) => issue.blockId === block.id)).toEqual([]);
  });

  it('reports non-number and too-high number fields and validator exceptions through auditDesign', () => {
    const tool = pricingTool({
      validator: (block) => {
        if (block.data.title === 'boom') throw new Error('validator exploded');
        if (block.data.title === 'single') return 'Single message';
        return null;
      },
    });
    const block: CustomBlock = {
      id: 'c1',
      type: 'custom',
      name: 'pricing',
      label: 'Pricing upfront',
      html: '',
      data: { title: 'single', price: '20', showBadge: true, theme: 'dark', accent: '#000' },
    };
    let design: Design = createEmptyDesign();
    design = { ...design, rows: [{ ...createRow('r1', 1), columns: [{ ...createRow('r1', 1).columns[0]!, blocks: [block] }] }] };
    let issues = auditDesign(design, { customTools: [tool] });
    expect(issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining(['Price must be a number', 'Single message']),
    );

    design = { ...design, rows: [{ ...design.rows[0]!, columns: [{ ...design.rows[0]!.columns[0]!, blocks: [{ ...block, data: { ...block.data, title: 'boom', price: 5000 } }] }] }] };
    issues = auditDesign(design, { customTools: [tool] });
    expect(issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining(['Price must be at most 1000', 'validator exploded']),
    );
    expect(issues.find((issue) => issue.message === 'validator exploded')).toMatchObject({
      code: 'custom-validator-error',
      severity: 'error',
      blockId: 'c1',
    });
  });

  it('honors supported display modes for rendering and audit', () => {
    const editor = makeEditor({ displayMode: 'web' });
    const webOnly = pricingTool({
      name: 'webpromo',
      label: 'Web promo',
      supportedDisplayModes: ['web'],
      groups: undefined,
      validator: undefined,
      create: (id) => ({
        id,
        type: 'custom',
        name: 'webpromo',
        label: 'Web promo',
        html: '<p>WEB-ONLY</p>',
        data: {},
      }),
      render: () => '<p>WEB-RENDERED</p>',
    });
    const emailOnly = pricingTool({
      name: 'emailpromo',
      label: 'Email promo',
      supportedDisplayModes: ['email'],
      groups: undefined,
      validator: undefined,
      create: (id) => ({
        id,
        type: 'custom',
        name: 'emailpromo',
        label: 'Email promo',
        html: '<p>EMAIL-ONLY</p>',
        data: {},
      }),
      render: () => '<p>EMAIL-RENDERED</p>',
    });
    editor.registerTool(webOnly);
    editor.registerTool(emailOnly);
    expect(editor.getDisplayMode()).toBe('web');

    const row = editor.addRow(1);
    const target = { rowId: row.id, columnId: row.columns[0]!.id };
    const webBlock = editor.addBlock('custom:webpromo', target);
    const emailBlock = editor.addBlock('custom:emailpromo', target);

    const webHtml = editor.exportHtml();
    expect(webHtml).toContain('WEB-RENDERED');
    expect(webHtml).not.toContain('EMAIL-RENDERED');
    expect(editor.exportText()).toContain('WEB-RENDERED');
    const emailHtml = editor.exportHtml({ displayMode: 'email' });
    expect(emailHtml).toContain('EMAIL-RENDERED');
    expect(emailHtml).not.toContain('WEB-RENDERED');
    expect(
      editor.audit().find((issue) => issue.code === 'custom-unsupported-display'),
    ).toMatchObject({ blockId: emailBlock.id });
    expect(
      editor
        .audit({ displayMode: 'email' })
        .find((issue) => issue.code === 'custom-unsupported-display'),
    ).toMatchObject({ blockId: webBlock.id });
    expect(
      editor
        .audit({ displayMode: 'email' })
        .some((issue) => issue.blockId === emailBlock.id && issue.code === 'custom-unsupported-display'),
    ).toBe(false);
  });

  it('rejects malformed schemas and display modes at registration', () => {
    const editor = makeEditor();
    expect(() =>
      editor.registerTool({ ...pricingTool(), supportedDisplayModes: ['print' as never] }),
    ).toThrow('display mode');
    expect(() =>
      editor.registerTool({ ...pricingTool(), supportedDisplayModes: [] }),
    ).toThrow('display mode');
    expect(() =>
      editor.registerTool({ ...pricingTool(), groups: 'nope' as never }),
    ).toThrow('groups must be an array');
    expect(() =>
      editor.registerTool({ ...pricingTool(), validator: 'nope' as never }),
    ).toThrow('validator must be a function');
    expect(() =>
      editor.registerTool({
        ...pricingTool(),
        groups: [
          {
            title: 'Bad',
            fields: [{ key: 'x', label: 'X', type: 'nope' as never }],
          },
        ],
      }),
    ).toThrow('field type');
    expect(() =>
      editor.registerTool({
        ...pricingTool(),
        groups: [
          { title: 'A', fields: [{ key: 'x', label: 'X', type: 'text' }, { key: 'x', label: 'Y', type: 'text' }] },
        ],
      }),
    ).toThrow('duplicated');
  });

  it('keeps custom block serialization independent of schema groups', () => {
    const tool = pricingTool();
    const block = { ...(tool.create('c1') as CustomBlock), data: { title: 'Saved', price: 10, showBadge: true, theme: 'dark', accent: '#111' } };
    expect(createBlock('text', 't1').type).toBe('text');
    expect(block).toMatchObject({ type: 'custom', name: 'pricing' });
  });
});
