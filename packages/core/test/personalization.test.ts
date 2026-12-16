import { describe, expect, it } from 'vitest';
import {
  applyDisplayConditions,
  applyMergeDataPlain,
  applyMergeTags,
  collectConditionFields,
  collectMergeTags,
  createBlock,
  createEmptyDesign,
  createRow,
  evaluateCondition,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  updateBlock,
  type Design,
  type DisplayCondition,
} from '../src/index.js';

function personalDesign(): Design {
  let design = createEmptyDesign();
  design = {
    ...design,
    rows: [
      {
        ...createRow('r1', 1),
        condition: { field: 'tier', operator: 'equals', value: 'vip' },
        columns: [
          {
            ...createRow('r1', 1).columns[0]!,
            id: 'c1',
            condition: { field: 'opted_in', operator: 'equals', value: 'yes' },
            blocks: [
              {
                ...createBlock('text', 't1'),
                content: '<p>VIP offer</p>',
              },
            ],
          },
        ],
      },
      {
        ...createRow('r2', 1),
        columns: [
          {
            ...createRow('r2', 1).columns[0]!,
            id: 'c2',
            blocks: [
              {
                ...createBlock('text', 't2'),
                content: '<p>Standard news</p>',
                condition: { field: 'segments', operator: 'contains', value: 'newsletter' },
              },
            ],
          },
        ],
      },
    ],
  };
  return design;
}

describe('display conditions', () => {
  it('evaluates all operators against merge data', () => {
    const data = { first_name: 'Alex', age: '21', tags: 'news,sale', empty: '' };
    const evalCond = (condition: DisplayCondition) => evaluateCondition(condition, data);
    expect(evalCond({ field: 'first_name', operator: 'equals', value: 'Alex' })).toBe(true);
    expect(evalCond({ field: 'first_name', operator: 'equals', value: 'Sam' })).toBe(false);
    expect(evalCond({ field: 'first_name', operator: 'notEquals', value: 'Sam' })).toBe(true);
    expect(evalCond({ field: 'tags', operator: 'contains', value: 'sale' })).toBe(true);
    expect(evalCond({ field: 'tags', operator: 'notContains', value: 'b2b' })).toBe(true);
    expect(evalCond({ field: 'first_name', operator: 'startsWith', value: 'Al' })).toBe(true);
    expect(evalCond({ field: 'first_name', operator: 'endsWith', value: 'ex' })).toBe(true);
    expect(evalCond({ field: 'first_name', operator: 'exists' })).toBe(true);
    expect(evalCond({ field: 'empty', operator: 'exists' })).toBe(false);
    expect(evalCond({ field: 'missing', operator: 'notExists' })).toBe(true);
    expect(evalCond({ field: 'age', operator: 'gt', value: '18' })).toBe(true);
    expect(evalCond({ field: 'age', operator: 'lt', value: '18' })).toBe(false);
  });

  it('shows content when no merge data is available', () => {
    expect(evaluateCondition({ field: 'tier', operator: 'equals', value: 'vip' }, undefined)).toBe(true);
  });

  it('filters rows, columns and blocks immutably', () => {
    const design = personalDesign();
    const hidden = applyDisplayConditions(design, { tier: 'standard', opted_in: 'yes', segments: 'newsletter' });
    expect(hidden.rows.map((row) => row.id)).toEqual(['r2']);
    expect(hidden.rows[0]!.columns[0]!.blocks).toHaveLength(1);
    expect(design.rows).toHaveLength(2);

    const shown = applyDisplayConditions(design, { tier: 'vip', opted_in: 'no', segments: 'newsletter' });
    expect(shown.rows.map((row) => row.id)).toEqual(['r2']);

    const both = applyDisplayConditions(design, { tier: 'vip', opted_in: 'yes', segments: 'other' });
    expect(both.rows.map((row) => row.id)).toEqual(['r1']);
  });

  it('filters HTML and plain-text output using merge data', () => {
    const design = personalDesign();
    const vipHtml = renderEmailHtml(design, {
      mergeData: { tier: 'vip', opted_in: 'yes', segments: 'newsletter' },
    });
    expect(vipHtml).toContain('VIP offer');
    expect(vipHtml).toContain('Standard news');

    const standardHtml = renderEmailHtml(design, {
      mergeData: { tier: 'standard', opted_in: 'yes', segments: 'newsletter' },
    });
    expect(standardHtml).not.toContain('VIP offer');
    expect(standardHtml).toContain('Standard news');
    expect(renderEmailHtml(design)).toContain('VIP offer');

    const standardText = renderEmailText(design, {
      mergeData: { tier: 'standard', opted_in: 'yes', segments: 'newsletter' },
    });
    expect(standardText).toBe('Standard news');
  });

  it('validates and preserves conditions on rows, columns and blocks', () => {
    const design = personalDesign();
    const parsed = parseDesign(design);
    expect(parsed.rows[0]!.condition).toEqual({
      field: 'tier',
      operator: 'equals',
      value: 'vip',
    });
    expect(() =>
      parseDesign({
        ...design,
        rows: [{ ...design.rows[0]!, condition: { field: 'tier', operator: 'nope' } }],
      }),
    ).toThrow('condition.operator is not supported');
    expect(() =>
      parseDesign({
        ...design,
        rows: [{ ...design.rows[0]!, condition: null }],
      }),
    ).toThrow('condition must be an object');
    expect(() =>
      parseDesign({
        ...design,
        rows: [{ ...design.rows[0]!, condition: { field: 1, operator: 'exists' } }],
      }),
    ).toThrow('condition.field must be a string');
    expect(() =>
      parseDesign({
        ...design,
        rows: [{ ...design.rows[0]!, condition: { field: 'tier', operator: 'exists', value: 1 } }],
      }),
    ).toThrow('condition.value must be a string');
    const blockConditioned = updateBlock(design, 't1', {
      condition: { field: 'tier', operator: 'exists' },
    });
    const parsedBlock = parseDesign(blockConditioned);
    expect(parsedBlock.rows[0]!.columns[0]!.blocks[0]!.condition).toEqual({
      field: 'tier',
      operator: 'exists',
    });
  });

  it('collects condition fields for preview data', () => {
    expect(collectConditionFields(personalDesign())).toEqual(['tier', 'opted_in', 'segments']);
  });
});

describe('merge tag rules, conditionals and loops', () => {
  it('supports modifiers and default fallbacks', () => {
    const data = { first_name: 'alex', company: 'Acme', empty: '' };
    expect(applyMergeTags('{{first_name | uppercase}}', data)).toBe('ALEX');
    expect(applyMergeTags('{{first_name | lower | capitalize}}', { first_name: 'ALEX' })).toBe('Alex');
    expect(applyMergeTags('{{first_name | trim}}', { first_name: '  Alex  ' })).toBe('Alex');
    expect(applyMergeTags('{{first_name | before: "Hello " | after: "!"}}', data)).toBe('Hello alex!');
    expect(applyMergeTags('{{empty | default: "friend"}}', data)).toBe('friend');
    expect(applyMergeTags('{{missing}}', data)).toBe('{{missing}}');
    expect(applyMergeDataPlain('<{{first_name}}>', { first_name: 'A & B' })).toBe('<A & B>');
    expect(applyMergeTags('<{{first_name}}>', { first_name: '<A & B>' })).toBe('<&lt;A &amp; B&gt;>');
  });

  it('supports conditional blocks', () => {
    const template = '{{#if vip}}VIP {{first_name}}{{else}}Standard {{first_name}}{{/if}}';
    expect(applyMergeTags(template, { vip: true, first_name: 'Alex' })).toBe('VIP Alex');
    expect(applyMergeTags(template, { vip: false, first_name: 'Alex' })).toBe('Standard Alex');
    expect(applyMergeDataPlain('Hi{{#if vip}} VIP{{/if}}', { vip: '' })).toBe('Hi');
    expect(applyMergeDataPlain('Hi{{#unless vip}} guest{{/unless}}', { vip: '' })).toBe('Hi guest');
  });

  it('loops over arrays in HTML and plain text', () => {
    const template =
      '<ul>{{#each products}}<li>{{@index}}. {{name}} - {{price}}</li>{{/each}}</ul>';
    const data = {
      products: [
        { name: 'Tea <Green>', price: '$5' },
        { name: 'Coffee', price: '$6' },
      ],
    };
    expect(applyMergeTags(template, data)).toBe(
      '<ul><li>0. Tea &lt;Green&gt; - $5</li><li>1. Coffee - $6</li></ul>',
    );
    expect(applyMergeDataPlain(template, data)).toBe(
      '<ul><li>0. Tea <Green> - $5</li><li>1. Coffee - $6</li></ul>',
    );
    expect(applyMergeTags('{{#each products}}x{{/each}}', { products: [] })).toBe('');
  });

  it('works through renderEmailHtml with merge data', () => {
    let design = createEmptyDesign();
    design = {
      ...design,
      rows: [
        {
          ...createRow('r1', 1),
          columns: [
            {
              ...createRow('r1', 1).columns[0]!,
              id: 'c1',
              blocks: [
                {
                  ...createBlock('text', 't1'),
                  content: '<p>Hi {{first_name | uppercase}}</p>{{#if vip}}<p>VIP</p>{{/if}}',
                },
              ],
            },
          ],
        },
      ],
    };
    const html = renderEmailHtml(design, { mergeData: { first_name: 'alex', vip: true } });
    expect(html).toContain('Hi ALEX');
    expect(html).toContain('<p>VIP</p>');
    expect(renderEmailText(design, { mergeData: { first_name: 'alex', vip: false } })).toBe('Hi ALEX');
  });

  it('collects tags used inside rules and loops', () => {
    let design = createEmptyDesign();
    design = {
      ...design,
      rows: [
        {
          ...createRow('r1', 1),
          columns: [
            {
              ...createRow('r1', 1).columns[0]!,
              id: 'c1',
              blocks: [
                {
                  ...createBlock('text', 't1'),
                  content: '{{first_name | uppercase}} {{#each items}}{{name}}{{/each}}',
                  condition: { field: 'vip', operator: 'exists' },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(collectMergeTags(design)).toEqual(['first_name', 'items', 'name']);
    expect(collectConditionFields(design)).toEqual(['vip']);
  });
});
