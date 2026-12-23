import { validateBackgroundStyle } from './backgrounds.js';
import { validateButtonIcon } from './button-icons.js';
import { validateCountdownUnits } from './countdown.js';
import { MAX_CARD_COLUMNS, validateCardItems } from './cards.js';
import { isImageCropAspectRatio, validateImageCrop } from './image-crop.js';
import {
  validateFontStyleValue,
  validateOptionalFontWeight,
  validateOptionalLineHeight,
  validateTextDirection,
  validateTextTransformValue,
} from './typography.js';
import { isValidMobileOrder } from './mobile-layout.js';
import { validateBrandKitInput } from './brand.js';
import { jsonErrorLocation, locateJsonPath, schemaErrorPath } from './json-location.js';
import { DesignValidationError } from './errors.js';
import {
  createCardsBlock,
  createCountdownBlock,
  createMenuBlock,
  createSocialBlock,
  createTableBlock,
  createVideoBlock,
  isSocialNetwork,
} from './feature-blocks.js';
import { isConditionOperator } from './personalization.js';
import {
  ZERO_PADDING,
  type Block,
  type BlockTarget,
  type BodySettings,
  type BuiltInBlockType,
  type Column,
  type Design,
  type Row,
} from './types.js';

export { DesignValidationError } from './errors.js';

export function defaultId(prefix: string): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}-${random}`;
}

export function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function createEmptyDesign(): Design {
  return {
    schemaVersion: 1,
    name: 'Untitled email',
    body: {
      backgroundColor: '#f1f5f9',
      contentWidth: 640,
      fontFamily: 'Arial, Helvetica, sans-serif',
      textColor: '#1e293b',
    },
    rows: [],
    mergeTags: [],
  };
}

export function createColumn(id: string, width: number): Column {
  return {
    id,
    width,
    backgroundColor: 'transparent',
    padding: { ...ZERO_PADDING },
    blocks: [],
  };
}

export function normalizeWidths(rawWidths: number[]): number[] {
  if (rawWidths.length === 0) return [];
  const min = 10;
  if (rawWidths.length * min > 100) {
    return equalWidths(rawWidths.length);
  }
  let widths = rawWidths.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const fixed = widths.map(() => false);

  // Water-filling: keep every column at least `min` while summing to 100.
  for (let iteration = 0; iteration < widths.length + 1; iteration++) {
    const freeSum = widths.reduce((sum, w, i) => (fixed[i] ? sum : sum + w), 0);
    const fixedSum = widths.reduce((sum, w, i) => (fixed[i] ? sum + w : sum), 0);
    const remaining = 100 - fixedSum;
    let changed = false;
    widths = widths.map((w, i) => {
      if (fixed[i]) return w;
      const share = freeSum > 0 ? (w / freeSum) * remaining : remaining / widths.filter((_, j) => !fixed[j]).length;
      if (share < min) {
        fixed[i] = true;
        changed = true;
        return min;
      }
      return share;
    });
    if (!changed) break;
  }

  const floored = widths.map((w) => Math.floor(w));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const order = widths
    .map((w, i) => ({ i, frac: w - Math.floor(w) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && remainder > 0; k++) {
    floored[order[k]!.i]! += 1;
    remainder--;
  }
  // Rounding can only undershoot 100, but guard against overshoot.
  let idx = 0;
  while (floored.reduce((a, b) => a + b, 0) < 100) {
    floored[idx % floored.length]! += 1;
    idx++;
  }
  return floored;
}

function equalWidths(count: number): number[] {
  const base = Math.floor(100 / count);
  const widths = Array.from({ length: count }, () => base);
  let remainder = 100 - base * count;
  let i = 0;
  while (remainder > 0) {
    widths[i % count]! += 1;
    remainder--;
    i++;
  }
  return widths;
}

export function createRow(id: string, columnCount = 1, columnIds?: string[]): Row {
  const count = Math.max(1, Math.min(4, Math.floor(columnCount)));
  const widths = equalWidths(count);
  return {
    id,
    backgroundColor: 'transparent',
    padding: { top: 12, right: 12, bottom: 12, left: 12 },
    columns: widths.map((width, i) => createColumn(columnIds?.[i] ?? `${id}-col-${i + 1}`, width)),
  };
}

export function createBlock<T extends BuiltInBlockType>(type: T, id: string): Extract<Block, { type: T }> {
  return createBlockInternal(type, id) as Extract<Block, { type: T }>;
}

function createBlockInternal(type: BuiltInBlockType, id: string): Block {
  switch (type) {
    case 'text':
      return {
        id,
        type: 'text',
        content: 'Write something…',
        color: '#1e293b',
        fontSize: 16,
        lineHeight: 24,
        align: 'left',
        backgroundColor: 'transparent',
        padding: { top: 8, right: 8, bottom: 8, left: 8 },
      };
    case 'image':
      return {
        id,
        type: 'image',
        src: 'https://placehold.co/600x300/e2e8f0/475569?text=Image',
        alt: 'Image',
        href: '',
        width: 100,
        align: 'center',
        borderRadius: 0,
        backgroundColor: 'transparent',
        padding: { top: 8, right: 8, bottom: 8, left: 8 },
      };
    case 'button':
      return {
        id,
        type: 'button',
        text: 'Click me',
        href: 'https://',
        backgroundColor: '#0f766e',
        color: '#ffffff',
        fontSize: 16,
        borderRadius: 6,
        align: 'left',
        padding: { top: 12, right: 8, bottom: 12, left: 8 },
      };
    case 'divider':
      return {
        id,
        type: 'divider',
        color: '#cbd5e1',
        thickness: 1,
        width: 100,
        backgroundColor: 'transparent',
        padding: { top: 12, right: 8, bottom: 12, left: 8 },
      };
    case 'spacer':
      return { id, type: 'spacer', height: 24, backgroundColor: 'transparent' };
    case 'html':
      return {
        id,
        type: 'html',
        content: '<p>Custom HTML</p>',
        backgroundColor: 'transparent',
        padding: { top: 8, right: 8, bottom: 8, left: 8 },
      };
    case 'social':
      return createSocialBlock(id);
    case 'video':
      return createVideoBlock(id);
    case 'menu':
      return createMenuBlock(id);
    case 'table':
      return createTableBlock(id);
    case 'countdown':
      return createCountdownBlock(id);
    case 'cards':
      return createCardsBlock(id);
    default: {
      const never: never = type;
      throw new Error(`Unknown block type: ${String(never)}`);
    }
  }
}

export function addRow(design: Design, row: Row, index?: number): Design {
  const next = deepClone(design);
  const at = clampIndex(index ?? next.rows.length, next.rows.length);
  next.rows.splice(at, 0, deepClone(row));
  return next;
}

export function removeRow(design: Design, rowId: string): Design {
  const next = deepClone(design);
  next.rows = next.rows.filter((row) => row.id !== rowId);
  return next;
}

export function moveRow(design: Design, rowId: string, toIndex: number): Design {
  const next = deepClone(design);
  const from = next.rows.findIndex((row) => row.id === rowId);
  if (from === -1) return next;
  const [row] = next.rows.splice(from, 1);
  if (!row) return next;
  next.rows.splice(clampIndex(toIndex, next.rows.length), 0, row);
  return next;
}

export function updateRow(design: Design, rowId: string, patch: Partial<Omit<Row, 'id' | 'columns'>>): Design {
  const next = deepClone(design);
  const row = next.rows.find((r) => r.id === rowId);
  if (row) Object.assign(row, deepClone(patch));
  return next;
}

export function updateColumn(
  design: Design,
  rowId: string,
  columnId: string,
  patch: Partial<Omit<Column, 'id' | 'blocks'>>,
): Design {
  const next = deepClone(design);
  const column = next.rows.find((r) => r.id === rowId)?.columns.find((c) => c.id === columnId);
  if (column) Object.assign(column, deepClone(patch));
  return next;
}

export function setMobileColumnOrder(
  design: Design,
  rowId: string,
  orderedColumnIds: string[],
): Design {
  const next = deepClone(design);
  const row = next.rows.find((r) => r.id === rowId);
  if (!row) throw new Error(`Row not found: ${rowId}`);
  if (orderedColumnIds.length !== row.columns.length) {
    throw new Error(
      `Expected ${row.columns.length} ordered columns, got ${orderedColumnIds.length}`,
    );
  }
  const naturalOrder = row.columns.map((column) => column.id);
  const known = new Set(naturalOrder);
  const unique = new Set(orderedColumnIds);
  if (
    unique.size !== orderedColumnIds.length ||
    orderedColumnIds.some((columnId) => !known.has(columnId))
  ) {
    throw new Error('Mobile column order must reference each column in the row exactly once');
  }
  const isNatural = orderedColumnIds.every((columnId, index) => columnId === naturalOrder[index]);
  for (const column of row.columns) {
    if (isNatural) delete column.mobileOrder;
    else column.mobileOrder = orderedColumnIds.indexOf(column.id);
  }
  return next;
}

export function setColumnWidths(design: Design, rowId: string, widths: number[]): Design {
  const next = deepClone(design);
  const row = next.rows.find((r) => r.id === rowId);
  if (!row) throw new Error(`Row not found: ${rowId}`);
  if (widths.length !== row.columns.length) {
    throw new Error(`Expected ${row.columns.length} column widths, got ${widths.length}`);
  }
  const normalized = normalizeWidths(widths);
  row.columns.forEach((column, i) => {
    column.width = normalized[i]!;
  });
  return next;
}

export function setRowColumnCount(
  design: Design,
  rowId: string,
  columnCount: number,
  widths?: number[],
  columnIds?: string[],
): Design {
  const next = deepClone(design);
  const row = next.rows.find((r) => r.id === rowId);
  if (!row) throw new Error(`Row not found: ${rowId}`);
  const count = Math.max(1, Math.min(4, Math.floor(columnCount)));
  const previousCount = row.columns.length;
  if (previousCount > count) {
    const removed = row.columns.splice(count);
    const target = row.columns[count - 1]!;
    for (const column of removed) target.blocks.push(...column.blocks);
  }
  while (row.columns.length < count) {
    const index = row.columns.length;
    const id = columnIds?.[index] || `${rowId}-col-${index + 1}`;
    row.columns.push(createColumn(id, 100));
  }
  const sourceWidths =
    widths && widths.length === count
      ? widths
      : previousCount === count
        ? row.columns.map((column) => column.width)
        : equalWidths(count);
  const normalized = normalizeWidths(sourceWidths);
  row.columns.forEach((column, index) => {
    column.width = normalized[index]!;
  });
  return next;
}

export function findBlock(
  design: Design,
  blockId: string,
): { row: Row; column: Column; index: number; block: Block } | null {
  for (const row of design.rows) {
    for (const column of row.columns) {
      const index = column.blocks.findIndex((b) => b.id === blockId);
      if (index !== -1) {
        return { row, column, index, block: column.blocks[index]! };
      }
    }
  }
  return null;
}

function locateColumn(design: Design, rowId: string, columnId: string): { row: Row; column: Column } | null {
  const row = design.rows.find((r) => r.id === rowId);
  const column = row?.columns.find((c) => c.id === columnId);
  return row && column ? { row, column } : null;
}

export function addBlock(design: Design, target: BlockTarget, block: Block, index?: number): Design {
  const next = deepClone(design);
  const location = locateColumn(next, target.rowId, target.columnId);
  if (!location) throw new Error(`Target column not found: ${target.rowId}/${target.columnId}`);
  const at = clampIndex(index ?? target.index ?? location.column.blocks.length, location.column.blocks.length);
  location.column.blocks.splice(at, 0, deepClone(block));
  return next;
}

export function updateBlock(design: Design, blockId: string, patch: Partial<Block> | Record<string, unknown>): Design {
  const next = deepClone(design);
  const found = findBlock(next, blockId);
  if (found) {
    Object.assign(found.block, deepClone(patch));
  }
  return next;
}

export function removeBlock(design: Design, blockId: string): Design {
  const next = deepClone(design);
  for (const row of next.rows) {
    for (const column of row.columns) {
      column.blocks = column.blocks.filter((b) => b.id !== blockId);
    }
  }
  return next;
}

export function moveBlock(design: Design, blockId: string, target: BlockTarget): Design {
  const next = deepClone(design);
  const source = findBlock(next, blockId);
  if (!source) return next;
  const destination = locateColumn(next, target.rowId, target.columnId);
  if (!destination) return next;
  const sameColumn = source.column.id === destination.column.id;
  const insertion = clampIndex(target.index ?? destination.column.blocks.length, destination.column.blocks.length);
  const [block] = source.column.blocks.splice(source.index, 1);
  if (!block) return next;
  const adjusted = sameColumn && source.index < insertion ? insertion - 1 : insertion;
  destination.column.blocks.splice(clampIndex(adjusted, destination.column.blocks.length), 0, block);
  return next;
}

export function duplicateBlock(design: Design, blockId: string, newId: string): Design {
  const next = deepClone(design);
  const source = findBlock(next, blockId);
  if (!source) return next;
  const copy = deepClone(source.block);
  copy.id = newId;
  source.column.blocks.splice(source.index + 1, 0, copy);
  return next;
}

export function updateBody(design: Design, patch: Partial<BodySettings>): Design {
  const next = deepClone(design);
  Object.assign(next.body, deepClone(patch));
  return next;
}

export function setMergeTags(design: Design, tags: string[]): Design {
  const next = deepClone(design);
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const tag of tags) {
    const trimmed = tag.trim().replace(/^\{\{\s*|\s*\}\}$/g, '');
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  next.mergeTags = cleaned;
  return next;
}

export function setDesignName(design: Design, name: string): Design {
  const next = deepClone(design);
  next.name = name;
  return next;
}

export function cloneRowWithNewIds(row: Row, idGenerator: (prefix: string) => string): Row {
  const copy = deepClone(row);
  copy.id = idGenerator('row');
  for (const column of copy.columns) {
    column.id = idGenerator('col');
    for (const block of column.blocks) {
      block.id = idGenerator('block');
    }
  }
  return copy;
}

function clampIndex(index: number, max: number): number {
  if (!Number.isFinite(index)) return max;
  return Math.max(0, Math.min(max, Math.floor(index)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNumber(value: unknown, path: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DesignValidationError(`${path} must be a finite number`);
  }
}

function assertString(value: unknown, path: string): asserts value is string {
  if (typeof value !== 'string') throw new DesignValidationError(`${path} must be a string`);
}

function assertPadding(value: unknown, path: string): void {
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  for (const side of ['top', 'right', 'bottom', 'left']) {
    assertNumber(value[side], `${path}.${side}`);
  }
}

function assertAlign(value: unknown, path: string): void {
  if (value !== 'left' && value !== 'center' && value !== 'right') {
    throw new DesignValidationError(`${path} must be left, center or right`);
  }
}

function assertOptionalString(value: unknown, path: string): void {
  if (value !== undefined) assertString(value, path);
}

function assertOptionalNumber(value: unknown, path: string): void {
  if (value !== undefined) assertNumber(value, path);
}

function assertOptionalBoolean(value: unknown, path: string): void {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new DesignValidationError(`${path} must be a boolean`);
  }
}

function assertOptionalCondition(value: unknown, path: string): void {
  if (value === undefined) return;
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  assertString(value.field, `${path}.field`);
  if (!isConditionOperator(value.operator)) {
    throw new DesignValidationError(`${path}.operator is not supported: ${String(value.operator)}`);
  }
  if (value.value !== undefined) assertString(value.value, `${path}.value`);
}

function assertOptionalLinkBehavior(value: Record<string, unknown>, path: string): void {
  if (value.target !== undefined && value.target !== '_blank' && value.target !== '_self') {
    throw new DesignValidationError(`${path}.target must be _blank or _self`);
  }
  assertOptionalBoolean(value.noFollow, `${path}.noFollow`);
}

function assertOptionalBorderStyle(value: unknown, path: string): void {
  if (value !== undefined && value !== 'solid' && value !== 'dashed' && value !== 'dotted') {
    throw new DesignValidationError(`${path} must be solid, dashed or dotted`);
  }
}

function assertOptionalBoxStyle(value: Record<string, unknown>, path: string): void {
  if (value.borderWidth !== undefined) {
    assertNumber(value.borderWidth, `${path}.borderWidth`);
    if (value.borderWidth < 0) throw new DesignValidationError(`${path}.borderWidth must be non-negative`);
  }
  assertOptionalString(value.borderColor, `${path}.borderColor`);
  assertOptionalBorderStyle(value.borderStyle, `${path}.borderStyle`);
  if (value.borderRadius !== undefined) {
    assertNumber(value.borderRadius, `${path}.borderRadius`);
    if (value.borderRadius < 0) throw new DesignValidationError(`${path}.borderRadius must be non-negative`);
  }
}

function assertOptionalNonNegative(value: unknown, path: string): void {
  if (value === undefined) return;
  assertNumber(value, path);
  if (value < 0) throw new DesignValidationError(`${path} must be non-negative`);
}

function assertBlock(value: unknown, path: string): void {
  if (!isRecord(value)) throw new DesignValidationError(`${path} must be an object`);
  assertString(value.id, `${path}.id`);
  assertString(value.type, `${path}.type`);
  assertOptionalCondition(value.condition, `${path}.condition`);
  assertOptionalBoolean(value.hideOnDesktop, `${path}.hideOnDesktop`);
  assertOptionalBoolean(value.hideOnMobile, `${path}.hideOnMobile`);
  validateBackgroundStyle(value, path);
  switch (value.type) {
    case 'text':
      assertString(value.content, `${path}.content`);
      assertString(value.color, `${path}.color`);
      assertNumber(value.fontSize, `${path}.fontSize`);
      assertNumber(value.lineHeight, `${path}.lineHeight`);
      assertAlign(value.align, `${path}.align`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      validateTextTransformValue(value.textTransform, `${path}.textTransform`);
      validateFontStyleValue(value.fontStyle, `${path}.fontStyle`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      break;
    case 'image':
      assertString(value.src, `${path}.src`);
      assertString(value.alt, `${path}.alt`);
      assertString(value.href, `${path}.href`);
      assertNumber(value.width, `${path}.width`);
      assertOptionalNumber(value.height, `${path}.height`);
      assertNumber(value.borderRadius, `${path}.borderRadius`);
      assertAlign(value.align, `${path}.align`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertOptionalLinkBehavior(value, path);
      assertPadding(value.padding, `${path}.padding`);
      assertOptionalString(value.caption, `${path}.caption`);
      validateImageCrop(value.crop, `${path}.crop`);
      if (value.croppedImage !== undefined) {
        const cropped = value.croppedImage;
        if (!isRecord(cropped)) throw new DesignValidationError(`${path}.croppedImage must be an object`);
        assertString(cropped.src, `${path}.croppedImage.src`);
        assertString(cropped.key, `${path}.croppedImage.key`);
        assertNumber(cropped.width, `${path}.croppedImage.width`);
        assertNumber(cropped.height, `${path}.croppedImage.height`);
      }
      break;
    case 'button':
      assertString(value.text, `${path}.text`);
      assertString(value.href, `${path}.href`);
      assertString(value.backgroundColor, `${path}.backgroundColor`);
      assertString(value.color, `${path}.color`);
      assertNumber(value.fontSize, `${path}.fontSize`);
      assertNumber(value.borderRadius, `${path}.borderRadius`);
      assertAlign(value.align, `${path}.align`);
      assertPadding(value.padding, `${path}.padding`);
      assertOptionalString(value.borderColor, `${path}.borderColor`);
      assertOptionalNumber(value.borderWidth, `${path}.borderWidth`);
      assertOptionalBorderStyle(value.borderStyle, `${path}.borderStyle`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      validateOptionalLineHeight(value.lineHeight, `${path}.lineHeight`);
      validateFontStyleValue(value.fontStyle, `${path}.fontStyle`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalNumber(value.height, `${path}.height`);
      assertOptionalBoolean(value.fullWidth, `${path}.fullWidth`);
      if (value.icon !== undefined) validateButtonIcon(value.icon, `${path}.icon`);
      validateTextTransformValue(value.textTransform, `${path}.textTransform`);
      assertOptionalLinkBehavior(value, path);
      break;
    case 'divider':
      assertString(value.color, `${path}.color`);
      assertNumber(value.thickness, `${path}.thickness`);
      assertNumber(value.width, `${path}.width`);
      if (value.align !== undefined) assertAlign(value.align, `${path}.align`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertPadding(value.padding, `${path}.padding`);
      if (
        value.lineStyle !== undefined &&
        value.lineStyle !== 'solid' &&
        value.lineStyle !== 'dashed' &&
        value.lineStyle !== 'dotted'
      ) {
        throw new DesignValidationError(`${path}.lineStyle must be solid, dashed or dotted`);
      }
      break;
    case 'social':
      if (!Array.isArray(value.links)) {
        throw new DesignValidationError(`${path}.links must be an array`);
      }
      value.links.forEach((link, index) => {
        const lpath = `${path}.links[${index}]`;
        if (!isRecord(link)) throw new DesignValidationError(`${lpath} must be an object`);
        if (!isSocialNetwork(link.network)) {
          throw new DesignValidationError(`${lpath}.network is not supported: ${String(link.network)}`);
        }
        assertString(link.url, `${lpath}.url`);
        assertOptionalString(link.iconSrc, `${lpath}.iconSrc`);
        assertOptionalString(link.label, `${lpath}.label`);
        assertOptionalLinkBehavior(link, lpath);
      });
      assertAlign(value.align, `${path}.align`);
      assertString(value.color, `${path}.color`);
      assertString(value.backgroundColor, `${path}.backgroundColor`);
      assertNumber(value.fontSize, `${path}.fontSize`);
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      validateTextTransformValue(value.textTransform, `${path}.textTransform`);
      validateOptionalLineHeight(value.lineHeight, `${path}.lineHeight`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalBoolean(value.iconOnly, `${path}.iconOnly`);
      assertOptionalNumber(value.iconSize, `${path}.iconSize`);
      assertOptionalNonNegative(value.iconSpacing, `${path}.iconSpacing`);
      assertOptionalNonNegative(value.iconRadius, `${path}.iconRadius`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      break;
    case 'video':
      assertString(value.thumbnailSrc, `${path}.thumbnailSrc`);
      assertString(value.thumbnailAlt, `${path}.thumbnailAlt`);
      assertString(value.href, `${path}.href`);
      if (
        value.provider !== undefined &&
        !['auto', 'youtube', 'vimeo', 'custom'].includes(String(value.provider))
      ) {
        throw new DesignValidationError(`${path}.provider is not supported`);
      }
      assertNumber(value.width, `${path}.width`);
      assertOptionalNumber(value.height, `${path}.height`);
      if (
        value.aspectRatio !== undefined &&
        !['auto', '16:9', '4:3', '1:1'].includes(String(value.aspectRatio))
      ) {
        throw new DesignValidationError(`${path}.aspectRatio is not supported`);
      }
      assertAlign(value.align, `${path}.align`);
      assertNumber(value.borderRadius, `${path}.borderRadius`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertOptionalLinkBehavior(value, path);
      assertPadding(value.padding, `${path}.padding`);
      if (value.showPlayIcon !== undefined && typeof value.showPlayIcon !== 'boolean') {
        throw new DesignValidationError(`${path}.showPlayIcon must be a boolean`);
      }
      assertOptionalString(value.playIconColor, `${path}.playIconColor`);
      assertOptionalNumber(value.playIconSize, `${path}.playIconSize`);
      assertOptionalBoolean(value.showProviderBadge, `${path}.showProviderBadge`);
      break;
    case 'menu':
      assertAlign(value.align, `${path}.align`);
      assertString(value.color, `${path}.color`);
      assertNumber(value.fontSize, `${path}.fontSize`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      validateTextTransformValue(value.textTransform, `${path}.textTransform`);
      validateOptionalLineHeight(value.lineHeight, `${path}.lineHeight`);
      validateFontStyleValue(value.fontStyle, `${path}.fontStyle`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalNumber(value.itemSpacing, `${path}.itemSpacing`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      if (!Array.isArray(value.items)) {
        throw new DesignValidationError(`${path}.items must be an array`);
      }
      value.items.forEach((item, index) => {
        const ipath = `${path}.items[${index}]`;
        if (!isRecord(item)) throw new DesignValidationError(`${ipath} must be an object`);
        assertString(item.label, `${ipath}.label`);
        assertString(item.href, `${ipath}.href`);
        assertOptionalLinkBehavior(item, ipath);
      });
      break;
    case 'table':
      assertOptionalBoolean(value.headerRow, `${path}.headerRow`);
      assertString(value.headerBackgroundColor, `${path}.headerBackgroundColor`);
      assertString(value.headerColor, `${path}.headerColor`);
      assertString(value.borderColor, `${path}.borderColor`);
      assertString(value.cellColor, `${path}.cellColor`);
      assertOptionalNumber(value.borderWidth, `${path}.borderWidth`);
      assertOptionalBorderStyle(value.borderStyle, `${path}.borderStyle`);
      assertOptionalNumber(value.cellPadding, `${path}.cellPadding`);
      if (value.cellAlign !== undefined) assertAlign(value.cellAlign, `${path}.cellAlign`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertNumber(value.fontSize, `${path}.fontSize`);
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      validateOptionalLineHeight(value.lineHeight, `${path}.lineHeight`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      validateOptionalFontWeight(value.headerFontWeight, `${path}.headerFontWeight`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      validateTextTransformValue(value.textTransform, `${path}.textTransform`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertPadding(value.padding, `${path}.padding`);
      if (!Array.isArray(value.headers)) {
        throw new DesignValidationError(`${path}.headers must be an array`);
      }
      value.headers.forEach((header, index) => assertString(header, `${path}.headers[${index}]`));
      if (!Array.isArray(value.rows)) {
        throw new DesignValidationError(`${path}.rows must be an array`);
      }
      value.rows.forEach((row, rowIndex) => {
        const rpath = `${path}.rows[${rowIndex}]`;
        if (!Array.isArray(row)) throw new DesignValidationError(`${rpath} must be an array`);
        row.forEach((cell, cellIndex) => assertString(cell, `${rpath}[${cellIndex}]`));
      });
      break;
    case 'spacer':
      assertNumber(value.height, `${path}.height`);
      assertOptionalNumber(value.width, `${path}.width`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      break;
    case 'countdown':
      assertString(value.targetDate, `${path}.targetDate`);
      if (value.units !== undefined) validateCountdownUnits(value.units, `${path}.units`);
      assertOptionalBoolean(value.showLabels, `${path}.showLabels`);
      assertOptionalString(value.daysLabel, `${path}.daysLabel`);
      assertOptionalString(value.hoursLabel, `${path}.hoursLabel`);
      assertOptionalString(value.minutesLabel, `${path}.minutesLabel`);
      assertOptionalString(value.secondsLabel, `${path}.secondsLabel`);
      assertOptionalString(value.completedText, `${path}.completedText`);
      assertOptionalString(value.deadlineText, `${path}.deadlineText`);
      assertOptionalString(value.timeZone, `${path}.timeZone`);
      if (value.emailDisplay !== undefined && value.emailDisplay !== 'text' && value.emailDisplay !== 'timer') {
        throw new DesignValidationError(`${path}.emailDisplay must be "text" or "timer"`);
      }
      assertAlign(value.align, `${path}.align`);
      assertString(value.color, `${path}.color`);
      assertOptionalString(value.labelColor, `${path}.labelColor`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalString(value.cellBackgroundColor, `${path}.cellBackgroundColor`);
      assertOptionalString(value.cellBorderColor, `${path}.cellBorderColor`);
      assertOptionalNonNegative(value.cellBorderRadius, `${path}.cellBorderRadius`);
      assertOptionalNonNegative(value.cellPadding, `${path}.cellPadding`);
      assertOptionalNonNegative(value.cellGap, `${path}.cellGap`);
      assertNumber(value.fontSize, `${path}.fontSize`);
      if (value.fontSize <= 0) {
        throw new DesignValidationError(`${path}.fontSize must be positive`);
      }
      if (value.labelFontSize !== undefined) {
        assertNumber(value.labelFontSize, `${path}.labelFontSize`);
        if (value.labelFontSize <= 0) {
          throw new DesignValidationError(`${path}.labelFontSize must be positive`);
        }
      }
      assertOptionalString(value.fontFamily, `${path}.fontFamily`);
      validateOptionalFontWeight(value.fontWeight, `${path}.fontWeight`);
      validateOptionalFontWeight(value.labelFontWeight, `${path}.labelFontWeight`);
      assertOptionalNumber(value.letterSpacing, `${path}.letterSpacing`);
      validateOptionalLineHeight(value.lineHeight, `${path}.lineHeight`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      break;
    case 'cards':
      validateCardItems(value.items, `${path}.items`);
      (value.items as Record<string, unknown>[]).forEach((item, index) =>
        assertOptionalLinkBehavior(item, `${path}.items[${index}]`),
      );
      if (
        !Number.isInteger(value.columns) ||
        (value.columns as number) < 1 ||
        (value.columns as number) > MAX_CARD_COLUMNS
      ) {
        throw new DesignValidationError(`${path}.columns must be an integer from 1 to ${MAX_CARD_COLUMNS}`);
      }
      assertAlign(value.align, `${path}.align`);
      assertString(value.titleColor, `${path}.titleColor`);
      assertString(value.textColor, `${path}.textColor`);
      for (const field of ['titleFontSize', 'textFontSize'] as const) {
        const size = value[field];
        assertNumber(size, `${path}.${field}`);
        if (size <= 0) throw new DesignValidationError(`${path}.${field} must be positive`);
      }
      for (const field of ['gap', 'cardBorderRadius', 'cardPadding', 'buttonBorderRadius'] as const) {
        assertOptionalNonNegative(value[field], `${path}.${field}`);
      }
      for (const field of [
        'backgroundColor',
        'cardBackgroundColor',
        'cardBorderColor',
        'fontFamily',
        'priceColor',
        'badgeColor',
        'badgeBackgroundColor',
        'buttonColor',
        'buttonBackgroundColor',
      ] as const) {
        assertOptionalString(value[field], `${path}.${field}`);
      }
      if (value.imageAspectRatio !== undefined && !isImageCropAspectRatio(value.imageAspectRatio)) {
        throw new DesignValidationError(`${path}.imageAspectRatio is out of range`);
      }
      assertOptionalBoolean(value.mobileStack, `${path}.mobileStack`);
      validateOptionalFontWeight(value.titleFontWeight, `${path}.titleFontWeight`);
      validateTextDirection(value.direction, `${path}.direction`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      break;
    case 'html':
      assertString(value.content, `${path}.content`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      assertOptionalBoxStyle(value, path);
      assertPadding(value.padding, `${path}.padding`);
      break;
    case 'custom':
      assertString(value.name, `${path}.name`);
      assertString(value.label, `${path}.label`);
      assertString(value.html, `${path}.html`);
      if (!isRecord(value.data)) throw new DesignValidationError(`${path}.data must be an object`);
      assertOptionalString(value.backgroundColor, `${path}.backgroundColor`);
      if (value.padding !== undefined) assertPadding(value.padding, `${path}.padding`);
      break;
    default:
      throw new DesignValidationError(`${path}.type is not supported: ${value.type}`);
  }
}

export function parseDesign(input: unknown): Design {
  if (!isRecord(input)) throw new DesignValidationError('Design must be an object');
  if (input.schemaVersion !== 1) {
    throw new DesignValidationError(`Unsupported schemaVersion: ${String(input.schemaVersion)}`);
  }
  if (input.name !== undefined) assertString(input.name, 'name');
  if (!isRecord(input.body)) throw new DesignValidationError('body must be an object');
  const body = input.body;
  assertString(body.backgroundColor, 'body.backgroundColor');
  assertNumber(body.contentWidth, 'body.contentWidth');
  if (body.contentWidth < 320 || body.contentWidth > 1200) {
    throw new DesignValidationError('body.contentWidth must be between 320 and 1200');
  }
  assertString(body.fontFamily, 'body.fontFamily');
  assertString(body.textColor, 'body.textColor');
  assertOptionalString(body.linkColor, 'body.linkColor');
  assertOptionalString(body.preheader, 'body.preheader');
  assertOptionalString(body.lang, 'body.lang');
  assertOptionalString(body.pageTitle, 'body.pageTitle');
  validateTextDirection(body.direction, 'body.direction');
  validateBackgroundStyle(body, 'body');
  if (!Array.isArray(input.rows)) throw new DesignValidationError('rows must be an array');
  const seenIds = new Set<string>();
  const registerId = (id: string, path: string) => {
    if (seenIds.has(id)) throw new DesignValidationError(`Duplicate id at ${path}: ${id}`);
    seenIds.add(id);
  };
  input.rows.forEach((row, rowIndex) => {
    const path = `rows[${rowIndex}]`;
    if (!isRecord(row)) throw new DesignValidationError(`${path} must be an object`);
    assertString(row.id, `${path}.id`);
    registerId(row.id, `${path}.id`);
    assertString(row.backgroundColor, `${path}.backgroundColor`);
    assertPadding(row.padding, `${path}.padding`);
    assertOptionalCondition(row.condition, `${path}.condition`);
    assertOptionalBoolean(row.hideOnDesktop, `${path}.hideOnDesktop`);
    assertOptionalBoolean(row.hideOnMobile, `${path}.hideOnMobile`);
    assertOptionalBoolean(row.mobileStack, `${path}.mobileStack`);
    assertOptionalBoxStyle(row, path);
    validateBackgroundStyle(row, path);
    if (
      row.verticalAlign !== undefined &&
      row.verticalAlign !== 'top' &&
      row.verticalAlign !== 'middle' &&
      row.verticalAlign !== 'bottom'
    ) {
      throw new DesignValidationError(`${path}.verticalAlign must be top, middle or bottom`);
    }
    if (!Array.isArray(row.columns) || row.columns.length === 0) {
      throw new DesignValidationError(`${path}.columns must be a non-empty array`);
    }
    row.columns.forEach((column, columnIndex) => {
      const cpath = `${path}.columns[${columnIndex}]`;
      if (!isRecord(column)) throw new DesignValidationError(`${cpath} must be an object`);
      assertString(column.id, `${cpath}.id`);
      registerId(column.id, `${cpath}.id`);
      assertNumber(column.width, `${cpath}.width`);
      if (column.width <= 0 || column.width > 100) {
        throw new DesignValidationError(`${cpath}.width must be between 0 and 100`);
      }
      assertString(column.backgroundColor, `${cpath}.backgroundColor`);
      assertPadding(column.padding, `${cpath}.padding`);
      if (column.borderWidth !== undefined) {
        assertNumber(column.borderWidth, `${cpath}.borderWidth`);
        if (column.borderWidth < 0) {
          throw new DesignValidationError(`${cpath}.borderWidth must be non-negative`);
        }
      }
      assertOptionalString(column.borderColor, `${cpath}.borderColor`);
      if (
        column.borderStyle !== undefined &&
        column.borderStyle !== 'solid' &&
        column.borderStyle !== 'dashed' &&
        column.borderStyle !== 'dotted'
      ) {
        throw new DesignValidationError(`${cpath}.borderStyle must be solid, dashed or dotted`);
      }
      if (column.borderRadius !== undefined) {
        assertNumber(column.borderRadius, `${cpath}.borderRadius`);
        if (column.borderRadius < 0) {
          throw new DesignValidationError(`${cpath}.borderRadius must be non-negative`);
        }
      }
      assertOptionalBoolean(column.hideOnDesktop, `${cpath}.hideOnDesktop`);
      assertOptionalBoolean(column.hideOnMobile, `${cpath}.hideOnMobile`);
      if (column.mobileOrder !== undefined && !isValidMobileOrder(column.mobileOrder)) {
        throw new DesignValidationError(
          `${cpath}.mobileOrder must be an integer between 0 and 99`,
        );
      }
      assertOptionalCondition(column.condition, `${cpath}.condition`);
      validateBackgroundStyle(column, cpath);
      if (
        column.verticalAlign !== undefined &&
        column.verticalAlign !== 'top' &&
        column.verticalAlign !== 'middle' &&
        column.verticalAlign !== 'bottom'
      ) {
        throw new DesignValidationError(`${cpath}.verticalAlign must be top, middle or bottom`);
      }
      if (!Array.isArray(column.blocks)) throw new DesignValidationError(`${cpath}.blocks must be an array`);
      column.blocks.forEach((block, blockIndex) => {
        const bpath = `${cpath}.blocks[${blockIndex}]`;
        assertBlock(block, bpath);
        const blockRecord = block as Record<string, unknown>;
        registerId(blockRecord.id as string, `${bpath}.id`);
      });
    });
  });
  if (!Array.isArray(input.mergeTags)) throw new DesignValidationError('mergeTags must be an array');
  input.mergeTags.forEach((tag, i) => assertString(tag, `mergeTags[${i}]`));
  if (input.brand !== undefined) {
    validateBrandKitInput(input.brand, 'brand');
  }

  const design = deepClone(input) as unknown as Design;
  design.name = design.name ?? 'Untitled email';
  return design;
}

export function parseDesignJson(json: string): Design {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    const raw = (error as Error).message;
    const location = jsonErrorLocation(json, raw);
    throw new DesignValidationError(`Invalid JSON: ${raw}`, {
      ...location,
      path: '$',
      code: 'invalid-json',
    });
  }
  try {
    return parseDesign(data);
  } catch (error) {
    if (!(error instanceof DesignValidationError)) throw error;
    const path = schemaErrorPath(error.message);
    const location =
      path && path !== '$'
        ? locateJsonPath(json, path)
        : { line: 1, column: 1 };
    const line = location?.line;
    const column = location?.column;
    const suffix = line !== undefined ? ` (line ${line}, column ${column ?? 1})` : '';
    throw new DesignValidationError(
      error.message.includes('(line ') ? error.message : `${error.message}${suffix}`,
      { line, column, path: path ?? undefined, code: 'schema' },
    );
  }
}
