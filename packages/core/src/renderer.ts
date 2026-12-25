import { countdownDeadlineText, countdownImageSrc, resolveCountdownImageUrl } from './countdown.js';
import { imageCropKey, imagePixelWidth } from './image-crop.js';
import { backgroundCss, backgroundImageAttr, sanitizeCssColor } from './backgrounds.js';
import { resolveButtonIcon } from './button-icons.js';
import { countdownBlockState } from './countdown.js';
import {
  DEFAULT_CARD_GAP,
  DEFAULT_CARD_PADDING,
  chunkCards,
  resolveCard,
  resolveCardColumns,
} from './cards.js';
import {
  hasCustomMobileOrder,
  sanitizeMobileWidth,
  sortColumnsForMobile,
} from './mobile-layout.js';
import {
  DEFAULT_EMAIL_FONT_FAMILY,
  directionAttribute,
  directionCss,
  effectiveTextDirection,
  fontStyleCss,
  fontWeightCss,
  letterSpacingCss,
  lineHeightCss,
  resolveTextAlign,
  safeFontFamily,
  textAlignValue,
  textTransformCss,
} from './typography.js';
import { imageCropFrameCss, imageCropImageCss, resolveImageCrop } from './image-crop.js';
import { isBlockAllowedInDisplayMode } from './custom-tools.js';
import { escapeAttr, escapeHtml, safeImageUrl, safeLinkUrl } from './entities.js';
import { applyLinkColorToHtml, socialLinkText } from './feature-blocks.js';
import { applyMergeTags } from './merge-tags.js';
import { minifyHtml, stripInlineStyles, wrapMultipartAlternative } from './export.js';
import { renderEmailText } from './plain-text.js';
import { applyDisplayConditions } from './personalization.js';
import { parseVideoUrl, resolveVideoThumbnail } from './video.js';
import { sanitizeRichHtml } from './sanitize.js';
import { socialIconUrl, videoPlayButtonUrl } from './social-icons.js';
import { linkHtmlAttributes } from './rich-text.js';
import {
  ZERO_PADDING,
  type Block,
  type CustomBlock,
  type Design,
  type BorderStyle,
  type LinkBehavior,
  type Padding,
  type RenderEmailOptions,
  type Row,
} from './types.js';

export { escapeAttr, escapeHtml, sanitizeRichHtml };

function pad(padding: Padding): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function bg(color?: string, background?: Parameters<typeof backgroundCss>[1]): string {
  return backgroundCss(color, background);
}

function borderCss(block: {
  borderWidth?: number;
  borderStyle?: BorderStyle;
  borderColor?: string;
  borderRadius?: number;
}): string {
  const width = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 0;
  const border = width > 0
    ? `border:${width}px ${block.borderStyle ?? 'solid'} ${block.borderColor || '#cbd5e1'};`
    : '';
  const radius = block.borderRadius && block.borderRadius > 0 ? `border-radius:${block.borderRadius}px;` : '';
  return `${border}${radius}`;
}

function hiddenClasses(block: { hideOnDesktop?: boolean; hideOnMobile?: boolean }): string {
  return `${block.hideOnDesktop ? ' omb-hide-desktop' : ''}${block.hideOnMobile ? ' omb-hide-mobile' : ''}`.trim();
}

function linkAttrs(link: LinkBehavior): string {
  return linkHtmlAttributes({ target: link.target, noFollow: link.noFollow });
}

function resolvedFontFamily(override: string | undefined, bodyFont: string): string {
  const safeBody = safeFontFamily(bodyFont, DEFAULT_EMAIL_FONT_FAMILY);
  return override !== undefined
    ? safeFontFamily(override, safeBody)
    : safeBody;
}

function renderText(block: Extract<Block, { type: 'text' }>, body: Design['body']): string {
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const direction = effectiveTextDirection(block.direction, body.direction);
  const content = applyLinkColorToHtml(sanitizeRichHtml(block.content), body.linkColor);
  const typography =
    `${fontWeightCss(block.fontWeight)}${textTransformCss(block.textTransform)}` +
    `${fontStyleCss(block.fontStyle)}${directionCss(block.direction)}`;
  return (
    `<div${directionAttribute(block.direction)} style="font-family:${font};font-size:${block.fontSize}px;line-height:${block.lineHeight}px;` +
    `color:${block.color};text-align:${textAlignValue(block.align, direction)};${typography}${letterSpacingCss(block.letterSpacing)}${bg(block.backgroundColor, block)}${borderCss(block)}padding:${pad(block.padding)};">` +
    `${content}</div>`
  );
}

function renderImage(block: Extract<Block, { type: 'image' }>, design: Design): string {
  const body = design.body;
  const src = escapeAttr(block.src);
  const pixelWidth = imagePixelWidth(design, block);
  const saved = block.croppedImage;
  const savedSrc = saved && saved.key === imageCropKey(design, block) ? safeImageUrl(saved.src) : '';
  const href = safeLinkUrl(block.href);
  const crop = resolveImageCrop(block.crop);
  let content: string;
  if (savedSrc && savedSrc !== '#') {
    // Already cut to shape, so no CSS that a mail app could ignore.
    const fixed = block.height && block.height > 0 ? ` height="${Math.round(block.height)}"` : '';
    const img =
      `<img src="${escapeAttr(savedSrc)}" alt="${escapeAttr(block.alt)}" width="${pixelWidth}"${fixed} ` +
      `style="display:inline-block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;` +
      `width:${block.width}%;${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
    content = href
      ? `<a href="${escapeAttr(href)}" ${linkAttrs(block)} style="text-decoration:none;">${img}</a>`
      : img;
  } else if (crop) {
    const explicitHeight = Boolean(block.height && block.height > 0);
    const imgHeight = explicitHeight
      ? `height:${block.height}px;`
      : crop.aspectRatio !== undefined
        ? 'height:100%;'
        : 'height:auto;';
    const radius = block.borderRadius ? `border-radius:${block.borderRadius}px;` : '';
    const img =
      `<img src="${src}" alt="${escapeAttr(block.alt)}" width="${pixelWidth}" ` +
      `style="display:block;border:0;outline:none;text-decoration:none;max-width:100%;width:100%;` +
      `${imgHeight}${imageCropImageCss(block.crop)}${radius}" />`;
    const frame =
      `<span class="omb-image-crop" style="display:inline-block;vertical-align:top;max-width:100%;` +
      `width:${block.width}%;${imageCropFrameCss(block.crop, { explicitHeight })}${radius}">${img}</span>`;
    content = href
      ? `<a href="${escapeAttr(href)}" ${linkAttrs(block)} style="text-decoration:none;">${frame}</a>`
      : frame;
  } else {
    const imgHeight = block.height && block.height > 0 ? `height:${block.height}px;object-fit:cover;` : 'height:auto;';
    const img =
      `<img src="${src}" alt="${escapeAttr(block.alt)}" width="${pixelWidth}" ` +
      `style="display:inline-block;border:0;outline:none;text-decoration:none;max-width:100%;${imgHeight}` +
      `width:${block.width}%;${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
    content = href
      ? `<a href="${escapeAttr(href)}" ${linkAttrs(block)} style="text-decoration:none;">${img}</a>`
      : img;
  }
  const caption = block.caption?.trim()
    ? `<div style="font-family:${resolvedFontFamily(undefined, body.fontFamily)};font-size:12px;line-height:18px;` +
      `color:${escapeAttr(body.textColor)};padding-top:6px;">${escapeHtml(block.caption.trim())}</div>`
    : '';
  return (
    `<div style="text-align:${block.align};${bg(block.backgroundColor, block)}${borderCss(block)}padding:${pad(block.padding)};` +
    `font-size:0;line-height:0;">${content}${caption}</div>`
  );
}

function renderButton(block: Extract<Block, { type: 'button' }>, body: Design['body']): string {
  const border =
    block.borderWidth && block.borderWidth > 0 && block.borderColor
      ? `border:${block.borderWidth}px ${block.borderStyle ?? 'solid'} ${escapeAttr(block.borderColor)};`
      : '';
  const fontWeight = block.fontWeight ?? 'bold';
  const href = safeLinkUrl(block.href);
  const letterSpacing = letterSpacingCss(block.letterSpacing);
  const textTransform = textTransformCss(block.textTransform);
  const height = block.height && block.height > 0 ? `height:${block.height}px;box-sizing:border-box;` : '';
  const anchorLayout = block.fullWidth ? 'display:block;text-align:center;' : 'display:inline-block;';
  const tableStyle = block.fullWidth
    ? 'display:table;width:100%;border-collapse:separate;'
    : 'display:inline-table;border-collapse:separate;';
  const direction = effectiveTextDirection(block.direction, body.direction);
  const outerAlign = textAlignValue(block.fullWidth ? 'left' : block.align, direction);
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const icon = resolveButtonIcon(block.icon, block.color);
  const iconMarkup = icon
    ? `<img src="${escapeAttr(icon.url)}" alt="" width="${icon.size}" height="${icon.size}" ` +
      `style="display:inline-block;vertical-align:middle;width:${icon.size}px;height:${icon.size}px;` +
      `border:0;outline:none;text-decoration:none;` +
      `${icon.position === 'left' ? `margin-right:${icon.gap}px;` : `margin-left:${icon.gap}px;`}" />`
    : '';
  const label = escapeHtml(block.text);
  const content = icon
    ? icon.position === 'left'
      ? `${iconMarkup}${label}`
      : `${label}${iconMarkup}`
    : label;
  return (
    `<div${directionAttribute(block.direction)} style="text-align:${outerAlign};padding:${pad(block.padding)};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${tableStyle}">` +
    `<tr><td align="center" bgcolor="${escapeAttr(block.backgroundColor)}"${backgroundImageAttr(block)} ` +
    `style="border-radius:${block.borderRadius}px;${bg(block.backgroundColor, block)}${border}">` +
    `<a href="${escapeAttr(href)}" ${linkAttrs(block)} ` +
    `style="${anchorLayout}padding:12px 24px;${height}font-family:${font};font-size:${block.fontSize}px;` +
    `${lineHeightCss(block.lineHeight, 'line-height:1;')}color:${block.color};text-decoration:none;border-radius:${block.borderRadius}px;font-weight:${fontWeight};${fontStyleCss(block.fontStyle)}${directionCss(block.direction)}${letterSpacing}${textTransform}">` +
    `${content}</a></td></tr></table></div>`
  );
}

function renderDivider(block: Extract<Block, { type: 'divider' }>): string {
  const lineStyle = block.lineStyle ?? 'solid';
  const margin = block.align === 'left' ? '0' : block.align === 'right' ? '0 0 0 auto' : '0 auto';
  return (
    `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}">` +
    `<table role="presentation" width="${block.width}%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:${block.width}%;margin:${margin};"><tr>` +
    `<td style="border-top:${block.thickness}px ${lineStyle} ${block.color};font-size:0;line-height:0;height:${block.thickness}px;">&nbsp;</td>` +
    `</tr></table></div>`
  );
}

function renderSocial(
  block: Extract<Block, { type: 'social' }>,
  body: Design['body'],
  assetBaseUrl?: string,
): string {
  const iconSize = block.iconSize && block.iconSize > 0 ? block.iconSize : 16;
  const spacing = block.iconSpacing !== undefined && block.iconSpacing >= 0 ? block.iconSpacing : 4;
  const radius = block.iconRadius !== undefined && block.iconRadius >= 0 ? block.iconRadius : 999;
  const direction = effectiveTextDirection(block.direction, body.direction);
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const lineHeight = lineHeightCss(block.lineHeight, 'line-height:1;');
  const fontWeight = block.fontWeight !== undefined && Number.isFinite(block.fontWeight)
    ? `font-weight:${block.fontWeight};`
    : 'font-weight:bold;';
  const cells = block.links
    .map((link) => {
      const url = safeLinkUrl(link.url);
      if (!url) return '';
      const label = escapeHtml(socialLinkText(link));
      const customIcon = link.iconSrc?.trim() ? safeImageUrl(link.iconSrc) : '';
      const iconUrl = customIcon && customIcon !== '#' ? customIcon : socialIconUrl(link.network, assetBaseUrl);
      const icon =
        `<img src="${escapeAttr(iconUrl)}" alt="${block.iconOnly ? label : ''}" width="${Math.round(iconSize)}" height="${Math.round(iconSize)}" ` +
        `style="display:inline-block;vertical-align:middle;${block.iconOnly ? '' : 'margin-right:6px;'}border:0;outline:none;text-decoration:none;" />`;
      const text = block.iconOnly ? '' : label;
      return (
        `<td style="padding:0 ${Math.max(0, spacing / 2)}px ${spacing}px 0;">` +
        `<a href="${escapeAttr(url)}" ${linkAttrs(link)} title="${escapeAttr(socialLinkText(link))}" style="display:inline-block;padding:${block.iconOnly ? '8px' : '8px 14px'};` +
        `font-family:${font};font-size:${block.fontSize}px;${lineHeight}` +
        `color:${escapeAttr(block.color)};background-color:${escapeAttr(block.backgroundColor)};` +
        `border-radius:${radius}px;text-decoration:none;${fontWeight}${letterSpacingCss(block.letterSpacing)}${textTransformCss(block.textTransform)}${directionCss(block.direction)}">${icon}${text}</a></td>`
      );
    })
    .filter(Boolean)
    .join('');
  if (!cells) {
    return `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}"></div>`;
  }
  return (
    `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}text-align:${textAlignValue(block.align, direction)};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ` +
    `style="display:inline-table;border-collapse:separate;"><tr>${cells}</tr></table></div>`
  );
}

function renderVideo(
  block: Extract<Block, { type: 'video' }>,
  { assetBaseUrl, inlineStyles }: RenderEmailOptions,
  pixelWidth: number,
): string {
  const thumb = resolveVideoThumbnail(block);
  const href = safeLinkUrl(block.href);
  if (!thumb) {
    const fallback = href
      ? `<a href="${escapeAttr(href)}" ${linkAttrs(block)} style="color:#0f766e;text-decoration:underline;font-size:14px;line-height:20px;">Watch video</a>`
      : '';
    return `<div style="text-align:${block.align};${bg(block.backgroundColor, block)}${borderCss(block)}padding:${pad(block.padding)};font-family:Arial, Helvetica, sans-serif;">${fallback}</div>`;
  }
  const heightStyle = block.height && block.height > 0 ? `height:${block.height}px;object-fit:cover;` : '';
  const ratioStyle = block.aspectRatio && block.aspectRatio !== 'auto' ? `aspect-ratio:${block.aspectRatio};object-fit:cover;` : '';
  const img =
    `<img src="${escapeAttr(thumb)}" alt="${escapeAttr(block.thumbnailAlt)}" ` +
    `width="${pixelWidth}" style="display:block;border:0;outline:none;text-decoration:none;` +
    `max-width:100%;${heightStyle ? heightStyle : `height:auto;`}width:100%;${ratioStyle}` +
    `${block.borderRadius ? `border-radius:${block.borderRadius}px;` : ''}" />`;
  const image = href
    ? `<a href="${escapeAttr(href)}" ${linkAttrs(block)} style="display:block;text-decoration:none;line-height:0;">${img}</a>`
    : img;
  const size = block.playIconSize && block.playIconSize > 0 ? block.playIconSize : 48;
  const provider = parseVideoProvider(block);
  // Provider buttons are 68x48. Outlook ignores positioning, so they stay hidden unless
  // the `@supports` rule in the document head can overlay them on the thumbnail.
  const width = Math.round((size * 68) / 48);
  // Without inline styles the button could not be positioned or hidden.
  const play =
    block.showPlayIcon === false || (provider !== 'unknown' && inlineStyles === false)
      ? ''
      : provider !== 'unknown'
        ? `<img class="omb-video-play-brand" src="${escapeAttr(videoPlayButtonUrl(provider, assetBaseUrl))}" alt="" width="${width}" height="${size}" ` +
          `style="display:none;position:absolute;top:50%;left:50%;width:${width}px;height:${size}px;margin:-${size / 2}px 0 0 -${width / 2}px;border:0;" />`
        : `<span aria-hidden="true" style="position:absolute;top:50%;left:50%;width:${size}px;height:${size}px;` +
          `margin:-${size / 2}px 0 0 -${size / 2}px;border-radius:50%;background-color:#0f172a;color:${escapeAttr(block.playIconColor ?? '#ffffff')};` +
          `font-family:Arial, Helvetica, sans-serif;font-size:${Math.max(12, Math.round(size * 0.375))}px;line-height:${size}px;text-align:center;">▶</span>`;
  const badge =
    block.showProviderBadge && provider !== 'unknown'
      ? `<img src="${escapeAttr(socialIconUrl(provider, assetBaseUrl))}" alt="${escapeAttr(provider === 'vimeo' ? 'Vimeo' : 'YouTube')}" width="24" height="24" ` +
        `style="position:absolute;left:8px;top:8px;border:0;border-radius:6px;outline:none;text-decoration:none;" />`
      : '';
  return (
    `<div style="text-align:${block.align};${bg(block.backgroundColor, block)}${borderCss(block)}padding:${pad(block.padding)};font-size:0;line-height:0;">` +
    `<div style="position:relative;display:inline-block;max-width:100%;width:${block.width}%;line-height:0;">` +
    `${image}${play}${badge}</div></div>`
  );
}

function parseVideoProvider(block: Extract<Block, { type: 'video' }>): 'youtube' | 'vimeo' | 'unknown' {
  if (block.provider === 'youtube') return 'youtube';
  if (block.provider === 'vimeo') return 'vimeo';
  if (block.provider === 'custom') return 'unknown';
  const parsed = parseVideoUrl(block.href);
  return parsed.provider === 'youtube' || parsed.provider === 'vimeo' ? parsed.provider : 'unknown';
}

function renderMenu(block: Extract<Block, { type: 'menu' }>, body: Design['body']): string {
  const fontWeight = block.fontWeight ?? 600;
  const spacing = block.itemSpacing ?? 0;
  const direction = effectiveTextDirection(block.direction, body.direction);
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const cells = block.items
    .map((item) => {
      const label = escapeHtml(item.label);
      const href = safeLinkUrl(item.href);
      const inner = href
        ? `<a href="${escapeAttr(href)}" ${linkAttrs(item)} style="color:${escapeAttr(block.color)};text-decoration:none;">${label}</a>`
        : `<span style="color:${escapeAttr(block.color)};">${label}</span>`;
      return `<td style="padding:${4 + spacing / 2}px ${8 + spacing}px;">${inner}</td>`;
    })
    .join('');
  if (!cells) {
    return `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}"></div>`;
  }
  return (
    `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}text-align:${textAlignValue(block.align, direction)};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ` +
    `style="display:inline-table;border-collapse:collapse;font-family:${font};` +
    `font-size:${block.fontSize}px;${lineHeightCss(block.lineHeight, 'line-height:1.4;')}font-weight:${fontWeight};` +
    `${fontStyleCss(block.fontStyle)}${directionCss(block.direction)}${block.letterSpacing !== undefined ? `letter-spacing:${block.letterSpacing}px;` : ''}${textTransformCss(block.textTransform)}">` +
    `<tr>${cells}</tr></table></div>`
  );
}

function renderTable(block: Extract<Block, { type: 'table' }>, body: Design['body']): string {
  const borderWidth = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 1;
  const border = `border:${borderWidth}px ${block.borderStyle ?? 'solid'} ${escapeAttr(block.borderColor)};`;
  const cellPadding = block.cellPadding !== undefined ? `${block.cellPadding}px` : '10px 12px';
  const direction = effectiveTextDirection(block.direction, body.direction);
  const cellAlign = block.cellAlign
    ? `text-align:${textAlignValue(block.cellAlign, direction)};`
    : '';
  const headerCellAlign =
    cellAlign || (direction === 'auto' ? 'text-align:start;' : '');
  const headerAlign = resolveTextAlign(block.cellAlign ?? 'left', direction);
  const headerFontWeight =
    block.headerFontWeight !== undefined && Number.isFinite(block.headerFontWeight)
      ? String(block.headerFontWeight)
      : 'bold';
  const cellFontWeight =
    block.fontWeight !== undefined && Number.isFinite(block.fontWeight)
      ? `font-weight:${block.fontWeight};`
      : '';
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const headerVisible = block.headerRow !== false && block.headers.length > 0;
  const header = headerVisible
    ? `<tr>${block.headers
        .map(
          (cell) =>
            `<th align="${headerAlign}" bgcolor="${escapeAttr(block.headerBackgroundColor)}" ` +
            `style="padding:${cellPadding};${headerCellAlign}background-color:${escapeAttr(block.headerBackgroundColor)};` +
            `color:${escapeAttr(block.headerColor)};font-size:${block.fontSize}px;font-weight:${headerFontWeight};${border}">` +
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
              `<td style="padding:${cellPadding};${cellAlign}color:${escapeAttr(block.cellColor)};` +
              `font-size:${block.fontSize}px;${cellFontWeight}${border}">${escapeHtml(cell)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const content =
    header || rows
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ` +
        `style="width:100%;border-collapse:collapse;font-family:${font};` +
        `font-size:${block.fontSize}px;${lineHeightCss(block.lineHeight, '')}` +
        `${fontWeightCss(block.fontWeight)}${letterSpacingCss(block.letterSpacing)}` +
        `${textTransformCss(block.textTransform)}${directionCss(block.direction)}">${header}${rows}</table>`
      : '';
  return `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}">${content}</div>`;
}

function renderCountdown(
  block: Extract<Block, { type: 'countdown' }>,
  design: Design,
  options: RenderEmailOptions,
): string {
  const body = design.body;
  const state = countdownBlockState(block, options.now);
  const direction = effectiveTextDirection(block.direction, body.direction);
  const align = textAlignValue(block.align, direction);
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const numberColor =
    sanitizeCssColor(block.color) || sanitizeCssColor(body.textColor) || '#1e293b';
  const labelColor = sanitizeCssColor(block.labelColor) || numberColor;
  const cellBackground = sanitizeCssColor(block.cellBackgroundColor);
  const cellBorder = sanitizeCssColor(block.cellBorderColor);
  const radius =
    block.cellBorderRadius !== undefined && block.cellBorderRadius > 0
      ? block.cellBorderRadius
      : 0;
  const cellPadding = block.cellPadding !== undefined ? block.cellPadding : 10;
  const gap = block.cellGap !== undefined ? block.cellGap : 8;
  const fontWeight = block.fontWeight !== undefined ? block.fontWeight : 700;
  const labelFontWeight =
    block.labelFontWeight !== undefined ? block.labelFontWeight : 600;
  const labelFontSize = block.labelFontSize !== undefined ? block.labelFontSize : 12;
  const metadata =
    `data-omb-countdown="${escapeAttr(block.targetDate)}" ` +
    `data-omb-countdown-state="${state.expired ? 'expired' : 'active'}"` +
    (state.segments.length
      ? ` data-omb-countdown-units="${state.segments.map((segment) => segment.unit).join(',')}"`
      : '');
  const ariaLabel = state.expired ? state.completedText : state.text;
  const ariaAttr = ariaLabel ? ` aria-label="${escapeAttr(ariaLabel)}"` : '';
  const wrapperStyle =
    `padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}` +
    `text-align:${align};font-family:${font};${directionCss(block.direction)}` +
    `${letterSpacingCss(block.letterSpacing)}`;
  if (state.expired) {
    const completedStyle =
      `font-family:${font};font-size:${block.fontSize}px;${lineHeightCss(block.lineHeight, '')}` +
      `font-weight:${fontWeight};color:${numberColor};`;
    return (
      `<div${directionAttribute(block.direction)} ${metadata} role="status"${ariaAttr} style="${wrapperStyle}">` +
      `<div style="${completedStyle}">${escapeHtml(state.completedText)}</div></div>`
    );
  }
  const showLabels = block.showLabels !== false;
  const template = resolveCountdownImageUrl(options.countdownImageUrl);
  const deadline = countdownDeadlineText(block, options.lang?.trim() || body.lang?.trim() || 'en');
  if (template) {
    const width = imagePixelWidth(design, block);
    const src = countdownImageSrc(template, block, {
      width,
      align: align === 'right' || align === 'left' || align === 'center' ? align : 'center',
      direction,
      backdrop: backdropColor(design, block),
      fontFamily: font,
      fontSize: block.fontSize,
      lineHeight: block.lineHeight ?? 0,
      letterSpacing: block.letterSpacing ?? 0,
      fontWeight,
      labelFontSize,
      labelFontWeight,
      color: numberColor,
      labelColor,
      showLabels,
      labels: state.segments.map((segment) => segment.label),
      completedText: state.completedText,
      cellBackgroundColor: cellBackground,
      cellBorderColor: cellBorder,
      cellBorderRadius: radius,
      cellPadding,
      cellGap: gap,
    });
    const image =
      `<img src="${escapeAttr(src)}" width="${width}" alt="${escapeAttr(deadline)}" ` +
      `style="display:inline-block;border:0;outline:none;width:100%;max-width:${width}px;height:auto;" />`;
    return `<div${directionAttribute(block.direction)} ${metadata} style="${wrapperStyle}">${image}</div>`;
  }
  if (block.emailDisplay !== 'timer') {
    const line =
      `<div style="font-family:${font};font-size:${Math.max(14, Math.round(block.fontSize * 0.6))}px;` +
      `${lineHeightCss(block.lineHeight, '')}font-weight:${fontWeight};color:${numberColor};">${escapeHtml(deadline)}</div>`;
    return `<div${directionAttribute(block.direction)} ${metadata} style="${wrapperStyle}">${line}</div>`;
  }
  const cells = state.segments
    .map((segment) => {
      const cellStyle =
        `padding:${cellPadding}px ${cellPadding + 4}px;text-align:center;` +
        `${cellBackground ? `background-color:${escapeAttr(cellBackground)};` : ''}` +
        `${cellBorder ? `border:1px solid ${escapeAttr(cellBorder)};` : ''}` +
        `${radius > 0 ? `border-radius:${radius}px;` : ''}`;
      const bgAttr = cellBackground ? ` bgcolor="${escapeAttr(cellBackground)}"` : '';
      const digits =
        `<div style="font-family:${font};font-size:${block.fontSize}px;` +
        `${lineHeightCss(block.lineHeight, '')}font-weight:${fontWeight};color:${numberColor};">` +
        `${escapeHtml(segment.value)}</div>`;
      const label = showLabels
        ? `<div style="padding-top:4px;font-family:${font};font-size:${labelFontSize}px;line-height:1.2;` +
          `font-weight:${labelFontWeight};color:${labelColor};">${escapeHtml(segment.label)}</div>`
        : '';
      return (
        `<td style="padding:0 ${gap / 2}px;vertical-align:top;">` +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>` +
        `<td align="center"${bgAttr} style="${cellStyle}">${digits}${label}</td></tr></table></td>`
      );
    })
    .join('');
  const table = cells
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;border-spacing:0;"><tr>${cells}</tr></table>`
    : '';
  return `<div${directionAttribute(block.direction)} ${metadata} role="timer"${ariaAttr} style="${wrapperStyle}">${table}</div>`;
}

/** The solid color behind a block, which a timer image blends its edges into. */
function backdropColor(design: Design, block: Block): string {
  const row = design.rows.find((candidate) =>
    candidate.columns.some((column) => column.blocks.some((item) => item.id === block.id)),
  );
  const column = row?.columns.find((candidate) => candidate.blocks.some((item) => item.id === block.id));
  const colors = ['backgroundColor' in block ? block.backgroundColor : '', column?.backgroundColor, row?.backgroundColor];
  return (
    colors.map((color) => sanitizeCssColor(color)).find((color) => color && color !== 'transparent') || '#ffffff'
  );
}

function renderCard(
  block: Extract<Block, { type: 'cards' }>,
  item: Extract<Block, { type: 'cards' }>['items'][number],
  font: string,
  imageWidth: number,
): string {
  const card = resolveCard(item);
  const titleColor = sanitizeCssColor(block.titleColor) || '#1e293b';
  const textColor = sanitizeCssColor(block.textColor) || '#475569';
  const link = (inner: string, style: string) =>
    card.href
      ? `<a href="${escapeAttr(card.href)}" ${linkAttrs(item)} style="text-decoration:none;${style}">${inner}</a>`
      : inner;
  let content = '';
  if (card.imageSrc) {
    const crop =
      block.imageAspectRatio !== undefined ? { aspectRatio: block.imageAspectRatio } : undefined;
    const img =
      `<img src="${escapeAttr(card.imageSrc)}" alt="${escapeAttr(card.imageAlt)}" width="${imageWidth}" ` +
      `style="display:block;border:0;outline:none;text-decoration:none;max-width:100%;width:100%;` +
      `${crop ? `height:100%;${imageCropImageCss(crop)}` : 'height:auto;'}" />`;
    const framed = crop
      ? `<span class="omb-image-crop" style="display:block;width:100%;${imageCropFrameCss(crop)}">${img}</span>`
      : img;
    content += `<div style="padding-bottom:10px;font-size:0;line-height:0;">${link(framed, 'display:block;')}</div>`;
  }
  const line = (value: string, style: string) =>
    `<div style="padding-bottom:6px;font-family:${font};${style}">${value}</div>`;
  if (card.badge) {
    const color = sanitizeCssColor(block.badgeColor) || titleColor;
    const background = sanitizeCssColor(block.badgeBackgroundColor);
    content +=
      `<div class="omb-card-badge" style="padding-bottom:6px;font-family:${font};font-size:12px;line-height:18px;">` +
      `<span style="display:inline-block;padding:1px 8px;border-radius:999px;font-weight:700;color:${escapeAttr(color)};` +
      `${background ? `background-color:${escapeAttr(background)};` : ''}">${escapeHtml(card.badge)}</span></div>`;
  }
  if (card.title) {
    content += line(
      link(escapeHtml(card.title), `color:${escapeAttr(titleColor)};`),
      `font-size:${block.titleFontSize}px;line-height:1.3;font-weight:${block.titleFontWeight ?? 700};color:${escapeAttr(titleColor)};`,
    );
  }
  if (card.description) {
    content += line(
      escapeHtml(card.description),
      `font-size:${block.textFontSize}px;line-height:1.5;color:${escapeAttr(textColor)};`,
    );
  }
  if (card.price || card.compareAtPrice) {
    const priceColor = sanitizeCssColor(block.priceColor) || titleColor;
    const previous = card.compareAtPrice
      ? `<span style="font-weight:400;color:${escapeAttr(textColor)};"><s>${escapeHtml(card.compareAtPrice)}</s></span> `
      : '';
    content += line(
      `${previous}${escapeHtml(card.price)}`,
      `font-size:${block.titleFontSize}px;line-height:1.3;font-weight:700;color:${escapeAttr(priceColor)};`,
    );
  }
  if (card.buttonText) {
    const color = sanitizeCssColor(block.buttonColor) || '#ffffff';
    const background = sanitizeCssColor(block.buttonBackgroundColor) || '#0f766e';
    const radius = block.buttonBorderRadius ?? 6;
    const style =
      `display:inline-block;padding:10px 18px;font-family:${font};font-size:${block.textFontSize}px;` +
      `line-height:1.2;font-weight:700;color:${escapeAttr(color)};border-radius:${radius}px;`;
    const label = card.href
      ? link(escapeHtml(card.buttonText), style)
      : `<span style="${style}">${escapeHtml(card.buttonText)}</span>`;
    content +=
      `<div class="omb-card-button" style="padding-top:4px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" ` +
      `style="display:inline-table;border-collapse:separate;"><tr><td align="center" bgcolor="${escapeAttr(background)}" ` +
      `style="border-radius:${radius}px;background-color:${escapeAttr(background)};">${label}</td></tr></table></div>`;
  }
  return content;
}

function renderCards(block: Extract<Block, { type: 'cards' }>, body: Design['body']): string {
  const columns = resolveCardColumns(block.columns);
  const gap = block.gap ?? DEFAULT_CARD_GAP;
  const padding = block.cardPadding ?? DEFAULT_CARD_PADDING;
  const direction = effectiveTextDirection(block.direction, body.direction);
  const align = textAlignValue(block.align, direction);
  const font = resolvedFontFamily(block.fontFamily, body.fontFamily);
  const background = sanitizeCssColor(block.cardBackgroundColor);
  const border = sanitizeCssColor(block.cardBorderColor);
  const radius = block.cardBorderRadius ?? 0;
  // Outlook ignores CSS widths, so images need a pixel hint from the content width.
  const imageWidth = Math.max(
    1,
    Math.floor((body.contentWidth - (columns - 1) * gap) / columns) - 2 * padding,
  );
  const surface =
    `padding:${padding}px;text-align:${align};vertical-align:top;` +
    `${background ? `background-color:${escapeAttr(background)};` : ''}` +
    `${border ? `border:1px solid ${escapeAttr(border)};` : ''}` +
    `${radius > 0 ? `border-radius:${radius}px;` : ''}`;
  const backgroundAttr = background ? ` bgcolor="${escapeAttr(background)}"` : '';
  const gapStyle = `width:${gap}px;height:${gap}px;font-size:0;line-height:0;`;
  const cardWidth = `${Math.floor(100 / columns)}%`;
  const rows = chunkCards(block.items, columns)
    .map((items) => {
      const cells: string[] = [];
      for (let index = 0; index < columns; index++) {
        const item = items[index];
        if (index > 0 && gap > 0) {
          cells.push(
            `<td class="${item ? 'omb-card-gap' : 'omb-card-gap omb-card-hidden'}" width="${gap}" style="${gapStyle}">&nbsp;</td>`,
          );
        }
        cells.push(
          item
            ? `<td class="omb-card" width="${cardWidth}" valign="top"${backgroundAttr} style="${surface}">` +
                `${renderCard(block, item, font, imageWidth)}</td>`
            : `<td class="omb-card-filler" width="${cardWidth}">&nbsp;</td>`,
        );
      }
      return `<tr class="omb-card-row">${cells.join('')}</tr>`;
    })
    .join(
      gap > 0
        ? `<tr class="omb-card-row-gap"><td colspan="${columns * 2 - 1}" height="${gap}" style="height:${gap}px;font-size:0;line-height:0;">&nbsp;</td></tr>`
        : '',
    );
  const stack = block.mobileStack !== false && columns > 1 ? ' class="omb-cards-stack"' : '';
  return (
    `<div${directionAttribute(block.direction)} style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}${directionCss(block.direction)}">` +
    `<table role="presentation"${stack} width="100%" cellpadding="0" cellspacing="0" border="0" ` +
    `style="width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;">${rows}</table></div>`
  );
}

function renderSpacer(block: Extract<Block, { type: 'spacer' }>): string {
  const width = block.width && block.width > 0 ? `width:${block.width}%;margin:0 auto;` : '';
  return `<div style="height:${block.height}px;line-height:${block.height}px;font-size:0;${width}${bg(block.backgroundColor, block)}">&nbsp;</div>`;
}

function renderHtml(block: Extract<Block, { type: 'html' }>, body: Design['body']): string {
  const content = applyLinkColorToHtml(sanitizeRichHtml(block.content), body.linkColor);
  return `<div style="padding:${pad(block.padding)};${bg(block.backgroundColor, block)}${borderCss(block)}">${content}</div>`;
}

function renderCustom(block: CustomBlock, options: RenderEmailOptions): string {
  const renderer = options.customRenderers?.[block.name];
  const inner = renderer ? sanitizeRichHtml(renderer(block)) : sanitizeRichHtml(block.html);
  return `<div style="padding:${pad(block.padding ?? ZERO_PADDING)};${bg(block.backgroundColor, block)}">${inner}</div>`;
}

export function renderBlockHtml(block: Block, design: Design, options: RenderEmailOptions = {}): string {
  let html: string;
  switch (block.type) {
    case 'text':
      html = renderText(block, design.body);
      break;
    case 'image':
      html = renderImage(block, design);
      break;
    case 'button':
      html = renderButton(block, design.body);
      break;
    case 'divider':
      html = renderDivider(block);
      break;
    case 'spacer':
      html = renderSpacer(block);
      break;
    case 'html':
      html = renderHtml(block, design.body);
      break;
    case 'social':
      html = renderSocial(block, design.body, options.assetBaseUrl);
      break;
    case 'video':
      html = renderVideo(block, options, imagePixelWidth(design, block));
      break;
    case 'menu':
      html = renderMenu(block, design.body);
      break;
    case 'table':
      html = renderTable(block, design.body);
      break;
    case 'countdown':
      html = renderCountdown(block, design, options);
      break;
    case 'cards':
      html = renderCards(block, design.body);
      break;
    case 'custom':
      html = renderCustom(block, options);
      break;
    default: {
      const never: never = block;
      return String(never);
    }
  }
  const classes = hiddenClasses(block);
  return classes ? `<div class="${classes}">${html}</div>` : html;
}

function renderRow(
  row: Row,
  design: Design,
  options: RenderEmailOptions,
  rowIndex: number,
  mobileCss: string[],
): string {
  const noStack = row.mobileStack === false && row.columns.length > 1;
  const customMobileOrder = row.mobileStack !== false && hasCustomMobileOrder(row);
  const mobileOrdered = customMobileOrder ? sortColumnsForMobile(row.columns) : null;
  const columns = row.columns
    .map((column, columnIndex) => {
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
      const valign = column.verticalAlign === 'middle' ? 'middle' : column.verticalAlign === 'bottom' ? 'bottom' : 'top';
      const mobileWidth = sanitizeMobileWidth(column.width);
      if (noStack) {
        mobileCss.push(
          `.omb-row-no-stack-${rowIndex} .omb-col:nth-child(${columnIndex + 1}){width:${mobileWidth}%!important;}`,
        );
      }
      if (mobileOrdered) {
        const order = mobileOrdered.findIndex((candidate) => candidate.id === column.id);
        mobileCss.push(
          `.omb-row-mobile-order-${rowIndex} .omb-col:nth-child(${columnIndex + 1}){order:${order === -1 ? columnIndex : order};}`,
        );
      }
      return (
        `<td class="${classes}" width="${column.width}%" valign="${valign}"${backgroundImageAttr(column)} ` +
        `style="width:${column.width}%;padding:${pad(column.padding)};${bg(column.backgroundColor, column)}${border}${radius}">` +
        `${blocks}</td>`
      );
    })
    .join('\n');
  const rowVertical = row.verticalAlign === 'middle' ? 'middle' : row.verticalAlign === 'bottom' ? 'bottom' : undefined;
  const rowValign = rowVertical ? ` valign="${rowVertical}"` : '';
  const tableClass = noStack
    ? ` class="omb-row-no-stack omb-row-no-stack-${rowIndex}"`
    : '';
  const rowClass = customMobileOrder
    ? ` class="omb-row-mobile-order omb-row-mobile-order-${rowIndex}"`
    : '';
  return (
    `<table role="presentation"${tableClass} width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">` +
    `<tr${rowValign}${rowClass}>${columns}</tr></table>`
  );
}

type DarkColorKind = 'text' | 'bg' | 'border';

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const CSS_COLOR_TOKEN = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;

function parseCssColor(token: string): RgbaColor | null {
  const value = token.trim();
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    if (![3, 4, 6, 8].includes(hex.length)) return null;
    const full =
      hex.length <= 4
        ? hex
            .split('')
            .map((char) => char + char)
            .join('')
        : hex;
    const r = Number.parseInt(full.slice(0, 2), 16);
    const g = Number.parseInt(full.slice(2, 4), 16);
    const b = Number.parseInt(full.slice(4, 6), 16);
    const a = full.length === 8 ? Number.parseInt(full.slice(6, 8), 16) / 255 : 1;
    if ([r, g, b].some((channel) => Number.isNaN(channel))) return null;
    return { r, g, b, a };
  }
  const match = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (!match) return null;
  const parts = (match[1] ?? '').split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channel = (part: string) =>
    part.endsWith('%') ? Math.round(Number.parseFloat(part) * 2.55) : Number.parseFloat(part);
  const r = channel(parts[0]!);
  const g = channel(parts[1]!);
  const b = channel(parts[2]!);
  const alphaPart = parts[3];
  const a = alphaPart === undefined
    ? 1
    : alphaPart.endsWith('%')
      ? Number.parseFloat(alphaPart) / 100
      : Number.parseFloat(alphaPart);
  if ([r, g, b, a].some((number) => Number.isNaN(number))) return null;
  return { r, g, b, a: Math.max(0, Math.min(1, a)) };
}

function rgbToHsl({ r, g, b }: RgbaColor): [number, number, number] {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === red) h = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) h = (blue - red) / delta + 2;
  else h = (red - green) / delta + 4;
  return [h / 6, s, l];
}

function hslToRgbString(h: number, s: number, l: number, alpha: number): string {
  const hue = ((h % 1) + 1) % 1;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  const channel = (offset: number) => {
    const k = (offset + hue * 12) % 12;
    const a = sat * Math.min(light, 1 - light);
    const value = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255);
  };
  const r = channel(0);
  const g = channel(8);
  const b = channel(4);
  if (alpha >= 1) {
    return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  }
  return `rgba(${r},${g},${b},${Number(alpha.toFixed(3))})`;
}

function darkColor(token: string, kind: DarkColorKind): string {
  const color = parseCssColor(token);
  if (!color || color.a === 0) return token;
  const [h, s, l] = rgbToHsl(color);
  if (kind === 'text') {
    if (l > 0.62) return token;
    if (s > 0.16) {
      return hslToRgbString(h, Math.max(0.4, Math.min(0.85, s)), l < 0.35 ? 0.72 : 0.78, color.a);
    }
    return color.a >= 1 ? (l < 0.25 ? '#f8fafc' : '#cbd5e1') : hslToRgbString(0, 0, l < 0.25 ? 0.97 : 0.8, color.a);
  }
  if (kind === 'bg') {
    if (l < 0.68) return token;
    if (s > 0.16) {
      return hslToRgbString(h, Math.max(0.18, Math.min(0.35, s)), 0.16, color.a);
    }
    return color.a >= 1 ? (l > 0.94 ? '#111827' : '#1e293b') : hslToRgbString(0, 0, l > 0.94 ? 0.09 : 0.14, color.a);
  }
  if (l > 0.62) return color.a >= 1 ? '#334155' : hslToRgbString(0, 0, 0.22, color.a);
  return token;
}

function transformStyleForDark(style: string): string {
  const urls: string[] = [];
  const protectedStyle = style.replace(/url\([^)]*\)/gi, (match) => {
    const token = `__OMB_URL_${urls.length}__`;
    urls.push(match);
    return token;
  });
  const transformedStyle = protectedStyle.replace(
    /(^|;)(\s*)([a-zA-Z-]+)\s*:\s*([^;]*)/g,
    (match, lead: string, space: string, rawProp: string, value: string) => {
      const prop = rawProp.toLowerCase();
      let kind: DarkColorKind | null = null;
      if (prop === 'color') kind = 'text';
      else if (
        prop === 'background-color' ||
        prop === 'background' ||
        prop === 'background-image'
      ) {
        kind = 'bg';
      } else if (prop === 'border' || prop === 'outline' || prop.startsWith('border-')) {
        kind = 'border';
      }
      if (!kind) return match;
      const transformed = value.replace(CSS_COLOR_TOKEN, (token) =>
        darkColor(token, kind as DarkColorKind),
      );
      return `${lead}${space}${rawProp}:${transformed}`;
    },
  );
  return transformedStyle.replace(/__OMB_URL_(\d+)__/g, (_match, index: string) => urls[Number(index)] ?? '');
}

function applyDarkColorScheme(html: string): string {
  return html.replace(/style="([^"]*)"/g, (_match, style: string) => `style="${transformStyleForDark(style)}"`);
}

/** Render a design as a complete, table-based HTML email with inline styles. */
export function renderEmailHtml(design: Design, options: RenderEmailOptions = {}): string {
  const conditioned = applyDisplayConditions(design, options.mergeData);
  const { body } = conditioned;
  const hasNoStack = conditioned.rows.some(
    (row) => row.mobileStack === false && row.columns.length > 1,
  );
  const hasMobileOrder = conditioned.rows.some(
    (row) => row.mobileStack !== false && hasCustomMobileOrder(row),
  );
  const mobileCss: string[] = [];
  const rows = conditioned.rows
    .map((row, rowIndex) => {
      const classes = hiddenClasses(row);
      // Background and border share the padded cell, so padding stays inside the row.
      return (
        `<tr${classes ? ` class="${classes}"` : ''}><td${backgroundImageAttr(row)} ` +
        `style="padding:${pad(row.padding)};${bg(row.backgroundColor, row)}${borderCss(row)}">` +
        `${renderRow(row, conditioned, options, rowIndex, mobileCss)}</td></tr>`
      );
    })
    .join('\n');
  const mobileBaseRules =
    (hasNoStack
      ? '@media (max-width: 600px){.omb-row-no-stack .omb-col:not(.omb-col-hide-mobile){display:table-cell!important;width:auto!important;}}\n'
      : '') +
    (hasMobileOrder
      ? '@media (max-width: 600px){.omb-row-mobile-order{display:flex!important;flex-direction:column!important;}}\n'
      : '');
  const hasStackingCards = conditioned.rows.some((row) =>
    row.columns.some((column) =>
      column.blocks.some(
        (block) =>
          block.type === 'cards' &&
          block.mobileStack !== false &&
          resolveCardColumns(block.columns) > 1,
      ),
    ),
  );
  const cardRules = hasStackingCards
    ? '@media (max-width: 600px){.omb-cards-stack,.omb-cards-stack>tbody,.omb-cards-stack .omb-card-row,.omb-cards-stack .omb-card-row-gap{display:block!important;width:100%!important;}' +
      '.omb-cards-stack .omb-card,.omb-cards-stack .omb-card-row-gap>td{display:block!important;width:auto!important;}' +
      '.omb-cards-stack .omb-card-gap{display:block!important;width:100%!important;}' +
      '.omb-cards-stack .omb-card-filler,.omb-cards-stack .omb-card-hidden{display:none!important;}}\n'
    : '';
  const videoRules = rows.includes('class="omb-video-play-brand"')
    ? '@supports (position:absolute){.omb-video-play-brand{display:block!important;}}\n'
    : '';
  const mobileRules = mobileCss.length
    ? `@media (max-width: 600px){${mobileCss.join('')}}\n`
    : '';
  const trimmedLang = options.lang?.trim() || body.lang?.trim() || 'en';
  const lang = escapeAttr(trimmedLang);
  const title = escapeHtml(
    options.title?.trim() || body.pageTitle?.trim() || design.name?.trim() || 'Email',
  );
  const preheaderText = (options.preheader ?? body.preheader ?? '').trim();
  const preheader = preheaderText
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheaderText)}</div>\n`
    : '';
  const bodyBackground = bg(body.backgroundColor, body);
  const bodyBackgroundAttr = backgroundImageAttr(body);
  const bodyDirection = body.direction;
  const bodyHasLayers = bg(undefined, body).length > 0;
  const contentBackground = bodyHasLayers ? 'background-color:transparent;' : bodyBackground;
  const html = `<!DOCTYPE html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml"${directionAttribute(bodyDirection)}>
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
@media (min-width: 601px){.omb-col-hide-desktop,.omb-hide-desktop{display:none!important;}}
@media (max-width: 600px){.omb-col-hide-mobile,.omb-hide-mobile{display:none!important;}}
${mobileBaseRules}${cardRules}${videoRules}${mobileRules}</style>
</head>
<body style="margin:0;padding:0;${bodyBackground}${directionCss(bodyDirection)}word-break:break-word;"${bodyBackgroundAttr}${directionAttribute(bodyDirection)}>
${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${bodyBackgroundAttr} style="width:100%;${bodyBackground}">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="${body.contentWidth}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${body.contentWidth}px;${contentBackground}border-collapse:separate;border-spacing:0;">
${rows}
</table>
</td>
</tr>
</table>
</body>
</html>
`;
  const rendered = applyMergeTags(html, options.mergeData);
  let output = options.colorScheme === 'dark' ? applyDarkColorScheme(rendered) : rendered;
  if (options.inlineStyles === false) output = stripInlineStyles(output);
  if (options.minify) output = minifyHtml(output);
  if (options.includePlainText) {
    output = wrapMultipartAlternative(output, renderEmailText(design, options));
  }
  return output;
}
