import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  linkTextHtml,
  parseDesign,
  parseVideoUrl,
  renderEmailHtml,
  socialIconDataUrl,
  type Block,
  type Design,
} from '../src/index.js';

function designWithBlocks(blocks: Block[], configureRow?: (design: Design) => Design) {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const row = design.rows[0]!;
  for (const block of blocks) {
    design = addBlock(design, { rowId: row.id, columnId: row.columns[0]!.id }, block);
  }
  return configureRow ? configureRow(design) : design;
}

describe('link options and behavior', () => {
  it('supports custom link html targets and nofollow', () => {
    expect(linkTextHtml('Click', 'https://example.com', { target: '_self', noFollow: true })).toBe(
      '<a href="https://example.com" target="_self" rel="nofollow">Click</a>',
    );
    expect(linkTextHtml('Click', 'https://example.com', { target: '_blank', noFollow: true })).toBe(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">Click</a>',
    );
  });

  it('renders target and nofollow on button, image, menu, social and video links', () => {
    const design = designWithBlocks([
      { ...createBlock('button', 'b1'), href: 'https://example.com/b', target: '_self', noFollow: true },
      { ...createBlock('image', 'i1'), href: 'https://example.com/i', target: '_self', noFollow: true },
      { ...createBlock('menu', 'm1'), items: [{ label: 'Docs', href: 'https://example.com/m', target: '_self', noFollow: true }] },
      {
        ...createBlock('social', 's1'),
        links: [{ network: 'email', url: 'mailto:hi@example.com', target: '_self', noFollow: true }],
      },
      { ...createBlock('video', 'v1'), thumbnailSrc: 'https://example.com/t.jpg', href: 'https://example.com/v', target: '_self', noFollow: true },
    ]);
    const html = renderEmailHtml(design);
    expect(html).toContain('href="https://example.com/b" target="_self" rel="nofollow"');
    expect(html).toContain('href="https://example.com/i" target="_self" rel="nofollow"');
    expect(html).toContain('href="https://example.com/m" target="_self" rel="nofollow"');
    expect(html).toContain('href="mailto:hi@example.com" target="_self" rel="nofollow"');
    expect(html).toContain('href="https://example.com/v" target="_self" rel="nofollow"');
  });

  it('validates link behavior fields', () => {
    const design = designWithBlocks([{ ...createBlock('button', 'b1'), target: '_top' as never }]);
    expect(() => parseDesign(design)).toThrow('target must be _blank or _self');
    const noFollowDesign = designWithBlocks([{ ...createBlock('button', 'b1'), noFollow: 'yes' as never }]);
    expect(() => parseDesign(noFollowDesign)).toThrow('noFollow must be a boolean');
  });
});

describe('social icons and expanded networks', () => {
  it('renders built-in brand logos and supports icon-only mode', () => {
    const design = designWithBlocks([
      {
        ...createBlock('social', 's1'),
        iconOnly: true,
        iconSize: 24,
        iconSpacing: 8,
        iconRadius: 12,
        links: [
          { network: 'instagram', url: 'https://instagram.com/acme' },
          { network: 'x', url: 'https://x.com/acme' },
          { network: 'email', url: 'mailto:hi@example.com' },
        ],
      },
    ]);
    expect(parseDesign(design).rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      iconOnly: true,
      iconSize: 24,
      iconSpacing: 8,
      iconRadius: 12,
    });
    expect(socialIconDataUrl('instagram')).toContain('data:image/svg+xml');
    expect(socialIconDataUrl('email')).toContain('data:image/svg+xml');
    const html = renderEmailHtml(design);
    expect(html).toContain('data:image/svg+xml');
    expect(html).toContain('width="24"');
    expect(html).toContain('border-radius:12px');
    expect(html).toContain('alt="Instagram"');
    expect(html).not.toContain('>Instagram<');
    expect(html).toContain('title="Email"');
  });

  it('uses a custom icon URL when valid and falls back safely', () => {
    const design = designWithBlocks([
      {
        ...createBlock('social', 's1'),
        links: [
          { network: 'x', url: 'https://x.com/acme', iconSrc: 'https://cdn.test/x.svg' },
          { network: 'facebook', url: 'https://facebook.com/acme', iconSrc: 'javascript:alert(1)' },
        ],
      },
    ]);
    const html = renderEmailHtml(design);
    expect(html).toContain('src="https://cdn.test/x.svg"');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('data:image/svg+xml');
  });

  it('validates social icon layout fields', () => {
    const design = designWithBlocks([
      { ...createBlock('social', 's1'), iconSize: '16' as never },
    ]);
    expect(() => parseDesign(design)).toThrow('iconSize must be a finite number');
    const emailNetwork = designWithBlocks([
      { ...createBlock('social', 's1'), links: [{ network: 'email', url: 'mailto:hi@example.com' }] },
    ]);
    expect(parseDesign(emailNetwork).rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      links: [{ network: 'email' }],
    });
  });
});

describe('video provider and styling options', () => {
  it('auto-detects Vimeo thumbnails and supports provider badges and aspect ratios', () => {
    expect(parseVideoUrl('https://vimeo.com/76979871').thumbnailUrl).toBe('https://vumbnail.com/76979871.jpg');
    const design = designWithBlocks([
      {
        ...createBlock('video', 'v1'),
        thumbnailSrc: '',
        href: 'https://vimeo.com/76979871',
        provider: 'auto',
        aspectRatio: '16:9',
        height: 220,
        showProviderBadge: true,
        playIconColor: '#ff0000',
        playIconSize: 64,
      },
    ]);
    const html = renderEmailHtml(design);
    expect(html).toContain('https://vumbnail.com/76979871.jpg');
    expect(html).toContain('aspect-ratio:16:9');
    expect(html).toContain('height:220px');
    expect(html).toContain('width:64px;height:64px');
    expect(html).toContain('color:#ff0000');
    expect(html).toContain('left:8px;top:8px');
  });

  it('suppresses automatic thumbnails for custom providers and validates provider fields', () => {
    const design = designWithBlocks([
      {
        ...createBlock('video', 'v1'),
        thumbnailSrc: '',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        provider: 'custom',
      },
    ]);
    const html = renderEmailHtml(design);
    expect(html).toContain('Watch video');
    expect(html).not.toContain('img.youtube.com');
    expect(() =>
      parseDesign(designWithBlocks([{ ...createBlock('video', 'v1'), provider: 'unknown' as never }])),
    ).toThrow('provider is not supported');
    expect(() =>
      parseDesign(designWithBlocks([{ ...createBlock('video', 'v1'), aspectRatio: '21:9' as never }])),
    ).toThrow('aspectRatio is not supported');
  });
});

describe('component layout and style parity', () => {
  it('renders visibility classes, borders, spacing, dimensions and component-specific fields', () => {
    const design = designWithBlocks(
      [
        {
          ...createBlock('text', 't1'),
          letterSpacing: 1.5,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: '#111111',
          borderRadius: 8,
          hideOnMobile: true,
        },
        {
          ...createBlock('image', 'i1'),
          height: 120,
          borderWidth: 1,
          borderColor: '#222222',
          target: '_self',
        },
        {
          ...createBlock('button', 'b1'),
          fullWidth: true,
          height: 48,
          letterSpacing: 2,
          textTransform: 'uppercase',
          borderWidth: 2,
          borderStyle: 'dotted',
          borderColor: '#333333',
        },
        { ...createBlock('divider', 'd1'), align: 'left' },
        { ...createBlock('spacer', 'sp1'), width: 50 },
        {
          ...createBlock('menu', 'm1'),
          fontFamily: 'Georgia, serif',
          letterSpacing: 1,
          itemSpacing: 12,
        },
        {
          ...createBlock('table', 'tb1'),
          headerRow: false,
          cellPadding: 6,
          cellAlign: 'center',
          borderWidth: 2,
          borderStyle: 'dashed',
          borderRadius: 10,
        },
        {
          ...createBlock('html', 'h1'),
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: '#444444',
        },
      ],
      (draft) => ({
        ...draft,
        rows: draft.rows.map((row) => ({
          ...row,
          borderWidth: 1,
          borderColor: '#555555',
          borderRadius: 6,
          hideOnDesktop: true,
          columns: row.columns.map((column) => ({ ...column, verticalAlign: 'middle' })),
        })),
      }),
    );
    const html = renderEmailHtml(design);
    expect(html).toContain('class="omb-hide-mobile"');
    expect(html).toContain('class="omb-hide-desktop"');
    expect(html).toContain('letter-spacing:1.5px');
    expect(html).toContain('border:2px dashed #111111');
    expect(html).toContain('height:120px;object-fit:cover');
    expect(html).toContain('display:table;width:100%');
    expect(html).toContain('height:48px');
    expect(html).toContain('letter-spacing:2px');
    expect(html).toContain('text-transform:uppercase');
    expect(html).toContain('border:2px dotted #333333');
    expect(html).toContain('margin:0;');
    expect(html).toContain('width:50%');
    expect(html).toContain('font-family:Georgia, serif');
    expect(html).toContain('letter-spacing:1px');
    expect(html).toContain('padding:10px 20px');
    expect(html).not.toContain('<th');
    expect(html).toContain('padding:6px');
    expect(html).toContain('text-align:center');
    expect(html).toContain('border:2px dashed #cbd5e1');
    expect(html).toContain('valign="middle"');
  });
});
