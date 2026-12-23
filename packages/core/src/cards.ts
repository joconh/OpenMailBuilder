import { safeImageUrl, safeLinkUrl } from './entities.js';
import { DesignValidationError } from './errors.js';
import type { CardItem } from './types.js';

export const MIN_CARD_ITEMS = 1;
export const MAX_CARD_ITEMS = 12;
export const MAX_CARD_COLUMNS = 4;
export const DEFAULT_CARD_COLUMNS = 2;
export const DEFAULT_CARD_GAP = 16;
export const DEFAULT_CARD_PADDING = 12;

/** Optional string fields of a card; an empty value is not rendered. */
export const CARD_OPTIONAL_FIELDS = [
  'imageSrc',
  'imageAlt',
  'badge',
  'description',
  'price',
  'compareAtPrice',
  'buttonText',
] as const;

export type ResolvedCard = Record<(typeof CARD_OPTIONAL_FIELDS)[number] | 'title' | 'href', string>;

export function resolveCardColumns(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_CARD_COLUMNS;
  return Math.min(MAX_CARD_COLUMNS, Math.max(1, Math.round(value)));
}

export function chunkCards<T>(items: readonly T[], columns: number): T[][] {
  const size = resolveCardColumns(columns);
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Trimmed, URL-safe view of a card shared by the renderers and the canvas. */
export function resolveCard(item: CardItem): ResolvedCard {
  const image = safeImageUrl(text(item.imageSrc));
  const href = safeLinkUrl(text(item.href));
  return {
    title: text(item.title),
    href: href === '#' ? '' : href,
    imageSrc: image === '#' ? '' : image,
    imageAlt: text(item.imageAlt),
    badge: text(item.badge),
    description: text(item.description),
    price: text(item.price),
    compareAtPrice: text(item.compareAtPrice),
    buttonText: text(item.buttonText),
  };
}

export function cardText(item: CardItem): string {
  const card = resolveCard(item);
  const price =
    card.compareAtPrice && card.price
      ? `${card.compareAtPrice} → ${card.price}`
      : card.price || card.compareAtPrice;
  const link =
    card.buttonText && card.href ? `${card.buttonText} (${card.href})` : card.buttonText || card.href;
  return [card.title, card.badge, card.description, price, link].filter(Boolean).join('\n');
}

/** Validate the card list for design import and edits. Link behavior is checked by the caller. */
export function validateCardItems(value: unknown, path = 'cards.items'): void {
  if (!Array.isArray(value)) throw new DesignValidationError(`${path} must be an array`);
  if (value.length < MIN_CARD_ITEMS || value.length > MAX_CARD_ITEMS) {
    throw new DesignValidationError(
      `${path} must contain between ${MIN_CARD_ITEMS} and ${MAX_CARD_ITEMS} cards`,
    );
  }
  value.forEach((item: unknown, index) => {
    const itemPath = `${path}[${index}]`;
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new DesignValidationError(`${itemPath} must be an object`);
    }
    const record = item as Record<string, unknown>;
    for (const field of ['title', 'href'] as const) {
      if (typeof record[field] !== 'string') {
        throw new DesignValidationError(`${itemPath}.${field} must be a string`);
      }
    }
    for (const field of CARD_OPTIONAL_FIELDS) {
      if (record[field] !== undefined && typeof record[field] !== 'string') {
        throw new DesignValidationError(`${itemPath}.${field} must be a string`);
      }
    }
  });
}
