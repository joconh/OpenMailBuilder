import { safeLinkUrl } from './entities.js';
import { htmlToPlainText } from './html.js';
import { sanitizeRichHtml } from './sanitize.js';
import { customBlockAuditIssues } from './custom-tools.js';
import { resolveVideoThumbnail } from './video.js';
import type { AuditIssue, AuditOptions, Block, Design } from './types.js';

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

function blockIssues(block: Block, rowId: string, columnId: string): AuditIssue[] {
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
  for (const row of design.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        issues.push(...blockIssues(block, row.id, column.id));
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
