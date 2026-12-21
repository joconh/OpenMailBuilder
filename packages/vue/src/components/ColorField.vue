<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { colorToHex, formatCssColor, parseCssColor } from '../color.js';
import { formatMessage, useEditorMessages } from '../messages.js';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    label?: string;
    placeholder?: string;
    testId?: string;
    compact?: boolean;
  }>(),
  { modelValue: '', label: undefined, placeholder: undefined, testId: undefined, compact: false },
);
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();
const messages = useEditorMessages();
const resolvedLabel = computed(() => props.label ?? messages.value.color);

const rootEl = ref<HTMLElement | null>(null);
const open = ref(false);

const parsed = computed(() => parseCssColor(props.modelValue));
const hexValue = computed(() => colorToHex(parsed.value));
const alphaPercent = computed(() => Math.round(parsed.value.a * 100));
const previewStyle = computed(() => ({
  backgroundColor: `rgba(${Math.round(parsed.value.r)}, ${Math.round(parsed.value.g)}, ${Math.round(parsed.value.b)}, ${parsed.value.a})`,
}));

function emitColor(hex: string, alpha: number) {
  emit('update:modelValue', formatCssColor({ ...parseCssColor(hex), a: alpha }));
}

function onPickerInput(event: Event) {
  const hex = (event.target as HTMLInputElement).value;
  emitColor(hex, parsed.value.a);
}

function onAlphaInput(event: Event) {
  const alpha = Number((event.target as HTMLInputElement).value) / 100;
  emit('update:modelValue', formatCssColor({ ...parsed.value, a: alpha }));
}

function onTextInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value);
}

function closePopover() {
  open.value = false;
}

function onDocumentPointer(event: Event) {
  if (!open.value) return;
  const root = rootEl.value;
  if (root && !root.contains(event.target as Node)) closePopover();
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closePopover();
}

watch(
  open,
  (isOpen) => {
    if (typeof document === 'undefined') return;
    if (isOpen) {
      document.addEventListener('pointerdown', onDocumentPointer);
      document.addEventListener('click', onDocumentPointer);
      document.addEventListener('keydown', onDocumentKeydown);
    } else {
      document.removeEventListener('pointerdown', onDocumentPointer);
      document.removeEventListener('click', onDocumentPointer);
      document.removeEventListener('keydown', onDocumentKeydown);
    }
  },
  { flush: 'sync' },
);

onBeforeUnmount(() => {
  if (typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', onDocumentPointer);
  document.removeEventListener('click', onDocumentPointer);
  document.removeEventListener('keydown', onDocumentKeydown);
});
</script>

<template>
  <div ref="rootEl" class="omb-color-control" :class="{ 'is-compact': compact }">
    <div class="omb-color-row">
      <button
        type="button"
        class="omb-color-preview"
        :class="{ 'is-open': open }"
        :aria-label="formatMessage(messages.colorPicker, { label: resolvedLabel })"
        :aria-expanded="open"
        aria-haspopup="dialog"
        :data-testid="testId ? `${testId}-swatch` : undefined"
        @click="open = !open"
      >
        <span class="omb-color-preview-fill" :style="previewStyle" />
      </button>
      <input
        type="text"
        :value="modelValue"
        :placeholder="placeholder"
        :aria-label="resolvedLabel"
        :data-testid="testId"
        @input="onTextInput"
      />
    </div>
    <div
      v-if="open"
      class="omb-color-popover"
      role="dialog"
      :aria-label="formatMessage(messages.colorPicker, { label: resolvedLabel })"
      :data-testid="testId ? `${testId}-popover` : undefined"
    >
      <div class="omb-color-popover-head">
        <span>{{ messages.color }}</span>
        <span class="omb-color-code">{{ hexValue }}</span>
      </div>
      <input
        type="color"
        :value="hexValue"
        :aria-label="resolvedLabel"
        :data-testid="testId ? `${testId}-picker` : undefined"
        @input="onPickerInput"
      />
      <div class="omb-alpha-row">
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          :value="alphaPercent"
          :aria-label="formatMessage(messages.colorOpacity, { label: resolvedLabel })"
          :data-testid="testId ? `${testId}-alpha` : undefined"
          @input="onAlphaInput"
        />
        <span class="omb-alpha-value">{{ alphaPercent }}%</span>
      </div>
    </div>
  </div>
</template>
