import { describe, expect, it, vi } from 'vitest';
import { BrowserVideoThumbnailResolver } from '../src/index.js';

const youtube = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const base = 'https://img.youtube.com/vi/dQw4w9WgXcQ';
const json = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe('BrowserVideoThumbnailResolver', () => {
  it('prefers the full-size YouTube thumbnail', async () => {
    const resolver = new BrowserVideoThumbnailResolver({ imageWidth: async () => 1280 });
    expect(await resolver.resolve(youtube)).toBe(`${base}/maxresdefault.jpg`);
  });

  it('falls back when YouTube has no full-size thumbnail', async () => {
    // YouTube answers with a 120px placeholder for a missing size.
    const resolver = new BrowserVideoThumbnailResolver({ imageWidth: async () => 120 });
    expect(await resolver.resolve(youtube)).toBe(`${base}/mqdefault.jpg`);
  });

  it('reads the Vimeo thumbnail from the official oEmbed endpoint', async () => {
    const fetch = json({ thumbnail_url: 'https://i.vimeocdn.com/video/1_1280' });
    const resolver = new BrowserVideoThumbnailResolver({ fetch });
    expect(await resolver.resolve('https://vimeo.com/76979871')).toBe(
      'https://i.vimeocdn.com/video/1_1280',
    );
    expect(fetch).toHaveBeenCalledWith(
      'https://vimeo.com/api/oembed.json?width=1280&url=https%3A%2F%2Fvimeo.com%2F76979871',
    );
  });

  it('returns null for failed, malformed or unknown lookups', async () => {
    const vimeo = 'https://vimeo.com/76979871';
    for (const fetch of [
      json({}, false),
      json({ thumbnail_url: 'http://insecure.test/a.jpg' }),
      json({ thumbnail_url: 4 }),
      vi.fn(async () => {
        throw new Error('offline');
      }),
    ]) {
      expect(await new BrowserVideoThumbnailResolver({ fetch }).resolve(vimeo)).toBeNull();
    }
    expect(await new BrowserVideoThumbnailResolver().resolve('https://example.com/v')).toBeNull();
  });
});
