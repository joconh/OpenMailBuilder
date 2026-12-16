import {
  parseDesign,
  type Design,
  type DesignStorePort,
  type DesignVersion,
  type ImageUploadPort,
  type SavedBlock,
  type SavedBlockStorePort,
  type SavedRow,
  type SavedRowStorePort,
  type Template,
  type TemplateStorePort,
  type VersionHistoryStorePort,
  type UploadedImage,
} from '@openmailbuilder/core';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

export function defaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') return globalThis.localStorage;
  } catch {
    // Access to localStorage can throw in sandboxed iframes / privacy modes.
  }
  return null;
}

export class LocalStorageDesignStore implements DesignStorePort {
  constructor(
    private readonly storage: StorageLike | null = defaultStorage(),
    private readonly key = 'openmailbuilder:design',
  ) {}

  async save(design: Design): Promise<void> {
    if (!this.storage) return;
    this.storage.setItem(this.key, JSON.stringify(design));
  }

  async load(): Promise<Design | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(this.key);
    if (!raw) return null;
    return parseDesign(JSON.parse(raw) as unknown);
  }

  async clear(): Promise<void> {
    this.storage?.removeItem(this.key);
  }
}

abstract class LocalStorageJsonStore<T> {
  protected constructor(
    private readonly storage: StorageLike | null,
    private readonly key: string,
  ) {}

  protected read(): T[] {
    if (!this.storage) return [];
    const raw = this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  protected write(items: T[]): void {
    this.storage?.setItem(this.key, JSON.stringify(items));
  }
}

export class LocalStorageSavedRowStore extends LocalStorageJsonStore<SavedRow> implements SavedRowStorePort {
  constructor(storage: StorageLike | null = defaultStorage(), key = 'openmailbuilder:saved-rows') {
    super(storage, key);
  }

  async list(): Promise<SavedRow[]> {
    return this.read();
  }

  async save(row: SavedRow): Promise<void> {
    this.write([...this.read().filter((r) => r.id !== row.id), row]);
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((r) => r.id !== id));
  }
}

export class LocalStorageSavedBlockStore
  extends LocalStorageJsonStore<SavedBlock>
  implements SavedBlockStorePort
{
  constructor(storage: StorageLike | null = defaultStorage(), key = 'openmailbuilder:saved-blocks') {
    super(storage, key);
  }

  async list(): Promise<SavedBlock[]> {
    return this.read();
  }

  async save(block: SavedBlock): Promise<void> {
    this.write([...this.read().filter((item) => item.id !== block.id), block]);
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((item) => item.id !== id));
  }
}

export class LocalStorageVersionHistoryStore
  extends LocalStorageJsonStore<DesignVersion>
  implements VersionHistoryStorePort
{
  constructor(storage: StorageLike | null = defaultStorage(), key = 'openmailbuilder:versions') {
    super(storage, key);
  }

  async list(): Promise<DesignVersion[]> {
    return this.read();
  }

  async save(version: DesignVersion): Promise<void> {
    this.write([...this.read().filter((item) => item.id !== version.id), version]);
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((item) => item.id !== id));
  }
}

export class LocalStorageTemplateStore extends LocalStorageJsonStore<Template> implements TemplateStorePort {
  constructor(storage: StorageLike | null = defaultStorage(), key = 'openmailbuilder:templates') {
    super(storage, key);
  }

  async list(): Promise<Template[]> {
    return this.read();
  }

  async save(template: Template): Promise<void> {
    this.write([...this.read().filter((t) => t.id !== template.id), template]);
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((t) => t.id !== id));
  }
}

export interface DataUrlImageUploaderOptions {
  maxBytes?: number;
}

export class DataUrlImageUploader implements ImageUploadPort {
  private readonly maxBytes: number;

  constructor(options: DataUrlImageUploaderOptions = {}) {
    this.maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  }

  async upload(file: Blob): Promise<UploadedImage> {
    if (!file.type.startsWith('image/')) {
      throw new Error('Only image files can be uploaded');
    }
    if (file.size > this.maxBytes) {
      throw new Error(`Image is too large (max ${Math.round(this.maxBytes / 1024)} KB)`);
    }
    return { url: await blobToDataUrl(file) };
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy fallback
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}
