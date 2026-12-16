<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import {
  ZERO_PADDING,
  sanitizeRichHtml,
  type Block,
  type CustomBlock,
  type Design,
  type Editor,
  type EditorState,
} from '@openmailbuilder/core';

const props = defineProps<{ block: Block; design: Design; editor: Editor; state: EditorState }>();

const textBlock = computed(() => (props.block.type === 'text' ? props.block : null));
const imageBlock = computed(() => (props.block.type === 'image' ? props.block : null));
const buttonBlock = computed(() => (props.block.type === 'button' ? props.block : null));
const dividerBlock = computed(() => (props.block.type === 'divider' ? props.block : null));
const spacerBlock = computed(() => (props.block.type === 'spacer' ? props.block : null));
const htmlBlock = computed(() => (props.block.type === 'html' ? props.block : null));
const customBlock = computed(() => (props.block.type === 'custom' ? props.block : null));

function paddingCss(padding = ZERO_PADDING): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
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
    padding: paddingCss(block.padding),
  };
});

const safeText = computed(() => {
  void props.state;
  return textBlock.value ? sanitizeRichHtml(textBlock.value.content) : '';
});

const imageWrapStyle = computed(() => {
  const block = imageBlock.value;
  return block ? { textAlign: block.align, padding: paddingCss(block.padding) } : {};
});

const imageStyle = computed(() => {
  const block = imageBlock.value;
  if (!block) return {};
  return { width: `${block.width}%`, borderRadius: `${block.borderRadius}px` };
});

const buttonWrapStyle = computed(() => {
  const block = buttonBlock.value;
  return block ? { textAlign: block.align, padding: paddingCss(block.padding) } : {};
});

const buttonStyle = computed(() => {
  const block = buttonBlock.value;
  if (!block) return {};
  return {
    display: 'inline-block',
    padding: '12px 24px',
    backgroundColor: block.backgroundColor,
    color: block.color,
    fontSize: `${block.fontSize}px`,
    borderRadius: `${block.borderRadius}px`,
    fontFamily: props.design.body.fontFamily,
    fontWeight: '700',
    textDecoration: 'none',
    lineHeight: '1',
  };
});

const dividerWrapStyle = computed(() => {
  const block = dividerBlock.value;
  return block ? { padding: paddingCss(block.padding) } : {};
});

const dividerStyle = computed(() => {
  const block = dividerBlock.value;
  if (!block) return {};
  return {
    width: `${block.width}%`,
    margin: '0 auto',
    borderTop: `${block.thickness}px solid ${block.color}`,
  };
});

const spacerStyle = computed(() => {
  const block = spacerBlock.value;
  return block ? { height: `${block.height}px` } : {};
});

const htmlStyle = computed(() => {
  const block = htmlBlock.value;
  return block ? { padding: paddingCss(block.padding) } : {};
});

const safeHtml = computed(() => {
  void props.state;
  return htmlBlock.value ? sanitizeRichHtml(htmlBlock.value.content) : '';
});

function customRenderer(block: CustomBlock): ((b: CustomBlock) => string) | undefined {
  for (const tool of props.editor.listTools()) {
    if (tool.name === block.name) return tool.render;
  }
  return undefined;
}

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

async function startEditing() {
  if (!textBlock.value) return;
  editing.value = true;
  props.editor.select({ kind: 'block', id: props.block.id });
  await nextTick();
  const el = textEl.value;
  if (!el) return;
  el.focus();
  try {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
  } catch {
    // Selection API is not available in every test environment.
  }
}

function commitEditing() {
  const block = textBlock.value;
  const el = textEl.value;
  if (!editing.value || !block || !el) return;
  editing.value = false;
  const nextContent = el.innerHTML;
  if (nextContent !== block.content) {
    props.editor.updateBlock(block.id, { content: nextContent });
  }
}
</script>

<template>
  <div v-if="textBlock" class="omb-el omb-el-text">
    <div
      ref="textEl"
      class="omb-text-content"
      :class="{ 'omb-editing': editing }"
      :style="textStyle"
      :contenteditable="editing ? 'true' : 'false'"
      :data-testid="`block-view-${block.id}`"
      v-html="safeText"
      @dblclick.stop="startEditing"
      @blur="commitEditing"
      @keydown.esc.stop="($event.target as HTMLElement).blur()"
    />
  </div>

  <div v-else-if="imageBlock" class="omb-el omb-el-image" :style="imageWrapStyle">
    <a v-if="imageBlock.href" :href="imageBlock.href" target="_blank" rel="noopener" @click.prevent>
      <img :src="imageBlock.src" :alt="imageBlock.alt" :style="imageStyle" draggable="false" />
    </a>
    <img v-else :src="imageBlock.src" :alt="imageBlock.alt" :style="imageStyle" draggable="false" />
  </div>

  <div v-else-if="buttonBlock" class="omb-el omb-el-button" :style="buttonWrapStyle">
    <a :href="buttonBlock.href" :style="buttonStyle" target="_blank" rel="noopener" draggable="false" @click.prevent>
      {{ buttonBlock.text }}
    </a>
  </div>

  <div v-else-if="dividerBlock" class="omb-el omb-el-divider" :style="dividerWrapStyle">
    <div :style="dividerStyle" />
  </div>

  <div v-else-if="spacerBlock" class="omb-el omb-el-spacer" :style="spacerStyle" />

  <div v-else-if="htmlBlock" class="omb-el omb-el-html" :style="htmlStyle" v-html="safeHtml" />

  <div v-else-if="customBlock" class="omb-el omb-el-custom" v-html="safeCustom" />
</template>
