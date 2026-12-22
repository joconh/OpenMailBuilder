import { sanitizeCssColor } from './backgrounds.js';
import { safeImageUrl } from './entities.js';
import { DesignValidationError } from './errors.js';
import type { ButtonIcon, ButtonIconName } from './types.js';

export const BUTTON_ICON_NAMES = [
  'arrow-right',
  'arrow-left',
  'calendar',
  'cart',
  'check',
  'chevron-right',
  'download',
  'email',
  'external',
  'heart',
  'link',
  'lock',
  'phone',
  'play',
  'search',
  'send',
  'star',
  'user',
] as const satisfies readonly ButtonIconName[];

export const DEFAULT_BUTTON_ICON_SIZE = 16;
export const DEFAULT_BUTTON_ICON_GAP = 8;
export const BUTTON_ICON_MIN_SIZE = 8;
export const BUTTON_ICON_MAX_SIZE = 64;
export const BUTTON_ICON_MAX_GAP = 32;

const BUTTON_ICON_GLYPHS: Record<ButtonIconName, string> = {
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  calendar: '<path d="M4 6h16v14H4zM8 4v4M16 4v4M4 10h16"/>',
  cart: '<path d="M4 4h2l2 11h10l2-7H7M9 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  download: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
  email: '<path d="M4 6h16v12H4zM4 7l8 6 8-6"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.5-7 10-7 10z"/>',
  link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.5 1.5M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.5-1.5"/>',
  lock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 018 0v3"/>',
  phone: '<path d="M6 3h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4c0 1-1 2-2 2C10 20 4 14 4 5c0-1 1-2 2-2z"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  search: '<path d="M10.5 4a6.5 6.5 0 104.2 11.5L20 21M10.5 4a6.5 6.5 0 014.2 11.5"/>',
  send: '<path d="M21 3L10 14M21 3l-6 18-5-7-7-5z"/>',
  star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.4l6.1-.9z"/>',
  user: '<path d="M12 4a4 4 0 110 8 4 4 0 010-8zM5 20c0-4 3-6 7-6s7 2 7 6"/>',
};

const BUTTON_ICON_CACHE = new Map<string, string>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isButtonIconName(value: unknown): value is ButtonIconName {
  return typeof value === 'string' && (BUTTON_ICON_NAMES as readonly string[]).includes(value);
}

/** Render a built-in icon preset as an email-safe SVG data URL. */
export function buttonIconDataUrl(name: ButtonIconName, color = '#ffffff'): string {
  const safeColor = sanitizeCssColor(color) || '#ffffff';
  const cacheKey = `${name}|${safeColor}`;
  const cached = BUTTON_ICON_CACHE.get(cacheKey);
  if (cached) return cached;
  const glyph = BUTTON_ICON_GLYPHS[name] ?? BUTTON_ICON_GLYPHS['arrow-right'];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" ` +
    `fill="none" stroke="${safeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `${glyph}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  BUTTON_ICON_CACHE.set(cacheKey, url);
  return url;
}

export interface ResolvedButtonIcon {
  url: string;
  position: 'left' | 'right';
  size: number;
  gap: number;
}

/** Resolve a stored icon config into renderable values, ignoring unsafe or incomplete icons. */
export function resolveButtonIcon(
  icon: ButtonIcon | undefined,
  fallbackColor = '#ffffff',
): ResolvedButtonIcon | undefined {
  if (!icon) return undefined;
  let url = '';
  if (typeof icon.src === 'string') {
    const safe = safeImageUrl(icon.src);
    if (safe && safe !== '#') url = safe;
  }
  if (!url && isButtonIconName(icon.name)) {
    const color = sanitizeCssColor(icon.color) || sanitizeCssColor(fallbackColor) || '#ffffff';
    url = buttonIconDataUrl(icon.name, color);
  }
  if (!url) return undefined;
  const size = isFiniteNumber(icon.size)
    ? Math.min(BUTTON_ICON_MAX_SIZE, Math.max(BUTTON_ICON_MIN_SIZE, Math.round(icon.size)))
    : DEFAULT_BUTTON_ICON_SIZE;
  const gap = isFiniteNumber(icon.gap)
    ? Math.min(BUTTON_ICON_MAX_GAP, Math.max(0, Math.round(icon.gap)))
    : DEFAULT_BUTTON_ICON_GAP;
  return { url, position: icon.position === 'right' ? 'right' : 'left', size, gap };
}

export function isValidButtonIcon(value: unknown): value is ButtonIcon {
  if (!isRecord(value)) return false;
  if (value.name === undefined && value.src === undefined) return false;
  if (value.name !== undefined && !isButtonIconName(value.name)) return false;
  if (value.src !== undefined && typeof value.src !== 'string') return false;
  if (value.position !== undefined && value.position !== 'left' && value.position !== 'right') {
    return false;
  }
  if (
    value.size !== undefined &&
    (!isFiniteNumber(value.size) ||
      value.size < BUTTON_ICON_MIN_SIZE ||
      value.size > BUTTON_ICON_MAX_SIZE)
  ) {
    return false;
  }
  if (
    value.gap !== undefined &&
    (!isFiniteNumber(value.gap) || value.gap < 0 || value.gap > BUTTON_ICON_MAX_GAP)
  ) {
    return false;
  }
  if (value.color !== undefined && typeof value.color !== 'string') return false;
  return true;
}

export function validateButtonIcon(value: unknown, path: string): void {
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  if (value.name === undefined && value.src === undefined) {
    throw new DesignValidationError(`${path} must include a name or src`);
  }
  if (value.name !== undefined && !isButtonIconName(value.name)) {
    throw new DesignValidationError(`${path}.name is not supported`);
  }
  if (value.src !== undefined && typeof value.src !== 'string') {
    throw new DesignValidationError(`${path}.src must be a string`);
  }
  if (value.position !== undefined && value.position !== 'left' && value.position !== 'right') {
    throw new DesignValidationError(`${path}.position must be left or right`);
  }
  if (value.size !== undefined) {
    if (!isFiniteNumber(value.size)) {
      throw new DesignValidationError(`${path}.size must be a finite number`);
    }
    if (value.size < BUTTON_ICON_MIN_SIZE || value.size > BUTTON_ICON_MAX_SIZE) {
      throw new DesignValidationError(
        `${path}.size must be between ${BUTTON_ICON_MIN_SIZE} and ${BUTTON_ICON_MAX_SIZE}`,
      );
    }
  }
  if (value.gap !== undefined) {
    if (!isFiniteNumber(value.gap)) {
      throw new DesignValidationError(`${path}.gap must be a finite number`);
    }
    if (value.gap < 0 || value.gap > BUTTON_ICON_MAX_GAP) {
      throw new DesignValidationError(`${path}.gap must be between 0 and ${BUTTON_ICON_MAX_GAP}`);
    }
  }
  if (value.color !== undefined && typeof value.color !== 'string') {
    throw new DesignValidationError(`${path}.color must be a string`);
  }
}
