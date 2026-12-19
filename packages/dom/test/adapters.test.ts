import { describe, expect, it } from 'vitest';
import { createBlock, createEmptyDesign, addRow, createRow } from '@openmailbuilder/core';
import {
  DataUrlImageUploader,
  LocalStorageDesignStore,
  LocalStorageMediaLibrary,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
  MemoryStorage,
  readImageDimensions,
} from '../src/index.js';

describe('localStorage design store', () => {
  it('saves, loads and clears designs', async () => {
    const storage = new MemoryStorage();
    const store = new LocalStorageDesignStore(storage);
    expect(await store.load()).toBeNull();
    const design = addRow(createEmptyDesign(), createRow('r1', 1));
    await store.save(design);
    expect(await store.load()).toEqual(design);
    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it('throws when stored data is corrupt', async () => {
    const storage = new MemoryStorage();
    storage.setItem('openmailbuilder:design', '{not json');
    const store = new LocalStorageDesignStore(storage);
    await expect(store.load()).rejects.toThrow();
  });

  it('returns null when no storage is available', async () => {
    const store = new LocalStorageDesignStore(null);
    expect(await store.load()).toBeNull();
    await expect(store.save(createEmptyDesign())).resolves.toBeUndefined();
  });
});

describe('saved row and template stores', () => {
  it('persists saved rows', async () => {
    const storage = new MemoryStorage();
    const store = new LocalStorageSavedRowStore(storage);
    expect(await store.list()).toEqual([]);
    await store.save({
      id: 's1',
      name: 'Hero',
      row: createRow('r1', 1),
      createdAt: 1,
    });
    expect(await store.list()).toHaveLength(1);
    await store.remove('s1');
    expect(await store.list()).toEqual([]);
  });

  it('persists saved blocks', async () => {
    const storage = new MemoryStorage();
    const store = new LocalStorageSavedBlockStore(storage);
    expect(await store.list()).toEqual([]);
    await store.save({
      id: 'b1',
      name: 'CTA',
      block: createBlock('button', 'block-1'),
      createdAt: 2,
    });
    expect(await store.list()).toHaveLength(1);
    await store.remove('b1');
    expect(await store.list()).toEqual([]);
  });

  it('persists design versions', async () => {
    const storage = new MemoryStorage();
    const store = new LocalStorageVersionHistoryStore(storage);
    expect(await store.list()).toEqual([]);
    await store.save({
      id: 'v1',
      name: 'Launch',
      design: createEmptyDesign(),
      createdAt: 3,
    });
    expect(await store.list()).toHaveLength(1);
    await store.remove('v1');
    expect(await store.list()).toEqual([]);
  });

  it('persists custom templates', async () => {
    const storage = new MemoryStorage();
    const store = new LocalStorageTemplateStore(storage);
    await store.save({ id: 't1', name: 'Mine', design: createEmptyDesign() });
    expect(await store.list()).toHaveLength(1);
    await store.remove('t1');
    expect(await store.list()).toEqual([]);
  });
});

describe('DataUrlImageUploader', () => {
  it('converts image blobs to data URLs', async () => {
    const uploader = new DataUrlImageUploader();
    const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const result = await uploader.upload(blob);
    expect(result.url.startsWith('data:image/png;base64,')).toBe(true);
    expect(result.alt).toBeUndefined();
  });

  it('rejects non-image files and oversized files', async () => {
    const uploader = new DataUrlImageUploader({ maxBytes: 4 });
    await expect(uploader.upload(new Blob(['hello'], { type: 'text/plain' }))).rejects.toThrow(/image/i);
    await expect(uploader.upload(new Blob(['12345'], { type: 'image/png' }))).rejects.toThrow(/large/i);
  });
});

function makeImageFile(name = 'hero.png', bytes = [137, 80, 78, 71], type = 'image/png'): Blob {
  const blob = new Blob([new Uint8Array(bytes)], { type });
  Object.defineProperty(blob, 'name', { value: name });
  return blob;
}

describe('LocalStorageMediaLibrary', () => {
  it('uploads data URLs with progress, lists, searches, deletes and reports status', async () => {
    const storage = new MemoryStorage();
    const library = new LocalStorageMediaLibrary(storage, 'test:media', {
      idGenerator: () => 'media-1',
      now: () => 1234,
      readDimensions: async () => ({ width: 640, height: 320 }),
      minWidth: 100,
      maxWidth: 1000,
    });
    const progress: number[] = [];
    const asset = await library.upload(makeImageFile(), {
      onProgress: (update) => progress.push(update.percent ?? -1),
    });
    expect(asset).toMatchObject({
      id: 'media-1',
      name: 'hero.png',
      mimeType: 'image/png',
      size: 4,
      createdAt: 1234,
    });
    expect(asset.width).toBe(640);
    const dimensionLibrary = new LocalStorageMediaLibrary(storage, 'test:media:dim', {
      idGenerator: () => 'media-dim',
      readDimensions: async () => ({ width: 640, height: 320 }),
      minWidth: 100,
      maxWidth: 1000,
    });
    const dimAsset = await dimensionLibrary.upload(makeImageFile('wide.png'));
    expect(dimAsset).toMatchObject({ width: 640, height: 320 });
    expect(progress[progress.length - 1]).toBe(100);
    expect(progress).toContain(25);
    expect(asset.url.startsWith('data:image/png;base64,')).toBe(true);

    expect(await library.list()).toHaveLength(1);
    expect(await library.list({ search: 'hero' })).toHaveLength(1);
    expect(await library.list({ search: 'missing' })).toEqual([]);
    expect(await library.list({ limit: 0 })).toEqual([]);

    const status = await library.status();
    expect(status).toMatchObject({ count: 1, quotaBytes: 5 * 1024 * 1024 });
    expect(status.usedBytes).toBeGreaterThan(0);
    expect(status.warning).toBeUndefined();

    await library.remove(asset.id);
    expect(await library.list()).toEqual([]);
    await library.remove('missing');
  });

  it('searches alt text and supports limit/offset queries', async () => {
    const storage = new MemoryStorage();
    let n = 0;
    const library = new LocalStorageMediaLibrary(storage, 'test:media:query', {
      idGenerator: () => `media-${++n}`,
      now: () => 2000,
      uploader: {
        async upload(file) {
          return { url: `data:${file.type};base64,AA`, alt: n === 1 ? 'Spring campaign' : 'Winter sale' };
        },
      },
    });
    await library.upload(makeImageFile('one.png'));
    await library.upload(makeImageFile('two.png'));
    expect(await library.list({ search: 'spring' })).toHaveLength(1);
    expect(await library.list({ search: 'SALE' })).toHaveLength(1);
    expect(await library.list({ limit: 1 })).toHaveLength(1);
    expect(await library.list({ offset: 1 })).toHaveLength(1);
    expect(await library.list({ limit: 1, offset: 1 })).toHaveLength(1);
    expect(await library.list({ limit: 1, offset: 5 })).toEqual([]);
  });

  it('validates type, size, dimensions, max items and cancellation', async () => {
    const storage = new MemoryStorage();
    const library = new LocalStorageMediaLibrary(storage, 'test:media:validate', {
      maxBytes: 8,
      minWidth: 100,
      maxWidth: 500,
      minHeight: 50,
      maxHeight: 400,
      maxItems: 1,
      idGenerator: () => 'media-v1',
      readDimensions: async (file) => {
        const name = (file as File).name;
        if (name === 'narrow.png') return { width: 40, height: 100 };
        if (name === 'wide.png') return { width: 900, height: 100 };
        if (name === 'short.png') return { width: 200, height: 10 };
        if (name === 'tall.png') return { width: 200, height: 900 };
        return { width: 300, height: 200 };
      },
    });
    await expect(library.upload(makeImageFile('notes.txt', [1], 'text/plain'))).rejects.toThrow(/image/i);
    await expect(library.upload(makeImageFile('large.png', new Array(20).fill(1)))).rejects.toThrow(/large/i);
    await expect(library.upload(makeImageFile('narrow.png'))).rejects.toThrow(/narrow/i);
    await expect(library.upload(makeImageFile('wide.png'))).rejects.toThrow(/wide/i);
    await expect(library.upload(makeImageFile('short.png'))).rejects.toThrow(/short/i);
    await expect(library.upload(makeImageFile('tall.png'))).rejects.toThrow(/tall/i);

    const aborted = new AbortController();
    aborted.abort();
    await expect(library.upload(makeImageFile('ok.png'), { signal: aborted.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });

    await library.upload(makeImageFile('ok.png'));
    await expect(library.upload(makeImageFile('second.png'))).rejects.toThrow(/full/i);
  });

  it('aborts after a slow uploader resolves and does not persist the asset', async () => {
    const storage = new MemoryStorage();
    let controller: AbortController | null = null;
    const library = new LocalStorageMediaLibrary(storage, 'test:media:abort', {
      uploader: {
        async upload(file) {
          controller?.abort();
          return { url: `data:${file.type};base64,AA` };
        },
      },
    });
    controller = new AbortController();
    await expect(
      library.upload(makeImageFile('slow.png'), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(await library.list()).toEqual([]);
  });

  it('reports quota errors gracefully and warns near the storage limit', async () => {
    const storage = new MemoryStorage();
    let failWrites = false;
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (failWrites) {
        const error = new Error('Exceeded the quota');
        error.name = 'QuotaExceededError';
        throw error;
      }
      originalSetItem(key, value);
    };
    const library = new LocalStorageMediaLibrary(storage, 'test:media:quota', {
      idGenerator: () => 'media-q1',
      quotaBytes: 100,
      warningRatio: 0.5,
    });
    await library.upload(makeImageFile('one.png'));
    const warnStatus = await library.status();
    expect(warnStatus.warning).toMatch(/almost full/i);

    failWrites = true;
    await expect(library.upload(makeImageFile('two.png'))).rejects.toMatchObject({
      name: 'QuotaExceededError',
      message: expect.stringMatching(/quota/i),
    });
    expect(await library.list()).toHaveLength(1);
  });

  it('handles missing storage and corrupt stored data', async () => {
    const noStorage = new LocalStorageMediaLibrary(null, 'test:media:none');
    expect(await noStorage.list()).toEqual([]);
    const asset = await noStorage.upload(makeImageFile('memory.png'));
    expect(asset.name).toBe('memory.png');
    expect((await noStorage.status()).count).toBe(0);

    const storage = new MemoryStorage();
    storage.setItem('test:media:bad', '{broken');
    expect(await new LocalStorageMediaLibrary(storage, 'test:media:bad').list()).toEqual([]);
    storage.setItem('test:media:obj', '{"not":"array"}');
    expect(await new LocalStorageMediaLibrary(storage, 'test:media:obj').list()).toEqual([]);

    const fileStorage = new MemoryStorage();
    const uploader = new LocalStorageMediaLibrary(fileStorage, 'test:media:uploader', {
      uploader: {
        async upload() {
          return { url: 'blob:memory', alt: 'Described' };
        },
      },
    });
    expect(await uploader.upload(new Blob(['x'], { type: 'image/png' }))).toMatchObject({
      name: 'Uploaded image',
      alt: 'Described',
    });
    expect(await uploader.upload(makeImageFile('no-dim.png'))).toMatchObject({ width: undefined });
  });

  it('returns zero dimensions when no browser image API exists', async () => {
    expect(await readImageDimensions(makeImageFile())).toEqual({ width: 0, height: 0 });
  });
});
