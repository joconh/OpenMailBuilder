import { safeImageUrl, safeLinkUrl } from './entities.js';
import {
  countdownUnitLabel,
  isCountdownUnit,
  isValidCountdownTarget,
  resolveCountdownUnits,
} from './countdown.js';
import { isValidBackgroundGradient, sanitizeCssColor } from './backgrounds.js';
import { isValidButtonIcon } from './button-icons.js';
import { MAX_CARD_COLUMNS } from './cards.js';
import { isValidMobileOrder } from './mobile-layout.js';
import {
  isFontStyleValue,
  isSafeFontFamily,
  isTextDirection,
  isTextTransform,
} from './typography.js';
import {
  isImageCropAspectRatio,
  isImageCropFit,
  isImageCropFocalPoint,
  isImageCropZoom,
  imageCropKey,
} from './image-crop.js';
import { htmlToPlainText } from './html.js';
import { sanitizeRichHtml } from './sanitize.js';
import { customBlockAuditIssues } from './custom-tools.js';
import { resolveVideoThumbnail } from './video.js';
import type { AuditIssue, AuditOptions, BackgroundStyle, Block, Design, Row } from './types.js';

const PLACEHOLDER_LINKS = new Set(['https://', 'http://', 'https://example.com', 'http://example.com']);

function hasContent(html: string): boolean {
  return htmlToPlainText(sanitizeRichHtml(html)).trim().length > 0;
}

function isUnsafeUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && safeLinkUrl(trimmed) === '#';
}

function isMissingLink(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || PLACEHOLDER_LINKS.has(trimmed.toLowerCase());
}


function backgroundIssues(
  background: BackgroundStyle,
  context: Pick<AuditIssue, 'rowId' | 'columnId' | 'blockId'>,
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const image = background.backgroundImage;
  if (image) {
    const url = typeof image.url === 'string' ? image.url.trim() : '';
    if (!url) {
      issues.push({
        code: 'background-image-missing-url',
        severity: 'warning',
        message: 'Background image is missing a URL',
        ...context,
      });
    } else if (safeImageUrl(url) === '#') {
      issues.push({
        code: 'unsafe-background-image',
        severity: 'error',
        message: 'Background image uses an unsafe source URL',
        ...context,
      });
    }
  }
  if (
    background.backgroundGradient !== undefined &&
    !isValidBackgroundGradient(background.backgroundGradient)
  ) {
    issues.push({
      code: 'invalid-background-gradient',
      severity: 'error',
      message: 'Background gradient is invalid',
      ...context,
    });
  }
  return issues;
}

function rowMobileIssues(row: Row): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const seenOrders = new Map<number, string>();
  for (const column of row.columns) {
    if (column.mobileOrder === undefined) continue;
    if (!isValidMobileOrder(column.mobileOrder)) {
      issues.push({
        code: 'invalid-mobile-order',
        severity: 'error',
        message: 'Mobile column order must be an integer between 0 and 99',
        rowId: row.id,
        columnId: column.id,
      });
      continue;
    }
    if (seenOrders.has(column.mobileOrder)) {
      issues.push({
        code: 'duplicate-mobile-order',
        severity: 'warning',
        message: 'Mobile column order is duplicated in this row',
        rowId: row.id,
        columnId: column.id,
      });
    } else {
      seenOrders.set(column.mobileOrder, column.id);
    }
  }
  if (row.mobileStack === false && row.columns.length > 1) {
    if (row.columns.some((column) => column.mobileOrder !== undefined)) {
      issues.push({
        code: 'mobile-order-ignored',
        severity: 'warning',
        message: 'Mobile column order is ignored while columns stay side by side',
        rowId: row.id,
      });
    }
    if (row.columns.length >= 3) {
      issues.push({
        code: 'mobile-columns-side-by-side',
        severity: 'warning',
        message: 'Three or more columns stay side by side on mobile and may be hard to read',
        rowId: row.id,
      });
    }
  }
  return issues;
}

function typographyIssues(
  candidate: Record<string, unknown>,
  context: Pick<AuditIssue, 'rowId' | 'columnId' | 'blockId'>,
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const add = (issue: Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>) => {
    issues.push({ ...issue, ...context });
  };
  if (candidate.direction !== undefined && !isTextDirection(candidate.direction)) {
    add({
      code: 'invalid-text-direction',
      severity: 'error',
      message: 'Text direction must be ltr, rtl or auto',
    });
  }
  if (candidate.fontStyle !== undefined && !isFontStyleValue(candidate.fontStyle)) {
    add({
      code: 'invalid-font-style',
      severity: 'error',
      message: 'Font style must be normal or italic',
    });
  }
  if (candidate.textTransform !== undefined && !isTextTransform(candidate.textTransform)) {
    add({
      code: 'invalid-text-transform',
      severity: 'error',
      message: 'Text transform is invalid',
    });
  }
  if (candidate.fontFamily !== undefined) {
    if (typeof candidate.fontFamily !== 'string') {
      add({
        code: 'invalid-font-family',
        severity: 'error',
        message: 'Font family must be a string',
      });
    } else if (
      candidate.fontFamily.trim().length > 0 &&
      !isSafeFontFamily(candidate.fontFamily)
    ) {
      add({
        code: 'unsafe-font-family',
        severity: 'error',
        message: 'Font family contains characters that are not safe in CSS',
      });
    }
  }
  if (
    candidate.lineHeight !== undefined &&
    (typeof candidate.lineHeight !== 'number' ||
      !Number.isFinite(candidate.lineHeight) ||
      candidate.lineHeight <= 0)
  ) {
    add({
      code: 'invalid-line-height',
      severity: 'error',
      message: 'Line height must be a positive finite number',
    });
  }
  if (
    candidate.letterSpacing !== undefined &&
    (typeof candidate.letterSpacing !== 'number' || !Number.isFinite(candidate.letterSpacing))
  ) {
    add({
      code: 'invalid-letter-spacing',
      severity: 'error',
      message: 'Letter spacing must be a finite number',
    });
  }
  for (const key of ['fontWeight', 'headerFontWeight', 'labelFontWeight', 'titleFontWeight'] as const) {
    const value = candidate[key];
    if (
      value !== undefined &&
      (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1000)
    ) {
      add({
        code: 'invalid-font-weight',
        severity: 'error',
        message: 'Font weight must be a finite number between 1 and 1000',
      });
    }
  }
  return issues;
}

function imageCropIssues(
  crop: unknown,
): Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> {
  if (crop === undefined) return [];
  if (typeof crop !== 'object' || crop === null || Array.isArray(crop)) {
    return [
      {
        code: 'invalid-image-crop',
        severity: 'error',
        message: 'Image crop must be an object',
      },
    ];
  }
  const issues: Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> = [];
  const record = crop as Record<string, unknown>;
  if (record.aspectRatio !== undefined && !isImageCropAspectRatio(record.aspectRatio)) {
    issues.push({
      code: 'invalid-image-crop-aspect-ratio',
      severity: 'error',
      message: 'Image crop aspect ratio must be a finite number between 0.1 and 10',
    });
  }
  if (record.fit !== undefined && !isImageCropFit(record.fit)) {
    issues.push({
      code: 'invalid-image-crop-fit',
      severity: 'error',
      message: 'Image crop mode must be cover or contain',
    });
  }
  if (record.zoom !== undefined && !isImageCropZoom(record.zoom)) {
    issues.push({
      code: 'invalid-image-crop-zoom',
      severity: 'error',
      message: 'Image crop zoom must be a finite number between 1 and 4',
    });
  }
  if (record.focalX !== undefined && !isImageCropFocalPoint(record.focalX)) {
    issues.push({
      code: 'invalid-image-crop-focal-point',
      severity: 'error',
      message: 'Image crop horizontal focal point must be a finite number between 0 and 100',
    });
  }
  if (record.focalY !== undefined && !isImageCropFocalPoint(record.focalY)) {
    issues.push({
      code: 'invalid-image-crop-focal-point',
      severity: 'error',
      message: 'Image crop vertical focal point must be a finite number between 0 and 100',
    });
  }
  return issues;
}

function countdownIssues(
  block: Extract<Block, { type: 'countdown' }>,
): Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> {
  const issues: Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> = [];
  const target = block.targetDate;
  if (typeof target !== 'string' || !target.trim()) {
    issues.push({
      code: 'countdown-missing-target',
      severity: 'error',
      message: 'Countdown is missing a target date',
    });
  } else if (!isValidCountdownTarget(target)) {
    issues.push({
      code: 'countdown-invalid-target',
      severity: 'error',
      message: 'Countdown target date must be a valid ISO 8601 date',
    });
  }

  let unitsUsable = true;
  if (block.units !== undefined) {
    if (!Array.isArray(block.units)) {
      unitsUsable = false;
      issues.push({
        code: 'invalid-countdown-units',
        severity: 'error',
        message: 'Countdown units must be an array',
      });
    } else if (block.units.length === 0) {
      issues.push({
        code: 'countdown-empty-units',
        severity: 'error',
        message: 'Countdown has no visible units',
      });
    } else {
      const seen = new Set<string>();
      for (const unit of block.units) {
        if (!isCountdownUnit(unit)) {
          issues.push({
            code: 'invalid-countdown-unit',
            severity: 'error',
            message: `Countdown unit is not supported: ${String(unit)}`,
          });
          continue;
        }
        if (seen.has(unit)) {
          issues.push({
            code: 'duplicate-countdown-unit',
            severity: 'warning',
            message: `Countdown unit is duplicated: ${unit}`,
          });
        } else {
          seen.add(unit);
        }
      }
    }
  }

  const labelFields = ['daysLabel', 'hoursLabel', 'minutesLabel', 'secondsLabel'] as const;
  for (const field of labelFields) {
    const value = block[field];
    if (value !== undefined && typeof value !== 'string') {
      issues.push({
        code: 'invalid-countdown-label',
        severity: 'error',
        message: `${field} must be a string`,
      });
    }
  }
  if (block.showLabels !== undefined && typeof block.showLabels !== 'boolean') {
    issues.push({
      code: 'invalid-countdown-show-labels',
      severity: 'error',
      message: 'Countdown showLabels must be a boolean',
    });
  }
  if (block.completedText !== undefined && typeof block.completedText !== 'string') {
    issues.push({
      code: 'invalid-countdown-completed-text',
      severity: 'error',
      message: 'Countdown completedText must be a string',
    });
  }
  if (block.showLabels !== false && unitsUsable) {
    const labels = new Set<string>();
    const duplicates = new Set<string>();
    for (const unit of resolveCountdownUnits(block.units)) {
      const label = countdownUnitLabel(block, unit).toLowerCase();
      if (labels.has(label)) duplicates.add(label);
      else labels.add(label);
    }
    for (const label of duplicates) {
      issues.push({
        code: 'duplicate-countdown-label',
        severity: 'warning',
        message: `Countdown units share the same label: ${label}`,
      });
    }
  }

  const colorFields = [
    'color',
    'labelColor',
    'backgroundColor',
    'cellBackgroundColor',
    'cellBorderColor',
  ] as const;
  for (const field of colorFields) {
    const value = block[field];
    if (typeof value === 'string' && value.trim() && !sanitizeCssColor(value)) {
      issues.push({
        code: 'unsafe-countdown-color',
        severity: 'error',
        message: `Countdown ${field} uses an invalid CSS color`,
      });
    }
  }
  if (
    block.align !== 'left' &&
    block.align !== 'center' &&
    block.align !== 'right'
  ) {
    issues.push({
      code: 'invalid-countdown-align',
      severity: 'error',
      message: 'Countdown alignment must be left, center or right',
    });
  }
  const nonNegative = [
    ['cellBorderRadius', block.cellBorderRadius],
    ['cellPadding', block.cellPadding],
    ['cellGap', block.cellGap],
  ] as const;
  for (const [field, value] of nonNegative) {
    if (
      value !== undefined &&
      (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
    ) {
      issues.push({
        code: 'invalid-countdown-style',
        severity: 'error',
        message: `Countdown ${field} must be a non-negative finite number`,
      });
    }
  }
  for (const [field, value] of [
    ['fontSize', block.fontSize],
    ['labelFontSize', block.labelFontSize],
  ] as const) {
    if (
      (field === 'fontSize') &&
      (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    ) {
      issues.push({
        code: 'invalid-countdown-style',
        severity: 'error',
        message: `Countdown ${field} must be a positive finite number`,
      });
    } else if (
      field === 'labelFontSize' &&
      value !== undefined &&
      (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    ) {
      issues.push({
        code: 'invalid-countdown-style',
        severity: 'error',
        message: `Countdown ${field} must be a positive finite number`,
      });
    }
  }
  return issues;
}

function cardsIssues(
  block: Extract<Block, { type: 'cards' }>,
): Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> {
  const issues: Array<Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>> = [];
  const add = (code: string, severity: AuditIssue['severity'], message: string) =>
    issues.push({ code, severity, message });
  if (block.items.length === 0) add('cards-empty', 'warning', 'Cards block has no cards');
  block.items.forEach((item, index) => {
    const name = `Card ${index + 1}`;
    if (!item.title.trim()) add('card-missing-title', 'warning', `${name} is missing a title`);
    const image = item.imageSrc?.trim() ?? '';
    if (image) {
      if (safeImageUrl(image) === '#') {
        add('unsafe-card-image', 'error', `${name} uses an unsafe image URL`);
      }
      if (!item.imageAlt?.trim()) {
        add('card-missing-image-alt', 'warning', `${name} image is missing alt text`);
      }
    }
    if (isUnsafeUrl(item.href)) {
      add('unsafe-link', 'error', `${name} link uses an unsafe URL`);
    } else if (item.buttonText?.trim() && isMissingLink(item.href)) {
      add('card-missing-link', 'warning', `${name} button is missing a destination link`);
    }
  });
  for (const field of [
    'backgroundColor',
    'cardBackgroundColor',
    'cardBorderColor',
    'titleColor',
    'textColor',
    'priceColor',
    'badgeColor',
    'badgeBackgroundColor',
    'buttonColor',
    'buttonBackgroundColor',
  ] as const) {
    const value = block[field];
    if (typeof value === 'string' && value.trim() && !sanitizeCssColor(value)) {
      add('unsafe-cards-color', 'error', `Cards ${field} uses an invalid CSS color`);
    }
  }
  const validColumns =
    Number.isInteger(block.columns) && block.columns >= 1 && block.columns <= MAX_CARD_COLUMNS;
  const negative = [block.gap, block.cardPadding, block.cardBorderRadius, block.buttonBorderRadius].some(
    (value) => value !== undefined && !(Number.isFinite(value) && value >= 0),
  );
  if (!validColumns || negative) add('invalid-cards-layout', 'error', 'Cards layout settings are invalid');
  return issues;
}

function blockIssues(block: Block, rowId: string, columnId: string, design: Design): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const add = (issue: Omit<AuditIssue, 'rowId' | 'columnId' | 'blockId'>) => {
    issues.push({ ...issue, rowId, columnId, blockId: block.id });
  };

  switch (block.type) {
    case 'text':
      if (!hasContent(block.content)) {
        add({ code: 'empty-text', severity: 'warning', message: 'Text block is empty' });
      }
      break;
    case 'image':
      if (!block.src.trim()) {
        add({ code: 'image-missing-src', severity: 'error', message: 'Image block has no source' });
      } else if (isUnsafeUrl(block.src)) {
        add({ code: 'unsafe-link', severity: 'error', message: 'Image block uses an unsafe source URL' });
      }
      if (!block.alt.trim()) {
        add({ code: 'image-missing-alt', severity: 'warning', message: 'Image is missing alt text' });
      }
      if (isUnsafeUrl(block.href)) {
        add({ code: 'unsafe-link', severity: 'error', message: 'Image link uses an unsafe URL' });
      }
      {
        const cropIssues = imageCropIssues(block.crop);
        for (const issue of cropIssues) add(issue);
        // An invalid crop is reported on its own.
        const key = cropIssues.length ? null : imageCropKey(design, block);
        if (key && block.croppedImage?.key !== key) {
          add({
            code: 'image-crop-not-saved',
            severity: 'warning',
            message: 'Save the cropped image so Outlook shows the same crop',
          });
        }
      }
      break;
    case 'button':
      if (isMissingLink(block.href)) {
        add({ code: 'button-missing-link', severity: 'warning', message: 'Button is missing a destination link' });
      } else if (isUnsafeUrl(block.href)) {
        add({ code: 'unsafe-link', severity: 'error', message: 'Button link uses an unsafe URL' });
      }
      if (!block.text.trim()) {
        add({ code: 'empty-button', severity: 'warning', message: 'Button label is empty' });
      }
      if (block.icon !== undefined) {
        const iconName = typeof block.icon.name === 'string' ? block.icon.name.trim() : '';
        const iconSrc = typeof block.icon.src === 'string' ? block.icon.src.trim() : '';
        if (!iconName && !iconSrc) {
          add({
            code: 'button-icon-missing-source',
            severity: 'warning',
            message: 'Button icon is missing a source',
          });
        } else {
          if (iconSrc && safeImageUrl(iconSrc) === '#') {
            add({
              code: 'unsafe-button-icon',
              severity: 'error',
              message: 'Button icon uses an unsafe source URL',
            });
          }
          if (!isValidButtonIcon(block.icon)) {
            add({
              code: 'invalid-button-icon',
              severity: 'error',
              message: 'Button icon settings are invalid',
            });
          }
        }
      }
      break;
    case 'video': {
      const thumbnail = resolveVideoThumbnail(block);
      if (!thumbnail) {
        add({ code: 'video-missing-thumbnail', severity: 'error', message: 'Video block has no thumbnail image' });
      } else if (isUnsafeUrl(thumbnail)) {
        add({ code: 'unsafe-link', severity: 'error', message: 'Video thumbnail uses an unsafe URL' });
      }
      if (!block.thumbnailAlt.trim()) {
        add({ code: 'video-missing-alt', severity: 'warning', message: 'Video thumbnail is missing alt text' });
      }
      if (isMissingLink(block.href)) {
        add({ code: 'video-missing-link', severity: 'warning', message: 'Video block is missing a destination link' });
      } else if (isUnsafeUrl(block.href)) {
        add({ code: 'unsafe-link', severity: 'error', message: 'Video link uses an unsafe URL' });
      }
      break;
    }
    case 'social':
      if (block.links.length === 0) {
        add({ code: 'social-empty', severity: 'warning', message: 'Social block has no links' });
      }
      for (const link of block.links) {
        if (!link.url.trim()) {
          add({ code: 'social-empty-link', severity: 'warning', message: 'Social link is missing a URL' });
        } else if (isUnsafeUrl(link.url)) {
          add({ code: 'unsafe-link', severity: 'error', message: 'Social link uses an unsafe URL' });
        }
      }
      break;
    case 'menu':
      if (block.items.length === 0) {
        add({ code: 'menu-empty', severity: 'warning', message: 'Menu block has no items' });
      }
      for (const item of block.items) {
        if (!item.href.trim()) {
          add({ code: 'menu-missing-link', severity: 'warning', message: 'Menu item is missing a URL' });
        } else if (isUnsafeUrl(item.href)) {
          add({ code: 'unsafe-link', severity: 'error', message: 'Menu link uses an unsafe URL' });
        }
      }
      break;
    case 'table':
      if (block.headers.length === 0 && block.rows.length === 0) {
        add({ code: 'table-empty', severity: 'warning', message: 'Table block has no rows or headers' });
      } else {
        if (block.headers.length === 0) {
          add({ code: 'table-empty', severity: 'warning', message: 'Table block has no header row' });
        }
        if (block.rows.length === 0) {
          add({ code: 'table-empty', severity: 'info', message: 'Table block has no body rows' });
        }
      }
      break;
    case 'countdown':
      for (const issue of countdownIssues(block)) add(issue);
      break;
    case 'cards':
      for (const issue of cardsIssues(block)) add(issue);
      break;
    case 'html':
      if (!hasContent(block.content)) {
        add({ code: 'empty-html', severity: 'warning', message: 'HTML block is empty' });
      }
      break;
    case 'divider':
    case 'spacer':
    case 'custom':
      break;
  }
  return issues;
}

export function auditDesign(design: Design, options: AuditOptions = {}): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const tools = new Map((options.customTools ?? []).map((tool) => [tool.name, tool]));
  const displayMode = options.displayMode ?? 'email';
  if (design.rows.length === 0) {
    issues.push({
      code: 'empty-design',
      severity: 'warning',
      message: 'Email has no rows yet',
    });
  }
  issues.push(...backgroundIssues(design.body, {}));
  issues.push(...typographyIssues(design.body as unknown as Record<string, unknown>, {}));
  for (const row of design.rows) {
    issues.push(...backgroundIssues(row, { rowId: row.id }));
    issues.push(...rowMobileIssues(row));
    for (const column of row.columns) {
      issues.push(...backgroundIssues(column, { rowId: row.id, columnId: column.id }));
      for (const block of column.blocks) {
        issues.push(...backgroundIssues(block, { rowId: row.id, columnId: column.id, blockId: block.id }));
        issues.push(
          ...typographyIssues(block as unknown as Record<string, unknown>, {
            rowId: row.id,
            columnId: column.id,
            blockId: block.id,
          }),
        );
        issues.push(...blockIssues(block, row.id, column.id, design));
        if (block.type === 'custom') {
          const tool = tools.get(block.name);
          if (tool) {
            issues.push(
              ...customBlockAuditIssues(block, tool, displayMode, {
                rowId: row.id,
                columnId: column.id,
                blockId: block.id,
              }),
            );
          }
        }
      }
    }
  }
  for (const validator of options.validators ?? []) {
    issues.push(...validator(design));
  }
  return issues;
}
