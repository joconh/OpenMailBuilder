import { DesignValidationError } from './errors.js';
import type { Block, Design, ImageBlock, ImageCrop, ImageCropFit, ImageCropSpec } from './types.js';

export const IMAGE_CROP_FITS: ReadonlyArray<ImageCropFit> = ['cover', 'contain'];

export const DEFAULT_IMAGE_CROP_FIT: ImageCropFit = 'cover';
export const DEFAULT_IMAGE_FOCAL_X = 50;
export const DEFAULT_IMAGE_FOCAL_Y = 50;
export const DEFAULT_IMAGE_CROP_ZOOM = 1;
export const MIN_IMAGE_CROP_ZOOM = 1;
export const MAX_IMAGE_CROP_ZOOM = 4;
export const MIN_IMAGE_CROP_ASPECT_RATIO = 0.1;
export const MAX_IMAGE_CROP_ASPECT_RATIO = 10;

export interface ResolvedImageCrop {
  aspectRatio?: number;
  fit: ImageCropFit;
  focalX: number;
  focalY: number;
  zoom: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function roundCropNumber(value: number): number {
  return Number(value.toFixed(4));
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isImageCropFit(value: unknown): value is ImageCropFit {
  return typeof value === 'string' && (IMAGE_CROP_FITS as readonly string[]).includes(value);
}

export function isImageCropAspectRatio(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_IMAGE_CROP_ASPECT_RATIO &&
    value <= MAX_IMAGE_CROP_ASPECT_RATIO
  );
}

export function isImageCropZoom(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_IMAGE_CROP_ZOOM &&
    value <= MAX_IMAGE_CROP_ZOOM
  );
}

export function isImageCropFocalPoint(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

/** Validate an optional image crop/focal point object for design import and edits. */
export function validateImageCrop(value: unknown, path = 'image.crop'): void {
  if (value === undefined) return;
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  if (value.aspectRatio !== undefined && !isImageCropAspectRatio(value.aspectRatio)) {
    throw new DesignValidationError(
      `${path}.aspectRatio must be a finite number between ${MIN_IMAGE_CROP_ASPECT_RATIO} and ${MAX_IMAGE_CROP_ASPECT_RATIO}`,
    );
  }
  if (value.fit !== undefined && !isImageCropFit(value.fit)) {
    throw new DesignValidationError(`${path}.fit must be cover or contain`);
  }
  if (value.zoom !== undefined && !isImageCropZoom(value.zoom)) {
    throw new DesignValidationError(
      `${path}.zoom must be a finite number between ${MIN_IMAGE_CROP_ZOOM} and ${MAX_IMAGE_CROP_ZOOM}`,
    );
  }
  if (value.focalX !== undefined && !isImageCropFocalPoint(value.focalX)) {
    throw new DesignValidationError(`${path}.focalX must be a finite number between 0 and 100`);
  }
  if (value.focalY !== undefined && !isImageCropFocalPoint(value.focalY)) {
    throw new DesignValidationError(`${path}.focalY must be a finite number between 0 and 100`);
  }
}

/**
 * Keep only valid crop fields and clamp finite numbers into their supported
 * ranges. Invalid fields are dropped so untrusted crop values can never emit
 * unsafe CSS or NaN into the canvas/export.
 */
export function sanitizeImageCrop(value: unknown): ImageCrop | undefined {
  if (!isRecord(value)) return undefined;
  const result: ImageCrop = {};
  if (typeof value.aspectRatio === 'number' && Number.isFinite(value.aspectRatio)) {
    result.aspectRatio = roundCropNumber(
      clampNumber(value.aspectRatio, MIN_IMAGE_CROP_ASPECT_RATIO, MAX_IMAGE_CROP_ASPECT_RATIO),
    );
  }
  if (isImageCropFit(value.fit)) result.fit = value.fit;
  if (typeof value.zoom === 'number' && Number.isFinite(value.zoom)) {
    result.zoom = roundCropNumber(
      clampNumber(value.zoom, MIN_IMAGE_CROP_ZOOM, MAX_IMAGE_CROP_ZOOM),
    );
  }
  if (typeof value.focalX === 'number' && Number.isFinite(value.focalX)) {
    result.focalX = roundCropNumber(clampNumber(value.focalX, 0, 100));
  }
  if (typeof value.focalY === 'number' && Number.isFinite(value.focalY)) {
    result.focalY = roundCropNumber(clampNumber(value.focalY, 0, 100));
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Resolve a crop object to concrete rendering values, or undefined when unset. */
export function resolveImageCrop(value: unknown): ResolvedImageCrop | undefined {
  const safe = sanitizeImageCrop(value);
  if (!safe) return undefined;
  return {
    ...(safe.aspectRatio !== undefined ? { aspectRatio: safe.aspectRatio } : {}),
    fit: safe.fit ?? DEFAULT_IMAGE_CROP_FIT,
    focalX: safe.focalX ?? DEFAULT_IMAGE_FOCAL_X,
    focalY: safe.focalY ?? DEFAULT_IMAGE_FOCAL_Y,
    zoom: safe.zoom ?? DEFAULT_IMAGE_CROP_ZOOM,
  };
}

function cropCssNumber(value: number): string {
  return Number(value.toFixed(4)).toString();
}

/** Inline CSS for the clipping frame around a cropped image. */
export function imageCropFrameCss(
  crop: unknown,
  options: { explicitHeight?: boolean } = {},
): string {
  const resolved = resolveImageCrop(crop);
  if (!resolved) return '';
  let css = 'overflow:hidden;';
  if (resolved.aspectRatio !== undefined && !options.explicitHeight) {
    css += `aspect-ratio:${cropCssNumber(resolved.aspectRatio)};`;
  }
  return css;
}

/** Inline CSS for an image using object-fit, focal point and zoom. */
export function imageCropImageCss(crop: unknown): string {
  const resolved = resolveImageCrop(crop);
  if (!resolved) return '';
  const focal = `${cropCssNumber(resolved.focalX)}% ${cropCssNumber(resolved.focalY)}%`;
  let css = `object-fit:${resolved.fit};object-position:${focal};`;
  if (resolved.zoom > 1) {
    css += `transform:scale(${cropCssNumber(resolved.zoom)});transform-origin:${focal};`;
  }
  return css;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Work out which part of an image the CSS crop shows, and where it lands in a
 * copy at twice the display size (less if the image is too small for that).
 */
export function planImageCrop(
  natural: { width: number; height: number },
  spec: ImageCropSpec,
): { width: number; height: number; source: Rect; target: Rect } {
  const crop = resolveImageCrop(spec.crop) ?? {
    fit: DEFAULT_IMAGE_CROP_FIT,
    focalX: DEFAULT_IMAGE_FOCAL_X,
    focalY: DEFAULT_IMAGE_FOCAL_Y,
    zoom: DEFAULT_IMAGE_CROP_ZOOM,
    aspectRatio: undefined,
  };
  const frameWidth = spec.frameWidth;
  const frameHeight =
    spec.frameHeight ?? frameWidth / (crop.aspectRatio ?? natural.width / natural.height);
  const scale = (crop.fit === 'cover' ? Math.max : Math.min)(
    frameWidth / natural.width,
    frameHeight / natural.height,
  );
  // Position and size of the whole image relative to the frame, as object-fit,
  // object-position and a transform around the focal point would draw it.
  const place = (frame: number, size: number, focal: number) => {
    const origin = frame * (focal / 100);
    const offset = (frame - size * scale) * (focal / 100);
    const start = origin + crop.zoom * (offset - origin);
    const length = size * scale * crop.zoom;
    const from = Math.max(0, start);
    const visible = Math.min(frame, start + length) - from;
    const perPixel = length / size;
    return { from, visible, source: (from - start) / perPixel, sourceSize: visible / perPixel };
  };
  const x = place(frameWidth, natural.width, crop.focalX);
  const y = place(frameHeight, natural.height, crop.focalY);
  const output = Math.min(2, x.sourceSize / x.visible);
  const round = Math.round;
  return {
    width: round(frameWidth * output),
    height: round(frameHeight * output),
    source: { x: round(x.source), y: round(y.source), width: round(x.sourceSize), height: round(y.sourceSize) },
    target: { x: round(x.from * output), y: round(y.from * output), width: round(x.visible * output), height: round(y.visible * output) },
  };
}

/** Width in pixels at which an image or video is shown on a wide screen. */
export function imagePixelWidth(design: Design, block: Block): number {
  const percent = ('width' in block ? block.width : undefined) ?? 100;
  const padding = 'padding' in block ? block.padding : undefined;
  let available = design.body.contentWidth;
  for (const row of design.rows) {
    const column = row.columns.find((candidate) => candidate.blocks.some((item) => item.id === block.id));
    if (!column) continue;
    available =
      ((available - row.padding.left - row.padding.right) * column.width) / 100 -
      column.padding.left -
      column.padding.right;
    break;
  }
  if (padding) available -= padding.left + padding.right;
  return Math.max(1, Math.floor((available * percent) / 100));
}

/** Short stand-in for an address, which may be a data URL megabytes long (FNV-1a). */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(36)}`;
}

/** Changes whenever a saved crop would no longer match the block; `null` without a crop. */
export function imageCropKey(design: Design, block: ImageBlock): string | null {
  const crop = resolveImageCrop(block.crop);
  if (!crop) return null;
  const fixed = block.height && block.height > 0 ? [block.height, imagePixelWidth(design, block)] : 0;
  return JSON.stringify([fingerprint(block.src), crop.aspectRatio ?? 0, crop.fit, crop.focalX, crop.focalY, crop.zoom, fixed]);
}
