import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  parseVideoUrl,
  renderEmailHtml,
  resolveVideoThumbnail,
  type Design,
} from '../src/index.js';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

describe('parseVideoUrl', () => {
  it('parses YouTube watch, short, embed and shorts URLs', () => {
    const expected = {
      provider: 'youtube',
      id: 'dQw4w9WgXcQ',
      thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    };
    expect(parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoUrl('https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=10')).toEqual(expected);
    expect(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoUrl('https://www.youtube.com/embed/dQw4w9WgXcQ')).toEqual(expected);
  });

  it('parses Vimeo URLs', () => {
    expect(parseVideoUrl('https://vimeo.com/76979871')).toEqual({
      provider: 'vimeo',
      id: '76979871',
      thumbnailUrl: 'https://vumbnail.com/76979871.jpg',
      embedUrl: 'https://player.vimeo.com/video/76979871',
    });
    expect(parseVideoUrl('https://player.vimeo.com/video/76979871')).toEqual({
      provider: 'vimeo',
      id: '76979871',
      thumbnailUrl: 'https://vumbnail.com/76979871.jpg',
      embedUrl: 'https://player.vimeo.com/video/76979871',
    });
    expect(parseVideoUrl('https://vimeo.com/channels/staffpicks/76979871')).toEqual({
      provider: 'vimeo',
      id: '76979871',
      thumbnailUrl: 'https://vumbnail.com/76979871.jpg',
      embedUrl: 'https://player.vimeo.com/video/76979871',
    });
  });

  it('returns an unknown result for unsupported or unsafe URLs', () => {
    expect(parseVideoUrl('')).toEqual({ provider: 'unknown', id: null, thumbnailUrl: null, embedUrl: null });
    expect(parseVideoUrl('https://example.com/watch?v=123')).toMatchObject({ provider: 'unknown', id: null });
    expect(parseVideoUrl('javascript:alert(1)')).toMatchObject({ provider: 'unknown', id: null });
    expect(parseVideoUrl('https://youtu.be/')).toMatchObject({ provider: 'unknown', id: null });
  });

  it('resolves an automatic thumbnail for empty video thumbnails', () => {
    const video = {
      ...createBlock('video', 'v1'),
      thumbnailSrc: '',
      href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    };
    expect(resolveVideoThumbnail(video)).toBe('https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
    expect(resolveVideoThumbnail({ ...video, thumbnailSrc: 'https://cdn.test/thumb.png' })).toBe(
      'https://cdn.test/thumb.png',
    );
    expect(resolveVideoThumbnail({ ...video, href: 'https://vimeo.com/76979871' })).toBe('https://vumbnail.com/76979871.jpg');
  });
});

describe('video rendering polish', () => {
  it('auto-fills YouTube thumbnails and renders a play overlay', () => {
    const design = designWithBlock({
      ...createBlock('video', 'v1'),
      thumbnailSrc: '',
      thumbnailAlt: 'Launch video',
      href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
    expect(html).toContain('/brand/play-youtube.png');
    expect(html).toContain('position:relative');
    expect(html).toContain('href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
  });

  it('can hide the play overlay and gracefully renders link-only videos', () => {
    let design = designWithBlock({
      ...createBlock('video', 'v1'),
      thumbnailSrc: '',
      href: 'https://example.com/watch',
    });
    let html = renderEmailHtml(design);
    expect(html).toContain('href="https://example.com/watch"');
    expect(html).toContain('Watch video');
    expect(html).not.toContain('<img');

    design = designWithBlock({
      ...createBlock('video', 'v1'),
      thumbnailSrc: 'https://cdn.test/thumb.png',
      href: 'https://example.com/watch',
      showPlayIcon: false,
    });
    html = renderEmailHtml(design);
    expect(html).toContain('src="https://cdn.test/thumb.png"');
    expect(html).not.toContain('▶');
  });

  it('validates showPlayIcon and social iconSrc', () => {
    const videoDesign = designWithBlock({
      ...createBlock('video', 'v1'),
      showPlayIcon: false,
    });
    expect(parseDesign(videoDesign).rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'video',
      showPlayIcon: false,
    });
    const row = videoDesign.rows[0]!;
    const column = row.columns[0]!;
    const video = column.blocks[0]!;
    expect(() =>
      parseDesign({
        ...videoDesign,
        rows: [{ ...row, columns: [{ ...column, blocks: [{ ...video, showPlayIcon: 'no' }] }] }],
      }),
    ).toThrow('showPlayIcon must be a boolean');

    const socialDesign = designWithBlock({
      ...createBlock('social', 's1'),
      links: [{ network: 'x', url: 'https://x.com/acme', iconSrc: 'https://cdn.test/x.svg' }],
    });
    expect(parseDesign(socialDesign).rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'social',
      links: [{ network: 'x', url: 'https://x.com/acme', iconSrc: 'https://cdn.test/x.svg' }],
    });
    const srow = socialDesign.rows[0]!;
    const scol = srow.columns[0]!;
    const social = scol.blocks[0]!;
    expect(() =>
      parseDesign({
        ...socialDesign,
        rows: [
          {
            ...srow,
            columns: [
              { ...scol, blocks: [{ ...social, links: [{ network: 'x', url: 'https://x.com', iconSrc: 1 }] }] },
            ],
          },
        ],
      }),
    ).toThrow('links[0].iconSrc must be a string');
  });

  it('renders configurable social icons safely', () => {
    const design = designWithBlock({
      ...createBlock('social', 's1'),
      links: [
        { network: 'x', url: 'https://x.com/acme', iconSrc: 'https://cdn.test/x.svg' },
        { network: 'website', url: 'https://acme.test', iconSrc: 'javascript:alert(1)' },
      ],
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('src="https://cdn.test/x.svg"');
    expect(html).toContain('alt=""');
    expect(html).not.toContain('javascript:');
  });
});
