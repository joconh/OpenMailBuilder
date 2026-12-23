import { cardText } from './cards.js';
import { countdownBlockState, countdownDeadlineText, resolveCountdownImageUrl } from './countdown.js';
import { isBlockAllowedInDisplayMode } from './custom-tools.js';
import { socialLinkText } from './feature-blocks.js';
import { htmlToPlainText } from './html.js';
import { applyMergeDataPlain } from './merge-tags.js';
import { applyDisplayConditions } from './personalization.js';
import { sanitizeRichHtml } from './sanitize.js';
import type { Block, CustomBlock, Design, RenderEmailOptions } from './types.js';

function customHtml(block: CustomBlock, options: RenderEmailOptions): string {
  const renderer = options.customRenderers?.[block.name];
  try {
    return renderer ? renderer(block) : block.html;
  } catch {
    return block.html;
  }
}

function blockText(block: Block, options: RenderEmailOptions, lang: string): string {
  switch (block.type) {
    case 'text':
      return htmlToPlainText(sanitizeRichHtml(block.content));
    case 'image': {
      const alt = block.alt.trim();
      const caption = block.caption?.trim() ?? '';
      return [alt, caption].filter(Boolean).join('\n') || block.src;
    }
    case 'button':
      return block.href.trim() ? `${block.text} (${block.href.trim()})` : block.text;
    case 'divider':
      return '---';
    case 'spacer':
      return '';
    case 'html':
      return htmlToPlainText(sanitizeRichHtml(block.content));
    case 'social':
      return block.links
        .filter((link) => link.url.trim())
        .map((link) => `${socialLinkText(link)}: ${link.url.trim()}`)
        .join('\n');
    case 'video': {
      const alt = block.thumbnailAlt.trim();
      const href = block.href.trim();
      if (href) return `${alt || 'Video'} (${href})`;
      return alt || block.thumbnailSrc;
    }
    case 'menu':
      return block.items
        .map((item) => (item.href.trim() ? `${item.label} (${item.href.trim()})` : item.label))
        .join('  ·  ');
    case 'table': {
      const lines: string[] = [];
      if (block.headers.length) lines.push(block.headers.join(' | '));
      for (const row of block.rows) lines.push(row.join(' | '));
      return lines.join('\n');
    }
    case 'countdown': {
      // Plain text is read later too, so it states the deadline rather than the time left.
      const state = countdownBlockState(block, options.now);
      const fixed = block.emailDisplay === 'timer' && !resolveCountdownImageUrl(options.countdownImageUrl);
      return state.expired || fixed ? state.text : countdownDeadlineText(block, lang);
    }
    case 'cards':
      return block.items.map(cardText).filter(Boolean).join('\n\n');
    case 'custom':
      return htmlToPlainText(sanitizeRichHtml(customHtml(block, options)));
  }
}

/** Render the plain-text alternative of a design. */
export function renderEmailText(design: Design, options: RenderEmailOptions = {}): string {
  const conditioned = applyDisplayConditions(design, options.mergeData);
  const rowTexts: string[] = [];
  for (const row of conditioned.rows) {
    const columnTexts: string[] = [];
    for (const column of row.columns) {
      const blocks = column.blocks
        .filter((block) => isBlockAllowedInDisplayMode(block, options))
        .map((block) => blockText(block, options, options.lang?.trim() || design.body.lang?.trim() || 'en'))
        .map((text) => text.trim())
        .filter(Boolean);
      if (blocks.length) columnTexts.push(blocks.join('\n\n'));
    }
    const combined = columnTexts.join('\n\n').trim();
    if (combined) rowTexts.push(combined);
  }
  const text = rowTexts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  return applyMergeDataPlain(text, options.mergeData).trim();
}
