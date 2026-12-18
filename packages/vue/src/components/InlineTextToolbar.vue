<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from './AppIcon.vue';
import ColorField from './ColorField.vue';
import {
  activeTextBlockId,
  applyClearFormattingCommand,
  applyTextAlignCommand,
  applyTextBackgroundColorCommand,
  applyTextColorCommand,
  applyTextFontSizeCommand,
  applyTextFormatCommand,
  applyTextLinkCommand,
  applyTextListCommand,
  inlineToolbarPosition,
  textFormatState,
  type TextBlockFormat,
} from '../textEditing.js';
import type { TextFormat } from '@openmailbuilder/core';

const props = defineProps<{ blockId: string }>();

const linkOpen = ref(false);
const linkUrl = ref('');

const toolbarStyle = computed(() => ({
  top: `${inlineToolbarPosition.top}px`,
  left: `${inlineToolbarPosition.left}px`,
  transform: inlineToolbarPosition.below ? 'none' : 'translateY(-100%)',
}));

const blockTypeOptions: Array<{ value: TextBlockFormat; label: string }> = [
  { value: 'p', label: 'Paragraph' },
  { value: 'h1', label: 'Heading 1' },
  { value: 'h2', label: 'Heading 2' },
  { value: 'h3', label: 'Heading 3' },
  { value: 'h4', label: 'Heading 4' },
  { value: 'h5', label: 'Heading 5' },
  { value: 'h6', label: 'Heading 6' },
];

function guard(): boolean {
  return activeTextBlockId.value === props.blockId;
}

function runFormat(format: TextFormat) {
  if (!guard()) return;
  applyTextFormatCommand(format);
}

function onBlockTypeChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value as TextBlockFormat;
  runFormat(value === 'p' ? 'paragraph' : value);
}

function onFontSizeInput(event: Event) {
  if (!guard()) return;
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value) && value >= 8 && value <= 96) applyTextFontSizeCommand(value);
}

function onTextColor(value: string) {
  if (!guard()) return;
  applyTextColorCommand(value);
}

function onBackgroundColor(value: string) {
  if (!guard()) return;
  applyTextBackgroundColorCommand(value);
}

function onAlign(align: 'left' | 'center' | 'right') {
  if (!guard()) return;
  applyTextAlignCommand(align);
}

function onList(tag: 'ul' | 'ol') {
  if (!guard()) return;
  applyTextListCommand(tag);
}

function toggleLink() {
  linkOpen.value = !linkOpen.value;
  if (!linkOpen.value) linkUrl.value = '';
}

function applyLink() {
  if (!guard()) return;
  const url = linkUrl.value.trim();
  if (!url) return;
  if (!applyTextLinkCommand(url)) return;
  linkOpen.value = false;
  linkUrl.value = '';
}

function clearFormatting() {
  if (!guard()) return;
  applyClearFormattingCommand();
}
</script>

<template>
  <div
    class="omb-inline-toolbar"
    :class="{ 'is-below': inlineToolbarPosition.below }"
    :style="toolbarStyle"
    role="toolbar"
    aria-label="Inline text formatting"
    data-testid="inline-text-toolbar"
  >
    <select
      class="omb-inline-select"
      :value="textFormatState.blockType"
      aria-label="Text style"
      data-testid="inline-block-type"
      @change="onBlockTypeChange"
    >
      <option v-for="option in blockTypeOptions" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <input
      class="omb-inline-size"
      type="number"
      min="8"
      max="96"
      step="1"
      :value="textFormatState.fontSize"
      aria-label="Font size"
      data-testid="inline-font-size"
      @input="onFontSizeInput"
    />
    <span class="omb-inline-sep" />
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.bold }"
      :aria-pressed="textFormatState.bold"
      title="Bold"
      aria-label="Bold"
      data-testid="inline-format-bold"
      @mousedown.prevent
      @click="runFormat('bold')"
    >
      <strong>B</strong>
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.italic }"
      :aria-pressed="textFormatState.italic"
      title="Italic"
      aria-label="Italic"
      data-testid="inline-format-italic"
      @mousedown.prevent
      @click="runFormat('italic')"
    >
      <em>I</em>
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.underline }"
      :aria-pressed="textFormatState.underline"
      title="Underline"
      aria-label="Underline"
      data-testid="inline-format-underline"
      @mousedown.prevent
      @click="runFormat('underline')"
    >
      <u>U</u>
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.strikethrough }"
      :aria-pressed="textFormatState.strikethrough"
      title="Strikethrough"
      aria-label="Strikethrough"
      data-testid="inline-format-strikethrough"
      @mousedown.prevent
      @click="runFormat('strikethrough')"
    >
      <s>S</s>
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.superscript }"
      :aria-pressed="textFormatState.superscript"
      title="Superscript"
      aria-label="Superscript"
      data-testid="inline-format-superscript"
      @mousedown.prevent
      @click="runFormat('superscript')"
    >
      x²
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.subscript }"
      :aria-pressed="textFormatState.subscript"
      title="Subscript"
      aria-label="Subscript"
      data-testid="inline-format-subscript"
      @mousedown.prevent
      @click="runFormat('subscript')"
    >
      x₂
    </button>
    <span class="omb-inline-sep" />
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.align === 'left' }"
      :aria-pressed="textFormatState.align === 'left'"
      title="Align left"
      aria-label="Align left"
      data-testid="inline-align-left"
      @mousedown.prevent
      @click="onAlign('left')"
    >
      <AppIcon name="alignLeft" :size="14" />
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.align === 'center' }"
      :aria-pressed="textFormatState.align === 'center'"
      title="Align center"
      aria-label="Align center"
      data-testid="inline-align-center"
      @mousedown.prevent
      @click="onAlign('center')"
    >
      <AppIcon name="alignCenter" :size="14" />
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.align === 'right' }"
      :aria-pressed="textFormatState.align === 'right'"
      title="Align right"
      aria-label="Align right"
      data-testid="inline-align-right"
      @mousedown.prevent
      @click="onAlign('right')"
    >
      <AppIcon name="alignRight" :size="14" />
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.list === 'ul' }"
      :aria-pressed="textFormatState.list === 'ul'"
      title="Bulleted list"
      aria-label="Bulleted list"
      data-testid="inline-list-ul"
      @mousedown.prevent
      @click="onList('ul')"
    >
      <AppIcon name="listUl" :size="14" />
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.list === 'ol' }"
      :aria-pressed="textFormatState.list === 'ol'"
      title="Numbered list"
      aria-label="Numbered list"
      data-testid="inline-list-ol"
      @mousedown.prevent
      @click="onList('ol')"
    >
      <AppIcon name="listOl" :size="14" />
    </button>
    <span class="omb-inline-sep" />
    <ColorField
      compact
      :model-value="textFormatState.color"
      label="Text color"
      test-id="inline-color"
      @update:model-value="onTextColor"
    />
    <div class="omb-inline-color-mark" title="Text background color">
      <ColorField
        compact
        :model-value="textFormatState.backgroundColor"
        label="Text background color"
        test-id="inline-highlight"
        @update:model-value="onBackgroundColor"
      />
    </div>
    <div class="omb-inline-link-wrap">
      <button
        type="button"
        class="omb-inline-btn"
        :class="{ active: linkOpen }"
        title="Link"
        aria-label="Link"
        data-testid="inline-format-link"
        @mousedown.prevent
        @click="toggleLink"
      >
        <AppIcon name="link" :size="14" />
      </button>
      <form
        v-if="linkOpen"
        class="omb-inline-link-popover"
        data-testid="inline-link-popover"
        @submit.prevent="applyLink"
      >
        <input
          v-model="linkUrl"
          type="text"
          placeholder="https://example.com"
          aria-label="Link URL"
          data-testid="inline-link-input"
        />
        <button type="submit" class="omb-inline-btn is-primary" data-testid="inline-link-apply">Apply</button>
      </form>
    </div>
    <button
      type="button"
      class="omb-inline-btn"
      title="Clear formatting"
      aria-label="Clear formatting"
      data-testid="inline-clear-format"
      @mousedown.prevent
      @click="clearFormatting"
    >
      <AppIcon name="clearFormat" :size="14" />
    </button>
  </div>
</template>
