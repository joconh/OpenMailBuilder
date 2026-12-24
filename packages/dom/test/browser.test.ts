import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBlock, createEmptyDesign, createRow } from '@openmailbuilder/core';
import {
  BrowserImageCropper,
  BrowserVideoThumbnailResolver,
  DataUrlImageUploader,
  LocalStorageDesignLibrary,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
  MemoryStorage,
  copyToClipboard,
  defaultStorage,
  downloadTextFile,
  readImageDimensions,
} from '../src/index.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** An `Image` that loads or fails as soon as its address is set. */
function fakeImage(ok: boolean, size = { naturalWidth: 640, naturalHeight: 480 }) {
  return class {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = ok ? size.naturalWidth : 0;
    naturalHeight = ok ? size.naturalHeight : 0;
    width = this.naturalWidth;
    height = this.naturalHeight;
    crossOrigin = '';
    set src(_value: string) {
      queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.()));
    }
  };
}

describe('default storage', () => {
  it('uses localStorage when there is one', () => {
    const storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    expect(defaultStorage()).toBe(storage);
  });

  it('gives up when access is blocked', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    expect(defaultStorage()).toBeNull();
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });
});

describe('list stores', () => {
  const at = 1;
  const stores = [
    ['rows', LocalStorageSavedRowStore, (id: string, name: string) => ({ id, name, row: createRow('r', 1), createdAt: at })],
    ['blocks', LocalStorageSavedBlockStore, (id: string, name: string) => ({ id, name, block: createBlock('text', 'b'), createdAt: at })],
    ['versions', LocalStorageVersionHistoryStore, (id: string, name: string) => ({ id, name, design: createEmptyDesign(), createdAt: at })],
    ['templates', LocalStorageTemplateStore, (id: string, name: string) => ({ id, name, design: createEmptyDesign(), createdAt: at })],
  ] as const;

  it.each(stores)('replaces %s by id and survives bad data', async (_name, Store, item) => {
    const storage = new MemoryStorage();
    const store = new Store(storage) as unknown as {
      save(value: unknown): Promise<void>;
      list(): Promise<Array<{ name: string }>>;
    };
    await store.save(item('a', 'first'));
    await store.save(item('b', 'other'));
    await store.save(item('a', 'second'));
    expect((await store.list()).map((entry) => entry.name).sort()).toEqual(['other', 'second']);

    for (const bad of ['{', '{"not":"a list"}']) {
      storage.getItem = () => bad;
      expect(await store.list()).toEqual([]);
    }
    const none = new Store(null) as unknown as typeof store;
    expect(await none.list()).toEqual([]);
  });

  it('finds drafts by the design name and keeps the others on update', async () => {
    let id = 0;
    const library = new LocalStorageDesignLibrary(new MemoryStorage(), 'k', { idGenerator: () => `d${++id}` });
    const design = createEmptyDesign();
    design.name = 'Summer sale';
    await library.create('one', design);
    await library.create('two', createEmptyDesign());
    await library.save('d1', design);
    expect((await library.list({ search: 'summer' })).map((item) => item.id)).toEqual(['d1']);
    expect(await library.list()).toHaveLength(2);
  });
});

describe('reading files', () => {
  it('uses FileReader when the browser has one', async () => {
    let fail = false;
    vi.stubGlobal(
      'FileReader',
      class {
        result = 'data:text/plain;base64,aGk=';
        error = null;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsDataURL() {
          queueMicrotask(() => (fail ? this.onerror?.() : this.onload?.()));
        }
      },
    );
    const file = new Blob(['hi'], { type: 'image/png' });
    expect((await new DataUrlImageUploader().upload(file)).url).toContain('base64,aGk=');
    fail = true;
    await expect(new DataUrlImageUploader().upload(file)).rejects.toThrow('Failed to read');
  });

  it('measures images with createImageBitmap', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3, height: 4, close }));
    expect(await readImageDimensions(new Blob())).toEqual({ width: 3, height: 4 });
    expect(close).toHaveBeenCalled();
  });

  it('falls back to an image element', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    vi.stubGlobal('Image', fakeImage(true));
    expect(await readImageDimensions(new Blob())).toEqual({ width: 640, height: 480 });
    vi.stubGlobal('Image', fakeImage(false));
    await expect(readImageDimensions(new Blob())).rejects.toThrow('dimensions');
    vi.stubGlobal('Image', undefined);
    expect(await readImageDimensions(new Blob())).toEqual({ width: 0, height: 0 });
  });
});

function fakeDocument(copy: () => boolean) {
  const node = { href: '', download: '', value: '', style: {}, click: vi.fn(), remove: vi.fn(), select: vi.fn() };
  return {
    node,
    document: { createElement: () => node, body: { appendChild: vi.fn() }, execCommand: copy },
  };
}

describe('downloads and clipboard', () => {
  it('downloads text through a temporary link', () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    const { node, document } = fakeDocument(() => true);
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: revoke });
    vi.stubGlobal('document', document);
    downloadTextFile('a.html', '<p>', 'text/html');
    expect(node).toMatchObject({ href: 'blob:x', download: 'a.html' });
    expect(node.click).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    vi.stubGlobal('document', undefined);
    expect(() => downloadTextFile('a.txt', 'x')).not.toThrow();
  });

  it('copies with the clipboard API, or the old command', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyToClipboard('a')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('a');

    vi.stubGlobal('navigator', { clipboard: { writeText: async () => Promise.reject(new Error('denied')) } });
    vi.stubGlobal('document', fakeDocument(() => true).document);
    expect(await copyToClipboard('b')).toBe(true);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', fakeDocument(() => { throw new Error('no'); }).document);
    expect(await copyToClipboard('c')).toBe(false);
    vi.stubGlobal('document', undefined);
    expect(await copyToClipboard('d')).toBe(false);
  });
});

describe('default browser implementations', () => {
  const crop = { frameWidth: 100, crop: { aspectRatio: 1 } };

  it('loads and cuts images with the real elements', async () => {
    const context = { drawImage: vi.fn() };
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => context, toBlob: (done: (b: Blob) => void) => done(new Blob()) }),
    });
    vi.stubGlobal('Image', fakeImage(true));
    expect(await new BrowserImageCropper().crop('https://cdn.test/a.png', crop)).toMatchObject({ width: 200 });
    vi.stubGlobal('Image', fakeImage(false));
    await expect(new BrowserImageCropper().crop('a.png', crop)).rejects.toThrow('copying');
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    vi.stubGlobal('Image', fakeImage(true));
    await expect(new BrowserImageCropper().crop('a.png', crop)).rejects.toThrow('cannot be cropped');
  });

  it('looks up thumbnails with the real image and fetch', async () => {
    vi.stubGlobal('Image', fakeImage(true, { naturalWidth: 1280, naturalHeight: 720 }));
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ thumbnail_url: 'https://i.vimeocdn.com/a.jpg' }) }));
    const resolver = new BrowserVideoThumbnailResolver();
    expect(await resolver.resolve('https://youtu.be/dQw4w9WgXcQ')).toContain('maxresdefault');
    expect(await resolver.resolve('https://vimeo.com/123456')).toContain('vimeocdn');
    vi.stubGlobal('Image', fakeImage(false));
    expect(await resolver.resolve('https://youtu.be/dQw4w9WgXcQ')).toContain('mqdefault');
  });
});
