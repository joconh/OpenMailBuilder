import {
  DEFAULT_MEDIA_MAX_BYTES,
  cleanDesignName,
  countDesignContent,
  parseDesign,
  setDesignName,
  validateDesignName,
  validateMediaFile,
  parseVideoUrl,
  planImageCrop,
  type Design,
  type DesignLibraryItem,
  type DesignLibraryPort,
  type DesignLibraryQuery,
  type DesignStorePort,
  type DesignVersion,
  type ImageUploadPort,
  type ImageCropperPort,
  type ImageCropSpec,
  type MediaAsset,
  type MediaDimensionLimits,
  type MediaLibraryPort,
  type MediaLibraryQuery,
  type MediaLibraryStatus,
  type MediaUploadOptions,
  type SavedBlock,
  type SavedBlockStorePort,
  type SavedRow,
  type SavedRowStorePort,
  type Template,
  type TemplateStorePort,
  type VersionHistoryStorePort,
  type UploadedImage,
  type VideoThumbnailPort,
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

interface StoredDesignRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  design: Design;
}

export interface LocalStorageDesignLibraryOptions {
  idGenerator?: () => string;
  now?: () => number;
}

function designLibraryQuotaError(): Error {
  const error = new Error('Browser storage is full. Delete drafts or connect a host design library.');
  error.name = 'QuotaExceededError';
  return error;
}

export class LocalStorageDesignLibrary implements DesignLibraryPort {
  private readonly idGenerator: () => string;
  private readonly now: () => number;
  private sequence = 0;

  constructor(
    private readonly storage: StorageLike | null = defaultStorage(),
    private readonly key = 'openmailbuilder:designs',
    options: LocalStorageDesignLibraryOptions = {},
  ) {
    this.idGenerator =
      options.idGenerator ?? (() => `design-${Date.now()}-${++this.sequence}`);
    this.now = options.now ?? (() => Date.now());
  }

  private read(): StoredDesignRecord[] {
    if (!this.storage) return [];
    const raw = this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Design library is not a list');
      return parsed as StoredDesignRecord[];
    } catch {
      throw new Error('Could not read design library');
    }
  }

  private write(records: StoredDesignRecord[]): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(records));
    } catch (error) {
      if (isQuotaError(error)) throw designLibraryQuotaError();
      throw error;
    }
  }

  private toItem(record: StoredDesignRecord): DesignLibraryItem {
    return {
      id: record.id,
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...countDesignContent(record.design),
    };
  }

  private requireRecord(records: StoredDesignRecord[], id: string): StoredDesignRecord {
    const record = records.find((item) => item.id === id);
    if (!record) throw new Error(`Design not found: ${id}`);
    return record;
  }

  async list(query: DesignLibraryQuery = {}): Promise<DesignLibraryItem[]> {
    let records = this.read();
    const search = query.search?.trim().toLowerCase();
    if (search) {
      records = records.filter(
        (record) =>
          record.name.toLowerCase().includes(search) ||
          (record.design.name ?? '').toLowerCase().includes(search),
      );
    }
    const sort = query.sort ?? 'updated';
    records = [...records].sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });
    const offset = Math.max(0, query.offset ?? 0);
    if (query.limit !== undefined) {
      return records.slice(offset, offset + Math.max(0, query.limit)).map((record) => this.toItem(record));
    }
    return records.slice(offset).map((record) => this.toItem(record));
  }

  async create(name: string, design: Design): Promise<DesignLibraryItem> {
    const records = this.read();
    const clean = cleanDesignName(name, design.name);
    const prepared = parseDesign(setDesignName(design, clean));
    const timestamp = this.now();
    const record: StoredDesignRecord = {
      id: this.idGenerator(),
      name: clean,
      createdAt: timestamp,
      updatedAt: timestamp,
      design: prepared,
    };
    this.write([record, ...records]);
    return this.toItem(record);
  }

  async rename(id: string, name: string): Promise<DesignLibraryItem> {
    const error = validateDesignName(name);
    if (error) throw new Error(error);
    const records = this.read();
    const record = this.requireRecord(records, id);
    const clean = cleanDesignName(name, record.name);
    const updated: StoredDesignRecord = {
      ...record,
      name: clean,
      updatedAt: this.now(),
      design: setDesignName(record.design, clean),
    };
    this.write(records.map((item) => (item.id === id ? updated : item)));
    return this.toItem(updated);
  }

  async duplicate(id: string, name?: string): Promise<DesignLibraryItem> {
    const records = this.read();
    const source = this.requireRecord(records, id);
    const requested = name?.trim();
    if (requested) {
      const error = validateDesignName(requested);
      if (error) throw new Error(error);
    }
    const clean = cleanDesignName(requested ?? '', `${source.name} (copy)`);
    const timestamp = this.now();
    const copy: StoredDesignRecord = {
      id: this.idGenerator(),
      name: clean,
      createdAt: timestamp,
      updatedAt: timestamp,
      design: parseDesign(setDesignName(source.design, clean)),
    };
    this.write([copy, ...records]);
    return this.toItem(copy);
  }

  async remove(id: string): Promise<void> {
    const records = this.read();
    const next = records.filter((record) => record.id !== id);
    if (next.length !== records.length) this.write(next);
  }

  async load(id: string): Promise<Design | null> {
    const record = this.read().find((item) => item.id === id);
    if (!record) return null;
    return parseDesign(record.design);
  }

  async save(id: string, design: Design): Promise<DesignLibraryItem> {
    const records = this.read();
    const record = this.requireRecord(records, id);
    const clean = cleanDesignName(design.name, record.name);
    const updated: StoredDesignRecord = {
      ...record,
      name: clean,
      updatedAt: this.now(),
      design: parseDesign(setDesignName(design, clean)),
    };
    this.write(records.map((item) => (item.id === id ? updated : item)));
    return this.toItem(updated);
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

export interface MediaSize {
  width: number;
  height: number;
}

export async function readImageDimensions(file: Blob): Promise<MediaSize> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    const result = { width: bitmap.width, height: bitmap.height };
    bitmap.close?.();
    return result;
  }
  if (typeof Image !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read image dimensions'));
      };
      image.src = url;
    });
  }
  return { width: 0, height: 0 };
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: number; message?: string };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014 ||
    /quota/i.test(candidate.message ?? '')
  );
}

function mediaQuotaError(): Error {
  const error = new Error('Storage quota exceeded. Delete unused images or upload a smaller file.');
  error.name = 'QuotaExceededError';
  return error;
}

function mediaAbortError(): Error {
  const error = new Error('Upload canceled');
  error.name = 'AbortError';
  return error;
}

function uploadedFileName(file: Blob): string {
  const candidate = (file as File).name;
  return typeof candidate === 'string' && candidate.trim() ? candidate : 'Uploaded image';
}

export interface LocalStorageMediaLibraryOptions extends MediaDimensionLimits {
  maxItems?: number;
  uploader?: ImageUploadPort;
  readDimensions?: (file: Blob) => Promise<{ width?: number; height?: number }>;
  idGenerator?: () => string;
  now?: () => number;
  quotaBytes?: number;
  warningRatio?: number;
}

export class LocalStorageMediaLibrary implements MediaLibraryPort {
  private readonly maxItems: number | undefined;
  private readonly uploader: ImageUploadPort;
  private readonly readDimensions:
    | ((file: Blob) => Promise<{ width?: number; height?: number }>)
    | undefined;
  private readonly idGenerator: () => string;
  private readonly now: () => number;
  private readonly quotaBytes: number;
  private readonly warningRatio: number;
  private readonly limits: MediaDimensionLimits;
  private sequence = 0;

  constructor(
    private readonly storage: StorageLike | null = defaultStorage(),
    private readonly key = 'openmailbuilder:media',
    options: LocalStorageMediaLibraryOptions = {},
  ) {
    this.maxItems = options.maxItems;
    this.limits = {
      maxBytes: options.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES,
      minWidth: options.minWidth,
      maxWidth: options.maxWidth,
      minHeight: options.minHeight,
      maxHeight: options.maxHeight,
    };
    this.uploader =
      options.uploader ??
      new DataUrlImageUploader({ maxBytes: this.limits.maxBytes });
    this.readDimensions = options.readDimensions;
    this.idGenerator =
      options.idGenerator ?? (() => `media-${Date.now()}-${++this.sequence}`);
    this.now = options.now ?? (() => Date.now());
    this.quotaBytes = options.quotaBytes ?? 5 * 1024 * 1024;
    this.warningRatio = options.warningRatio ?? 0.78;
  }

  private read(): MediaAsset[] {
    if (!this.storage) return [];
    const raw = this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as MediaAsset[]) : [];
    } catch {
      return [];
    }
  }

  private write(items: MediaAsset[]): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(items));
    } catch (error) {
      if (isQuotaError(error)) throw mediaQuotaError();
      throw error;
    }
  }

  async list(query: MediaLibraryQuery = {}): Promise<MediaAsset[]> {
    let items = this.read();
    const search = query.search?.trim().toLowerCase();
    if (search) {
      items = items.filter(
        (asset) =>
          asset.name.toLowerCase().includes(search) ||
          (asset.alt ?? '').toLowerCase().includes(search),
      );
    }
    const offset = Math.max(0, query.offset ?? 0);
    if (query.limit !== undefined) {
      return items.slice(offset, offset + Math.max(0, query.limit));
    }
    return items.slice(offset);
  }

  async upload(file: Blob, options: MediaUploadOptions = {}): Promise<MediaAsset> {
    if (options.signal?.aborted) throw mediaAbortError();
    const name = uploadedFileName(file);
    const descriptor = { name, type: file.type, size: file.size };
    const basicError = validateMediaFile(descriptor, undefined, this.limits);
    if (basicError) throw new Error(basicError);
    const existing = this.read();
    if (this.maxItems !== undefined && existing.length >= this.maxItems) {
      throw new Error(`Media library is full (max ${this.maxItems} images)`);
    }
    const needsDimensions =
      this.limits.minWidth !== undefined ||
      this.limits.maxWidth !== undefined ||
      this.limits.minHeight !== undefined ||
      this.limits.maxHeight !== undefined;
    let dimensions: { width?: number; height?: number } | undefined;
    if (needsDimensions && this.readDimensions) {
      dimensions = await this.readDimensions(file);
    }
    if (options.signal?.aborted) throw mediaAbortError();
    const dimensionError = validateMediaFile(descriptor, dimensions, this.limits);
    if (dimensionError) throw new Error(dimensionError);
    const report = (percent: number, loaded: number) => {
      options.onProgress?.({ loaded, total: file.size, percent });
    };
    report(0, 0);
    report(25, Math.round(file.size * 0.25));
    const uploaded = await this.uploader.upload(file);
    if (options.signal?.aborted) throw mediaAbortError();
    report(75, Math.round(file.size * 0.75));
    const asset: MediaAsset = {
      id: this.idGenerator(),
      url: uploaded.url,
      name,
      alt: uploaded.alt,
      width: dimensions?.width,
      height: dimensions?.height,
      size: file.size,
      mimeType: file.type,
      createdAt: this.now(),
    };
    this.write([asset, ...existing]);
    report(100, file.size);
    return asset;
  }

  async remove(id: string): Promise<void> {
    const existing = this.read();
    const next = existing.filter((asset) => asset.id !== id);
    if (next.length === existing.length) return;
    this.write(next);
  }

  async status(): Promise<MediaLibraryStatus> {
    const items = this.read();
    const usedBytes = JSON.stringify(items).length * 2;
    return {
      count: items.length,
      usedBytes,
      quotaBytes: this.quotaBytes,
      warning:
        usedBytes >= this.quotaBytes * this.warningRatio
          ? 'Browser storage is almost full. Delete unused images or connect a hosted media library.'
          : undefined,
    };
  }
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

export interface BrowserVideoThumbnailOptions {
  fetch?: (url: string) => Promise<Response>;
  /** Width of the image at `url`, or 0 when it cannot be loaded. */
  imageWidth?: (url: string) => Promise<number>;
}

function loadImageWidth(url: string): Promise<number> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth);
    image.onerror = () => resolve(0);
    image.src = url;
  });
}

/** Looks up the thumbnail YouTube or Vimeo show for a video. */
export class BrowserVideoThumbnailResolver implements VideoThumbnailPort {
  constructor(private readonly options: BrowserVideoThumbnailOptions = {}) {}

  async resolve(url: string): Promise<string | null> {
    const { provider, id } = parseVideoUrl(url);
    if (provider === 'youtube') {
      const base = `https://img.youtube.com/vi/${id}`;
      const full = `${base}/maxresdefault.jpg`;
      // A missing size is answered with a 120px placeholder rather than an error.
      const width = await (this.options.imageWidth ?? loadImageWidth)(full);
      return width > 120 ? full : `${base}/mqdefault.jpg`;
    }
    if (provider !== 'vimeo') return null;
    try {
      const request = this.options.fetch ?? ((target: string) => fetch(target));
      const response = await request(
        `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(url.trim())}`,
      );
      if (!response.ok) return null;
      const { thumbnail_url: thumbnail } = (await response.json()) as { thumbnail_url?: unknown };
      return typeof thumbnail === 'string' && thumbnail.startsWith('https://') ? thumbnail : null;
    } catch {
      return null;
    }
  }
}

export interface BrowserImageCropperOptions {
  loadImage?: (src: string) => Promise<HTMLImageElement>;
  createCanvas?: () => HTMLCanvasElement;
}

function loadCopyableImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Without CORS permission the canvas could not be read back.
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image failed to load'));
    image.src = src;
  });
}

/** Cuts cropped copies of images on a canvas. */
export class BrowserImageCropper implements ImageCropperPort {
  constructor(private readonly options: BrowserImageCropperOptions = {}) {}

  async crop(src: string, spec: ImageCropSpec): Promise<{ blob: Blob; width: number; height: number }> {
    const blocked = 'This image does not allow copying. Upload it first, then crop it.';
    let image: HTMLImageElement;
    try {
      image = await (this.options.loadImage ?? loadCopyableImage)(src);
    } catch {
      throw new Error(blocked);
    }
    const plan = planImageCrop({ width: image.naturalWidth, height: image.naturalHeight }, spec);
    const canvas = this.options.createCanvas?.() ?? document.createElement('canvas');
    canvas.width = plan.width;
    canvas.height = plan.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Images cannot be cropped in this browser');
    const { source: from, target: to } = plan;
    context.drawImage(image, from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height);
    // JPEG has no transparency, so it is only used for images that had none.
    const type = /^data:image\/jpe?g|\.jpe?g($|[?#])/i.test(src) && spec.crop.fit !== 'contain' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (!blob) throw new Error(blocked);
    return { blob, width: plan.width, height: plan.height };
  }
}
