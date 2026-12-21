import { escapeAttr, safeImageUrl } from './entities.js';
import { DesignValidationError } from './errors.js';
import type {
  BackgroundGradient,
  BackgroundGradientType,
  BackgroundImage,
  BackgroundImagePosition,
  BackgroundImageRepeat,
  BackgroundImageSize,
  BackgroundStyle,
} from './types.js';

export const BACKGROUND_IMAGE_SIZES: ReadonlyArray<BackgroundImageSize> = [
  'cover',
  'contain',
  'auto',
];

export const BACKGROUND_IMAGE_REPEATS: ReadonlyArray<BackgroundImageRepeat> = [
  'no-repeat',
  'repeat',
  'repeat-x',
  'repeat-y',
];

export const BACKGROUND_IMAGE_POSITIONS: ReadonlyArray<BackgroundImagePosition> = [
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'top left',
  'top right',
  'bottom left',
  'bottom right',
];

export const BACKGROUND_GRADIENT_TYPES: ReadonlyArray<BackgroundGradientType> = [
  'linear',
  'radial',
];

export const MIN_BACKGROUND_GRADIENT_STOPS = 2;
export const MAX_BACKGROUND_GRADIENT_STOPS = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBackgroundImageSize(value: unknown): value is BackgroundImageSize {
  return typeof value === 'string' && (BACKGROUND_IMAGE_SIZES as readonly string[]).includes(value);
}

function isBackgroundImageRepeat(value: unknown): value is BackgroundImageRepeat {
  return typeof value === 'string' && (BACKGROUND_IMAGE_REPEATS as readonly string[]).includes(value);
}

function isBackgroundImagePosition(value: unknown): value is BackgroundImagePosition {
  return typeof value === 'string' && (BACKGROUND_IMAGE_POSITIONS as readonly string[]).includes(value);
}

function isBackgroundGradientType(value: unknown): value is BackgroundGradientType {
  return typeof value === 'string' && (BACKGROUND_GRADIENT_TYPES as readonly string[]).includes(value);
}

/**
 * Accepts the CSS color forms the editor emits and rejects values that could
 * break out of a declaration or formula.
 */
export function sanitizeCssColor(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return '';
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) return trimmed;
  if (/^rgba?\([0-9.,%\s/]+\)$/i.test(trimmed)) return trimmed;
  if (/^hsla?\([0-9.,deg%\s/]+\)$/i.test(trimmed)) return trimmed;
  if (/^[a-z]+$/i.test(trimmed)) return trimmed;
  return '';
}

/** Sanitize a background image URL and encode characters that are unsafe in CSS `url()`. */
export function sanitizeBackgroundImageUrl(value: unknown): string {
  const safe = safeImageUrl(typeof value === 'string' ? value : undefined);
  if (!safe || safe === '#') return '';
  let out = '';
  for (const char of safe) {
    const code = char.charCodeAt(0);
    const unsafe = /[\s"'()\\]/.test(char) || code < 0x20 || code === 0x7f;
    if (!unsafe) {
      out += char;
      continue;
    }
    const encoded = encodeURIComponent(char);
    out += encoded === char
      ? `%${code.toString(16).toUpperCase().padStart(2, '0')}`
      : encoded;
  }
  return out;
}

export function validateBackgroundImage(value: unknown, path: string): void {
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  if (typeof value.url !== 'string') {
    throw new DesignValidationError(`${path}.url must be a string`);
  }
  if (value.size !== undefined && !isBackgroundImageSize(value.size)) {
    throw new DesignValidationError(`${path}.size must be cover, contain or auto`);
  }
  if (value.repeat !== undefined && !isBackgroundImageRepeat(value.repeat)) {
    throw new DesignValidationError(
      `${path}.repeat must be no-repeat, repeat, repeat-x or repeat-y`,
    );
  }
  if (value.position !== undefined && !isBackgroundImagePosition(value.position)) {
    throw new DesignValidationError(`${path}.position is not supported`);
  }
}

export function validateBackgroundGradient(value: unknown, path: string): void {
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  if (!isBackgroundGradientType(value.type)) {
    throw new DesignValidationError(`${path}.type must be linear or radial`);
  }
  if (value.angle !== undefined) {
    if (typeof value.angle !== 'number' || !Number.isFinite(value.angle)) {
      throw new DesignValidationError(`${path}.angle must be a finite number`);
    }
  }
  if (!Array.isArray(value.stops)) {
    throw new DesignValidationError(`${path}.stops must be an array`);
  }
  if (
    value.stops.length < MIN_BACKGROUND_GRADIENT_STOPS ||
    value.stops.length > MAX_BACKGROUND_GRADIENT_STOPS
  ) {
    throw new DesignValidationError(
      `${path}.stops must contain between ${MIN_BACKGROUND_GRADIENT_STOPS} and ${MAX_BACKGROUND_GRADIENT_STOPS} stops`,
    );
  }
  value.stops.forEach((stop, index) => {
    const stopPath = `${path}.stops[${index}]`;
    if (!isRecord(stop)) throw new DesignValidationError(`${stopPath} must be an object`);
    if (typeof stop.color !== 'string' || !sanitizeCssColor(stop.color)) {
      throw new DesignValidationError(`${stopPath}.color must be a valid CSS color`);
    }
    if (stop.position !== undefined) {
      if (typeof stop.position !== 'number' || !Number.isFinite(stop.position)) {
        throw new DesignValidationError(`${stopPath}.position must be a finite number`);
      }
      if (stop.position < 0 || stop.position > 100) {
        throw new DesignValidationError(`${stopPath}.position must be between 0 and 100`);
      }
    }
  });
}

/** Validate optional background image and gradient fields on any design entity. */
export function validateBackgroundStyle(value: Record<string, unknown>, path: string): void {
  if (value.backgroundImage !== undefined) {
    validateBackgroundImage(value.backgroundImage, `${path}.backgroundImage`);
  }
  if (value.backgroundGradient !== undefined) {
    validateBackgroundGradient(value.backgroundGradient, `${path}.backgroundGradient`);
  }
}

export function isValidBackgroundGradient(value: unknown): value is BackgroundGradient {
  try {
    validateBackgroundGradient(value, 'gradient');
    return true;
  } catch {
    return false;
  }
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

function formatGradientStop(stop: { color: string; position?: number }): string {
  const color = sanitizeCssColor(stop.color);
  if (!color) return '';
  if (
    stop.position !== undefined &&
    Number.isFinite(stop.position)
  ) {
    const position = Math.max(0, Math.min(100, stop.position));
    return `${color} ${formatNumber(position)}%`;
  }
  return color;
}

/** Build a safe CSS gradient value, or an empty string when the gradient is invalid. */
export function renderBackgroundGradient(gradient: BackgroundGradient | undefined): string {
  if (!gradient || typeof gradient !== 'object') return '';
  if (!Array.isArray(gradient.stops) || gradient.stops.length < MIN_BACKGROUND_GRADIENT_STOPS) {
    return '';
  }
  if (gradient.stops.length > MAX_BACKGROUND_GRADIENT_STOPS) return '';
  const stops = gradient.stops
    .map((stop) => (isRecord(stop) ? formatGradientStop(stop as { color: string; position?: number }) : ''))
    .filter(Boolean);
  if (stops.length !== gradient.stops.length) return '';
  if (gradient.type === 'radial') {
    return `radial-gradient(circle, ${stops.join(', ')})`;
  }
  if (gradient.type !== undefined && gradient.type !== 'linear') return '';
  const rawAngle =
    typeof gradient.angle === 'number' && Number.isFinite(gradient.angle) ? gradient.angle : 180;
  const angle = ((rawAngle % 360) + 360) % 360;
  return `linear-gradient(${formatNumber(angle)}deg, ${stops.join(', ')})`;
}

export interface ResolvedBackgroundStyle {
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundRepeat?: string;
  backgroundPosition?: string;
}

/**
 * Resolve safe CSS values for an element's color, background image and gradient.
 * A gradient renders as the top layer, with an image underneath when both are set.
 */
export function resolveBackgroundStyle(
  color?: string,
  background?: BackgroundStyle | null,
): ResolvedBackgroundStyle {
  const resolved: ResolvedBackgroundStyle = {};
  const safeColor = sanitizeCssColor(color);
  if (safeColor && safeColor.toLowerCase() !== 'transparent') {
    resolved.backgroundColor = safeColor;
  }

  const gradient = renderBackgroundGradient(background?.backgroundGradient);
  const rawImage = background?.backgroundImage;
  const image =
    rawImage && typeof rawImage === 'object' ? (rawImage as BackgroundImage) : undefined;
  const imageUrl = image ? sanitizeBackgroundImageUrl(image.url) : '';
  const imageLayer = imageUrl ? `url(${imageUrl})` : '';

  if (gradient && imageLayer) {
    const size = isBackgroundImageSize(image?.size) ? image!.size! : 'cover';
    const repeat = isBackgroundImageRepeat(image?.repeat) ? image!.repeat! : 'no-repeat';
    const position = isBackgroundImagePosition(image?.position) ? image!.position! : 'center';
    resolved.backgroundImage = `${gradient}, ${imageLayer}`;
    resolved.backgroundSize = `100% 100%, ${size}`;
    resolved.backgroundRepeat = `no-repeat, ${repeat}`;
    resolved.backgroundPosition = `center, ${position}`;
  } else if (gradient) {
    resolved.backgroundImage = gradient;
  } else if (imageLayer) {
    resolved.backgroundImage = imageLayer;
    resolved.backgroundSize = isBackgroundImageSize(image?.size) ? image!.size! : 'cover';
    resolved.backgroundRepeat = isBackgroundImageRepeat(image?.repeat)
      ? image!.repeat!
      : 'no-repeat';
    resolved.backgroundPosition = isBackgroundImagePosition(image?.position)
      ? image!.position!
      : 'center';
  }
  return resolved;
}

/** Inline CSS declarations for exported HTML, preserving existing color-only output. */
export function backgroundCss(color?: string, background?: BackgroundStyle | null): string {
  const resolved = resolveBackgroundStyle(color, background);
  let css = '';
  if (resolved.backgroundColor) css += `background-color:${resolved.backgroundColor};`;
  if (resolved.backgroundImage) {
    css += `background-image:${escapeAttr(resolved.backgroundImage)};`;
  }
  if (resolved.backgroundSize) css += `background-size:${resolved.backgroundSize};`;
  if (resolved.backgroundRepeat) css += `background-repeat:${resolved.backgroundRepeat};`;
  if (resolved.backgroundPosition) css += `background-position:${resolved.backgroundPosition};`;
  return css;
}

/** Legacy `background` attribute fallback for email clients that ignore CSS backgrounds. */
export function backgroundImageAttr(background?: BackgroundStyle | null): string {
  const rawImage = background?.backgroundImage;
  const image = rawImage && typeof rawImage === 'object' ? rawImage : undefined;
  const url = image ? sanitizeBackgroundImageUrl(image.url) : '';
  return url ? ` background="${escapeAttr(url)}"` : '';
}
