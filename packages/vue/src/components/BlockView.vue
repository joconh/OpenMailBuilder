<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type CSSProperties } from 'vue';
import {
  DEFAULT_EMAIL_FONT_FAMILY,
  ZERO_PADDING,
  countdownBlockState,
  resolveCard,
  resolveCardColumns,
  effectiveTextDirection,
  parseVideoUrl,
  resolveButtonIcon,
  resolveImageCrop,
  safeImageUrl,
  sanitizeCssColor,
  safeLinkUrl,
  sanitizeFontFamily,
  sanitizeRichHtml,
  socialIconUrl,
  videoPlayButtonUrl,
  textAlignValue,
  type Block,
  type CustomBlock,
  type Design,
  type Editor,
  type EditorState,
  type LinkBehavior,
} from '@openmailbuilder/core';
import { computeResizedWidth } from '../resize.js';
import { withBackground } from '../background.js';
import { formatMessage, localizedSocialNetworkLabel, useEditorMessages } from '../messages.js';
import InlineTextToolbar from './InlineTextToolbar.vue';
import {
  activeTextBlockId,
  refreshTextFormatState,
  registerTextSession,
  setTextSessionEditing,
  syncTextSelectionFromDom,
  unregisterTextSession,
} from '../textEditing.js';

const props = defineProps<{ block: Block; design: Design; editor: Editor; state: EditorState }>();
const messages = useEditorMessages();

const textBlock = computed(() => (props.block.type === 'text' ? props.block : null));
const imageBlock = computed(() => (props.block.type === 'image' ? props.block : null));
const buttonBlock = computed(() => (props.block.type === 'button' ? props.block : null));
const dividerBlock = computed(() => (props.block.type === 'divider' ? props.block : null));
const spacerBlock = computed(() => (props.block.type === 'spacer' ? props.block : null));
const htmlBlock = computed(() => (props.block.type === 'html' ? props.block : null));
const socialBlock = computed(() => (props.block.type === 'social' ? props.block : null));
const videoBlock = computed(() => (props.block.type === 'video' ? props.block : null));
const menuBlock = computed(() => (props.block.type === 'menu' ? props.block : null));
const tableBlock = computed(() => (props.block.type === 'table' ? props.block : null));
const countdownBlock = computed(() => (props.block.type === 'countdown' ? props.block : null));
const cardsBlock = computed(() => (props.block.type === 'cards' ? props.block : null));
const customBlock = computed(() => (props.block.type === 'custom' ? props.block : null));

function paddingCss(padding = ZERO_PADDING): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function blockBg(color?: string): string | undefined {
  return color && color !== 'transparent' ? color : undefined;
}

function blockFontFamily(override: string | undefined, bodyFont: string): string {
  const fallback = sanitizeFontFamily(bodyFont, DEFAULT_EMAIL_FONT_FAMILY);
  return sanitizeFontFamily(override ?? bodyFont, fallback);
}

function blockTextAlign(align: 'left' | 'center' | 'right', direction?: 'ltr' | 'rtl' | 'auto', bodyDirection?: 'ltr' | 'rtl' | 'auto') {
  return textAlignValue(align, effectiveTextDirection(direction, bodyDirection));
}

function cssDirection(direction?: 'ltr' | 'rtl' | 'auto'): 'ltr' | 'rtl' | undefined {
  return direction === 'ltr' || direction === 'rtl' ? direction : undefined;
}

function blockBorder(block: {
  borderWidth?: number;
  borderStyle?: string;
  borderColor?: string;
  borderRadius?: number;
}) {
  return {
    ...(block.borderWidth && block.borderWidth > 0
      ? {
          borderWidth: `${block.borderWidth}px`,
          borderStyle: block.borderStyle ?? 'solid',
          borderColor: block.borderColor || '#cbd5e1',
        }
      : {}),
    ...(block.borderRadius && block.borderRadius > 0
      ? { borderRadius: `${block.borderRadius}px` }
      : {}),
  };
}

function linkBehaviorAttrs(link: LinkBehavior) {
  const target = link.target ?? '_blank';
  const rel = target === '_blank' ? ['noopener', 'noreferrer'] : [];
  if (link.noFollow) rel.push('nofollow');
  return { target, ...(rel.length ? { rel: rel.join(' ') } : {}) };
}

const textStyle = computed(() => {
  const block = textBlock.value;
  if (!block) return {};
  return {
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontSize: `${block.fontSize}px`,
    lineHeight: `${block.lineHeight}px`,
    color: block.color,
    textAlign: blockTextAlign(block.align, block.direction, props.design.body.direction),
    fontWeight: block.fontWeight !== undefined ? String(block.fontWeight) : undefined,
    fontStyle: block.fontStyle,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    direction: cssDirection(block.direction),
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    ...withBackground(blockBg(block.backgroundColor), block),
    ...blockBorder(block),
    padding: paddingCss(block.padding),
  };
});

const safeText = computed(() => {
  void props.state;
  return textBlock.value ? sanitizeRichHtml(textBlock.value.content) : '';
});

const isSelected = computed(
  () => props.state.selected?.kind === 'block' && props.state.selected.id === props.block.id,
);

const imageWrapStyle = computed(() => {
  const block = imageBlock.value;
  return block
    ? {
        textAlign: block.align,
        ...withBackground(blockBg(block.backgroundColor), block),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const imageCrop = computed(() => resolveImageCrop(imageBlock.value?.crop));

const imageFrameStyle = computed(() => {
  const block = imageBlock.value;
  if (!block) return {};
  const crop = imageCrop.value;
  if (!crop) return { width: `${block.width}%` };
  const explicitHeight = Boolean(block.height && block.height > 0);
  return {
    width: `${block.width}%`,
    overflow: 'hidden',
    borderRadius: `${block.borderRadius}px`,
    ...(crop.aspectRatio !== undefined && !explicitHeight
      ? { aspectRatio: String(crop.aspectRatio) }
      : {}),
  };
});

const imageStyle = computed(() => {
  const block = imageBlock.value;
  if (!block) return {};
  const crop = imageCrop.value;
  const border = {
    ...(block.borderWidth && block.borderWidth > 0
      ? {
          borderWidth: `${block.borderWidth}px`,
          borderStyle: block.borderStyle ?? 'solid',
          borderColor: block.borderColor || '#cbd5e1',
        }
      : {}),
  };
  if (crop) {
    const explicitHeight = Boolean(block.height && block.height > 0);
    const focal = `${crop.focalX}% ${crop.focalY}%`;
    return {
      width: '100%',
      borderRadius: `${block.borderRadius}px`,
      height: explicitHeight
        ? `${block.height}px`
        : crop.aspectRatio !== undefined
          ? '100%'
          : 'auto',
      objectFit: crop.fit,
      objectPosition: focal,
      ...(crop.zoom > 1
        ? { transform: `scale(${crop.zoom})`, transformOrigin: focal }
        : {}),
      ...border,
    };
  }
  return {
    width: '100%',
    borderRadius: `${block.borderRadius}px`,
    ...(block.height && block.height > 0
      ? { height: `${block.height}px`, objectFit: 'cover' as const }
      : {}),
    ...border,
  };
});

const imageLinkAttrs = computed(() => {
  const block = imageBlock.value;
  return block ? linkBehaviorAttrs(block) : {};
});

const imageCaptionStyle = computed(() => ({
  fontFamily: blockFontFamily(undefined, props.design.body.fontFamily),
  color: props.design.body.textColor,
}));

const imageHref = computed(() => {
  const block = imageBlock.value;
  return block ? safeLinkUrl(block.href) : '';
});

let stopImageResize: (() => void) | null = null;

function startImageResize(event: PointerEvent, direction: 1 | -1) {
  const block = imageBlock.value;
  if (!block) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  stopImageResize?.();

  const startWidth = block.width;
  const startX = event.clientX;
  const id = block.id;
  const target = event.currentTarget as HTMLElement | null;
  const wrapper = target?.closest<HTMLElement>('.omb-el-image');
  const containerWidth = wrapper?.getBoundingClientRect?.().width || 400;
  let lastWidth = startWidth;
  let active = true;

  const onMove = (moveEvent: PointerEvent) => {
    if (!active) return;
    if (moveEvent.cancelable) moveEvent.preventDefault();
    const next = computeResizedWidth(
      startWidth,
      startX,
      moveEvent.clientX,
      containerWidth,
      direction,
    );
    if (next === lastWidth) return;
    lastWidth = next;
    props.editor.updateBlock(id, { width: next }, { coalesceKey: `${id}:width` });
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', cleanup);
    window.removeEventListener('pointercancel', cleanup);
    if (stopImageResize === cleanup) stopImageResize = null;
  };

  stopImageResize = cleanup;
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', cleanup);
  window.addEventListener('pointercancel', cleanup);
}

onBeforeUnmount(() => {
  stopImageResize?.();
});

const buttonWrapStyle = computed(() => {
  const block = buttonBlock.value;
  return block
    ? {
        textAlign: blockTextAlign(
          block.fullWidth ? 'left' : block.align,
          block.direction,
          props.design.body.direction,
        ),
        padding: paddingCss(block.padding),
      }
    : {};
});

const buttonLinkAttrs = computed(() => {
  const block = buttonBlock.value;
  return block ? linkBehaviorAttrs(block) : {};
});

const buttonHref = computed(() => {
  const block = buttonBlock.value;
  return block ? safeLinkUrl(block.href) : '';
});

const buttonIcon = computed(() => {
  const block = buttonBlock.value;
  return block ? resolveButtonIcon(block.icon, block.color) : undefined;
});

const buttonIconStyle = computed(() => {
  const icon = buttonIcon.value;
  if (!icon) return {};
  return {
    width: `${icon.size}px`,
    height: `${icon.size}px`,
    verticalAlign: 'middle',
    ...(icon.position === 'left'
      ? { marginRight: `${icon.gap}px` }
      : { marginLeft: `${icon.gap}px` }),
  };
});

const buttonStyle = computed(() => {
  const block = buttonBlock.value;
  if (!block) return {};
  const border =
    block.borderWidth && block.borderWidth > 0 && block.borderColor
      ? `${block.borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor}`
      : undefined;
  return {
    display: block.fullWidth ? 'block' : 'inline-block',
    width: block.fullWidth ? '100%' : undefined,
    boxSizing: block.fullWidth ? ('border-box' as const) : undefined,
    textAlign: block.fullWidth ? ('center' as const) : undefined,
    padding: '12px 24px',
    height: block.height && block.height > 0 ? `${block.height}px` : undefined,
    ...withBackground(block.backgroundColor, block),
    color: block.color,
    fontSize: `${block.fontSize}px`,
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    borderRadius: `${block.borderRadius}px`,
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontWeight: String(block.fontWeight ?? 700),
    fontStyle: block.fontStyle,
    textDecoration: 'none',
    lineHeight: block.lineHeight !== undefined ? `${block.lineHeight}px` : '1',
    direction: cssDirection(block.direction),
    ...(border ? { border } : {}),
  };
});

const dividerWrapStyle = computed(() => {
  const block = dividerBlock.value;
  return block
    ? { ...withBackground(blockBg(block.backgroundColor), block), padding: paddingCss(block.padding) }
    : {};
});

const dividerStyle = computed(() => {
  const block = dividerBlock.value;
  if (!block) return {};
  return {
    width: `${block.width}%`,
    margin: block.align === 'left' ? '0' : block.align === 'right' ? '0 0 0 auto' : '0 auto',
    borderTop: `${block.thickness}px ${block.lineStyle ?? 'solid'} ${block.color}`,
  };
});

const spacerStyle = computed(() => {
  const block = spacerBlock.value;
  return block
    ? {
        height: `${block.height}px`,
        width: block.width && block.width > 0 ? `${block.width}%` : undefined,
        margin: block.width && block.width > 0 ? '0 auto' : undefined,
        ...withBackground(blockBg(block.backgroundColor), block),
      }
    : {};
});

const htmlStyle = computed(() => {
  const block = htmlBlock.value;
  return block
    ? {
        ...withBackground(blockBg(block.backgroundColor), block),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const safeHtml = computed(() => {
  void props.state;
  return htmlBlock.value ? sanitizeRichHtml(htmlBlock.value.content) : '';
});

const socialWrapStyle = computed(() => {
  const block = socialBlock.value;
  return block
    ? {
        textAlign: blockTextAlign(block.align, block.direction, props.design.body.direction),
        ...withBackground(blockBg(block.backgroundColor), block),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const socialLinks = computed(() => {
  const block = socialBlock.value;
  if (!block) return [];
  return block.links
    .map((link, index) => {
      const customIcon = link.iconSrc?.trim() ? safeImageUrl(link.iconSrc) : '';
      const iconSrc = customIcon && customIcon !== '#' ? customIcon : socialIconUrl(link.network, props.editor.getConfig().assetBaseUrl);
      return {
        key: `${link.network}-${index}`,
        href: safeLinkUrl(link.url),
        label: link.label?.trim() || localizedSocialNetworkLabel(messages.value, link.network),
        iconSrc,
        attrs: linkBehaviorAttrs(link),
      };
    })
    .filter((link) => link.href);
});

const socialLinkStyle = computed(() => {
  const block = socialBlock.value;
  if (!block) return {};
  const spacing = block.iconSpacing ?? 4;
  return {
    display: 'inline-block',
    padding: block.iconOnly ? '8px' : '8px 14px',
    margin: `0 ${spacing}px ${spacing}px 0`,
    borderRadius: `${block.iconRadius ?? 999}px`,
    backgroundColor: block.backgroundColor,
    color: block.color,
    fontSize: `${block.fontSize}px`,
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontWeight: String(block.fontWeight ?? 700),
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    direction: cssDirection(block.direction),
    textDecoration: 'none',
    lineHeight: block.lineHeight !== undefined ? `${block.lineHeight}px` : '1',
  };
});

const videoWrapStyle = computed(() => {
  const block = videoBlock.value;
  return block
    ? {
        textAlign: block.align,
        ...withBackground(blockBg(block.backgroundColor), block),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const videoFrameStyle = computed(() => {
  const block = videoBlock.value;
  return block ? { width: `${block.width}%` } : {};
});

const videoImageStyle = computed(() => {
  const block = videoBlock.value;
  if (!block) return {};
  return {
    width: '100%',
    borderRadius: `${block.borderRadius}px`,
    ...(block.height && block.height > 0
      ? { height: `${block.height}px`, objectFit: 'cover' as const }
      : {}),
    ...(block.aspectRatio && block.aspectRatio !== 'auto'
      ? { aspectRatio: block.aspectRatio, objectFit: 'cover' as const }
      : {}),
  };
});

const videoLinkAttrs = computed(() => {
  const block = videoBlock.value;
  return block ? linkBehaviorAttrs(block) : {};
});

const videoProvider = computed(() => {
  const block = videoBlock.value;
  if (!block) return 'unknown';
  if (block.provider === 'youtube') return 'youtube';
  if (block.provider === 'vimeo') return 'vimeo';
  if (block.provider === 'custom') return 'unknown';
  const parsed = parseVideoUrl(block.href);
  return parsed.provider === 'youtube' || parsed.provider === 'vimeo' ? parsed.provider : 'unknown';
});

const videoBadge = computed(() => {
  const block = videoBlock.value;
  if (!block?.showProviderBadge || videoProvider.value === 'unknown') return '';
  return socialIconUrl(videoProvider.value, props.editor.getConfig().assetBaseUrl);
});
const videoPlayButton = computed(() =>
  videoProvider.value === 'unknown'
    ? ''
    : videoPlayButtonUrl(videoProvider.value, props.editor.getConfig().assetBaseUrl),
);

const videoPlayStyle = computed<CSSProperties>(() => {
  const block = videoBlock.value;
  const size = block?.playIconSize && block.playIconSize > 0 ? block.playIconSize : 48;
  const width = videoPlayButton.value ? Math.round((size * 68) / 48) : size;
  return {
    width: `${width}px`,
    height: `${size}px`,
    margin: `-${size / 2}px 0 0 -${width / 2}px`,
    color: block?.playIconColor ?? '#ffffff',
    fontSize: `${Math.max(12, Math.round(size * 0.375))}px`,
    lineHeight: `${size}px`,
  };
});

const videoHref = computed(() => {
  const block = videoBlock.value;
  return block ? safeLinkUrl(block.href) : '';
});

const menuWrapStyle = computed<CSSProperties>(() => {
  const block = menuBlock.value;
  return block
    ? {
        textAlign: blockTextAlign(block.align, block.direction, props.design.body.direction),
        ...withBackground(blockBg(block.backgroundColor), block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const menuItems = computed(() => {
  void props.state;
  const block = menuBlock.value;
  if (!block) return [];
  return block.items.map((item, index) => ({
    key: `${index}-${item.label}`,
    label: item.label,
    href: safeLinkUrl(item.href),
    attrs: linkBehaviorAttrs(item),
  }));
});

const menuListStyle = computed<CSSProperties>(() => {
  const block = menuBlock.value;
  if (!block) return {};
  return {
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontSize: `${block.fontSize}px`,
    fontWeight: String(block.fontWeight ?? 600),
    fontStyle: block.fontStyle,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    lineHeight: block.lineHeight !== undefined ? `${block.lineHeight}px` : '1.4',
    direction: cssDirection(block.direction),
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
  };
});

const menuLinkStyle = computed<CSSProperties>(() => {
  const block = menuBlock.value;
  if (!block) return {};
  const spacing = block.itemSpacing ?? 0;
  return {
    color: block.color,
    textDecoration: 'none',
    padding: `${4 + spacing / 2}px ${8 + spacing}px`,
    display: 'inline-block',
  };
});

const countdownNow = ref(Date.now());
let countdownTimer: ReturnType<typeof setInterval> | null = null;

const countdownState = computed(() => {
  const block = countdownBlock.value;
  if (!block) return null;
  return countdownBlockState(block, countdownNow.value);
});

const countdownWrapStyle = computed<CSSProperties>(() => {
  const block = countdownBlock.value;
  if (!block) return {};
  return {
    textAlign: blockTextAlign(block.align, block.direction, props.design.body.direction),
    ...withBackground(blockBg(block.backgroundColor), block),
    ...blockBorder(block),
    padding: paddingCss(block.padding),
    ...(block.direction === 'ltr' || block.direction === 'rtl'
      ? { direction: block.direction }
      : {}),
  };
});

const countdownCellsStyle = computed<CSSProperties>(() => {
  const block = countdownBlock.value;
  if (!block) return {};
  const direction = effectiveTextDirection(block.direction, props.design.body.direction);
  const align = blockTextAlign(block.align, block.direction, props.design.body.direction);
  const justifyContent =
    align === 'center'
      ? 'center'
      : align === 'left'
        ? direction === 'rtl'
          ? 'flex-end'
          : 'flex-start'
        : align === 'right'
          ? direction === 'rtl'
            ? 'flex-start'
            : 'flex-end'
          : align === 'start'
            ? 'flex-start'
            : 'flex-end';
  return {
    justifyContent,
    direction: cssDirection(block.direction),
  };
});

const countdownCellStyle = computed<CSSProperties>(() => {
  const block = countdownBlock.value;
  if (!block) return {};
  const padding = block.cellPadding ?? 10;
  const gap = block.cellGap ?? 8;
  const cellBackground = sanitizeCssColor(block.cellBackgroundColor);
  const cellBorder = sanitizeCssColor(block.cellBorderColor);
  return {
    margin: `0 ${gap / 2}px`,
    padding: `${padding}px ${padding + 4}px`,
    textAlign: 'center',
    backgroundColor: cellBackground || undefined,
    border: cellBorder ? `1px solid ${cellBorder}` : undefined,
    borderRadius: block.cellBorderRadius ? `${block.cellBorderRadius}px` : undefined,
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
  };
});

const countdownValueStyle = computed<CSSProperties>(() => {
  const block = countdownBlock.value;
  if (!block) return {};
  const numberColor =
    sanitizeCssColor(block.color) ||
    sanitizeCssColor(props.design.body.textColor) ||
    '#1e293b';
  return {
    display: 'block',
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontSize: `${block.fontSize}px`,
    lineHeight: block.lineHeight !== undefined ? `${block.lineHeight}px` : undefined,
    fontWeight: String(block.fontWeight ?? 700),
    color: numberColor,
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
  };
});

const countdownLabelStyle = computed<CSSProperties>(() => {
  const block = countdownBlock.value;
  if (!block) return {};
  const labelColor =
    sanitizeCssColor(block.labelColor) ||
    sanitizeCssColor(block.color) ||
    sanitizeCssColor(props.design.body.textColor) ||
    '#1e293b';
  return {
    display: 'block',
    paddingTop: '4px',
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontSize: `${block.labelFontSize ?? 12}px`,
    lineHeight: '1.2',
    fontWeight: String(block.labelFontWeight ?? 600),
    color: labelColor,
  };
});

const countdownCompletedStyle = computed<CSSProperties>(() => ({
  ...countdownValueStyle.value,
  display: 'block',
}));

const countdownAriaLabel = computed(() => {
  const state = countdownState.value;
  if (!state) return '';
  const text = state.expired ? state.completedText : state.text;
  return `${messages.value.countdownAria}: ${text}`;
});

const cardViews = computed(() => cardsBlock.value?.items.map(resolveCard) ?? []);

const cardsGridStyle = computed<CSSProperties>(() => {
  const block = cardsBlock.value;
  if (!block) return {};
  const stacked = props.state.previewMode === 'mobile' && block.mobileStack !== false;
  const columns = stacked ? 1 : resolveCardColumns(block.columns);
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    gap: `${block.gap ?? 16}px`,
    textAlign: blockTextAlign(block.align, block.direction, props.design.body.direction),
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    direction: cssDirection(block.direction),
    ...withBackground(blockBg(block.backgroundColor), block),
    ...blockBorder(block),
    padding: paddingCss(block.padding),
  };
});

const cardStyles = computed(() => {
  const block = cardsBlock.value;
  if (!block) return null;
  const color = (value: string | undefined, fallback?: string) =>
    sanitizeCssColor(value) || fallback;
  const title = color(block.titleColor, '#1e293b');
  const text = color(block.textColor, '#475569');
  const border = color(block.cardBorderColor);
  const ratio = block.imageAspectRatio;
  return {
    card: {
      padding: `${block.cardPadding ?? 12}px`,
      backgroundColor: color(block.cardBackgroundColor),
      border: border ? `1px solid ${border}` : undefined,
      borderRadius: block.cardBorderRadius ? `${block.cardBorderRadius}px` : undefined,
    } satisfies CSSProperties,
    image: (ratio
      ? { aspectRatio: String(ratio), objectFit: 'cover', height: 'auto' }
      : {}) satisfies CSSProperties,
    badge: {
      color: color(block.badgeColor, title),
      backgroundColor: color(block.badgeBackgroundColor),
    } satisfies CSSProperties,
    title: {
      color: title,
      fontSize: `${block.titleFontSize}px`,
      fontWeight: String(block.titleFontWeight ?? 700),
    } satisfies CSSProperties,
    text: { color: text, fontSize: `${block.textFontSize}px` } satisfies CSSProperties,
    previous: { color: text } satisfies CSSProperties,
    price: {
      color: color(block.priceColor, title),
      fontSize: `${block.titleFontSize}px`,
    } satisfies CSSProperties,
    button: {
      color: color(block.buttonColor, '#ffffff'),
      backgroundColor: color(block.buttonBackgroundColor, '#0f766e'),
      borderRadius: `${block.buttonBorderRadius ?? 6}px`,
      fontSize: `${block.textFontSize}px`,
    } satisfies CSSProperties,
  };
});

function cardTarget(index: number, field: CardTextField): InlineLabelTarget {
  return { kind: 'card-field', index, field };
}

const tableWrapStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  return block
    ? {
        ...withBackground(blockBg(block.backgroundColor), block),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const tableStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  return {
    width: '100%',
    borderCollapse: 'collapse',
    fontFamily: blockFontFamily(block.fontFamily, props.design.body.fontFamily),
    fontSize: `${block.fontSize}px`,
    lineHeight: block.lineHeight !== undefined ? `${block.lineHeight}px` : undefined,
    fontWeight: block.fontWeight !== undefined ? String(block.fontWeight) : undefined,
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    direction: cssDirection(block.direction),
  };
});

const tableHeaderCellStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  const borderWidth = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 1;
  return {
    padding: block.cellPadding !== undefined ? `${block.cellPadding}px` : '10px 12px',
    textAlign: block.cellAlign
      ? blockTextAlign(block.cellAlign, block.direction, props.design.body.direction)
      : textAlignValue('left', effectiveTextDirection(block.direction, props.design.body.direction)),
    backgroundColor: block.headerBackgroundColor,
    color: block.headerColor,
    border: `${borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor}`,
    fontWeight: String(block.headerFontWeight ?? 700),
  };
});

const tableCellStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  const borderWidth = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 1;
  return {
    padding: block.cellPadding !== undefined ? `${block.cellPadding}px` : '10px 12px',
    textAlign: block.cellAlign
      ? blockTextAlign(block.cellAlign, block.direction, props.design.body.direction)
      : undefined,
    color: block.cellColor,
    border: `${borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor}`,
    fontWeight: block.fontWeight !== undefined ? String(block.fontWeight) : undefined,
  };
});

function customRenderer(block: CustomBlock): ((b: CustomBlock) => string) | undefined {
  for (const tool of props.editor.listTools()) {
    if (tool.name === block.name) return tool.render;
  }
  return undefined;
}

const customStyle = computed<CSSProperties>(() => {
  const block = customBlock.value;
  if (!block) return {};
  return {
    ...withBackground(blockBg(block.backgroundColor), block),
    padding: paddingCss(block.padding ?? ZERO_PADDING),
  };
});

const safeCustom = computed(() => {
  const block = customBlock.value;
  if (!block) return '';
  const renderer = customRenderer(block);
  try {
    return sanitizeRichHtml(renderer ? renderer(block) : block.html);
  } catch {
    return sanitizeRichHtml(block.html);
  }
});

type CardTextField = 'title' | 'description' | 'price' | 'buttonText';

type InlineLabelTarget =
  | { kind: 'card-field'; index: number; field: CardTextField }
  | { kind: 'button-text' }
  | { kind: 'image-caption' }
  | { kind: 'menu-label'; index: number }
  | { kind: 'table-header'; column: number }
  | { kind: 'table-cell'; row: number; column: number };

interface InlineLabelEdit {
  key: string;
  target: InlineLabelTarget;
  blockId: string;
  el: HTMLElement;
  original: string;
}

const inlineLabelEdit = shallowRef<InlineLabelEdit | null>(null);

function labelKey(target: InlineLabelTarget): string {
  if (target.kind === 'card-field') return `${target.kind}:${target.index}:${target.field}`;
  if (target.kind === 'menu-label') return `${target.kind}:${target.index}`;
  if (target.kind === 'table-header') return `${target.kind}:${target.column}`;
  if (target.kind === 'table-cell') return `${target.kind}:${target.row}:${target.column}`;
  return target.kind;
}

function currentLabel(target: InlineLabelTarget): string {
  if (target.kind === 'card-field') {
    return cardsBlock.value?.items[target.index]?.[target.field] ?? '';
  }
  if (target.kind === 'button-text') return buttonBlock.value?.text ?? '';
  if (target.kind === 'image-caption') return imageBlock.value?.caption ?? '';
  if (target.kind === 'menu-label') return menuBlock.value?.items[target.index]?.label ?? '';
  if (target.kind === 'table-header') {
    return tableBlock.value?.headers[target.column] ?? '';
  }
  return tableBlock.value?.rows[target.row]?.[target.column] ?? '';
}

function isEditingLabel(target: InlineLabelTarget): boolean {
  return inlineLabelEdit.value?.key === labelKey(target);
}

function applyLabelEdit(target: InlineLabelTarget, blockId: string, value: string) {
  if (target.kind === 'card-field') {
    const cards = cardsBlock.value;
    if (!cards || cards.id !== blockId) return;
    props.editor.updateBlock(blockId, {
      items: cards.items.map((item, index) =>
        index === target.index ? { ...item, [target.field]: value } : item,
      ),
    });
    return;
  }
  if (target.kind === 'button-text') {
    props.editor.updateBlock(blockId, { text: value });
    return;
  }
  if (target.kind === 'image-caption') {
    props.editor.updateBlock(blockId, { caption: value });
    return;
  }
  if (target.kind === 'menu-label') {
    const block = menuBlock.value;
    if (!block || block.id !== blockId) return;
    props.editor.updateBlock(blockId, {
      items: block.items.map((item, index) =>
        index === target.index ? { ...item, label: value } : item,
      ),
    });
    return;
  }
  const block = tableBlock.value;
  if (!block || block.id !== blockId) return;
  if (target.kind === 'table-header') {
    props.editor.updateBlock(blockId, {
      headers: block.headers.map((header, index) =>
        index === target.column ? value : header,
      ),
    });
    return;
  }
  props.editor.updateBlock(blockId, {
    rows: block.rows.map((row, rowIndex) =>
      rowIndex === target.row
        ? row.map((cell, cellIndex) => (cellIndex === target.column ? value : cell))
        : row,
    ),
  });
}

async function beginLabelEdit(el: HTMLElement | null, target: InlineLabelTarget) {
  if (!el) return;
  const key = labelKey(target);
  if (inlineLabelEdit.value?.key === key) return;
  if (inlineLabelEdit.value) commitLabelEdit();
  const blockId = props.block.id;
  if (!isSelected.value) props.editor.select({ kind: 'block', id: blockId });
  inlineLabelEdit.value = {
    key,
    target,
    blockId,
    el,
    original: currentLabel(target),
  };
  await nextTick();
  if (inlineLabelEdit.value?.key !== key) return;
  el.focus();
  try {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    selection?.removeAllRanges();
    selection?.addRange(range);
  } catch {
    // Selection API is not available in every test environment.
  }
}

function onLabelDblClick(event: MouseEvent, target: InlineLabelTarget) {
  void beginLabelEdit(event.currentTarget as HTMLElement | null, target);
}

function onLabelBlur(target: InlineLabelTarget) {
  const current = inlineLabelEdit.value;
  if (!current || current.key !== labelKey(target)) return;
  commitLabelEdit();
}

function onLabelKeydown(event: KeyboardEvent, target: InlineLabelTarget) {
  const key = labelKey(target);
  const el = event.currentTarget as HTMLElement | null;
  if (inlineLabelEdit.value?.key !== key) {
    if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      event.stopPropagation();
      void beginLabelEdit(el, target);
    }
    return;
  }
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    event.stopPropagation();
    commitLabelEdit();
    el?.blur();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    cancelLabelEdit();
  }
}

function commitLabelEdit() {
  const current = inlineLabelEdit.value;
  if (!current) return;
  const next = (current.el.textContent ?? '').trim();
  inlineLabelEdit.value = null;
  if (next !== current.original.trim()) {
    applyLabelEdit(current.target, current.blockId, next);
  }
}

function cancelLabelEdit() {
  const current = inlineLabelEdit.value;
  if (!current) return;
  inlineLabelEdit.value = null;
  current.el.textContent = current.original;
  current.el.blur();
}

const editing = ref(false);
const textEl = ref<HTMLElement | null>(null);
const textWrapEl = ref<HTMLElement | null>(null);
let originalTextHtml = '';

function ensureTextSession() {
  const block = textBlock.value;
  const el = textEl.value;
  if (!block || !el) return;
  registerTextSession({
    blockId: block.id,
    element: el,
    editing: () => editing.value,
    updateContent: (html) => {
      props.editor.updateBlock(block.id, { content: html }, { coalesceKey: `${block.id}:content` });
    },
    updateBlock: (patch) => {
      const field = Object.keys(patch)[0] ?? 'style';
      props.editor.updateBlock(block.id, patch, { coalesceKey: `${block.id}:${field}` });
    },
    getDefaults: () => {
      const current = textBlock.value;
      return {
        fontSize: current?.fontSize ?? 16,
        color: current?.color ?? '#1e293b',
        align: current?.align ?? 'left',
        direction: current?.direction,
      };
    },
  });
}

async function startEditing(options: { selectAll?: boolean; point?: { x: number; y: number } } = {}) {
  if (!textBlock.value) return;
  editing.value = true;
  props.editor.select({ kind: 'block', id: props.block.id });
  await nextTick();
  const el = textEl.value;
  if (!el) return;
  originalTextHtml = el.innerHTML;
  ensureTextSession();
  setTextSessionEditing(props.block.id, true);
  el.focus();
  try {
    const selection = window.getSelection();
    const range = document.createRange();
    let placed = false;
    if (!options.selectAll && options.point && typeof document.caretRangeFromPoint === 'function') {
      const pointRange = document.caretRangeFromPoint(options.point.x, options.point.y);
      if (pointRange && el.contains(pointRange.startContainer)) {
        range.setStart(pointRange.startContainer, pointRange.startOffset);
        range.collapse(true);
        placed = true;
      }
    }
    if (!placed) {
      range.selectNodeContents(el);
      if (!options.selectAll) range.collapse(false);
    }
    selection?.removeAllRanges();
    selection?.addRange(range);
  } catch {
    // Selection API is not available in every test environment.
  }
  syncTextSelectionFromDom();
  refreshTextFormatState();
}

function onTextClick(event: MouseEvent) {
  if (!editing.value) {
    void startEditing({ point: { x: event.clientX, y: event.clientY } });
  }
}

function onTextDoubleClick(event: MouseEvent) {
  if (!editing.value) {
    void startEditing({ point: { x: event.clientX, y: event.clientY } });
  }
}

function onTextKeydown(event: KeyboardEvent) {
  if (editing.value) return;
  if (event.key === 'Enter' || event.key === 'F2') {
    event.preventDefault();
    event.stopPropagation();
    void startEditing({ selectAll: false });
  }
}

function onTextBlur(event: FocusEvent) {
  const next = event.relatedTarget as Node | null;
  if (next && textWrapEl.value?.contains(next)) {
    syncTextSelectionFromDom();
    return;
  }
  commitEditing();
}

function onTextInput() {
  syncTextSelectionFromDom();
}

function commitEditing() {
  const block = textBlock.value;
  const el = textEl.value;
  if (!editing.value || !block || !el) return;
  editing.value = false;
  setTextSessionEditing(block.id, false);
  const nextContent = el.innerHTML;
  if (nextContent !== block.content) {
    props.editor.updateBlock(block.id, { content: nextContent });
  }
}

function cancelEditing() {
  if (!editing.value) return;
  const block = textBlock.value;
  const el = textEl.value;
  editing.value = false;
  if (block) setTextSessionEditing(block.id, false);
  if (el) {
    el.innerHTML = originalTextHtml;
    el.blur();
  }
  window.getSelection()?.removeAllRanges();
}

watch(
  () => props.state.selected,
  (selected) => {
    const selectedHere = selected?.kind === 'block' && selected.id === props.block.id;
    if (!selectedHere) {
      if (inlineLabelEdit.value) commitLabelEdit();
      if (textBlock.value) {
        if (editing.value) commitEditing();
        unregisterTextSession(props.block.id);
      }
    }
  },
);

watch(
  () => props.block.id,
  () => {
    if (inlineLabelEdit.value) commitLabelEdit();
  },
);

watch(
  () => {
    const current = textBlock.value;
    return current
      ? `${current.color}|${current.fontSize}|${current.align}|${current.fontFamily ?? ''}|${current.fontWeight ?? ''}|${current.fontStyle ?? ''}|${current.textTransform ?? ''}|${current.direction ?? ''}`
      : '';
  },
  () => {
    if (activeTextBlockId.value === props.block.id) refreshTextFormatState();
  },
);

onMounted(() => {
  if (countdownBlock.value) {
    countdownNow.value = Date.now();
    countdownTimer = setInterval(() => {
      countdownNow.value = Date.now();
    }, 1000);
  }
  if (textBlock.value && isSelected.value) {
    const isPlaceholder = textBlock.value.content === messages.value.writeSomething;
    void startEditing({ selectAll: isPlaceholder });
  }
});

onBeforeUnmount(() => {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  if (inlineLabelEdit.value) commitLabelEdit();
  unregisterTextSession(props.block.id);
});

</script>

<template>
  <div v-if="textBlock" ref="textWrapEl" class="omb-el omb-el-text">
    <div
      ref="textEl"
      class="omb-text-content"
      :class="{ 'omb-editing': editing }"
      :style="textStyle"
      role="textbox"
      aria-multiline="true"
      :aria-label="messages.textBlockContent"
      :aria-readonly="!editing"
      tabindex="0"
      :contenteditable="editing ? 'true' : 'false'"
      :data-testid="`block-view-${block.id}`"
      :dir="textBlock.direction"
      v-html="safeText"
      @click.stop="onTextClick"
      @dblclick.stop="onTextDoubleClick"
      @keydown="onTextKeydown"
      @mouseup="syncTextSelectionFromDom"
      @keyup="syncTextSelectionFromDom"
      @input="onTextInput"
      @blur="onTextBlur"
      @keydown.esc.stop.prevent="cancelEditing"
    />
    <InlineTextToolbar v-if="editing" :block-id="block.id" />
  </div>

  <div
    v-else-if="imageBlock"
    class="omb-el omb-el-image"
    :class="{ 'is-selected': isSelected }"
    :style="imageWrapStyle"
  >
    <div class="omb-image-frame" :style="imageFrameStyle">
      <a v-if="imageBlock.href" :href="imageHref" v-bind="imageLinkAttrs" @click.prevent>
        <img :src="imageBlock.src" :alt="imageBlock.alt" :style="imageStyle" draggable="false" />
      </a>
      <img v-else :src="imageBlock.src" :alt="imageBlock.alt" :style="imageStyle" draggable="false" />
      <template v-if="isSelected">
        <button
          type="button"
          class="omb-image-resize-handle is-left"
          :title="messages.dragToResize"
          :aria-label="messages.resizeImageFromLeft"
          data-testid="image-resize-handle-left"
          @click.stop
          @pointerdown.stop.prevent="startImageResize($event, -1)"
        />
        <button
          type="button"
          class="omb-image-resize-handle is-right"
          :title="messages.dragToResize"
          :aria-label="messages.resizeImageFromRight"
          data-testid="image-resize-handle"
          @click.stop
          @pointerdown.stop.prevent="startImageResize($event, 1)"
        />
      </template>
    </div>
    <div
      v-if="imageBlock.caption?.trim()"
      class="omb-image-caption"
      :style="imageCaptionStyle"
    >
      <span
        class="omb-inline-edit"
        :class="{ 'is-editing': isEditingLabel({ kind: 'image-caption' }) }"
        role="textbox"
        aria-multiline="false"
        :aria-label="messages.imageCaption"
        :aria-readonly="!isEditingLabel({ kind: 'image-caption' })"
        :contenteditable="isEditingLabel({ kind: 'image-caption' }) ? 'true' : 'false'"
        tabindex="0"
        data-testid="inline-image-caption"
        @dblclick.stop="onLabelDblClick($event, { kind: 'image-caption' })"
        @keydown="onLabelKeydown($event, { kind: 'image-caption' })"
        @blur="onLabelBlur({ kind: 'image-caption' })"
      >{{ imageBlock.caption }}</span>
    </div>
  </div>

  <div v-else-if="buttonBlock" class="omb-el omb-el-button" :style="buttonWrapStyle" :dir="buttonBlock.direction">
    <a :href="buttonHref" :style="buttonStyle" v-bind="buttonLinkAttrs" draggable="false" @click.prevent>
      <img
        v-if="buttonIcon && buttonIcon.position === 'left'"
        class="omb-button-icon"
        :src="buttonIcon.url"
        :style="buttonIconStyle"
        alt=""
        draggable="false"
        data-testid="button-icon"
      />
      <span
        class="omb-inline-edit"
        :class="{ 'is-editing': isEditingLabel({ kind: 'button-text' }) }"
        role="textbox"
        aria-multiline="false"
        :aria-label="messages.buttonLabel"
        :aria-readonly="!isEditingLabel({ kind: 'button-text' })"
        :contenteditable="isEditingLabel({ kind: 'button-text' }) ? 'true' : 'false'"
        tabindex="0"
        data-testid="inline-button-label"
        @dblclick.stop="onLabelDblClick($event, { kind: 'button-text' })"
        @keydown="onLabelKeydown($event, { kind: 'button-text' })"
        @blur="onLabelBlur({ kind: 'button-text' })"
      >{{ buttonBlock.text }}</span>
      <img
        v-if="buttonIcon && buttonIcon.position === 'right'"
        class="omb-button-icon"
        :src="buttonIcon.url"
        :style="buttonIconStyle"
        alt=""
        draggable="false"
        data-testid="button-icon"
      />
    </a>
  </div>

  <div v-else-if="dividerBlock" class="omb-el omb-el-divider" :style="dividerWrapStyle">
    <div :style="dividerStyle" />
  </div>

  <div v-else-if="spacerBlock" class="omb-el omb-el-spacer" :style="spacerStyle" />

  <div v-else-if="htmlBlock" class="omb-el omb-el-html" :style="htmlStyle" v-html="safeHtml" />

  <div v-else-if="socialBlock" class="omb-el omb-el-social" :style="socialWrapStyle" :dir="socialBlock.direction">
    <a
      v-for="link in socialLinks"
      :key="link.key"
      :href="link.href"
      :style="socialLinkStyle"
      v-bind="link.attrs"
      :title="link.label"
      draggable="false"
      @click.prevent
    >
      <img
        :src="link.iconSrc"
        :alt="socialBlock.iconOnly ? link.label : ''"
        :width="socialBlock.iconSize ?? 16"
        :height="socialBlock.iconSize ?? 16"
        class="omb-social-icon"
      />
      <template v-if="!socialBlock.iconOnly">{{ link.label }}</template>
    </a>
  </div>

  <div v-else-if="videoBlock" class="omb-el omb-el-video" :style="videoWrapStyle">
    <div class="omb-video-frame" :style="videoFrameStyle">
      <a v-if="videoHref" :href="videoHref" v-bind="videoLinkAttrs" draggable="false" @click.prevent>
        <img
          :src="videoBlock.thumbnailSrc"
          :alt="videoBlock.thumbnailAlt"
          :style="videoImageStyle"
          draggable="false"
        />
        <template v-if="videoBlock.showPlayIcon !== false">
          <img v-if="videoPlayButton" :src="videoPlayButton" alt="" class="omb-video-play-brand" :style="videoPlayStyle" draggable="false" />
          <span v-else class="omb-video-play" :style="videoPlayStyle" aria-hidden="true">▶</span>
        </template>
        <img v-if="videoBadge" :src="videoBadge" alt="" class="omb-video-provider-badge" />
      </a>
      <template v-else>
        <img
          :src="videoBlock.thumbnailSrc"
          :alt="videoBlock.thumbnailAlt"
          :style="videoImageStyle"
          draggable="false"
        />
        <template v-if="videoBlock.showPlayIcon !== false">
          <img v-if="videoPlayButton" :src="videoPlayButton" alt="" class="omb-video-play-brand" :style="videoPlayStyle" draggable="false" />
          <span v-else class="omb-video-play" :style="videoPlayStyle" aria-hidden="true">▶</span>
        </template>
        <img v-if="videoBadge" :src="videoBadge" alt="" class="omb-video-provider-badge" />
      </template>
    </div>
  </div>

  <div v-else-if="menuBlock" class="omb-el omb-el-menu" :style="menuWrapStyle" :dir="menuBlock.direction">
    <nav :style="menuListStyle" :aria-label="messages.emailMenu" @click.prevent>
      <template v-for="(item, index) in menuItems" :key="item.key">
        <a v-if="item.href" :href="item.href" :style="menuLinkStyle" v-bind="item.attrs" draggable="false">
          <span
            class="omb-inline-edit"
            :class="{ 'is-editing': isEditingLabel({ kind: 'menu-label', index }) }"
            role="textbox"
            aria-multiline="false"
            :aria-label="formatMessage(messages.menuItemLabel, { index: index + 1 })"
            :aria-readonly="!isEditingLabel({ kind: 'menu-label', index })"
            :contenteditable="
              isEditingLabel({ kind: 'menu-label', index }) ? 'true' : 'false'
            "
            tabindex="0"
            :data-testid="`inline-menu-label-${index}`"
            @dblclick.stop="onLabelDblClick($event, { kind: 'menu-label', index })"
            @keydown="onLabelKeydown($event, { kind: 'menu-label', index })"
            @blur="onLabelBlur({ kind: 'menu-label', index })"
          >{{ item.label }}</span>
        </a>
        <span v-else :style="menuLinkStyle">
          <span
            class="omb-inline-edit"
            :class="{ 'is-editing': isEditingLabel({ kind: 'menu-label', index }) }"
            role="textbox"
            aria-multiline="false"
            :aria-label="formatMessage(messages.menuItemLabel, { index: index + 1 })"
            :aria-readonly="!isEditingLabel({ kind: 'menu-label', index })"
            :contenteditable="
              isEditingLabel({ kind: 'menu-label', index }) ? 'true' : 'false'
            "
            tabindex="0"
            :data-testid="`inline-menu-label-${index}`"
            @dblclick.stop="onLabelDblClick($event, { kind: 'menu-label', index })"
            @keydown="onLabelKeydown($event, { kind: 'menu-label', index })"
            @blur="onLabelBlur({ kind: 'menu-label', index })"
          >{{ item.label }}</span>
        </span>
      </template>
    </nav>
  </div>

  <div v-else-if="tableBlock" class="omb-el omb-el-table" :style="tableWrapStyle" :dir="tableBlock.direction">
    <table v-if="tableBlock.headers.length || tableBlock.rows.length" :style="tableStyle">
      <thead v-if="tableBlock.headers.length && tableBlock.headerRow !== false">
        <tr>
          <th v-for="(header, i) in tableBlock.headers" :key="`h-${i}`" :style="tableHeaderCellStyle">
            <span
              class="omb-inline-edit"
              :class="{ 'is-editing': isEditingLabel({ kind: 'table-header', column: i }) }"
              role="textbox"
              aria-multiline="false"
              :aria-label="formatMessage(messages.tableColumnHeader, { index: i + 1 })"
              :aria-readonly="!isEditingLabel({ kind: 'table-header', column: i })"
              :contenteditable="
                isEditingLabel({ kind: 'table-header', column: i }) ? 'true' : 'false'
              "
              tabindex="0"
              :data-testid="`inline-table-header-${i}`"
              @dblclick.stop="onLabelDblClick($event, { kind: 'table-header', column: i })"
              @keydown="onLabelKeydown($event, { kind: 'table-header', column: i })"
              @blur="onLabelBlur({ kind: 'table-header', column: i })"
            >{{ header }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, r) in tableBlock.rows" :key="`r-${r}`">
          <td v-for="(cell, c) in row" :key="`c-${r}-${c}`" :style="tableCellStyle">
            <span
              class="omb-inline-edit"
              :class="{
                'is-editing': isEditingLabel({ kind: 'table-cell', row: r, column: c }),
              }"
              role="textbox"
              aria-multiline="false"
              :aria-label="formatMessage(messages.tableCell, { row: r + 1, column: c + 1 })"
              :aria-readonly="
                !isEditingLabel({ kind: 'table-cell', row: r, column: c })
              "
              :contenteditable="
                isEditingLabel({ kind: 'table-cell', row: r, column: c }) ? 'true' : 'false'
              "
              tabindex="0"
              :data-testid="`inline-table-cell-${r}-${c}`"
              @dblclick.stop="onLabelDblClick($event, { kind: 'table-cell', row: r, column: c })"
              @keydown="onLabelKeydown($event, { kind: 'table-cell', row: r, column: c })"
              @blur="onLabelBlur({ kind: 'table-cell', row: r, column: c })"
            >{{ cell }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div
    v-else-if="countdownBlock && countdownState"
    class="omb-el omb-el-countdown"
    :style="countdownWrapStyle"
    :dir="countdownBlock.direction"
    :role="countdownState.expired ? 'status' : 'timer'"
    :aria-label="countdownAriaLabel"
    data-testid="block-countdown"
  >
    <div v-if="countdownState.expired" :style="countdownCompletedStyle" data-testid="countdown-completed">
      {{ countdownState.completedText }}
    </div>
    <div v-else class="omb-countdown-cells" :style="countdownCellsStyle">
      <div
        v-for="segment in countdownState.segments"
        :key="segment.unit"
        class="omb-countdown-cell"
        :style="countdownCellStyle"
        :data-unit="segment.unit"
        :data-testid="`countdown-${segment.unit}`"
      >
        <span :style="countdownValueStyle" data-testid="countdown-value">{{ segment.value }}</span>
        <span
          v-if="countdownBlock.showLabels !== false"
          :style="countdownLabelStyle"
          data-testid="countdown-label"
        >{{ segment.label }}</span>
      </div>
    </div>
  </div>

  <div
    v-else-if="cardsBlock && cardStyles"
    class="omb-el omb-el-cards"
    :style="cardsGridStyle"
    :dir="cardsBlock.direction"
    data-testid="block-cards"
  >
    <div v-for="(card, index) in cardViews" :key="index" class="omb-card-view" :style="cardStyles.card">
      <img
        v-if="card.imageSrc"
        class="omb-card-image"
        :src="card.imageSrc"
        :alt="card.imageAlt"
        :style="cardStyles.image"
        draggable="false"
      />
      <span v-if="card.badge" class="omb-card-badge-view" :style="cardStyles.badge">{{ card.badge }}</span>
      <div v-if="card.title">
        <span
          class="omb-inline-edit omb-card-title"
          :class="{ 'is-editing': isEditingLabel(cardTarget(index, 'title')) }"
          :style="cardStyles.title"
          role="textbox"
          aria-multiline="false"
          :aria-label="messages.cardTitle"
          :aria-readonly="!isEditingLabel(cardTarget(index, 'title'))"
          :contenteditable="isEditingLabel(cardTarget(index, 'title')) ? 'true' : 'false'"
          tabindex="0"
          :data-testid="`inline-card-title-${index}`"
          @dblclick.stop="onLabelDblClick($event, cardTarget(index, 'title'))"
          @keydown="onLabelKeydown($event, cardTarget(index, 'title'))"
          @blur="onLabelBlur(cardTarget(index, 'title'))"
        >{{ card.title }}</span>
      </div>
      <div v-if="card.description">
        <span
          class="omb-inline-edit omb-card-description"
          :class="{ 'is-editing': isEditingLabel(cardTarget(index, 'description')) }"
          :style="cardStyles.text"
          role="textbox"
          aria-multiline="false"
          :aria-label="messages.cardDescription"
          :aria-readonly="!isEditingLabel(cardTarget(index, 'description'))"
          :contenteditable="isEditingLabel(cardTarget(index, 'description')) ? 'true' : 'false'"
          tabindex="0"
          :data-testid="`inline-card-description-${index}`"
          @dblclick.stop="onLabelDblClick($event, cardTarget(index, 'description'))"
          @keydown="onLabelKeydown($event, cardTarget(index, 'description'))"
          @blur="onLabelBlur(cardTarget(index, 'description'))"
        >{{ card.description }}</span>
      </div>
      <div v-if="card.price || card.compareAtPrice" class="omb-card-prices">
        <s v-if="card.compareAtPrice" :style="cardStyles.previous">{{ card.compareAtPrice }}</s>
        <span
          v-if="card.price"
          class="omb-inline-edit omb-card-price"
          :class="{ 'is-editing': isEditingLabel(cardTarget(index, 'price')) }"
          :style="cardStyles.price"
          role="textbox"
          aria-multiline="false"
          :aria-label="messages.cardPrice"
          :aria-readonly="!isEditingLabel(cardTarget(index, 'price'))"
          :contenteditable="isEditingLabel(cardTarget(index, 'price')) ? 'true' : 'false'"
          tabindex="0"
          :data-testid="`inline-card-price-${index}`"
          @dblclick.stop="onLabelDblClick($event, cardTarget(index, 'price'))"
          @keydown="onLabelKeydown($event, cardTarget(index, 'price'))"
          @blur="onLabelBlur(cardTarget(index, 'price'))"
        >{{ card.price }}</span>
      </div>
      <div v-if="card.buttonText">
        <span
          class="omb-inline-edit omb-card-button-view"
          :class="{ 'is-editing': isEditingLabel(cardTarget(index, 'buttonText')) }"
          :style="cardStyles.button"
          role="textbox"
          aria-multiline="false"
          :aria-label="messages.cardButtonText"
          :aria-readonly="!isEditingLabel(cardTarget(index, 'buttonText'))"
          :contenteditable="isEditingLabel(cardTarget(index, 'buttonText')) ? 'true' : 'false'"
          tabindex="0"
          :data-testid="`inline-card-buttonText-${index}`"
          @dblclick.stop="onLabelDblClick($event, cardTarget(index, 'buttonText'))"
          @keydown="onLabelKeydown($event, cardTarget(index, 'buttonText'))"
          @blur="onLabelBlur(cardTarget(index, 'buttonText'))"
        >{{ card.buttonText }}</span>
      </div>
    </div>
  </div>

  <div v-else-if="customBlock" class="omb-el omb-el-custom" :style="customStyle" v-html="safeCustom" />
</template>
