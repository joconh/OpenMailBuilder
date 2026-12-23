import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ASSET_BASE_URL,
  Editor,
  createBlock,
  createEmptyDesign,
  createRow,
  parseVideoUrl,
  renderEmailHtml,
  socialIconUrl,
  videoPlayButtonUrl,
  type Block,
} from '../src/index.js';

function designWith(block: Block) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [block];
  return design;
}

const social = () => ({
  ...createBlock('social', 's1'),
  links: [{ network: 'facebook' as const, url: 'https://facebook.com/acme' }],
});
const video = (href: string) => ({
  ...createBlock('video', 'v1'),
  href,
  thumbnailSrc: 'https://cdn.test/t.jpg',
});

describe('brand assets', () => {
  it('builds logo URLs from a base, with or without a trailing slash', () => {
    expect(socialIconUrl('instagram')).toBe(`${DEFAULT_ASSET_BASE_URL}instagram.png`);
    expect(socialIconUrl('x', 'https://cdn.test/brand')).toBe('https://cdn.test/brand/x.png');
    expect(videoPlayButtonUrl('youtube', 'https://cdn.test/b/')).toBe('https://cdn.test/b/play-youtube.png');
  });

  it('falls back to the default base for unsafe values and to the website icon for unknown networks', () => {
    expect(socialIconUrl('x', 'javascript:alert(1)')).toBe(`${DEFAULT_ASSET_BASE_URL}x.png`);
    expect(socialIconUrl('x', '  ')).toBe(`${DEFAULT_ASSET_BASE_URL}x.png`);
    expect(socialIconUrl('../evil' as never)).toBe(`${DEFAULT_ASSET_BASE_URL}website.png`);
  });

  it('uses the configured base in exported emails', () => {
    const editor = new Editor({
      config: { assetBaseUrl: 'https://cdn.test/brand/' },
      initialDesign: designWith(social()),
    });
    expect(editor.exportHtml()).toContain('src="https://cdn.test/brand/facebook.png"');
    expect(renderEmailHtml(designWith(social()))).toContain(`${DEFAULT_ASSET_BASE_URL}facebook.png`);
  });

  it('overlays the provider button only where absolute positioning works', () => {
    const html = renderEmailHtml(designWith(video('https://youtu.be/dQw4w9WgXcQ')));
    expect(html).toContain(`src="${DEFAULT_ASSET_BASE_URL}play-youtube.png"`);
    expect(html).toMatch(/class="omb-video-play-brand"[^>]*style="display:none;/);
    expect(html).toContain('@supports (position:absolute){.omb-video-play-brand{display:block!important;}}');
    expect(html).not.toContain('▶');
  });

  it('keeps the neutral button for other videos and omits it when turned off', () => {
    const custom = renderEmailHtml(designWith(video('https://example.com/watch')));
    expect(custom).toContain('▶');
    expect(custom).not.toContain('omb-video-play-brand');
    const off = renderEmailHtml(
      designWith({ ...video('https://vimeo.com/76979871'), showPlayIcon: false }),
    );
    expect(off).not.toContain('play-vimeo.png');
  });

  it('defaults YouTube thumbnails to a 16:9 image', () => {
    expect(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ').thumbnailUrl).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    );
  });

  it('asks the thumbnail port and falls back when it fails or returns something unsafe', async () => {
    const href = 'https://youtu.be/dQw4w9WgXcQ';
    const fallback = 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg';
    const using = (resolve: () => Promise<string | null>) =>
      new Editor({ videoThumbnails: { resolve } }).resolveVideoThumbnail(href);
    expect(await using(async () => 'https://cdn.test/max.jpg')).toBe('https://cdn.test/max.jpg');
    expect(await using(async () => null)).toBe(fallback);
    expect(await using(async () => 'javascript:alert(1)')).toBe(fallback);
    expect(
      await using(async () => {
        throw new Error('offline');
      }),
    ).toBe(fallback);
    expect(await new Editor().resolveVideoThumbnail(href)).toBe(fallback);
  });
});
