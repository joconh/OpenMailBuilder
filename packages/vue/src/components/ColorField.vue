<script setup lang="ts">
import { computed } from 'vue';
import { colorToHex, formatCssColor, parseCssColor } from '../color.js';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    label?: string;
    placeholder?: string;
    testId?: string;
  }>(),
  { modelValue: '', label: 'Color', placeholder: undefined, testId: undefined },
);
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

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
</script>

<template>
  <div class="omb-color-control">
    <div class="omb-color-row">
      <span class="omb-color-preview" aria-hidden="true">
        <span class="omb-color-preview-fill" :style="previewStyle" />
      </span>
      <input
        type="color"
        :value="hexValue"
        :aria-label="label"
        :data-testid="testId ? `${testId}-picker` : undefined"
        @input="onPickerInput"
      />
      <input
        type="text"
        :value="modelValue"
        :placeholder="placeholder"
        :aria-label="label"
        :data-testid="testId"
        @input="onTextInput"
      />
    </div>
    <div class="omb-alpha-row">
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        :value="alphaPercent"
        :aria-label="`${label} opacity`"
        :data-testid="testId ? `${testId}-alpha` : undefined"
        @input="onAlphaInput"
      />
      <span class="omb-alpha-value">{{ alphaPercent }}%</span>
    </div>
  </div>
</template>
