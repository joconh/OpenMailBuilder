import { ZERO_PADDING, type Block, type CustomBlock, type Design, type Padding, type RenderEmailOptions, type Row } from './types.js';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/\n/g, '&#10;');
}

/**
 * Best-effort sanitizer for user-authored rich text and raw HTML blocks.
 * Removes script-capable elements, inline event handlers and javascript: URLs
 * so exported email HTML cannot trivially execute code in a preview iframe.
 */
export function sanitizeRichHtml(input: string): string {
  let html = input;
  html = html.replace(/<\s*(script|iframe|object|embed|form|meta|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  html = html.replace(/<\s*\/?\s*(script|iframe|object|embed|form|meta|link)\b[^>]*>/gi, '');
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  html = html.replace(/(href|src|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"');
  return html;
}

function paddingCss(padding: Padding): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function backgroundStyle(color: string): string {
  if (!color || color === 'transparent') return '';
  return `background-color:${color};`;
}

function renderText(block: Extract<Block, { type: 'text' }>, body: Design['body']): string {
  const font = block.fontFamily || body.fontFamily;
  return (
    `<div style="font-family:${escapeAttr(font)};font-size:${block.fontSize}px;line-height:${block.lineHeight}px;` +
    `color:${block.color};text-align:${block.align};padding:${paddingCss(block.padding)};">` +
    `${sanitizeRichHtml(block.content)}</div>`
  );
}

function renderImage(block: Extract<Block, { type: 'image' }>): string {
  const img =
    `<img src="${escapeAttr(block.src)}" alt="${escapeAttr(block.alt)}" width="${Math.round(block.width)}" ` +
    `style="display:inline-block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;` +
    `width:${block.width}%;${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
  const content = block.href
    ? `<a href="${escapeAttr(block.href)}" target="_blank" style="text-decoration:none;">${img}</a>`
    : img;
  return `<div style="text-align:${block.align};padding:${paddingCss(block.padding)};font-size:0;line-height:0;">${content}</div>`;
}

function renderButton(block: Extract<Block, { type: 'button' }>, body: Design['body']): string {
  return (
    `<div style="text-align:${block.align};padding:${paddingCss(block.padding)};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;">` +
    `<tr><td align="center" bgcolor="${escapeAttr(block.backgroundColor)}" ` +
    `style="border-radius:${block.borderRadius}px;background-color:${block.backgroundColor};">` +
    `<a href="${escapeAttr(block.href)}" target="_blank" ` +
    `style="display:inline-block;padding:12px 24px;font-family:${escapeAttr(body.fontFamily)};font-size:${block.fontSize}px;` +
    `line-height:1;color:${block.color};text-decoration:none;border-radius:${block.borderRadius}px;font-weight:bold;">` +
    `${escapeHtml(block.text)}</a></td></tr></table></div>`
  );
}

function renderDivider(block: Extract<Block, { type: 'divider' }>): string {
  return (
    `<div style="padding:${paddingCss(block.padding)};">` +
    `<table role="presentation" width="${block.width}%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:${block.width}%;margin:0 auto;"><tr>` +
    `<td style="border-top:${block.thickness}px solid ${block.color};font-size:0;line-height:0;height:${block.thickness}px;">&nbsp;</td>` +
    `</tr></table></div>`
  );
}

function renderSpacer(block: Extract<Block, { type: 'spacer' }>): string {
  return `<div style="height:${block.height}px;line-height:${block.height}px;font-size:0;">&nbsp;</div>`;
}

function renderHtml(block: Extract<Block, { type: 'html' }>): string {
  return `<div style="padding:${paddingCss(block.padding)};">${sanitizeRichHtml(block.content)}</div>`;
}

function renderCustom(block: CustomBlock, options: RenderEmailOptions): string {
  const renderer = options.customRenderers?.[block.name];
  const inner = renderer ? sanitizeRichHtml(renderer(block)) : sanitizeRichHtml(block.html);
  return `<div style="padding:${paddingCss(block.padding ?? ZERO_PADDING)};">${inner}</div>`;
}

export function renderBlockHtml(block: Block, design: Design, options: RenderEmailOptions = {}): string {
  switch (block.type) {
    case 'text':
      return renderText(block, design.body);
    case 'image':
      return renderImage(block);
    case 'button':
      return renderButton(block, design.body);
    case 'divider':
      return renderDivider(block);
    case 'spacer':
      return renderSpacer(block);
    case 'html':
      return renderHtml(block);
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
      const blocks = column.blocks.map((block) => renderBlockHtml(block, design, options)).join('\n');
      return (
        `<td class="omb-col" width="${column.width}%" valign="top" ` +
        `style="width:${column.width}%;padding:${paddingCss(column.padding)};${backgroundStyle(column.backgroundColor)}">` +
        `${blocks}</td>`
      );
    })
    .join('\n');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:100%;${backgroundStyle(row.backgroundColor)}">` +
    `<tr>${columns}</tr></table>`
  );
}

export function renderEmailHtml(design: Design, options: RenderEmailOptions = {}): string {
  const { body } = design;
  const rows = design.rows
    .map((row) => `<tr><td style="padding:${paddingCss(row.padding)};">${renderRow(row, design, options)}</td></tr>`)
    .join('\n');
  const title = escapeHtml(options.title ?? design.name ?? 'Email');
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<title>${title}</title>
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none;}
@media (max-width: 600px){.omb-col{display:block!important;width:100%!important;}}
</style>
</head>
<body style="margin:0;padding:0;background-color:${body.backgroundColor};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${body.backgroundColor};">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="${body.contentWidth}" cellpadding="0" cellspacing="0" border="0" style="width:${body.contentWidth}px;max-width:100%;background-color:#ffffff;">
${rows}
</table>
</td>
</tr>
</table>
</body>
</html>
`;
}
