<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import AppIcon from './AppIcon.vue';

const props = withDefaults(
  defineProps<{
    title: string;
    sectionId?: string;
    defaultOpen?: boolean;
    hint?: string;
    testId?: string;
  }>(),
  { sectionId: undefined, defaultOpen: true, hint: undefined, testId: undefined },
);

const sharedState = inject<Record<string, boolean> | null>('ombInspectorSections', null);
const localOpen = ref(props.defaultOpen);
const stateKey = computed(() => props.sectionId ?? props.title);
const isOpen = computed(() =>
  sharedState ? (sharedState[stateKey.value] ?? props.defaultOpen) : localOpen.value,
);

function onToggle(event: Event) {
  const next = (event.target as HTMLDetailsElement).open;
  if (sharedState) sharedState[stateKey.value] = next;
  else localOpen.value = next;
}
</script>

<template>
  <details
    class="omb-inspector-section"
    :open="isOpen"
    :data-testid="testId ?? `section-${sectionId ?? title.toLowerCase()}`"
    @toggle="onToggle"
  >
    <summary class="omb-inspector-summary">
      <span class="omb-inspector-title">{{ title }}</span>
      <span v-if="hint" class="omb-inspector-hint">{{ hint }}</span>
      <AppIcon name="chevronDown" :size="14" class="omb-inspector-chevron" />
    </summary>
    <div class="omb-inspector-body">
      <slot />
    </div>
  </details>
</template>
