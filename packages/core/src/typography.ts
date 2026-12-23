import { escapeAttr } from './entities.js';
import { DesignValidationError } from './errors.js';
import type { Align, FontStyleValue, TextDirection, TextTransform } from './types.js';

export const TEXT_DIRECTIONS: ReadonlyArray<TextDirection> = ['ltr', 'rtl', 'auto'];
export const FONT_STYLES: ReadonlyArray<FontStyleValue> = ['normal', 'italic'];
export const TEXT_TRANSFORMS: ReadonlyArray<TextTransform> = [
  'none',
  'uppercase',
  'lowercase',
  'capitalize',
];

/** Fallback used when a configured font family is empty or unsafe. */
export const DEFAULT_EMAIL_FONT_FAMILY = 'Arial, Helvetica, sans-serif';

export function isTextDirection(value: unknown): value is TextDirection {
  return (
    typeof value === 'string' && (TEXT_DIRECTIONS as readonly string[]).includes(value)
  );
}

export function isFontStyleValue(value: unknown): value is FontStyleValue {
  return (
    typeof value === 'string' && (FONT_STYLES as readonly string[]).includes(value)
  );
}

export function isTextTransform(value: unknown): value is TextTransform {
  return (
    typeof value === 'string' && (TEXT_TRANSFORMS as readonly string[]).includes(value)
  );
}

export function validateTextDirection(value: unknown, path: string): void {
  if (value !== undefined && !isTextDirection(value)) {
    throw new DesignValidationError(`${path} must be ltr, rtl or auto`);
  }
}

export function validateFontStyleValue(value: unknown, path: string): void {
  if (value !== undefined && !isFontStyleValue(value)) {
    throw new DesignValidationError(`${path} must be normal or italic`);
  }
}

export function validateTextTransformValue(value: unknown, path: string): void {
  if (value !== undefined && !isTextTransform(value)) {
    throw new DesignValidationError(`${path} is not supported`);
  }
}

export function validateOptionalLineHeight(value: unknown, path: string): void {
  if (
    value !== undefined &&
    (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
  ) {
    throw new DesignValidationError(`${path} must be a positive finite number`);
  }
}

export function validateOptionalFontWeight(value: unknown, path: string): void {
  if (
    value !== undefined &&
    (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1000)
  ) {
    throw new DesignValidationError(`${path} must be a finite number between 1 and 1000`);
  }
}

/**
 * Sanitize a CSS font-family list for safe inline style output. Valid font
 * stacks are returned unchanged; values containing CSS-breaking characters
 * fall back instead of being partially reinterpreted.
 */
export function sanitizeFontFamily(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  // eslint-disable-next-line no-control-regex -- reject control characters in CSS values
  if (/[\u0000-\u001f\u007f;{}()<>\\/:!@#$%^&*+=?[\]`|~]/.test(trimmed)) return fallback;
  if (!/[\p{L}\p{N}]/u.test(trimmed)) return fallback;
  const doubleQuotes = trimmed.match(/"/g)?.length ?? 0;
  const singleQuotes = trimmed.match(/'/g)?.length ?? 0;
  if (doubleQuotes % 2 !== 0 || singleQuotes % 2 !== 0) return fallback;
  return trimmed;
}

/** Whether a stored font family survives sanitization without falling back. */
export function isSafeFontFamily(value: unknown): boolean {
  return typeof value === 'string' && sanitizeFontFamily(value) === value.trim();
}

/** Resolve a safe, escaped font family for inline CSS. */
export function safeFontFamily(value: unknown, fallback = DEFAULT_EMAIL_FONT_FAMILY): string {
  const safeFallback = sanitizeFontFamily(fallback, DEFAULT_EMAIL_FONT_FAMILY);
  return escapeAttr(sanitizeFontFamily(value, safeFallback || DEFAULT_EMAIL_FONT_FAMILY));
}

/** Effective text direction for a block, falling back to the email body. */
export function effectiveTextDirection(
  blockDirection?: TextDirection,
  bodyDirection?: TextDirection,
): TextDirection | undefined {
  return blockDirection ?? bodyDirection;
}

/** Map a stored physical alignment for RTL output while preserving LTR output. */
export function resolveTextAlign(align: Align, direction?: TextDirection): Align {
  if (direction !== 'rtl') return align;
  if (align === 'left') return 'right';
  if (align === 'right') return 'left';
  return 'center';
}

/** CSS `text-align` value; `auto` uses logical start/end alignment. */
export function textAlignValue(
  align: Align,
  direction?: TextDirection,
): 'left' | 'center' | 'right' | 'start' | 'end' {
  if (direction === 'auto') {
    if (align === 'left') return 'start';
    if (align === 'right') return 'end';
    return 'center';
  }
  return resolveTextAlign(align, direction);
}

/** ` dir="..."` attribute fragment when an explicit direction is set. */
export function directionAttribute(direction?: TextDirection): string {
  return isTextDirection(direction) ? ` dir="${direction}"` : '';
}

/** Inline CSS direction declaration when an explicit direction is set. */
export function directionCss(direction?: TextDirection): string {
  return direction === 'ltr' || direction === 'rtl' ? `direction:${direction};` : '';
}

export function fontWeightCss(weight?: number | 'bold'): string {
  if (weight === undefined) return '';
  if (weight === 'bold') return 'font-weight:bold;';
  return typeof weight === 'number' && Number.isFinite(weight) && weight > 0
    ? `font-weight:${weight};`
    : '';
}

export function fontStyleCss(style?: FontStyleValue): string {
  return isFontStyleValue(style) ? `font-style:${style};` : '';
}

export function textTransformCss(transform?: TextTransform): string {
  return isTextTransform(transform) && transform !== 'none'
    ? `text-transform:${transform};`
    : '';
}

export function letterSpacingCss(value?: number): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `letter-spacing:${value}px;`
    : '';
}

export function lineHeightCss(value: number | undefined, legacyCss: string): string {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? `line-height:${value}px;`
    : legacyCss;
}
