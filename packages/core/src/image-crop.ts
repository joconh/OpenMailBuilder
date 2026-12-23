import { DesignValidationError } from './errors.js';
import type { ImageCrop, ImageCropFit } from './types.js';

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
