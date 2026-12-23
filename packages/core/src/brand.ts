import { DesignValidationError } from './errors.js';
import type {
  Block,
  BrandKit,
  Design,
  ResolvedBrandKit,
  Row,
} from './types.js';

export const DEFAULT_BRAND_KIT: Readonly<BrandKit> = Object.freeze({
  primaryColor: '#0f766e',
  secondaryColor: '#cbd5e1',
  backgroundColor: '#f1f5f9',
  textColor: '#1e293b',
  linkColor: '',
  fontFamily: 'Arial, Helvetica, sans-serif',
  buttonTextColor: '#ffffff',
  buttonBorderRadius: 6,
  buttonFontSize: 16,
  buttonFontWeight: 700,
  contentWidth: 640,
  rowPadding: 12,
  columnPadding: 0,
  blockPadding: 8,
});

export const BRAND_KIT_KEYS: ReadonlyArray<keyof BrandKit> = Object.freeze([
  'primaryColor',
  'secondaryColor',
  'backgroundColor',
  'textColor',
  'linkColor',
  'fontFamily',
  'buttonTextColor',
  'buttonBorderRadius',
  'buttonFontSize',
  'buttonFontWeight',
  'contentWidth',
  'rowPadding',
  'columnPadding',
  'blockPadding',
]);

const STRING_KEYS = new Set<keyof BrandKit>([
  'primaryColor',
  'secondaryColor',
  'backgroundColor',
  'textColor',
  'linkColor',
  'fontFamily',
  'buttonTextColor',
]);

const NUMBER_KEYS = new Set<keyof BrandKit>([
  'buttonBorderRadius',
  'buttonFontSize',
  'buttonFontWeight',
  'contentWidth',
  'rowPadding',
  'columnPadding',
  'blockPadding',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateBrandEntry(key: keyof BrandKit, value: unknown, path: string): void {
  if (STRING_KEYS.has(key)) {
    if (typeof value !== 'string') {
      throw new DesignValidationError(`${path}.${key} must be a string`);
    }
    return;
  }
  if (NUMBER_KEYS.has(key)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new DesignValidationError(`${path}.${key} must be a finite number`);
    }
    if (value < 0) {
      throw new DesignValidationError(`${path}.${key} must be non-negative`);
    }
    if (key === 'contentWidth' && (value < 320 || value > 1200)) {
      throw new DesignValidationError(`${path}.contentWidth must be between 320 and 1200`);
    }
    if (key === 'buttonFontWeight' && (value < 100 || value > 900)) {
      throw new DesignValidationError(`${path}.buttonFontWeight must be between 100 and 900`);
    }
  }
}

/** Validate a partial brand kit. Used for design overrides and editor updates. */
export function validateBrandKitInput(
  input: unknown,
  path = 'brand',
): Partial<BrandKit> {
  if (!isRecord(input)) throw new DesignValidationError(`${path} must be an object`);
  const result: Partial<BrandKit> = {};
  for (const [rawKey, value] of Object.entries(input)) {
    const key = rawKey as keyof BrandKit;
    if (!BRAND_KIT_KEYS.includes(key)) {
      throw new DesignValidationError(`${path}.${rawKey} is not supported`);
    }
    if (value === undefined) continue;
    validateBrandEntry(key, value, path);
    (result as Record<string, unknown>)[rawKey] = value;
  }
  return result;
}

/**
 * Merge brand sources over the defaults. Later sources win. The resulting
 * object is frozen so resolved brand styles can be treated as read-only.
 */
export function resolveBrandKit(
  ...sources: Array<Partial<BrandKit> | undefined>
): ResolvedBrandKit {
  const merged: Record<string, unknown> = { ...DEFAULT_BRAND_KIT };
  for (const source of sources) {
    if (!source) continue;
    for (const key of BRAND_KIT_KEYS) {
      const value = source[key];
      if (value === undefined) continue;
      if (STRING_KEYS.has(key) && typeof value === 'string') merged[key] = value;
      else if (NUMBER_KEYS.has(key) && typeof value === 'number' && Number.isFinite(value)) {
        merged[key] = value;
      }
    }
  }
  return Object.freeze(merged as unknown as BrandKit);
}

export function brandKitsEqual(a: BrandKit, b: BrandKit): boolean {
  return BRAND_KIT_KEYS.every((key) => a[key] === b[key]);
}

export function applyBrandToDesign(design: Design, brand: BrandKit): Design {
  const next = structuredClone(design);
  next.body.backgroundColor = brand.backgroundColor;
  next.body.contentWidth = brand.contentWidth;
  next.body.fontFamily = brand.fontFamily;
  next.body.textColor = brand.textColor;
  if (brand.linkColor) next.body.linkColor = brand.linkColor;
  else delete next.body.linkColor;
  return next;
}

export function applyBrandToRow(row: Row, brand: BrandKit): Row {
  const next = structuredClone(row);
  next.padding = {
    top: brand.rowPadding,
    right: brand.rowPadding,
    bottom: brand.rowPadding,
    left: brand.rowPadding,
  };
  for (const column of next.columns) {
    column.padding = {
      top: brand.columnPadding,
      right: brand.columnPadding,
      bottom: brand.columnPadding,
      left: brand.columnPadding,
    };
  }
  return next;
}

export function applyBrandToBlock(block: Block, brand: BrandKit): Block {
  if (block.type === 'spacer' || block.type === 'custom') return block;
  const next = structuredClone(block) as Block & {
    padding?: { top: number; right: number; bottom: number; left: number };
  };
  if (next.padding) {
    next.padding = {
      top: brand.blockPadding,
      right: brand.blockPadding,
      bottom: brand.blockPadding,
      left: brand.blockPadding,
    };
  }
  switch (next.type) {
    case 'text':
      next.color = brand.textColor;
      next.fontFamily = brand.fontFamily;
      break;
    case 'image':
    case 'video':
    case 'html':
      break;
    case 'button':
      next.backgroundColor = brand.primaryColor;
      next.color = brand.buttonTextColor;
      next.fontSize = brand.buttonFontSize;
      next.borderRadius = brand.buttonBorderRadius;
      next.fontWeight = brand.buttonFontWeight;
      break;
    case 'divider':
      next.color = brand.secondaryColor;
      break;
    case 'social':
      next.backgroundColor = brand.primaryColor;
      next.color = brand.buttonTextColor;
      break;
    case 'menu':
      next.color = brand.primaryColor;
      next.fontFamily = brand.fontFamily;
      break;
    case 'table':
      next.headerBackgroundColor = brand.primaryColor;
      next.headerColor = brand.buttonTextColor;
      next.borderColor = brand.secondaryColor;
      next.cellColor = brand.textColor;
      break;
    case 'countdown':
      next.color = brand.primaryColor;
      next.labelColor = brand.textColor;
      next.cellBorderColor = brand.secondaryColor;
      next.fontFamily = brand.fontFamily;
      break;
    case 'cards':
      next.titleColor = brand.textColor;
      next.textColor = brand.textColor;
      next.priceColor = brand.primaryColor;
      next.buttonBackgroundColor = brand.primaryColor;
      next.buttonColor = brand.buttonTextColor;
      next.buttonBorderRadius = brand.buttonBorderRadius;
      next.cardBorderColor = brand.secondaryColor;
      next.fontFamily = brand.fontFamily;
      break;
  }
  return next as Block;
}

function updatePaddingSides(
  padding: { top: number; right: number; bottom: number; left: number },
  oldValue: number,
  newValue: number,
): void {
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    if (padding[side] === oldValue) padding[side] = newValue;
  }
}

/**
 * Update every value that still matches the previous brand style, leaving
 * explicit overrides intact. This makes brand changes flow through inherited
 * design elements while preserving per-element customization.
 */
export function propagateBrandChange(
  design: Design,
  oldBrand: BrandKit,
  newBrand: BrandKit,
): Design {
  if (brandKitsEqual(oldBrand, newBrand)) return design;
  const next = structuredClone(design);

  if (oldBrand.backgroundColor !== newBrand.backgroundColor && next.body.backgroundColor === oldBrand.backgroundColor) {
    next.body.backgroundColor = newBrand.backgroundColor;
  }
  if (oldBrand.contentWidth !== newBrand.contentWidth && next.body.contentWidth === oldBrand.contentWidth) {
    next.body.contentWidth = newBrand.contentWidth;
  }
  if (oldBrand.fontFamily !== newBrand.fontFamily && next.body.fontFamily === oldBrand.fontFamily) {
    next.body.fontFamily = newBrand.fontFamily;
  }
  if (oldBrand.textColor !== newBrand.textColor && next.body.textColor === oldBrand.textColor) {
    next.body.textColor = newBrand.textColor;
  }
  if (oldBrand.linkColor !== newBrand.linkColor && (next.body.linkColor ?? '') === oldBrand.linkColor) {
    if (newBrand.linkColor) next.body.linkColor = newBrand.linkColor;
    else delete next.body.linkColor;
  }

  for (const row of next.rows) {
    if (oldBrand.rowPadding !== newBrand.rowPadding) {
      updatePaddingSides(row.padding, oldBrand.rowPadding, newBrand.rowPadding);
    }
    for (const column of row.columns) {
      if (oldBrand.columnPadding !== newBrand.columnPadding) {
        updatePaddingSides(column.padding, oldBrand.columnPadding, newBrand.columnPadding);
      }
      for (const block of column.blocks) {
        if (block.type === 'spacer' || block.type === 'custom') continue;
        if (oldBrand.blockPadding !== newBrand.blockPadding && block.padding) {
          updatePaddingSides(block.padding, oldBrand.blockPadding, newBrand.blockPadding);
        }
        if (block.type === 'text') {
          if (oldBrand.textColor !== newBrand.textColor && block.color === oldBrand.textColor) {
            block.color = newBrand.textColor;
          }
          if (
            oldBrand.fontFamily !== newBrand.fontFamily &&
            (block.fontFamily === undefined || block.fontFamily === oldBrand.fontFamily)
          ) {
            block.fontFamily = newBrand.fontFamily;
          }
        } else if (block.type === 'button') {
          if (oldBrand.primaryColor !== newBrand.primaryColor && block.backgroundColor === oldBrand.primaryColor) {
            block.backgroundColor = newBrand.primaryColor;
          }
          if (oldBrand.buttonTextColor !== newBrand.buttonTextColor && block.color === oldBrand.buttonTextColor) {
            block.color = newBrand.buttonTextColor;
          }
          if (oldBrand.buttonFontSize !== newBrand.buttonFontSize && block.fontSize === oldBrand.buttonFontSize) {
            block.fontSize = newBrand.buttonFontSize;
          }
          if (oldBrand.buttonBorderRadius !== newBrand.buttonBorderRadius && block.borderRadius === oldBrand.buttonBorderRadius) {
            block.borderRadius = newBrand.buttonBorderRadius;
          }
          if (oldBrand.buttonFontWeight !== newBrand.buttonFontWeight) {
            if (block.fontWeight === undefined || block.fontWeight === oldBrand.buttonFontWeight) {
              block.fontWeight = newBrand.buttonFontWeight;
            }
          }
        } else if (block.type === 'divider') {
          if (oldBrand.secondaryColor !== newBrand.secondaryColor && block.color === oldBrand.secondaryColor) {
            block.color = newBrand.secondaryColor;
          }
        } else if (block.type === 'social') {
          if (oldBrand.primaryColor !== newBrand.primaryColor && block.backgroundColor === oldBrand.primaryColor) {
            block.backgroundColor = newBrand.primaryColor;
          }
          if (oldBrand.buttonTextColor !== newBrand.buttonTextColor && block.color === oldBrand.buttonTextColor) {
            block.color = newBrand.buttonTextColor;
          }
        } else if (block.type === 'menu') {
          if (oldBrand.primaryColor !== newBrand.primaryColor && block.color === oldBrand.primaryColor) {
            block.color = newBrand.primaryColor;
          }
          if (
            oldBrand.fontFamily !== newBrand.fontFamily &&
            (block.fontFamily === undefined || block.fontFamily === oldBrand.fontFamily)
          ) {
            block.fontFamily = newBrand.fontFamily;
          }
        } else if (block.type === 'table') {
          if (oldBrand.primaryColor !== newBrand.primaryColor && block.headerBackgroundColor === oldBrand.primaryColor) {
            block.headerBackgroundColor = newBrand.primaryColor;
          }
          if (oldBrand.buttonTextColor !== newBrand.buttonTextColor && block.headerColor === oldBrand.buttonTextColor) {
            block.headerColor = newBrand.buttonTextColor;
          }
          if (oldBrand.secondaryColor !== newBrand.secondaryColor && block.borderColor === oldBrand.secondaryColor) {
            block.borderColor = newBrand.secondaryColor;
          }
          if (oldBrand.textColor !== newBrand.textColor && block.cellColor === oldBrand.textColor) {
            block.cellColor = newBrand.textColor;
          }
        } else if (block.type === 'cards') {
          const inherit = (
            field:
              | 'titleColor'
              | 'textColor'
              | 'priceColor'
              | 'buttonBackgroundColor'
              | 'buttonColor'
              | 'cardBorderColor',
            key: 'textColor' | 'primaryColor' | 'buttonTextColor' | 'secondaryColor',
          ) => {
            if (block[field] === oldBrand[key]) block[field] = newBrand[key];
          };
          inherit('titleColor', 'textColor');
          inherit('textColor', 'textColor');
          inherit('priceColor', 'primaryColor');
          inherit('buttonBackgroundColor', 'primaryColor');
          inherit('buttonColor', 'buttonTextColor');
          inherit('cardBorderColor', 'secondaryColor');
          if (block.buttonBorderRadius === oldBrand.buttonBorderRadius) {
            block.buttonBorderRadius = newBrand.buttonBorderRadius;
          }
          if (block.fontFamily === undefined || block.fontFamily === oldBrand.fontFamily) {
            block.fontFamily = newBrand.fontFamily;
          }
        } else if (block.type === 'countdown') {
          if (oldBrand.primaryColor !== newBrand.primaryColor && block.color === oldBrand.primaryColor) {
            block.color = newBrand.primaryColor;
          }
          if (oldBrand.textColor !== newBrand.textColor && block.labelColor === oldBrand.textColor) {
            block.labelColor = newBrand.textColor;
          }
          if (
            oldBrand.secondaryColor !== newBrand.secondaryColor &&
            block.cellBorderColor === oldBrand.secondaryColor
          ) {
            block.cellBorderColor = newBrand.secondaryColor;
          }
          if (
            oldBrand.fontFamily !== newBrand.fontFamily &&
            (block.fontFamily === undefined || block.fontFamily === oldBrand.fontFamily)
          ) {
            block.fontFamily = newBrand.fontFamily;
          }
        }
      }
    }
  }
  return next;
}
