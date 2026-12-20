import { describe, expect, it } from 'vitest';
import { createBlock, createEmptyDesign, addRow, createRow } from '@openmailbuilder/core';
import {
  DataUrlImageUploader,
  LocalStorageDesignLibrary,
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

describe('LocalStorageDesignLibrary', () => {
  const designWith = (name: string) => ({ ...createEmptyDesign(), name });

  it('creates, lists, searches, sorts, paginates and loads drafts', async () => {
    const storage = new MemoryStorage();
    let n = 0;
    let now = 100;
    const library = new LocalStorageDesignLibrary(storage, 'test:designs', {
      idGenerator: () => `design-${++n}`,
      now: () => now++,
    });
    expect(await library.list()).toEqual([]);
    expect(await library.load('missing')).toBeNull();

    const blank = createEmptyDesign();
    blank.rows.push({
      id: 'r1',
      columns: [
        {
          id: 'c1',
          width: 100,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
          backgroundColor: 'transparent',
          blocks: [createBlock('text', 'b1')],
        },
      ],
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      backgroundColor: 'transparent',
    });
    const alpha = await library.create('  Alpha  ', blank);
    expect(alpha).toMatchObject({
      id: 'design-1',
      name: 'Alpha',
      rowCount: 1,
      blockCount: 1,
      createdAt: 100,
      updatedAt: 100,
    });
    const beta = await library.create('Beta', designWith('Custom'));
    expect(beta.name).toBe('Beta');
    const fallback = await library.create('   ', designWith('Fallback name'));
    expect(fallback.name).toBe('Fallback name');
    const untitled = await library.create('', createEmptyDesign());
    expect(untitled.name).toBe('Untitled email');

    expect((await library.list()).map((item) => item.name)).toEqual([
      'Untitled email',
      'Fallback name',
      'Beta',
      'Alpha',
    ]);
    expect((await library.list({ sort: 'name' })).map((item) => item.name)).toEqual([
      'Alpha',
      'Beta',
      'Fallback name',
      'Untitled email',
    ]);
    expect((await library.list({ sort: 'created' })).map((item) => item.name)[0]).toBe(
      'Untitled email',
    );
    expect((await library.list({ search: 'alp' })).map((item) => item.name)).toEqual(['Alpha']);
    expect((await library.list({ search: 'BET' })).map((item) => item.name)).toEqual(['Beta']);
    expect(await library.list({ search: 'missing' })).toEqual([]);
    expect(await library.list({ limit: 2 })).toHaveLength(2);
    expect((await library.list({ limit: 2, offset: 2 })).map((item) => item.name)).toEqual([
      'Beta',
      'Alpha',
    ]);
    expect(await library.list({ offset: 10 })).toEqual([]);
    expect(await library.list({ limit: 0 })).toEqual([]);

    const loaded = await library.load(alpha.id);
    expect(loaded?.name).toBe('Alpha');
    expect(loaded?.rows[0]!.columns[0]!.blocks[0]!.id).toBe('b1');
    // Loaded designs are independent copies.
    loaded!.name = 'Mutated';
    expect((await library.load(alpha.id))?.name).toBe('Alpha');
  });

  it('saves, renames, duplicates and removes drafts with validation', async () => {
    const storage = new MemoryStorage();
    let n = 0;
    let now = 10;
    const library = new LocalStorageDesignLibrary(storage, 'test:designs:ops', {
      idGenerator: () => `d-${++n}`,
      now: () => now++,
    });
    const created = await library.create('First', designWith('First'));
    const renamed = await library.rename(created.id, '  Renamed  ');
    expect(renamed.name).toBe('Renamed');
    expect(renamed.updatedAt).toBeGreaterThan(created.updatedAt);
    expect((await library.load(created.id))?.name).toBe('Renamed');
    await expect(library.rename(created.id, '   ')).rejects.toThrow('Design name is required');
    await expect(library.rename(created.id, 'x'.repeat(121))).rejects.toThrow(/120 characters/);
    await expect(library.rename('missing', 'Name')).rejects.toThrow('Design not found');
    expect(await library.rename(created.id, 'x'.repeat(140)).catch(() => null)).toBeNull();

    const copy = await library.duplicate(created.id);
    expect(copy).toMatchObject({ id: 'd-2', name: 'Renamed (copy)' });
    const namedCopy = await library.duplicate(created.id, '  Launch copy  ');
    expect(namedCopy.name).toBe('Launch copy');
    const fallbackCopy = await library.duplicate(created.id, '   ');
    expect(fallbackCopy.name).toBe('Renamed (copy)');
    await expect(library.duplicate(created.id, 'x'.repeat(121))).rejects.toThrow(/120 characters/);
    await expect(library.duplicate('missing')).rejects.toThrow('Design not found');

    const updatedDesign = designWith('Updated name');
    updatedDesign.mergeTags = ['first_name'];
    const saved = await library.save(created.id, updatedDesign);
    expect(saved.name).toBe('Updated name');
    expect((await library.load(created.id))?.mergeTags).toEqual(['first_name']);
    const blankNameSave = await library.save(created.id, designWith('   '));
    expect(blankNameSave.name).toBe('Updated name');
    await expect(library.save('missing', updatedDesign)).rejects.toThrow('Design not found');

    await library.remove(copy.id);
    expect((await library.list()).some((item) => item.id === copy.id)).toBe(false);
    await library.remove('missing');

    // Missing storage behaves like an empty, in-memory-only store.
    const noStorage = new LocalStorageDesignLibrary(null, 'test:designs:none');
    expect(await noStorage.list()).toEqual([]);
    expect(await noStorage.load('x')).toBeNull();
    const memoryOnly = await noStorage.create('Memory', designWith('Memory'));
    expect(memoryOnly.name).toBe('Memory');
    expect(memoryOnly.id).toMatch(/^design-/);
    await noStorage.remove(memoryOnly.id);
    await expect(noStorage.save('missing', updatedDesign)).rejects.toThrow('Design not found');
  });

  it('reports corrupt storage and quota errors', async () => {
    const storage = new MemoryStorage();
    storage.setItem('test:designs:bad', '{broken');
    await expect(new LocalStorageDesignLibrary(storage, 'test:designs:bad').list()).rejects.toThrow(
      'Could not read design library',
    );
    storage.setItem('test:designs:obj', '{"not":"array"}');
    await expect(new LocalStorageDesignLibrary(storage, 'test:designs:obj').list()).rejects.toThrow(
      'Could not read design library',
    );

    const quotaStorage = new MemoryStorage();
    const library = new LocalStorageDesignLibrary(quotaStorage, 'test:designs:quota', {
      idGenerator: () => 'q-1',
      now: () => 1,
    });
    await library.create('Seed', designWith('Seed'));
    let failWrites = true;
    const baseSetItem = quotaStorage.setItem.bind(quotaStorage);
    quotaStorage.setItem = (key, value) => {
      if (!failWrites) {
        baseSetItem(key, value);
        return;
      }
      const error = new Error('Quota exceeded');
      error.name = 'QuotaExceededError';
      throw error;
    };
    await expect(library.create('Blocked', designWith('Blocked'))).rejects.toMatchObject({
      name: 'QuotaExceededError',
      message: expect.stringMatching(/storage is full/i),
    });
    quotaStorage.setItem = () => {
      throw new Error('Different failure');
    };
    await expect(library.create('Blocked', designWith('Blocked'))).rejects.toThrow(
      'Different failure',
    );
    failWrites = false;
    quotaStorage.setItem = baseSetItem;
    expect(await library.list()).toHaveLength(1);
  });
});
