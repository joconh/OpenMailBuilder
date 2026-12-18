<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue';
import {
  ZERO_PADDING,
  parseVideoUrl,
  safeImageUrl,
  safeLinkUrl,
  sanitizeRichHtml,
  socialIconDataUrl,
  socialNetworkLabel,
  type Block,
  type CustomBlock,
  type Design,
  type Editor,
  type EditorState,
  type LinkBehavior,
} from '@openmailbuilder/core';
import { computeResizedWidth } from '../resize.js';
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
const customBlock = computed(() => (props.block.type === 'custom' ? props.block : null));

function paddingCss(padding = ZERO_PADDING): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function blockBg(color?: string): string | undefined {
  return color && color !== 'transparent' ? color : undefined;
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
    fontFamily: block.fontFamily || props.design.body.fontFamily,
    fontSize: `${block.fontSize}px`,
    lineHeight: `${block.lineHeight}px`,
    color: block.color,
    textAlign: block.align,
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    backgroundColor: blockBg(block.backgroundColor),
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
        backgroundColor: blockBg(block.backgroundColor),
        ...blockBorder(block),
        padding: paddingCss(block.padding),
      }
    : {};
});

const imageFrameStyle = computed(() => {
  const block = imageBlock.value;
  if (!block) return {};
  return { width: `${block.width}%` };
});

const imageStyle = computed(() => {
  const block = imageBlock.value;
  if (!block) return {};
  return {
    width: '100%',
    borderRadius: `${block.borderRadius}px`,
    ...(block.height && block.height > 0
      ? { height: `${block.height}px`, objectFit: 'cover' as const }
      : {}),
    ...(block.borderWidth && block.borderWidth > 0
      ? {
          borderWidth: `${block.borderWidth}px`,
          borderStyle: block.borderStyle ?? 'solid',
          borderColor: block.borderColor || '#cbd5e1',
        }
      : {}),
  };
});

const imageLinkAttrs = computed(() => {
  const block = imageBlock.value;
  return block ? linkBehaviorAttrs(block) : {};
});

const imageCaptionStyle = computed(() => ({
  fontFamily: props.design.body.fontFamily,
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
    ? { textAlign: block.fullWidth ? ('left' as const) : block.align, padding: paddingCss(block.padding) }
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
    backgroundColor: block.backgroundColor,
    color: block.color,
    fontSize: `${block.fontSize}px`,
    letterSpacing: block.letterSpacing !== undefined ? `${block.letterSpacing}px` : undefined,
    textTransform: block.textTransform && block.textTransform !== 'none' ? block.textTransform : undefined,
    borderRadius: `${block.borderRadius}px`,
    fontFamily: props.design.body.fontFamily,
    fontWeight: String(block.fontWeight ?? 700),
    textDecoration: 'none',
    lineHeight: '1',
    ...(border ? { border } : {}),
  };
});

const dividerWrapStyle = computed(() => {
  const block = dividerBlock.value;
  return block
    ? { backgroundColor: blockBg(block.backgroundColor), padding: paddingCss(block.padding) }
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
        backgroundColor: blockBg(block.backgroundColor),
      }
    : {};
});

const htmlStyle = computed(() => {
  const block = htmlBlock.value;
  return block
    ? {
        backgroundColor: blockBg(block.backgroundColor),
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
        textAlign: block.align,
        backgroundColor: blockBg(block.backgroundColor),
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
      const iconSrc = customIcon && customIcon !== '#' ? customIcon : socialIconDataUrl(link.network);
      return {
        key: `${link.network}-${index}`,
        href: safeLinkUrl(link.url),
        label: socialNetworkLabel(link.network),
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
    fontFamily: props.design.body.fontFamily,
    fontWeight: '700',
    textDecoration: 'none',
    lineHeight: '1',
  };
});

const videoWrapStyle = computed(() => {
  const block = videoBlock.value;
  return block
    ? {
        textAlign: block.align,
        backgroundColor: blockBg(block.backgroundColor),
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
  return socialIconDataUrl(videoProvider.value);
});

const videoPlayStyle = computed<CSSProperties>(() => {
  const block = videoBlock.value;
  const size = block?.playIconSize && block.playIconSize > 0 ? block.playIconSize : 48;
  return {
    width: `${size}px`,
    height: `${size}px`,
    margin: `-${size / 2}px 0 0 -${size / 2}px`,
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
        textAlign: block.align,
        backgroundColor: blockBg(block.backgroundColor),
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
    fontFamily: block.fontFamily || props.design.body.fontFamily,
    fontSize: `${block.fontSize}px`,
    fontWeight: String(block.fontWeight ?? 600),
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

const tableWrapStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  return block
    ? {
        backgroundColor: blockBg(block.backgroundColor),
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
    fontFamily: props.design.body.fontFamily,
    fontSize: `${block.fontSize}px`,
  };
});

const tableHeaderCellStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  const borderWidth = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 1;
  return {
    padding: block.cellPadding !== undefined ? `${block.cellPadding}px` : '10px 12px',
    textAlign: block.cellAlign ?? 'left',
    backgroundColor: block.headerBackgroundColor,
    color: block.headerColor,
    border: `${borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor}`,
    fontWeight: '700',
  };
});

const tableCellStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  const borderWidth = block.borderWidth && block.borderWidth > 0 ? block.borderWidth : 1;
  return {
    padding: block.cellPadding !== undefined ? `${block.cellPadding}px` : '10px 12px',
    textAlign: block.cellAlign,
    color: block.cellColor,
    border: `${borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor}`,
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
    backgroundColor: blockBg(block.backgroundColor),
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

const editing = ref(false);
const textEl = ref<HTMLElement | null>(null);
const textWrapEl = ref<HTMLElement | null>(null);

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

watch(
  () => props.state.selected,
  (selected) => {
    if (!textBlock.value) return;
    const selectedHere = selected?.kind === 'block' && selected.id === props.block.id;
    if (!selectedHere) {
      if (editing.value) commitEditing();
      unregisterTextSession(props.block.id);
    }
  },
);

watch(
  () => {
    const current = textBlock.value;
    return current
      ? `${current.color}|${current.fontSize}|${current.align}|${current.fontFamily ?? ''}`
      : '';
  },
  () => {
    if (activeTextBlockId.value === props.block.id) refreshTextFormatState();
  },
);

onMounted(() => {
  if (textBlock.value && isSelected.value) {
    const isPlaceholder = textBlock.value.content === 'Write something…';
    void startEditing({ selectAll: isPlaceholder });
  }
});

onBeforeUnmount(() => {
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
      :aria-label="'Text block content'"
      :aria-readonly="!editing"
      tabindex="0"
      :contenteditable="editing ? 'true' : 'false'"
      :data-testid="`block-view-${block.id}`"
      v-html="safeText"
      @click.stop="onTextClick"
      @dblclick.stop="onTextDoubleClick"
      @keydown="onTextKeydown"
      @mouseup="syncTextSelectionFromDom"
      @keyup="syncTextSelectionFromDom"
      @input="onTextInput"
      @blur="onTextBlur"
      @keydown.esc.stop="($event.target as HTMLElement).blur()"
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
          title="Drag to resize image"
          aria-label="Resize image from left"
          data-testid="image-resize-handle-left"
          @click.stop
          @pointerdown.stop.prevent="startImageResize($event, -1)"
        />
        <button
          type="button"
          class="omb-image-resize-handle is-right"
          title="Drag to resize image"
          aria-label="Resize image from right"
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
      {{ imageBlock.caption }}
    </div>
  </div>

  <div v-else-if="buttonBlock" class="omb-el omb-el-button" :style="buttonWrapStyle">
    <a :href="buttonHref" :style="buttonStyle" v-bind="buttonLinkAttrs" draggable="false" @click.prevent>
      {{ buttonBlock.text }}
    </a>
  </div>

  <div v-else-if="dividerBlock" class="omb-el omb-el-divider" :style="dividerWrapStyle">
    <div :style="dividerStyle" />
  </div>

  <div v-else-if="spacerBlock" class="omb-el omb-el-spacer" :style="spacerStyle" />

  <div v-else-if="htmlBlock" class="omb-el omb-el-html" :style="htmlStyle" v-html="safeHtml" />

  <div v-else-if="socialBlock" class="omb-el omb-el-social" :style="socialWrapStyle">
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
        <span v-if="videoBlock.showPlayIcon !== false" class="omb-video-play" :style="videoPlayStyle" aria-hidden="true">▶</span>
        <img v-if="videoBadge" :src="videoBadge" alt="" class="omb-video-provider-badge" />
      </a>
      <template v-else>
        <img
          :src="videoBlock.thumbnailSrc"
          :alt="videoBlock.thumbnailAlt"
          :style="videoImageStyle"
          draggable="false"
        />
        <span v-if="videoBlock.showPlayIcon !== false" class="omb-video-play" :style="videoPlayStyle" aria-hidden="true">▶</span>
        <img v-if="videoBadge" :src="videoBadge" alt="" class="omb-video-provider-badge" />
      </template>
    </div>
  </div>

  <div v-else-if="menuBlock" class="omb-el omb-el-menu" :style="menuWrapStyle">
    <nav :style="menuListStyle" aria-label="Email menu" @click.prevent>
      <template v-for="item in menuItems" :key="item.key">
        <a v-if="item.href" :href="item.href" :style="menuLinkStyle" v-bind="item.attrs" draggable="false">
          {{ item.label }}
        </a>
        <span v-else :style="menuLinkStyle">{{ item.label }}</span>
      </template>
    </nav>
  </div>

  <div v-else-if="tableBlock" class="omb-el omb-el-table" :style="tableWrapStyle">
    <table v-if="tableBlock.headers.length || tableBlock.rows.length" :style="tableStyle">
      <thead v-if="tableBlock.headers.length && tableBlock.headerRow !== false">
        <tr>
          <th v-for="(header, i) in tableBlock.headers" :key="`h-${i}`" :style="tableHeaderCellStyle">
            {{ header }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, r) in tableBlock.rows" :key="`r-${r}`">
          <td v-for="(cell, c) in row" :key="`c-${r}-${c}`" :style="tableCellStyle">{{ cell }}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div v-else-if="customBlock" class="omb-el omb-el-custom" :style="customStyle" v-html="safeCustom" />
</template>
