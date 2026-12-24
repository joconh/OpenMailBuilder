<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import ColorField from './ColorField.vue';
import LinkEditor from './LinkEditor.vue';
import {
  activeTextBlockId,
  applyClearFormattingCommand,
  applyTextAlignCommand,
  applyTextBackgroundColorCommand,
  applyTextColorCommand,
  applyTextDirectionCommand,
  applyTextFontSizeCommand,
  applyTextFormatCommand,
  applyTextLinkCommand,
  applyTextListCommand,
  currentTextLink,
  removeTextLinkCommand,
  textFormatState,
  type TextBlockFormat,
} from '../textEditing.js';
import type { LinkTarget, TextDirection, TextFormat } from '@openmailbuilder/core';
import { useEditorMessages } from '../messages.js';

const props = defineProps<{ blockId: string }>();
const messages = useEditorMessages();

const linkOpen = ref(false);
const toolbarEl = ref<HTMLElement | null>(null);
const linkButtonEl = ref<HTMLButtonElement | null>(null);

function closeLink(restoreFocus = false) {
  linkOpen.value = false;
  if (restoreFocus) linkButtonEl.value?.focus();
}

function onDocumentPointerDown(event: Event) {
  if (!linkOpen.value) return;
  const target = event.target as Node | null;
  if (target && toolbarEl.value?.contains(target)) return;
  closeLink();
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && linkOpen.value) {
    event.preventDefault();
    event.stopPropagation();
    closeLink(true);
  }
}

watch(linkOpen, (open) => {
  if (typeof document === 'undefined') return;
  if (open) {
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    document.addEventListener('click', onDocumentPointerDown, true);
    document.addEventListener('keydown', onDocumentKeydown, true);
  } else {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    document.removeEventListener('click', onDocumentPointerDown, true);
    document.removeEventListener('keydown', onDocumentKeydown, true);
  }
});

onBeforeUnmount(() => {
  if (typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', onDocumentPointerDown, true);
  document.removeEventListener('click', onDocumentPointerDown, true);
  document.removeEventListener('keydown', onDocumentKeydown, true);
});

const directionOptions = computed<Array<{ value: '' | TextDirection; label: string }>>(() => {
  const copy = messages.value;
  return [
    { value: '', label: copy.default },
    { value: 'ltr', label: copy.directionLtr },
    { value: 'rtl', label: copy.directionRtl },
    { value: 'auto', label: copy.directionAuto },
  ];
});

const blockTypeOptions = computed<Array<{ value: TextBlockFormat; label: string }>>(() => {
  const copy = messages.value;
  return [
    { value: 'p', label: copy.paragraph },
    { value: 'h1', label: copy.heading1 },
    { value: 'h2', label: copy.heading2 },
    { value: 'h3', label: copy.heading3 },
    { value: 'h4', label: copy.heading4 },
    { value: 'h5', label: copy.heading5 },
    { value: 'h6', label: copy.heading6 },
  ];
});

// Safari does not focus clicked buttons, so the text would blur and close the toolbar first.
function keepFocus(event: MouseEvent) {
  if ((event.target as Element).closest('button')) event.preventDefault();
}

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

function onDirectionChange(event: Event) {
  if (!guard()) return;
  const value = (event.target as HTMLSelectElement).value;
  applyTextDirectionCommand(value === '' ? undefined : (value as TextDirection));
}

function onList(tag: 'ul' | 'ol') {
  if (!guard()) return;
  applyTextListCommand(tag);
}

const linkDraft = ref<{ href: string; target: LinkTarget; noFollow: boolean }>({
  href: '',
  target: '_blank',
  noFollow: false,
});

function toggleLink() {
  if (!linkOpen.value) {
    const existing = currentTextLink();
    linkDraft.value = existing ?? { href: '', target: '_blank', noFollow: false };
  }
  linkOpen.value = !linkOpen.value;
}

function removeLink() {
  if (!guard()) return;
  if (!removeTextLinkCommand()) return;
  linkOpen.value = false;
}

function applyLink(payload: { url: string; target: LinkTarget; noFollow: boolean }) {
  if (!guard()) return;
  if (!applyTextLinkCommand(payload.url, payload.target, payload.noFollow)) return;
  linkOpen.value = false;
}

function clearFormatting() {
  if (!guard()) return;
  applyClearFormattingCommand();
}
</script>

<template>
  <div
    ref="toolbarEl"
    class="omb-inline-toolbar"
    role="toolbar"
    :aria-label="messages.inlineTextFormatting"
    data-testid="inline-text-toolbar"
    @mousedown="keepFocus"
  >
    <select
      class="omb-inline-select"
      :value="textFormatState.blockType"
      :aria-label="messages.textStyle"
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
      :aria-label="messages.fontSize"
      data-testid="inline-font-size"
      @input="onFontSizeInput"
    />
    <select
      class="omb-inline-select omb-inline-direction"
      :value="textFormatState.direction ?? ''"
      :aria-label="messages.direction"
      :title="messages.direction"
      data-testid="inline-direction"
      @change="onDirectionChange"
    >
      <option v-for="option in directionOptions" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <span class="omb-inline-sep" />
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.bold }"
      :aria-pressed="textFormatState.bold"
      :title="messages.bold"
      :aria-label="messages.bold"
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
      :title="messages.italic"
      :aria-label="messages.italic"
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
      :title="messages.underline"
      :aria-label="messages.underline"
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
      :title="messages.strikethrough"
      :aria-label="messages.strikethrough"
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
      :title="messages.superscript"
      :aria-label="messages.superscript"
      data-testid="inline-format-superscript"
      @mousedown.prevent
      @click="runFormat('superscript')"
    >
      <span class="omb-glyph-superscript" aria-hidden="true" />
    </button>
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.subscript }"
      :aria-pressed="textFormatState.subscript"
      :title="messages.subscript"
      :aria-label="messages.subscript"
      data-testid="inline-format-subscript"
      @mousedown.prevent
      @click="runFormat('subscript')"
    >
      <span class="omb-glyph-subscript" aria-hidden="true" />
    </button>
    <span class="omb-inline-sep" />
    <button
      type="button"
      class="omb-inline-btn"
      :class="{ active: textFormatState.align === 'left' }"
      :aria-pressed="textFormatState.align === 'left'"
      :title="messages.alignLeft"
      :aria-label="messages.alignLeft"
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
      :title="messages.alignCenter"
      :aria-label="messages.alignCenter"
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
      :title="messages.alignRight"
      :aria-label="messages.alignRight"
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
      :title="messages.bulletedList"
      :aria-label="messages.bulletedList"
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
      :title="messages.numberedList"
      :aria-label="messages.numberedList"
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
      :label="messages.textColor"
      test-id="inline-color"
      @update:model-value="onTextColor"
    />
    <div class="omb-inline-color-mark" :title="messages.textBackgroundColor">
      <ColorField
        compact
        :model-value="textFormatState.backgroundColor"
        :label="messages.textBackgroundColor"
        test-id="inline-highlight"
        @update:model-value="onBackgroundColor"
      />
    </div>
    <div class="omb-inline-link-wrap">
      <button
        ref="linkButtonEl"
        type="button"
        class="omb-inline-btn"
        :class="{ active: linkOpen }"
        :aria-expanded="linkOpen"
        aria-haspopup="dialog"
        :title="messages.link"
        :aria-label="messages.link"
        data-testid="inline-format-link"
        @mousedown.prevent
        @click="toggleLink"
      >
        <AppIcon name="link" :size="14" />
      </button>
      <div v-if="linkOpen" class="omb-inline-link-popover" data-testid="inline-link-popover">
        <LinkEditor
          compact
          show-action
          :action-label="messages.apply"
          test-id-prefix="inline-link"
          url-test-id="inline-link-input"
          button-test-id="inline-link-apply"
          :model-value="linkDraft.href"
          :target-value="linkDraft.target"
          :no-follow="linkDraft.noFollow"
          :show-remove="Boolean(linkDraft.href)"
          remove-test-id="inline-link-remove"
          @submit="applyLink"
          @remove="removeLink"
        />
      </div>
    </div>
    <button
      type="button"
      class="omb-inline-btn"
      :title="messages.clearFormatting"
      :aria-label="messages.clearFormatting"
      data-testid="inline-clear-format"
      @mousedown.prevent
      @click="clearFormatting"
    >
      <AppIcon name="clearFormat" :size="14" />
    </button>
  </div>
</template>
