import { describe, expect, it, vi } from 'vitest';
import {
  Editor,
  validateMediaFile,
  type MediaAsset,
  type MediaLibraryPort,
  type MediaUploadOptions,
} from '../src/index.js';

function makeEditor(options: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 1000,
    ...options,
  });
}

function makeMediaLibrary(assets: MediaAsset[] = []) {
  const upload = vi.fn(async (file: Blob, options?: MediaUploadOptions): Promise<MediaAsset> => {
    options?.onProgress?.({ loaded: file.size, total: file.size, percent: 100 });
    const asset: MediaAsset = {
      id: `asset-${assets.length + 1}`,
      url: 'https://cdn.example.com/image.png',
      name: 'image.png',
      size: file.size,
    };
    assets.unshift(asset);
    return asset;
  });
  const remove = vi.fn(async (id: string) => {
    const index = assets.findIndex((asset) => asset.id === id);
    if (index !== -1) assets.splice(index, 1);
  });
  const list = vi.fn(async () => [...assets]);
  const port: MediaLibraryPort = {
    list,
    upload,
    remove,
    status: async () => ({ count: assets.length, usedBytes: 128, quotaBytes: 1024 }),
  };
  return { port, list, upload, remove };
}

describe('validateMediaFile', () => {
  it('validates type, byte size and dimensions', () => {
    expect(validateMediaFile({ type: 'text/plain', size: 10 })).toMatch(/image/i);
    expect(validateMediaFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toMatch(/large/i);
    expect(validateMediaFile({ type: 'image/png', size: 1024 }, undefined, { maxBytes: 100 })).toMatch(/large/i);
    expect(validateMediaFile({ type: 'image/png', size: 100 }, { width: 100, height: 80 })).toBeNull();
    expect(
      validateMediaFile({ type: 'image/png', size: 100 }, { width: 80, height: 80 }, { minWidth: 100 }),
    ).toMatch(/narrow/i);
    expect(
      validateMediaFile({ type: 'image/png', size: 100 }, { width: 400, height: 80 }, { maxWidth: 300 }),
    ).toMatch(/wide/i);
    expect(
      validateMediaFile({ type: 'image/png', size: 100 }, { width: 200, height: 20 }, { minHeight: 30 }),
    ).toMatch(/short/i);
    expect(
      validateMediaFile({ type: 'image/png', size: 100 }, { width: 200, height: 400 }, { maxHeight: 300 }),
    ).toMatch(/tall/i);
  });
});

describe('editor media library facade', () => {
  it('reports missing ports and restriction errors', async () => {
    const editor = makeEditor();
    expect(editor.hasMediaLibrary()).toBe(false);
    await expect(editor.listMedia()).rejects.toThrow('No media library configured');
    await expect(editor.uploadMedia(new Blob(['x']))).rejects.toThrow('No media library configured');
    await expect(editor.deleteMedia('a1')).rejects.toThrow('No media library configured');
    expect(await editor.getMediaStatus()).toBeNull();

    const restricted = makeEditor({
      config: { restrictions: { allowImageUpload: false } },
      mediaLibrary: makeMediaLibrary().port,
    });
    expect(restricted.hasMediaLibrary()).toBe(true);
    await expect(restricted.uploadMedia(new Blob(['x']))).rejects.toThrow('Image uploads are disabled');
  });

  it('lists, uploads, deletes and reports media status through the port', async () => {
    const { port, list, upload, remove } = makeMediaLibrary();
    const editor = makeEditor({ mediaLibrary: port });
    expect(editor.hasMediaLibrary()).toBe(true);
    expect(await editor.listMedia({ search: 'hero', limit: 5 })).toEqual([]);
    expect(list).toHaveBeenCalledWith({ search: 'hero', limit: 5 });

    const progress = vi.fn();
    const file = new Blob(['png'], { type: 'image/png' });
    const asset = await editor.uploadMedia(file, { onProgress: progress });
    expect(asset).toMatchObject({ id: 'asset-1', name: 'image.png' });
    expect(upload).toHaveBeenCalledWith(file, expect.objectContaining({ onProgress: progress }));
    expect(progress).toHaveBeenCalledWith({ loaded: 3, total: 3, percent: 100 });

    expect(await editor.getMediaStatus()).toMatchObject({ count: 1, usedBytes: 128 });
    await editor.deleteMedia(asset.id);
    expect(remove).toHaveBeenCalledWith(asset.id);
    expect(await editor.listMedia()).toEqual([]);
  });

  it('returns null media status when the port omits status', async () => {
    const editor = makeEditor({
      mediaLibrary: {
        list: async () => [],
        upload: async (file: Blob) => ({
          id: 'a1',
          url: 'data:image/png;base64,AA',
          name: 'x.png',
          size: file.size,
        }),
        remove: async () => {},
      },
    });
    expect(await editor.getMediaStatus()).toBeNull();
  });
});
