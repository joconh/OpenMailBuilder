import type { Column, Row } from './types.js';

/** Maximum accepted value for a column's explicit mobile order. */
export const MOBILE_COLUMN_ORDER_MAX = 99;

/** Whether a stored mobile order value is a valid non-negative integer. */
export function isValidMobileOrder(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MOBILE_COLUMN_ORDER_MAX
  );
}

/** Clamp/normalize a column order for safe CSS generation. */
export function sanitizeMobileOrder(value: unknown, fallback: number): number {
  if (isValidMobileOrder(value)) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(MOBILE_COLUMN_ORDER_MAX, Math.max(0, Math.round(value)));
  }
  return Math.min(MOBILE_COLUMN_ORDER_MAX, Math.max(0, Math.round(fallback)));
}

/** Clamp a column width for generated mobile CSS rules. */
export function sanitizeMobileWidth(value: unknown): number {
  const width = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const clamped = Math.min(100, Math.max(0, width));
  return Number(clamped.toFixed(4));
}

/** Return columns in their effective mobile stacking order (stable on ties/invalid values). */
export function sortColumnsForMobile<T extends Pick<Column, 'id' | 'mobileOrder'>>(columns: T[]): T[] {
  return columns
    .map((column, index) => ({
      column,
      index,
      order: isValidMobileOrder(column.mobileOrder) ? column.mobileOrder : index,
    }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map((entry) => entry.column);
}

/** Whether a row's mobile order differs from its desktop column order. */
export function hasCustomMobileOrder(row: Pick<Row, 'columns'>): boolean {
  const ordered = sortColumnsForMobile(row.columns);
  return ordered.some((column, index) => column.id !== row.columns[index]?.id);
}

/** Effective mobile position (0-based) for a column within its row. */
export function mobileColumnOrderPosition(row: Pick<Row, 'columns'>, columnId: string): number {
  const ordered = sortColumnsForMobile(row.columns);
  const position = ordered.findIndex((column) => column.id === columnId);
  return position === -1 ? 0 : position;
}
