import { describe, expect, it } from 'vitest';
import {
  DesignValidationError,
  SOCIAL_NETWORKS,
  addBlock,
  addRow,
  applyLinkColorToHtml,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  safeLinkUrl,
  socialNetworkLabel,
  updateBlock,
  updateBody,
  type Design,
  type SocialNetwork,
} from '../src/index.js';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

function extendedDesign(): Design {
  let design = createEmptyDesign();
  design = updateBody(design, { linkColor: '#0f766e' });
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  const target = { rowId: 'r1', columnId };
  design = addBlock(design, target, {
    ...createBlock('image', 'image-1'),
    caption: 'Team photo',
  });
  design = addBlock(design, target, {
    ...createBlock('button', 'button-1'),
    borderColor: '#0f172a',
    borderWidth: 2,
    fontWeight: 600,
  });
  design = addBlock(design, target, {
    ...createBlock('divider', 'divider-1'),
    lineStyle: 'dashed',
  });
  design = addBlock(design, target, {
    ...createBlock('social', 'social-1'),
    links: [
      { network: 'website', url: 'https://example.com' },
      { network: 'linkedin', url: 'https://linkedin.com/company/acme' },
    ],
  });
  design = addBlock(design, target, {
    ...createBlock('video', 'video-1'),
    thumbnailSrc: 'https://example.com/thumb.png',
    thumbnailAlt: 'Demo video',
    href: 'https://example.com/watch',
  });
  return design;
}

describe('safeLinkUrl', () => {
  it('keeps safe absolute, relative and merge-tag URLs', () => {
    expect(safeLinkUrl('  https://example.com/a?b=1  ')).toBe('https://example.com/a?b=1');
    expect(safeLinkUrl('http://example.com')).toBe('http://example.com');
    expect(safeLinkUrl('mailto:hi@example.com')).toBe('mailto:hi@example.com');
    expect(safeLinkUrl('tel:+123')).toBe('tel:+123');
    expect(safeLinkUrl('/account')).toBe('/account');
    expect(safeLinkUrl('#top')).toBe('#top');
    expect(safeLinkUrl('{{cta_url}}')).toBe('{{cta_url}}');
  });

  it('returns empty for blank input and neutralizes unsafe or obfuscated URLs', () => {
    expect(safeLinkUrl('')).toBe('');
    expect(safeLinkUrl('   ')).toBe('');
    const unsafe = [
      'javascript:alert(1)',
      ' JaVaScRiPt:alert(1)',
      'java&#115;cript:alert(1)',
      'java&#x09;script:alert(1)',
      'data:text/html,<h1>x</h1>',
      'vbscript:msgbox(1)',
      '//evil.example/path',
    ];
    for (const url of unsafe) {
      expect(safeLinkUrl(url), url).toBe('#');
    }
  });
});

describe('new block factories and metadata', () => {
  it('exposes labels for every social network', () => {
    const networks: SocialNetwork[] = [
      'website',
      'email',
      'facebook',
      'x',
      'instagram',
      'linkedin',
      'youtube',
      'vimeo',
      'tiktok',
      'pinterest',
      'whatsapp',
      'telegram',
      'github',
    ];
    expect(SOCIAL_NETWORKS.map((item) => item.id).sort()).toEqual([...networks].sort());
    expect(socialNetworkLabel('website')).toBe('Website');
    expect(socialNetworkLabel('x')).toBe('X');
    expect(socialNetworkLabel('linkedin')).toBe('LinkedIn');
    expect(socialNetworkLabel('tiktok')).toBe('TikTok');
  });

  it('creates social and video blocks with useful defaults', () => {
    const social = createBlock('social', 's1');
    expect(social).toMatchObject({
      id: 's1',
      type: 'social',
      align: 'center',
      color: '#ffffff',
      backgroundColor: '#0f766e',
      fontSize: 13,
    });
    expect(social.links.length).toBeGreaterThan(0);
    expect(social.padding).toEqual(expect.objectContaining({ top: expect.any(Number) }));

    const video = createBlock('video', 'v1');
    expect(video).toMatchObject({
      id: 'v1',
      type: 'video',
      width: 100,
      align: 'center',
      borderRadius: 0,
    });
    expect(video.thumbnailSrc).toMatch(/^https:\/\//);
    expect(video.thumbnailAlt).toBeTruthy();
    expect(video.padding).toEqual(expect.objectContaining({ top: expect.any(Number) }));
  });
});

describe('validation for extended blocks and options', () => {
  it('parses and preserves new block types and optional fields', () => {
    const parsed = parseDesign(extendedDesign());
    expect(parsed.body.linkColor).toBe('#0f766e');
    const blocks = parsed.rows[0]!.columns[0]!.blocks;
    expect(blocks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'image', caption: 'Team photo' }),
        expect.objectContaining({ type: 'button', borderColor: '#0f172a', borderWidth: 2, fontWeight: 600 }),
        expect.objectContaining({ type: 'divider', lineStyle: 'dashed' }),
        expect.objectContaining({ type: 'social', links: expect.any(Array) }),
        expect.objectContaining({ type: 'video', thumbnailAlt: 'Demo video' }),
      ]),
    );
  });

  it('rejects malformed optional fields on existing blocks and body', () => {
    const base = extendedDesign();
    const row = base.rows[0]!;
    const column = row.columns[0]!;
    const withBlocks = (blocks: unknown[]) =>
      parseDesign({ ...base, rows: [{ ...row, columns: [{ ...column, blocks }] }] });
    const [image, button, divider] = column.blocks;

    expect(() => parseDesign({ ...base, body: { ...base.body, linkColor: 1 } })).toThrow(
      'body.linkColor must be a string',
    );
    expect(() => withBlocks([{ ...image!, caption: 1 }])).toThrow('caption must be a string');
    expect(() => withBlocks([{ ...button!, borderColor: 1 }])).toThrow('borderColor must be a string');
    expect(() => withBlocks([{ ...button!, borderWidth: '2' }])).toThrow('borderWidth must be a finite number');
    expect(() => withBlocks([{ ...button!, fontWeight: 'bold' }])).toThrow(
      'fontWeight must be a finite number',
    );
    expect(() => withBlocks([{ ...divider!, lineStyle: 'double' }])).toThrow(
      'lineStyle must be solid, dashed or dotted',
    );
  });

  it('rejects malformed social and video blocks', () => {
    const base = extendedDesign();
    const row = base.rows[0]!;
    const column = row.columns[0]!;
    const withBlocks = (blocks: unknown[]) =>
      parseDesign({ ...base, rows: [{ ...row, columns: [{ ...column, blocks }] }] });
    const social = column.blocks[3]!;
    const video = column.blocks[4]!;

    expect(social.type).toBe('social');
    if (social.type !== 'social') throw new Error('expected social block');
    expect(() => withBlocks([{ ...social, links: 'nope' }])).toThrow('links must be an array');
    expect(() => withBlocks([{ ...social, links: [null] }])).toThrow('links[0] must be an object');
    expect(() => withBlocks([{ ...social, links: [{ network: 'myspace', url: 'https://x.test' }] }])).toThrow(
      'links[0].network is not supported',
    );
    expect(() => withBlocks([{ ...social, links: [{ network: 'x', url: 1 }] }])).toThrow(
      'links[0].url must be a string',
    );
    expect(() => withBlocks([{ ...social, color: 1 }])).toThrow('color must be a string');
    expect(() => withBlocks([{ ...social, backgroundColor: 1 }])).toThrow(
      'backgroundColor must be a string',
    );
    expect(() => withBlocks([{ ...social, fontSize: '13' }])).toThrow('fontSize must be a finite number');
    expect(() => withBlocks([{ ...social, align: 'justify' }])).toThrow('align must be left, center or right');
    expect(() => withBlocks([{ ...social, padding: null }])).toThrow('padding must be an object');

    expect(video.type).toBe('video');
    if (video.type !== 'video') throw new Error('expected video block');
    expect(() => withBlocks([{ ...video, thumbnailSrc: 1 }])).toThrow('thumbnailSrc must be a string');
    expect(() => withBlocks([{ ...video, thumbnailAlt: 1 }])).toThrow('thumbnailAlt must be a string');
    expect(() => withBlocks([{ ...video, href: 1 }])).toThrow('href must be a string');
    expect(() => withBlocks([{ ...video, width: '100' }])).toThrow('width must be a finite number');
    expect(() => withBlocks([{ ...video, borderRadius: '0' }])).toThrow(
      'borderRadius must be a finite number',
    );
    expect(() => withBlocks([{ ...video, align: 'justify' }])).toThrow('align must be left, center or right');
    expect(() => withBlocks([{ ...video, padding: null }])).toThrow('padding must be an object');
  });

  it('throws a DesignValidationError for unsupported optional values', () => {
    const base = extendedDesign();
    const row = base.rows[0]!;
    const column = row.columns[0]!;
    const divider = column.blocks[2]!;
    expect(() =>
      parseDesign({ ...base, rows: [{ ...row, columns: [{ ...column, blocks: [{ ...divider, lineStyle: 'x' }] }] }] }),
    ).toThrow(DesignValidationError);
  });
});

describe('renderer support for extended blocks and options', () => {
  it('renders image captions as escaped text', () => {
    let design = designWithBlock({
      ...createBlock('image', 'i1'),
      alt: 'Photo',
      caption: 'Our <b>team</b> & friends',
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('Our &lt;b&gt;team&lt;/b&gt; &amp; friends');
    expect(html).not.toContain('Our <b>team</b>');
    design = updateBlock(design, 'i1', { caption: '  ' });
    expect(renderEmailHtml(design)).not.toContain('team');
  });

  it('renders button borders, font weight and safe links', () => {
    let design = designWithBlock({
      ...createBlock('button', 'b1'),
      text: 'Go',
      href: 'javascript:alert(1)',
      borderColor: '#0f172a',
      borderWidth: 2,
      fontWeight: 600,
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('border:2px solid #0f172a');
    expect(html).toContain('font-weight:600');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="#"');

    design = updateBlock(design, 'b1', { borderWidth: 0, fontWeight: undefined });
    const defaults = renderEmailHtml(design);
    expect(defaults).toContain('font-weight:bold');
    expect(defaults).not.toContain('border:0px');
  });

  it('renders divider line styles with a solid default', () => {
    let design = designWithBlock(createBlock('divider', 'd1'));
    expect(renderEmailHtml(design)).toContain('border-top:1px solid #cbd5e1');
    design = updateBlock(design, 'd1', { lineStyle: 'dotted' });
    expect(renderEmailHtml(design)).toContain('border-top:1px dotted #cbd5e1');
  });

  it('renders social blocks with labels, styling and safe links', () => {
    const design = designWithBlock({
      ...createBlock('social', 's1'),
      links: [
        { network: 'website', url: 'https://example.com/?a=1&b=2' },
        { network: 'x', url: 'javascript:alert(1)' },
        { network: 'facebook', url: '  ' },
      ],
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('Website');
    expect(html).toContain('X');
    expect(html).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(html).toContain('href="#"');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('>Facebook<');
    expect(html).toContain('background-color:#0f766e');
    expect(html).toContain('font-size:13px');
    expect(html).toContain('text-align:center');
  });

  it('renders video blocks as linked thumbnails with escaped attributes', () => {
    let design = designWithBlock({
      ...createBlock('video', 'v1'),
      thumbnailSrc: 'https://example.com/thumb.png',
      thumbnailAlt: 'Watch "demo" & more',
      href: 'https://example.com/watch',
      width: 80,
      borderRadius: 12,
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('href="https://example.com/watch"');
    expect(html).toContain('src="https://example.com/thumb.png"');
    expect(html).toContain('alt="Watch &quot;demo&quot; &amp; more"');
    expect(html).toContain('width:80%');
    expect(html).toContain('border-radius:12px');

    design = updateBlock(design, 'v1', { href: 'javascript:alert(1)' });
    const unsafe = renderEmailHtml(design);
    expect(unsafe).not.toContain('javascript:');
    expect(unsafe).toContain('href="#"');
  });

  it('applies body linkColor to rich content links without overriding explicit colors', () => {
    let design = createEmptyDesign();
    design = updateBody(design, { linkColor: '#0f766e' });
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    design = addBlock(
      design,
      { rowId: 'r1', columnId },
      {
        ...createBlock('text', 't1'),
        content:
          '<p><a href="https://example.com">Default</a> <a href="https://example.com" style="color:#ff0000;">Explicit</a></p>',
      },
    );
    design = addBlock(
      design,
      { rowId: 'r1', columnId },
      { ...createBlock('html', 'h1'), content: '<p><a href="/docs">Docs</a></p>' },
    );
    const html = renderEmailHtml(design);
    expect(html).toMatch(/<a[^>]*color:#0f766e[^>]*>Default<\/a>/);
    expect(html).toMatch(/<a[^>]*color:#ff0000[^>]*>Explicit<\/a>/);
    expect(html).toMatch(/<a[^>]*color:#0f766e[^>]*>Docs<\/a>/);
  });

  it('formats link colors through the pure helper', () => {
    expect(applyLinkColorToHtml('<a href="https://example.com">x</a>', '')).toBe(
      '<a href="https://example.com">x</a>',
    );
    expect(applyLinkColorToHtml('<a style="text-decoration:none;">x</a>', '#0f766e')).toBe(
      '<a style="text-decoration:none;color:#0f766e;">x</a>',
    );
    expect(applyLinkColorToHtml("<a style='text-decoration:none'>x</a>", '#0f766e')).toBe(
      "<a style='text-decoration:none;color:#0f766e;'>x</a>",
    );
    expect(applyLinkColorToHtml('<a style="color:#ff0000;">x</a>', '#0f766e')).toBe(
      '<a style="color:#ff0000;">x</a>',
    );
  });

  it('renders plain text for captions, social links and videos', () => {
    let design = createEmptyDesign();
    design = addRow(design, createRow('r1', 1));
    const columnId = design.rows[0]!.columns[0]!.id;
    const target = { rowId: 'r1', columnId };
    design = addBlock(design, target, {
      ...createBlock('image', 'i1'),
      alt: 'Product photo',
      caption: 'Limited offer',
    });
    design = addBlock(design, target, {
      ...createBlock('social', 's1'),
      links: [
        { network: 'website', url: 'https://example.com' },
        { network: 'x', url: 'https://x.com/acme' },
        { network: 'facebook', url: '' },
      ],
    });
    design = addBlock(design, target, {
      ...createBlock('video', 'v1'),
      thumbnailAlt: 'Watch demo',
      href: 'https://example.com/watch',
    });

    const text = renderEmailText(design);
    expect(text).toContain('Product photo\nLimited offer');
    expect(text).toContain('Website: https://example.com');
    expect(text).toContain('X: https://x.com/acme');
    expect(text).not.toContain('Facebook:');
    expect(text).toContain('Watch demo (https://example.com/watch)');
  });
});
