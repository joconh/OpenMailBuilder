import { describe, expect, it } from 'vitest';
import {
  LINK_TYPES,
  Editor,
  addBlock,
  addRow,
  appendUtmParams,
  applyLinkType,
  buildLinkUrl,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  parseUtmParams,
  stripUtmParams,
  renderEmailHtml,
  validateLinkUrl,
  type Design,
} from '../src/index.js';

function campaign(): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  design = addBlock(
    design,
    { rowId: 'r1', columnId: design.rows[0]!.columns[0]!.id },
    { ...createBlock('text', 't1'), content: '<p>Hello</p>' },
  );
  return design;
}

describe('email settings', () => {
  it('renders preheader, language and page title only when configured', () => {
    let design = campaign();
    const defaults = renderEmailHtml(design);
    expect(defaults).toContain('<html lang="en"');
    expect(defaults).toContain('<title>Untitled email</title>');
    expect(defaults).not.toContain('display:none;font-size:1px');

    design = {
      ...design,
      body: {
        ...design.body,
        preheader: 'Spring sale & offers',
        lang: 'fr',
        pageTitle: 'Spring <Sale>',
      },
    };
    const html = renderEmailHtml(design);
    expect(html).toContain('<html lang="fr"');
    expect(html).toContain('<title>Spring &lt;Sale&gt;</title>');
    expect(html).toContain('Spring sale &amp; offers');
    expect(html).toMatch(/display:none;font-size:1px/);
  });

  it('lets export options override body settings', () => {
    const design: Design = {
      ...campaign(),
      body: { ...campaign().body, preheader: 'Body preheader', lang: 'de', pageTitle: 'Body title' },
    };
    const html = renderEmailHtml(design, {
      title: 'Export title',
      lang: 'es',
      preheader: 'Export preheader',
    });
    expect(html).toContain('<html lang="es"');
    expect(html).toContain('<title>Export title</title>');
    expect(html).toContain('Export preheader');
    expect(html).not.toContain('Body preheader');
    expect(html).not.toContain('Body title');
  });

  it('validates optional email setting fields and preserves them', () => {
    const design: Design = {
      ...campaign(),
      body: {
        ...campaign().body,
        preheader: 'Preview text',
        lang: 'en-US',
        pageTitle: 'Page title',
      },
    };
    expect(parseDesign(design).body).toMatchObject({
      preheader: 'Preview text',
      lang: 'en-US',
      pageTitle: 'Page title',
    });
    expect(() => parseDesign({ ...design, body: { ...design.body, preheader: 1 } })).toThrow(
      'body.preheader must be a string',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, lang: 1 } })).toThrow(
      'body.lang must be a string',
    );
    expect(() => parseDesign({ ...design, body: { ...design.body, pageTitle: 1 } })).toThrow(
      'body.pageTitle must be a string',
    );
  });

  it('exports through the editor with settings and option overrides', () => {
    const editor = new Editor();
    editor.addBlock('text');
    editor.updateBody({ preheader: 'From editor', lang: 'it', pageTitle: 'Editor title' });
    expect(editor.exportHtml()).toContain('<title>Editor title</title>');
    expect(editor.exportHtml()).toContain('<html lang="it"');
    expect(editor.exportHtml()).toContain('From editor');
    expect(editor.exportHtml({ title: 'Override' })).toContain('<title>Override</title>');
  });
});

describe('link helpers', () => {
  it('exposes link type metadata', () => {
    expect(LINK_TYPES.map((type) => type.id)).toEqual(['web', 'email', 'tel', 'sms', 'file', 'special']);
    expect(LINK_TYPES.find((type) => type.id === 'email')?.label).toBe('Email');
  });

  it('normalizes URLs for each link type', () => {
    expect(applyLinkType('example.com/path', 'web')).toBe('https://example.com/path');
    expect(applyLinkType('https://example.com', 'web')).toBe('https://example.com');
    expect(applyLinkType('/docs', 'web')).toBe('/docs');
    expect(applyLinkType('{{cta_url}}', 'web')).toBe('{{cta_url}}');
    expect(applyLinkType('hello@example.com', 'email')).toBe('mailto:hello@example.com');
    expect(applyLinkType('mailto:hello@example.com', 'email')).toBe('mailto:hello@example.com');
    expect(applyLinkType('+15551234', 'tel')).toBe('tel:+15551234');
    expect(applyLinkType('tel:+15551234', 'tel')).toBe('tel:+15551234');
    expect(applyLinkType('+15551234', 'sms')).toBe('sms:+15551234');
    expect(applyLinkType('sms:+15551234', 'sms')).toBe('sms:+15551234');
    expect(applyLinkType('files/brochure.pdf', 'file')).toBe('https://files/brochure.pdf');
    expect(applyLinkType('#section', 'special')).toBe('#section');
    expect(applyLinkType('  ', 'email')).toBe('');
  });

  it('validates safe and unsafe links', () => {
    expect(validateLinkUrl('')).toEqual({ valid: true, normalized: '' });
    expect(validateLinkUrl('https://example.com')).toEqual({
      valid: true,
      normalized: 'https://example.com',
    });
    expect(validateLinkUrl('mailto:hi@example.com')).toMatchObject({ valid: true });
    expect(validateLinkUrl('sms:+1555')).toMatchObject({ valid: true });
    expect(validateLinkUrl('#top')).toMatchObject({ valid: true });
    expect(validateLinkUrl('{{cta_url}}')).toMatchObject({ valid: true });
    const unsafe = validateLinkUrl('javascript:alert(1)');
    expect(unsafe.valid).toBe(false);
    expect(unsafe.normalized).toBe('#');
    expect(unsafe.reason).toBeTruthy();
    expect(validateLinkUrl('data:text/html,x')).toMatchObject({ valid: false, normalized: '#' });
  });

  it('appends UTM parameters while preserving existing query strings and hashes', () => {
    expect(
      appendUtmParams('https://example.com/article?id=4#top', {
        source: 'newsletter',
        medium: 'email',
        campaign: 'spring sale',
        term: '',
        content: undefined,
      }),
    ).toBe('https://example.com/article?id=4&utm_source=newsletter&utm_medium=email&utm_campaign=spring%20sale#top');
    expect(appendUtmParams('https://example.com/', { source: 'mail' })).toBe(
      'https://example.com/?utm_source=mail',
    );
    expect(appendUtmParams('https://example.com/', {})).toBe('https://example.com/');
    expect(appendUtmParams('mailto:hi@example.com', { source: 'mail' })).toBe('mailto:hi@example.com');
    expect(appendUtmParams('/docs?a=1', { source: 'mail' })).toBe('/docs?a=1');
  });

  it('parses and strips existing UTM parameters for editing', () => {
    const tracked =
      'https://example.com/article?id=4&utm_source=newsletter&utm_medium=email&utm_campaign=spring%20sale&utm_term=running+shoes#top';
    expect(parseUtmParams(tracked)).toEqual({
      source: 'newsletter',
      medium: 'email',
      campaign: 'spring sale',
      term: 'running shoes',
    });
    expect(stripUtmParams(tracked)).toBe('https://example.com/article?id=4#top');
    expect(stripUtmParams('https://example.com/?utm_source=mail')).toBe('https://example.com/');
    expect(stripUtmParams('mailto:hi@example.com')).toBe('mailto:hi@example.com');
    expect(parseUtmParams('mailto:hi@example.com?utm_source=mail')).toEqual({});
  });

  it('builds normalized, tracked links', () => {
    expect(
      buildLinkUrl('example.com', {
        type: 'web',
        utm: { source: 'newsletter', medium: 'email' },
      }),
    ).toBe('https://example.com?utm_source=newsletter&utm_medium=email');
    expect(buildLinkUrl('hi@example.com', { type: 'email' })).toBe('mailto:hi@example.com');
    expect(buildLinkUrl('javascript:alert(1)', { type: 'web' })).toBe('#');
  });
});
