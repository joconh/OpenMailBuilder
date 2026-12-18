import { isBlockAllowedInDisplayMode } from './custom-tools.js';
import { escapeAttr, escapeHtml, safeLinkUrl } from './entities.js';
import { applyLinkColorToHtml, socialNetworkLabel } from './feature-blocks.js';
import { applyMergeTags } from './merge-tags.js';
import { applyDisplayConditions } from './personalization.js';
import { resolveVideoThumbnail } from './video.js';
import { sanitizeRichHtml } from './sanitize.js';
import {
  ZERO_PADDING,
  type Block,
  type CustomBlock,
  type Design,
  type Padding,
  type RenderEmailOptions,
  type Row,
} from './types.js';

export { escapeAttr, escapeHtml, sanitizeRichHtml };

function pad(padding: Padding): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function bg(color?: string): string {
  if (!color || color === 'transparent') return '';
  return `background-color:${color};`;
}

function renderText(block: Extract<Block, { type: 'text' }>, body: Design['body']): string {
  const font = block.fontFamily || body.fontFamily;
  const content = applyLinkColorToHtml(sanitizeRichHtml(block.content), body.linkColor);
  return (
    `<div style="font-family:${escapeAttr(font)};font-size:${block.fontSize}px;line-height:${block.lineHeight}px;` +
    `color:${block.color};text-align:${block.align};${bg(block.backgroundColor)}padding:${pad(block.padding)};">` +
    `${content}</div>`
  );
}

function renderImage(block: Extract<Block, { type: 'image' }>, body: Design['body']): string {
  const src = escapeAttr(block.src);
  const img =
    `<img src="${src}" alt="${escapeAttr(block.alt)}" width="${Math.round(block.width)}" ` +
    `style="display:inline-block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;` +
    `width:${block.width}%;${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
  const href = safeLinkUrl(block.href);
  const content = href
    ? `<a href="${escapeAttr(href)}" target="_blank" style="text-decoration:none;">${img}</a>`
    : img;
  const caption = block.caption?.trim()
    ? `<div style="font-family:${escapeAttr(body.fontFamily)};font-size:12px;line-height:18px;` +
      `color:${escapeAttr(body.textColor)};padding-top:6px;">${escapeHtml(block.caption.trim())}</div>`
    : '';
  return (
    `<div style="text-align:${block.align};${bg(block.backgroundColor)}padding:${pad(block.padding)};` +
    `font-size:0;line-height:0;">${content}${caption}</div>`
  );
}

function renderButton(block: Extract<Block, { type: 'button' }>, body: Design['body']): string {
  const border =
    block.borderWidth && block.borderWidth > 0 && block.borderColor
      ? `border:${block.borderWidth}px solid ${escapeAttr(block.borderColor)};`
      : '';
  const fontWeight = block.fontWeight ?? 'bold';
  const href = safeLinkUrl(block.href);
  return (
    `<div style="text-align:${block.align};padding:${pad(block.padding)};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;">` +
    `<tr><td align="center" bgcolor="${escapeAttr(block.backgroundColor)}" ` +
    `style="border-radius:${block.borderRadius}px;background-color:${block.backgroundColor};${border}">` +
    `<a href="${escapeAttr(href)}" target="_blank" ` +
    `style="display:inline-block;padding:12px 24px;font-family:${escapeAttr(body.fontFamily)};font-size:${block.fontSize}px;` +
    `line-height:1;color:${block.color};text-decoration:none;border-radius:${block.borderRadius}px;font-weight:${fontWeight};">` +
    `${escapeHtml(block.text)}</a></td></tr></table></div>`
  );
}

function renderDivider(block: Extract<Block, { type: 'divider' }>): string {
  const lineStyle = block.lineStyle ?? 'solid';
  return (
    `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor)}">` +
    `<table role="presentation" width="${block.width}%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:${block.width}%;margin:0 auto;"><tr>` +
    `<td style="border-top:${block.thickness}px ${lineStyle} ${block.color};font-size:0;line-height:0;height:${block.thickness}px;">&nbsp;</td>` +
    `</tr></table></div>`
  );
}

function renderSocial(block: Extract<Block, { type: 'social' }>, body: Design['body']): string {
  const cells = block.links
    .map((link) => {
      const url = safeLinkUrl(link.url);
      if (!url) return '';
      const label = escapeHtml(socialNetworkLabel(link.network));
      const iconUrl = link.iconSrc?.trim() ? safeLinkUrl(link.iconSrc) : '';
      const icon =
        iconUrl && iconUrl !== '#'
          ? `<img src="${escapeAttr(iconUrl)}" alt="" width="16" height="16" ` +
            `style="display:inline-block;vertical-align:middle;margin-right:6px;border:0;outline:none;text-decoration:none;" />`
          : '';
      return (
        `<td style="padding:0 4px 4px 0;">` +
        `<a href="${escapeAttr(url)}" target="_blank" style="display:inline-block;padding:8px 14px;` +
        `font-family:${escapeAttr(body.fontFamily)};font-size:${block.fontSize}px;line-height:1;` +
        `color:${escapeAttr(block.color)};background-color:${escapeAttr(block.backgroundColor)};` +
        `border-radius:999px;text-decoration:none;font-weight:bold;">${icon}${label}</a></td>`
      );
    })
    .filter(Boolean)
    .join('');
  if (!cells) {
    return `<div style="padding:${pad(block.padding)};"></div>`;
  }
  return (
    `<div style="padding:${pad(block.padding)};text-align:${block.align};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ` +
    `style="display:inline-table;border-collapse:separate;"><tr>${cells}</tr></table></div>`
  );
}

function renderVideo(block: Extract<Block, { type: 'video' }>): string {
  const thumb = resolveVideoThumbnail(block);
  const href = safeLinkUrl(block.href);
  if (!thumb) {
    const fallback = href
      ? `<a href="${escapeAttr(href)}" target="_blank" style="color:#0f766e;text-decoration:underline;font-size:14px;line-height:20px;">Watch video</a>`
      : '';
    return `<div style="text-align:${block.align};${bg(block.backgroundColor)}padding:${pad(block.padding)};font-family:Arial, Helvetica, sans-serif;">${fallback}</div>`;
  }
  const img =
    `<img src="${escapeAttr(thumb)}" alt="${escapeAttr(block.thumbnailAlt)}" ` +
    `width="${Math.round(block.width)}" style="display:block;border:0;outline:none;text-decoration:none;` +
    `max-width:100%;height:auto;width:100%;` +
    `${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
  const image = href
    ? `<a href="${escapeAttr(href)}" target="_blank" style="display:block;text-decoration:none;line-height:0;">${img}</a>`
    : img;
  const play =
    block.showPlayIcon === false
      ? ''
      : `<span aria-hidden="true" style="position:absolute;top:50%;left:50%;width:48px;height:48px;` +
        `margin:-24px 0 0 -24px;border-radius:50%;background-color:#0f172a;color:#ffffff;` +
        `font-family:Arial, Helvetica, sans-serif;font-size:18px;line-height:48px;text-align:center;">▶</span>`;
  return (
    `<div style="text-align:${block.align};${bg(block.backgroundColor)}padding:${pad(block.padding)};font-size:0;line-height:0;">` +
    `<div style="position:relative;display:inline-block;max-width:100%;width:${block.width}%;line-height:0;">` +
    `${image}${play}</div></div>`
  );
}

function renderMenu(block: Extract<Block, { type: 'menu' }>, body: Design['body']): string {
  const fontWeight = block.fontWeight ?? 600;
  const cells = block.items
    .map((item) => {
      const label = escapeHtml(item.label);
      const href = safeLinkUrl(item.href);
      const inner = href
        ? `<a href="${escapeAttr(href)}" target="_blank" style="color:${escapeAttr(block.color)};text-decoration:none;">${label}</a>`
        : `<span style="color:${escapeAttr(block.color)};">${label}</span>`;
      return `<td style="padding:4px 8px;">${inner}</td>`;
    })
    .join('');
  if (!cells) {
    return `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor)}"></div>`;
  }
  return (
    `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor)}text-align:${block.align};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ` +
    `style="display:inline-table;border-collapse:collapse;font-family:${escapeAttr(body.fontFamily)};` +
    `font-size:${block.fontSize}px;line-height:1.4;font-weight:${fontWeight};">` +
    `<tr>${cells}</tr></table></div>`
  );
}

function renderTable(block: Extract<Block, { type: 'table' }>, body: Design['body']): string {
  const border = `border:1px solid ${escapeAttr(block.borderColor)};`;
  const header = block.headers.length
    ? `<tr>${block.headers
        .map(
          (cell) =>
            `<th align="left" bgcolor="${escapeAttr(block.headerBackgroundColor)}" ` +
            `style="padding:10px 12px;background-color:${escapeAttr(block.headerBackgroundColor)};` +
            `color:${escapeAttr(block.headerColor)};font-size:${block.fontSize}px;font-weight:bold;${border}">` +
            `${escapeHtml(cell)}</th>`,
        )
        .join('')}</tr>`
    : '';
  const rows = block.rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="padding:10px 12px;color:${escapeAttr(block.cellColor)};` +
              `font-size:${block.fontSize}px;${border}">${escapeHtml(cell)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const content =
    header || rows
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ` +
        `style="width:100%;border-collapse:collapse;font-family:${escapeAttr(body.fontFamily)};` +
        `font-size:${block.fontSize}px;">${header}${rows}</table>`
      : '';
  return `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor)}">${content}</div>`;
}

function renderSpacer(block: Extract<Block, { type: 'spacer' }>): string {
  return `<div style="height:${block.height}px;line-height:${block.height}px;font-size:0;${bg(block.backgroundColor)}">&nbsp;</div>`;
}

function renderHtml(block: Extract<Block, { type: 'html' }>, body: Design['body']): string {
  const content = applyLinkColorToHtml(sanitizeRichHtml(block.content), body.linkColor);
  return `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor)}">${content}</div>`;
}

function renderCustom(block: CustomBlock, options: RenderEmailOptions): string {
  const renderer = options.customRenderers?.[block.name];
  const inner = renderer ? sanitizeRichHtml(renderer(block)) : sanitizeRichHtml(block.html);
  return `<div style="padding:${pad(block.padding ?? ZERO_PADDING)};${bg(block.backgroundColor)}">${inner}</div>`;
}

export function renderBlockHtml(block: Block, design: Design, options: RenderEmailOptions = {}): string {
  switch (block.type) {
    case 'text':
      return renderText(block, design.body);
    case 'image':
      return renderImage(block, design.body);
    case 'button':
      return renderButton(block, design.body);
    case 'divider':
      return renderDivider(block);
    case 'spacer':
      return renderSpacer(block);
    case 'html':
      return renderHtml(block, design.body);
    case 'social':
      return renderSocial(block, design.body);
    case 'video':
      return renderVideo(block);
    case 'menu':
      return renderMenu(block, design.body);
    case 'table':
      return renderTable(block, design.body);
    case 'custom':
      return renderCustom(block, options);
    default: {
      const never: never = block;
      return String(never);
    }
  }
}

function renderRow(row: Row, design: Design, options: RenderEmailOptions): string {
  const columns = row.columns
    .map((column) => {
      const blocks = column.blocks
        .filter((block) => isBlockAllowedInDisplayMode(block, options))
        .map((block) => renderBlockHtml(block, design, options))
        .join('\n');
      const classes =
        `omb-col${column.hideOnDesktop ? ' omb-col-hide-desktop' : ''}` +
        `${column.hideOnMobile ? ' omb-col-hide-mobile' : ''}`;
      const border =
        column.borderWidth && column.borderWidth > 0
          ? `border:${column.borderWidth}px ${column.borderStyle ?? 'solid'} ${column.borderColor || '#cbd5e1'};`
          : '';
      const radius = column.borderRadius ? `border-radius:${column.borderRadius}px;` : '';
      return (
        `<td class="${classes}" width="${column.width}%" valign="top" ` +
        `style="width:${column.width}%;padding:${pad(column.padding)};${bg(column.backgroundColor)}${border}${radius}">` +
        `${blocks}</td>`
      );
    })
    .join('\n');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:100%;${bg(row.backgroundColor)}">` +
    `<tr>${columns}</tr></table>`
  );
}

export function renderEmailHtml(design: Design, options: RenderEmailOptions = {}): string {
  const conditioned = applyDisplayConditions(design, options.mergeData);
  const { body } = conditioned;
  const rows = conditioned.rows
    .map((row) => `<tr><td style="padding:${pad(row.padding)};">${renderRow(row, conditioned, options)}</td></tr>`)
    .join('\n');
  const trimmedLang = options.lang?.trim() || body.lang?.trim() || 'en';
  const lang = escapeAttr(trimmedLang);
  const title = escapeHtml(
    options.title?.trim() || body.pageTitle?.trim() || design.name?.trim() || 'Email',
  );
  const preheaderText = (options.preheader ?? body.preheader ?? '').trim();
  const preheader = preheaderText
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheaderText)}</div>\n`
    : '';
  const html = `<!DOCTYPE html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${title}</title>
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none;}
@media (max-width: 600px){.omb-col{display:block!important;width:100%!important;}}
@media (min-width: 601px){.omb-col-hide-desktop{display:none!important;}}
@media (max-width: 600px){.omb-col-hide-mobile{display:none!important;}}
</style>
</head>
<body style="margin:0;padding:0;background-color:${body.backgroundColor};word-break:break-word;">
${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${body.backgroundColor};">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="${body.contentWidth}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${body.contentWidth}px;background-color:${body.backgroundColor};">
${rows}
</table>
</td>
</tr>
</table>
</body>
</html>
`;
  return applyMergeTags(html, options.mergeData);
}
