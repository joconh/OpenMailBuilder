<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { ConfirmActionRequest } from '../confirm.js';
import { useEditorMessages } from '../messages.js';

const props = defineProps<{ request: ConfirmActionRequest }>();
const emit = defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>();
const messages = useEditorMessages();

const dialogEl = ref<HTMLElement | null>(null);
let previouslyFocused: HTMLElement | null = null;

function focusableElements(): HTMLElement[] {
  const container = dialogEl.value;
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    emit('cancel');
    return;
  }
  if (event.key !== 'Tab') return;
  const focusables = focusableElements();
  if (focusables.length === 0) {
    event.preventDefault();
    dialogEl.value?.focus();
    return;
  }
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (event.shiftKey) {
    if (!active || active === first || !dialogEl.value?.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (!active || active === last || !dialogEl.value?.contains(active)) {
    event.preventDefault();
    first.focus();
  }
  event.stopPropagation();
}

onMounted(async () => {
  previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  await nextTick();
  const cancel = dialogEl.value?.querySelector<HTMLElement>('[data-testid="confirm-cancel"]');
  (cancel ?? dialogEl.value)?.focus();
});

onBeforeUnmount(() => {
  previouslyFocused?.focus?.();
  previouslyFocused = null;
});

void props;
</script>

<template>
  <div class="omb-confirm-backdrop" @click.self="emit('cancel')">
    <div
      ref="dialogEl"
      class="omb-confirm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="omb-confirm-title"
      aria-describedby="omb-confirm-message"
      tabindex="-1"
      data-testid="confirm-dialog"
      @keydown="onKeydown"
    >
      <h2 id="omb-confirm-title">{{ request.title }}</h2>
      <p id="omb-confirm-message">{{ request.message }}</p>
      <div class="omb-confirm-actions">
        <button
          type="button"
          class="omb-btn"
          data-testid="confirm-cancel"
          @click="emit('cancel')"
        >
          {{ request.cancelLabel ?? messages.cancel }}
        </button>
        <button
          type="button"
          class="omb-btn"
          :class="request.tone === 'danger' ? 'omb-btn-danger' : 'omb-btn-primary'"
          data-testid="confirm-accept"
          @click="emit('confirm')"
        >
          {{ request.confirmLabel ?? messages.confirm }}
        </button>
      </div>
    </div>
  </div>
</template>
