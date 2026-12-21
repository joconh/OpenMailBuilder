<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { Editor, MediaAsset } from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import { formatMessage, useEditorMessages } from '../messages.js';

const props = withDefaults(
  defineProps<{
    editor: Editor;
    title?: string;
    alt?: string;
    teleportTo?: string | HTMLElement;
  }>(),
  { title: undefined, alt: '', teleportTo: 'body' },
);

const emit = defineEmits<{
  (e: 'select', payload: { asset: MediaAsset; alt: string }): void;
  (e: 'close'): void;
}>();

const config = computed(() => props.editor.getConfig());
const messages = useEditorMessages();
const resolvedTitle = computed(() => props.title ?? messages.value.chooseImage);
const allowUpload = computed(() => config.value.restrictions.allowImageUpload !== false);
const themeMode = computed(() => {
  if (config.value.theme !== 'auto') return config.value.theme;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
});

const dialogEl = ref<HTMLElement | null>(null);
const searchEl = ref<HTMLInputElement | null>(null);
const fileInputEl = ref<HTMLInputElement | null>(null);

const assets = ref<MediaAsset[]>([]);
const loading = ref(true);
const error = ref('');
const search = ref('');
const selectedId = ref<string | null>(null);
const altText = ref(props.alt);
const statusWarning = ref('');

const uploadState = ref<'idle' | 'uploading' | 'done' | 'error' | 'canceled'>('idle');
const uploadProgress = ref(0);
const uploadError = ref('');
const lastFile = ref<Blob | null>(null);
const dragActive = ref(false);
const pendingDelete = ref<MediaAsset | null>(null);
const deleting = ref(false);

let activeController: AbortController | null = null;
let uploadToken = 0;
let refreshToken = 0;
let previouslyFocused: HTMLElement | null = null;

const uploading = computed(() => uploadState.value === 'uploading');
const selectedAsset = computed(
  () => assets.value.find((asset) => asset.id === selectedId.value) ?? null,
);

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

async function refreshStatus() {
  try {
    const status = await props.editor.getMediaStatus();
    statusWarning.value = status?.warning ?? '';
  } catch {
    statusWarning.value = '';
  }
}

async function refresh() {
  const token = ++refreshToken;
  loading.value = true;
  error.value = '';
  try {
    const query = search.value.trim();
    const next = await props.editor.listMedia(query ? { search: query } : {});
    if (token !== refreshToken) return;
    assets.value = next;
    if (selectedId.value && !next.some((asset) => asset.id === selectedId.value)) {
      selectedId.value = null;
    }
  } catch (caught) {
    if (token !== refreshToken) return;
    assets.value = [];
    error.value = caught instanceof Error ? caught.message : messages.value.mediaLoadError;
  } finally {
    if (token === refreshToken) loading.value = false;
  }
}

function onSearchInput(event: Event) {
  search.value = inputValue(event);
  void refresh();
}

function selectAsset(asset: MediaAsset, choose = false) {
  selectedId.value = asset.id;
  if (!altText.value.trim() && asset.alt) altText.value = asset.alt;
  if (choose) chooseSelected();
}

function chooseSelected() {
  const asset = selectedAsset.value;
  if (!asset) return;
  emit('select', { asset, alt: altText.value.trim() });
}

function openFilePicker() {
  if (!allowUpload.value || uploading.value) return;
  fileInputEl.value?.click();
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void startUpload(file);
}

function onDrop(event: DragEvent) {
  dragActive.value = false;
  if (uploading.value) return;
  const file = event.dataTransfer?.files?.[0];
  if (file) void startUpload(file);
}

function isAbortError(caught: unknown): boolean {
  return (
    (caught instanceof Error && caught.name === 'AbortError') ||
    (typeof caught === 'object' &&
      caught !== null &&
      (caught as { name?: string }).name === 'AbortError')
  );
}

async function startUpload(file: Blob) {
  if (uploading.value) return;
  const token = ++uploadToken;
  lastFile.value = file;
  uploadError.value = '';
  uploadProgress.value = 0;
  uploadState.value = 'uploading';
  const controller = new AbortController();
  activeController = controller;
  try {
    const asset = await props.editor.uploadMedia(file, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (token !== uploadToken) return;
        const next =
          progress.percent ??
          (progress.total && progress.total > 0
            ? Math.round((progress.loaded / progress.total) * 100)
            : 0);
        uploadProgress.value = Math.min(100, Math.max(0, Number.isFinite(next) ? next : 0));
      },
    });
    if (token !== uploadToken || controller.signal.aborted) return;
    uploadProgress.value = 100;
    uploadState.value = 'done';
    search.value = '';
    selectedId.value = asset.id;
    if (!altText.value.trim() && asset.alt) altText.value = asset.alt;
    await refresh();
    await refreshStatus();
  } catch (caught) {
    if (token !== uploadToken) return;
    if (controller.signal.aborted || isAbortError(caught)) {
      uploadState.value = 'canceled';
      uploadProgress.value = 0;
    } else {
      uploadState.value = 'error';
      uploadError.value = caught instanceof Error ? caught.message : messages.value.uploadFailed;
    }
  } finally {
    if (token === uploadToken) activeController = null;
  }
}

function cancelUpload() {
  if (!activeController) return;
  uploadToken++;
  activeController.abort();
  activeController = null;
  uploadState.value = 'canceled';
  uploadProgress.value = 0;
}

function retryUpload() {
  if (lastFile.value) void startUpload(lastFile.value);
}

function askDelete(asset: MediaAsset) {
  pendingDelete.value = asset;
}

async function confirmDelete() {
  const asset = pendingDelete.value;
  if (!asset || deleting.value) return;
  deleting.value = true;
  error.value = '';
  try {
    await props.editor.deleteMedia(asset.id);
    pendingDelete.value = null;
    if (selectedId.value === asset.id) selectedId.value = null;
    await refresh();
    await refreshStatus();
    await nextTick();
    searchEl.value?.focus();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : messages.value.mediaDeleteError;
  } finally {
    deleting.value = false;
  }
}

function focusableElements(): HTMLElement[] {
  const container = dialogEl.value;
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (pendingDelete.value) {
      pendingDelete.value = null;
      return;
    }
    requestClose();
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
    event.preventDefault();
    event.stopPropagation();
    if (!active || active === first || !dialogEl.value?.contains(active)) last.focus();
    else {
      const index = focusables.indexOf(active);
      focusables[index <= 0 ? focusables.length - 1 : index - 1]!.focus();
    }
  } else {
    event.preventDefault();
    event.stopPropagation();
    if (!active || active === last || !dialogEl.value?.contains(active)) first.focus();
    else {
      const index = focusables.indexOf(active);
      focusables[index === -1 || index === focusables.length - 1 ? 0 : index + 1]!.focus();
    }
  }
}

function requestClose() {
  if (activeController) {
    uploadToken++;
    activeController.abort();
    activeController = null;
  }
  emit('close');
}

onMounted(async () => {
  previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  window.addEventListener('keydown', onKeydown, true);
  await nextTick();
  const initial = searchEl.value ?? dialogEl.value;
  initial?.focus();
  await refresh();
  await refreshStatus();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true);
  if (activeController) {
    uploadToken++;
    activeController.abort();
    activeController = null;
  }
  refreshToken++;
  if (previouslyFocused?.isConnected) previouslyFocused.focus();
});
</script>

<template>
  <Teleport :to="teleportTo">
    <div
      class="omb-shell omb-media-portal"
      :class="`is-theme-${themeMode}`"
      :data-theme="config.theme"
    >
      <div class="omb-modal-backdrop" @click.self="requestClose">
        <div
          ref="dialogEl"
          class="omb-modal omb-media-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="omb-media-title"
          tabindex="-1"
          data-testid="media-dialog"
          @keydown="onKeydown"
        >
          <header class="omb-modal-head">
            <div>
              <h2 id="omb-media-title">{{ resolvedTitle }}</h2>
              <p class="omb-panel-hint">{{ messages.chooseImageHint }}</p>
            </div>
            <button
              type="button"
              class="omb-icon-btn"
              :aria-label="messages.close"
              data-testid="media-close"
              @click="requestClose"
            >
              <AppIcon name="close" :size="16" />
            </button>
          </header>

          <div class="omb-modal-body omb-media-body">
            <div
              v-if="statusWarning"
              class="omb-media-warning"
              role="status"
              data-testid="media-storage-warning"
            >
              {{ statusWarning }}
            </div>

            <div class="omb-media-toolbar">
              <label class="omb-media-search">
                <span class="omb-sr-only">{{ messages.searchMedia }}</span>
                <input
                  ref="searchEl"
                  type="search"
                  :value="search"
                  :placeholder="messages.searchImages"
                  :aria-label="messages.searchMedia"
                  data-testid="media-search"
                  @input="onSearchInput"
                />
              </label>
              <button
                v-if="allowUpload"
                type="button"
                class="omb-btn omb-btn-primary"
                data-testid="media-upload-btn"
                :disabled="uploading"
                @click="openFilePicker"
              >
                <AppIcon name="upload" :size="15" />
                {{ messages.uploadImage }}
              </button>
              <input
                v-if="allowUpload"
                ref="fileInputEl"
                type="file"
                accept="image/*"
                class="omb-media-file-input"
                tabindex="-1"
                aria-hidden="true"
                data-testid="media-upload-input"
                @change="onFileChange"
              />
            </div>

            <div
              v-if="allowUpload"
              class="omb-media-dropzone"
              :class="{ 'is-dragging': dragActive, 'is-uploading': uploading }"
              data-testid="media-dropzone"
              @dragenter.prevent="dragActive = true"
              @dragover.prevent="dragActive = true"
              @dragleave.prevent="dragActive = false"
              @drop.prevent="onDrop"
            >
              <AppIcon name="upload" :size="20" />
              <p>{{ messages.dropImageHint }}</p>
            </div>

            <div v-if="uploading" class="omb-media-progress-wrap">
              <div
                class="omb-media-progress"
                role="progressbar"
                :aria-label="messages.imageUploadProgress"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="uploadProgress"
                data-testid="media-upload-progress"
              >
                <div class="omb-media-progress-bar" :style="{ width: `${uploadProgress}%` }" />
              </div>
              <span class="omb-media-progress-label">{{ uploadProgress }}%</span>
              <button
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="media-upload-cancel"
                @click="cancelUpload"
              >
                {{ messages.cancel }}
              </button>
            </div>
            <div
              v-else-if="uploadState === 'canceled' || uploadState === 'error'"
              class="omb-media-upload-result"
            >
              <p
                v-if="uploadState === 'canceled'"
                class="omb-panel-hint"
                role="status"
                data-testid="media-upload-canceled"
              >
                {{ messages.uploadCanceled }}
              </p>
              <p v-else class="omb-error" role="alert" data-testid="media-upload-error">
                {{ uploadError }}
              </p>
              <button
                v-if="lastFile"
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="media-upload-retry"
                @click="retryUpload"
              >
                {{ messages.retry }}
              </button>
            </div>

            <p v-if="error" class="omb-error" role="alert" data-testid="media-error">{{ error }}</p>
            <p v-if="loading" class="omb-media-state" role="status" data-testid="media-loading">
              {{ messages.loadingLibrary }}
            </p>
            <p
              v-else-if="!error && assets.length === 0"
              class="omb-media-state"
              data-testid="media-empty"
            >
              {{
                search.trim()
                  ? messages.noImagesMatch
                  : messages.noImagesYet
              }}
            </p>
            <ul v-else-if="assets.length > 0" class="omb-media-grid" data-testid="media-grid">
              <li v-for="asset in assets" :key="asset.id" class="omb-media-item">
                <button
                  type="button"
                  class="omb-media-asset"
                  :class="{ 'is-selected': asset.id === selectedId }"
                  :aria-pressed="asset.id === selectedId"
                  :data-testid="`media-asset-${asset.id}`"
                  @click="selectAsset(asset)"
                  @dblclick="selectAsset(asset, true)"
                >
                  <span class="omb-media-thumb">
                    <img :src="asset.url" :alt="asset.alt ?? asset.name" loading="lazy" />
                  </span>
                  <span class="omb-media-name">{{ asset.name }}</span>
                  <span v-if="asset.width && asset.height" class="omb-media-meta">
                    {{ asset.width }} × {{ asset.height }}
                  </span>
                  <span v-else-if="asset.size" class="omb-media-meta">
                    {{ formatBytes(asset.size) }}
                  </span>
                </button>
                <button
                  type="button"
                  class="omb-icon-btn omb-media-delete"
                  :aria-label="formatMessage(messages.deleteAsset, { name: asset.name })"
                  :data-testid="`media-delete-${asset.id}`"
                  @click.stop="askDelete(asset)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </li>
            </ul>

            <div
              v-if="pendingDelete"
              class="omb-media-confirm"
              role="alertdialog"
              aria-labelledby="omb-media-delete-title"
              data-testid="media-delete-confirm-panel"
            >
              <p id="omb-media-delete-title">
                {{ formatMessage(messages.mediaDeleteConfirm, { name: pendingDelete.name }) }}
              </p>
              <div class="omb-media-confirm-actions">
                <button
                  type="button"
                  class="omb-btn omb-btn-small"
                  data-testid="media-delete-cancel"
                  @click="pendingDelete = null"
                >
                  {{ messages.cancel }}
                </button>
                <button
                  type="button"
                  class="omb-btn omb-btn-danger omb-btn-small"
                  data-testid="media-delete-confirm"
                  :disabled="deleting"
                  @click="confirmDelete"
                >
                  {{ messages.delete }}
                </button>
              </div>
            </div>
          </div>

          <footer class="omb-modal-foot omb-media-foot">
            <label class="omb-field omb-media-alt">
              <span>{{ messages.mediaAltLabel }}</span>
              <input
                type="text"
                :value="altText"
                :placeholder="messages.mediaAltPlaceholder"
                data-testid="media-alt-input"
                @input="altText = inputValue($event)"
              />
              <small class="omb-panel-hint">
                {{ messages.mediaAltHelp }}
              </small>
            </label>
            <div class="omb-media-foot-actions">
              <button
                type="button"
                class="omb-btn"
                data-testid="media-cancel"
                @click="requestClose"
              >
                {{ messages.cancel }}
              </button>
              <button
                type="button"
                class="omb-btn omb-btn-primary"
                data-testid="media-use-btn"
                :disabled="!selectedAsset"
                @click="chooseSelected"
              >
                {{ messages.useImage }}
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  </Teleport>
</template>
