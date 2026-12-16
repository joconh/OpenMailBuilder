import { describe, expect, it } from 'vitest';
import { createBlock, createEmptyDesign, addRow, createRow } from '@openmailbuilder/core';
import {
  DataUrlImageUploader,
  LocalStorageDesignStore,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
  MemoryStorage,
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
