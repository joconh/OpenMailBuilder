<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue';
import {
  ZERO_PADDING,
  safeLinkUrl,
  sanitizeRichHtml,
  socialNetworkLabel,
  type Block,
  type CustomBlock,
  type Design,
  type Editor,
  type EditorState,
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

const textStyle = computed(() => {
  const block = textBlock.value;
  if (!block) return {};
  return {
    fontFamily: block.fontFamily || props.design.body.fontFamily,
    fontSize: `${block.fontSize}px`,
    lineHeight: `${block.lineHeight}px`,
    color: block.color,
    textAlign: block.align,
    backgroundColor: blockBg(block.backgroundColor),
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
  return { width: '100%', borderRadius: `${block.borderRadius}px` };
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
  return block ? { textAlign: block.align, padding: paddingCss(block.padding) } : {};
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
      ? `${block.borderWidth}px solid ${block.borderColor}`
      : undefined;
  return {
    display: 'inline-block',
    padding: '12px 24px',
    backgroundColor: block.backgroundColor,
    color: block.color,
    fontSize: `${block.fontSize}px`,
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
    margin: '0 auto',
    borderTop: `${block.thickness}px ${block.lineStyle ?? 'solid'} ${block.color}`,
  };
});

const spacerStyle = computed(() => {
  const block = spacerBlock.value;
  return block
    ? { height: `${block.height}px`, backgroundColor: blockBg(block.backgroundColor) }
    : {};
});

const htmlStyle = computed(() => {
  const block = htmlBlock.value;
  return block
    ? { backgroundColor: blockBg(block.backgroundColor), padding: paddingCss(block.padding) }
    : {};
});

const safeHtml = computed(() => {
  void props.state;
  return htmlBlock.value ? sanitizeRichHtml(htmlBlock.value.content) : '';
});

const socialWrapStyle = computed(() => {
  const block = socialBlock.value;
  return block ? { textAlign: block.align, padding: paddingCss(block.padding) } : {};
});

const socialLinks = computed(() => {
  const block = socialBlock.value;
  if (!block) return [];
  return block.links
    .map((link, index) => {
      const rawIcon = link.iconSrc?.trim() ? safeLinkUrl(link.iconSrc) : '';
      return {
        key: `${link.network}-${index}`,
        href: safeLinkUrl(link.url),
        label: socialNetworkLabel(link.network),
        iconSrc: rawIcon && rawIcon !== '#' ? rawIcon : '',
      };
    })
    .filter((link) => link.href);
});

const socialLinkStyle = computed(() => {
  const block = socialBlock.value;
  if (!block) return {};
  return {
    display: 'inline-block',
    padding: '8px 14px',
    margin: '0 4px 4px 0',
    borderRadius: '999px',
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
  return block ? { width: '100%', borderRadius: `${block.borderRadius}px` } : {};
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
  }));
});

const menuListStyle = computed<CSSProperties>(() => {
  const block = menuBlock.value;
  if (!block) return {};
  return {
    fontFamily: props.design.body.fontFamily,
    fontSize: `${block.fontSize}px`,
    fontWeight: String(block.fontWeight ?? 600),
  };
});

const menuLinkStyle = computed<CSSProperties>(() => {
  const block = menuBlock.value;
  if (!block) return {};
  return {
    color: block.color,
    textDecoration: 'none',
    padding: '4px 8px',
    display: 'inline-block',
  };
});

const tableWrapStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  return block
    ? { backgroundColor: blockBg(block.backgroundColor), padding: paddingCss(block.padding) }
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
  return {
    padding: '10px 12px',
    textAlign: 'left',
    backgroundColor: block.headerBackgroundColor,
    color: block.headerColor,
    border: `1px solid ${block.borderColor}`,
    fontWeight: '700',
  };
});

const tableCellStyle = computed<CSSProperties>(() => {
  const block = tableBlock.value;
  if (!block) return {};
  return {
    padding: '10px 12px',
    color: block.cellColor,
    border: `1px solid ${block.borderColor}`,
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
      :contenteditable="editing ? 'true' : 'false'"
      :data-testid="`block-view-${block.id}`"
      v-html="safeText"
      @click.stop="onTextClick"
      @dblclick.stop="onTextDoubleClick"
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
      <a v-if="imageBlock.href" :href="imageHref" target="_blank" rel="noopener" @click.prevent>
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
    <a :href="buttonHref" :style="buttonStyle" target="_blank" rel="noopener" draggable="false" @click.prevent>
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
      target="_blank"
      rel="noopener"
      draggable="false"
      @click.prevent
    >
      <img
        v-if="link.iconSrc"
        :src="link.iconSrc"
        alt=""
        width="16"
        height="16"
        class="omb-social-icon"
      />
      {{ link.label }}
    </a>
  </div>

  <div v-else-if="videoBlock" class="omb-el omb-el-video" :style="videoWrapStyle">
    <div class="omb-video-frame" :style="videoFrameStyle">
      <a v-if="videoHref" :href="videoHref" target="_blank" rel="noopener" draggable="false" @click.prevent>
        <img
          :src="videoBlock.thumbnailSrc"
          :alt="videoBlock.thumbnailAlt"
          :style="videoImageStyle"
          draggable="false"
        />
        <span v-if="videoBlock.showPlayIcon !== false" class="omb-video-play" aria-hidden="true">▶</span>
      </a>
      <template v-else>
        <img
          :src="videoBlock.thumbnailSrc"
          :alt="videoBlock.thumbnailAlt"
          :style="videoImageStyle"
          draggable="false"
        />
        <span v-if="videoBlock.showPlayIcon !== false" class="omb-video-play" aria-hidden="true">▶</span>
      </template>
    </div>
  </div>

  <div v-else-if="menuBlock" class="omb-el omb-el-menu" :style="menuWrapStyle">
    <nav :style="menuListStyle" aria-label="Email menu" @click.prevent>
      <template v-for="item in menuItems" :key="item.key">
        <a v-if="item.href" :href="item.href" :style="menuLinkStyle" target="_blank" rel="noopener" draggable="false">
          {{ item.label }}
        </a>
        <span v-else :style="menuLinkStyle">{{ item.label }}</span>
      </template>
    </nav>
  </div>

  <div v-else-if="tableBlock" class="omb-el omb-el-table" :style="tableWrapStyle">
    <table v-if="tableBlock.headers.length || tableBlock.rows.length" :style="tableStyle">
      <thead v-if="tableBlock.headers.length">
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
