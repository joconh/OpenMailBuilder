<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import {
  EmailEditor,
  Editor,
  LocalStorageDesignLibrary,
  LocalStorageDesignStore,
  LocalStorageMediaLibrary,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
  MemoryStorage,
  createBrowserEditor,
  propagateBrandChange,
  resolveBrandKit,
  type BuiltInBlockType,
} from '@openmailbuilder/vue';
import '@openmailbuilder/vue/style.css';
import {
  BLOCK_TYPES,
  DIRECTIONS,
  FONTS,
  LOCALES,
  THEMES,
  fitDesign,
  parseSettings,
  serializeSettings,
  toConfig,
  toSnippet,
  type PlaygroundSettings,
} from './settings';

const settings = reactive<PlaygroundSettings>(parseSettings(window.location.hash));
const editor = shallowRef<Editor>();
const generation = ref(0);
const removed = ref(0);
const copied = ref(false);
const panelOpen = ref(true);
const snippet = computed(() => toSnippet(settings));
// Nothing is written to localStorage, so the demo's saved drafts are never touched.
const storage = new MemoryStorage();
const assetBaseUrl = import.meta.env.DEV
  ? new URL(`${import.meta.env.BASE_URL}brand/`, window.location.origin).href
  : undefined;

function build(previous: Editor) {
  const config = { ...toConfig(settings), assetBaseUrl };
  const current = previous.getState().design;
  const rebranded = propagateBrandChange(
    current,
    previous.getBrandKit(),
    resolveBrandKit(config.brandKit, current.brand),
  );
  const fitted = fitDesign(rebranded, config.restrictions ?? {});
  removed.value = fitted.removed;
  editor.value = createBrowserEditor({
    config,
    initialDesign: fitted.design,
    designStore: new LocalStorageDesignStore(storage),
    designLibrary: new LocalStorageDesignLibrary(storage),
    savedRowStore: new LocalStorageSavedRowStore(storage),
    savedBlockStore: new LocalStorageSavedBlockStore(storage),
    templateStore: new LocalStorageTemplateStore(storage),
    versionStore: new LocalStorageVersionHistoryStore(storage),
    mediaLibrary: new LocalStorageMediaLibrary(storage),
  });
  generation.value += 1;
}

watch(settings, () => {
  const hash = serializeSettings(settings);
  const { pathname, search } = window.location;
  window.history.replaceState(null, '', hash ? `#${hash}` : pathname + search);
  copied.value = false;
  if (editor.value) build(editor.value);
});

function onHashChange() {
  Object.assign(settings, parseSettings(window.location.hash));
}

onMounted(async () => {
  window.addEventListener('hashchange', onHashChange);
  const starter = new Editor();
  await starter.loadTemplate('starter-welcome');
  build(starter);
});
onBeforeUnmount(() => window.removeEventListener('hashchange', onHashChange));

function toggleBlock(type: BuiltInBlockType, enabled: boolean) {
  const selected = BLOCK_TYPES.filter((candidate) =>
    candidate === type ? enabled : (settings.blocks ?? BLOCK_TYPES).includes(candidate),
  );
  // At least one block stays available.
  if (!selected.length) return;
  settings.blocks = selected.length === BLOCK_TYPES.length ? null : selected;
}

function setNumber(key: 'buttonRadius' | 'contentWidth' | 'maxRows', param: string, event: Event) {
  const input = event.target as HTMLInputElement;
  settings[key] = parseSettings(`${param}=${input.value}`)[key];
  input.value = String(settings[key] ?? '');
}

// The editor picks desktop or mobile preview from its width, and re-reads it on resize.
async function togglePanel() {
  panelOpen.value = !panelOpen.value;
  await nextTick();
  window.dispatchEvent(new Event('resize'));
}

function textValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}

async function copy() {
  await navigator.clipboard.writeText(snippet.value);
  copied.value = true;
}
</script>

<template>
  <div class="playground" :class="{ 'is-collapsed': !panelOpen }">
    <aside v-show="panelOpen" id="playground-panel" class="playground-panel" aria-label="Playground settings">
      <h1>Playground</h1>
      <p><a href="../">Documentation</a> · <a href="./">Demo</a></p>

      <label>
        Theme
        <select v-model="settings.theme" data-testid="pg-theme">
          <option v-for="theme in THEMES" :key="theme">{{ theme }}</option>
        </select>
      </label>
      <label>
        Language
        <select v-model="settings.locale" data-testid="pg-locale">
          <option v-for="locale in LOCALES" :key="locale">{{ locale }}</option>
        </select>
      </label>
      <label>
        Direction
        <select v-model="settings.direction" data-testid="pg-direction">
          <option v-for="direction in DIRECTIONS" :key="direction">{{ direction }}</option>
        </select>
      </label>
      <label>
        Brand name
        <input :value="settings.brandName" maxlength="40" data-testid="pg-name" @change="settings.brandName = textValue($event)" />
      </label>
      <label>
        Accent color
        <input type="color" :value="settings.accentColor || '#0f766e'" data-testid="pg-accent" @change="settings.accentColor = textValue($event)" />
      </label>

      <h2>Brand kit</h2>
      <label>
        Primary color
        <input type="color" :value="settings.primaryColor || '#0f766e'" data-testid="pg-primary" @change="settings.primaryColor = textValue($event)" />
      </label>
      <label>
        Email font
        <select v-model="settings.fontFamily" data-testid="pg-font">
          <option value="">Default</option>
          <option v-for="font in FONTS" :key="font" :value="font">{{ font.split(',')[0] }}</option>
        </select>
      </label>
      <label>
        Button radius (0–40)
        <input type="number" min="0" max="40" :value="settings.buttonRadius" data-testid="pg-radius" @change="setNumber('buttonRadius', 'radius', $event)" />
      </label>
      <label>
        Email width (320–900)
        <input type="number" min="320" max="900" :value="settings.contentWidth" data-testid="pg-width" @change="setNumber('contentWidth', 'width', $event)" />
      </label>

      <h2>Restrictions</h2>
      <label>
        Maximum rows (1–50)
        <input type="number" min="1" max="50" :value="settings.maxRows" data-testid="pg-rows" @change="setNumber('maxRows', 'rows', $event)" />
      </label>
      <label class="playground-check">
        <input v-model="settings.imageUpload" type="checkbox" data-testid="pg-upload" />
        Allow image uploads
      </label>
      <fieldset>
        <legend>Allowed blocks</legend>
        <label v-for="type in BLOCK_TYPES" :key="type" class="playground-check">
          <input
            type="checkbox"
            :checked="!settings.blocks || settings.blocks.includes(type)"
            :data-testid="`pg-block-${type}`"
            @change="toggleBlock(type, ($event.target as HTMLInputElement).checked)"
          />
          {{ type }}
        </label>
      </fieldset>

      <h2>Code</h2>
      <pre data-testid="pg-code">{{ snippet }}</pre>
      <button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy code' }}</button>
    </aside>

    <main class="playground-editor">
      <button
        type="button"
        class="playground-toggle"
        data-testid="pg-toggle"
        aria-controls="playground-panel"
        :aria-expanded="panelOpen"
        @click="togglePanel"
      >
        {{ panelOpen ? 'Hide settings' : 'Show settings' }}
      </button>
      <p v-if="removed" role="status" class="playground-notice" data-testid="pg-removed">
        Removed {{ removed }} row(s) or block(s) that these restrictions do not allow.
      </p>
      <EmailEditor v-if="editor" :key="generation" :editor="editor" :autosave="false" />
    </main>
  </div>
</template>
