<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  collectConditionFields,
  collectMergeTags,
  createEmptyDesign,
  createRow,
  findBlock,
  parseDesignJson,
  validateDesignImport,
  renderEmailHtml,
  type AuditIssue,
  type CustomBlock,
  type CustomToolDefinition,
  type Design,
  type DesignLibraryItem,
  type DesignVersion,
  type Editor,
  type SavedBlock,
  type SavedRow,
  type Template,
} from '@openmailbuilder/core';
import { copyToClipboard, downloadTextFile } from '@openmailbuilder/dom';
import AppIcon from './AppIcon.vue';
import BlocksPanel from './BlocksPanel.vue';
import LayersPanel from './LayersPanel.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import CodeViewer from './CodeViewer.vue';
import EmailCanvas from './EmailCanvas.vue';
import PropertiesPanel from './PropertiesPanel.vue';
import { createBrowserEditor } from '../createBrowserEditor.js';
import { designHasWork, type ConfirmActionHandler, type ConfirmActionRequest } from '../confirm.js';
import type { AutosaveState, AutosaveStatus } from '../autosave.js';
import { useEditorState } from '../useEditorState.js';

const props = withDefaults(
  defineProps<{
    editor?: Editor;
    customTools?: CustomToolDefinition[];
    brand?: boolean;
    autosave?: boolean;
    autosaveDelay?: number;
    confirmAction?: ConfirmActionHandler;
    closeOnBackdrop?: boolean;
  }>(),
  { brand: true, autosave: true, autosaveDelay: 800, closeOnBackdrop: true },
);
const emit = defineEmits<{
  (e: 'ready', editor: Editor): void;
  (e: 'autosave-change', status: AutosaveStatus): void;
}>();

const editor = props.editor ?? createBrowserEditor();
for (const tool of props.customTools ?? []) {
  if (!editor.listTools().some((registered) => registered.name === tool.name)) {
    editor.registerTool(tool);
  }
}

const state = useEditorState(editor);
emit('ready', editor);

const config = editor.getConfig();
const messages = config.messages;
const brandName = computed(() => config.branding.name ?? 'OpenMailBuilder');
const brandLogo = computed(() => config.branding.logoUrl ?? '');
const showBrand = computed(() => config.branding.showBrand ?? props.brand);
const themeMode = computed(() => {
  if (config.theme !== 'auto') return config.theme;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
});
const shellStyle = computed(() =>
  config.branding.accentColor ? { '--omb-accent': config.branding.accentColor } : undefined,
);
const canAddRow = computed(() => {
  const max = config.restrictions.maxRows;
  return max === undefined || design.value.rows.length < max;
});

type Tab = 'blocks' | 'rows' | 'saved' | 'designs' | 'templates' | 'audit' | 'history';
type StandardModalType =
  | 'preview'
  | 'send-test'
  | 'export-html'
  | 'export-text'
  | 'export-json'
  | 'import-json';
type ModalState =
  | { type: StandardModalType }
  | { type: 'version-preview'; version: DesignVersion }
  | null;

const activeTab = ref<Tab>('blocks');
const modal = ref<ModalState>(null);
const modalEl = ref<HTMLElement | null>(null);
const pendingConfirm = ref<{
  request: ConfirmActionRequest;
  resolve: (confirmed: boolean) => void;
} | null>(null);
const leftDrawerOpen = ref(false);
const rightDrawerOpen = ref(false);
const moreOpen = ref(false);
const moreEl = ref<HTMLElement | null>(null);

function closeDrawers() {
  leftDrawerOpen.value = false;
  rightDrawerOpen.value = false;
}

function toggleLeftDrawer() {
  rightDrawerOpen.value = false;
  leftDrawerOpen.value = !leftDrawerOpen.value;
}

function toggleRightDrawer() {
  leftDrawerOpen.value = false;
  rightDrawerOpen.value = !rightDrawerOpen.value;
}

function onDocumentPointerDown(event: Event) {
  if (!moreOpen.value) return;
  const target = event.target as Node | null;
  if (target && moreEl.value?.contains(target)) return;
  moreOpen.value = false;
}

watch(moreOpen, (open) => {
  if (typeof document === 'undefined') return;
  if (open) document.addEventListener('pointerdown', onDocumentPointerDown, true);
  else document.removeEventListener('pointerdown', onDocumentPointerDown, true);
});
const stageEl = ref<HTMLElement | null>(null);
let previouslyFocused: HTMLElement | null = null;
const status = ref('');
const statusAction = ref<{ label: string; run: () => void } | null>(null);
const savedRows = ref<SavedRow[]>([]);
const savedBlocks = ref<SavedBlock[]>([]);
const savedSearch = ref('');
const savedFilter = ref<'all' | 'blocks' | 'rows'>('all');
const savedLoading = ref(false);
const savedError = ref('');
const savedActionError = ref('');
const renamingSavedKey = ref<string | null>(null);
const renameSavedValue = ref('');
const savedRenameError = ref('');
let savedRequestToken = 0;
const templates = ref<Template[]>([]);
const templatesLoading = ref(false);
const templatesError = ref('');
const templateSearch = ref('');
const templateFilter = ref<'all' | 'custom' | 'starters'>('all');
const templateActionError = ref('');
const templateSaveError = ref('');
const renamingTemplateId = ref<string | null>(null);
const renameTemplateValue = ref('');
const templateRenameError = ref('');
let templateRequestToken = 0;
const versions = ref<DesignVersion[]>([]);
const designs = ref<DesignLibraryItem[]>([]);
const designsLoading = ref(false);
const designsError = ref('');
const designSearch = ref('');
const newDesignName = ref('');
const renamingDesignId = ref<string | null>(null);
const renameDesignValue = ref('');
const designNameError = ref('');
const designActionError = ref('');
const versionSearch = ref('');
const renamingVersionId = ref<string | null>(null);
const renameVersionValue = ref('');
const historyError = ref('');
const rowName = ref('');
const blockName = ref('');
const templateName = ref('');
const versionName = ref('');
const importText = ref('');
const importError = ref('');
const previewDark = ref(false);
const sendTestTo = ref('');
const sendTestError = ref('');
const sendTestSending = ref(false);
const sampleData = reactive<Record<string, string>>({});
let statusTimer: ReturnType<typeof setTimeout> | undefined;

const autosaveState = ref<AutosaveState>('idle');
const autosaveError = ref('');
const dirty = ref(false);
let autosaveTimer: ReturnType<typeof setTimeout> | undefined;
let autosavePromise: Promise<void> | null = null;
let suppressDirty = false;
let designRequestToken = 0;

watch(
  [autosaveState, autosaveError],
  ([state, error]) => {
    emit('autosave-change', { state, error: error || null });
  },
  { immediate: true },
);

const autosaveLabel = computed(() => {
  switch (autosaveState.value) {
    case 'pending':
      return 'Unsaved changes';
    case 'saving':
      return 'Saving…';
    case 'saved':
      return 'Saved';
    case 'error':
      return 'Autosave failed';
    default:
      return 'Autosave on';
  }
});

const design = computed(() => state.value.design);
const activeDesignId = computed(() => state.value.activeDesignId ?? null);
const MOBILE_PREVIEW_GUTTER = 48;
let lastResponsivePreviewMode: 'mobile' | 'desktop' | null = null;
const canUndo = computed(() => state.value.canUndo);
const canRedo = computed(() => state.value.canRedo);
const isMobile = computed(() => state.value.previewMode === 'mobile');

function syncPreviewModeToViewport() {
  if (typeof window === 'undefined') return;
  const stageWidth = stageEl.value?.clientWidth ?? 0;
  const availableWidth = stageWidth > 0 ? stageWidth : window.innerWidth;
  const contentWidth = editor.getState().design.body.contentWidth;
  const target =
    availableWidth < contentWidth + MOBILE_PREVIEW_GUTTER ? 'mobile' : 'desktop';
  if (target === lastResponsivePreviewMode) return;
  lastResponsivePreviewMode = target;
  if (editor.getState().previewMode !== target) editor.setPreviewMode(target);
}

const exportHtmlOptions = reactive({
  minify: false,
  inlineStyles: true,
  includePlainText: false,
});
const exportJsonOptions = reactive({ minify: false });
const exportHtml = computed(() => editor.exportHtml(exportHtmlOptions));
const exportText = computed(() => editor.exportText());
const exportJson = computed(() => editor.exportJson(exportJsonOptions));
const importPreview = computed(() => {
  if (!importText.value.trim()) return null;
  return validateDesignImport(importText.value);
});
const displayImportError = computed(() => {
  if (importError.value) return importError.value;
  if (importPreview.value && !importPreview.value.valid) {
    return importPreview.value.error ?? messages.invalidDesignJson;
  }
  return '';
});
const importPreviewHtml = computed(() => {
  const design = importPreview.value?.valid ? importPreview.value.design : undefined;
  if (!design) return '';
  return renderPreviewHtml(design, importPreview.value?.name ?? messages.importPreviewTitle);
});
const importErrorLineText = computed(() => {
  const preview = importPreview.value;
  if (!preview || preview.valid || preview.line === undefined) return '';
  const lines = importText.value.replace(/\r\n/g, '\n').split('\n');
  return lines[preview.line - 1] ?? '';
});
const previewTags = computed(() => {
  void state.value;
  const fields = [...collectMergeTags(design.value), ...collectConditionFields(design.value)];
  return [...new Set(fields)];
});
const auditIssues = computed<AuditIssue[]>(() => {
  void state.value;
  return editor.audit();
});
const auditErrorCount = computed(() => auditIssues.value.filter((issue) => issue.severity === 'error').length);
type AuditFilter = 'all' | AuditIssue['severity'];
const auditFilter = ref<AuditFilter>('all');
const auditCounts = computed(() => {
  const counts = { all: auditIssues.value.length, error: 0, warning: 0, info: 0 };
  for (const issue of auditIssues.value) counts[issue.severity] += 1;
  return counts;
});
const auditFilters = computed<Array<{ id: AuditFilter; label: string; count: number }>>(() => [
  { id: 'all', label: 'All', count: auditCounts.value.all },
  { id: 'error', label: 'Errors', count: auditCounts.value.error },
  { id: 'warning', label: 'Warnings', count: auditCounts.value.warning },
  { id: 'info', label: 'Info', count: auditCounts.value.info },
]);
const visibleAuditIssues = computed(() =>
  auditFilter.value === 'all'
    ? auditIssues.value
    : auditIssues.value.filter((issue) => issue.severity === auditFilter.value),
);
function auditSeverityLabel(severity: AuditIssue['severity']): string {
  if (severity === 'error') return 'Error';
  if (severity === 'warning') return 'Warning';
  return 'Info';
}

function selectAuditIssue(issue: AuditIssue) {
  if (issue.blockId) {
    editor.select({ kind: 'block', id: issue.blockId });
  } else if (issue.rowId) {
    editor.select({ kind: 'row', id: issue.rowId });
  } else {
    editor.select({ kind: 'design' });
  }
}
function parsePreviewValue(value: string): unknown {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('[') ||
    trimmed.startsWith('{') ||
    trimmed === 'true' ||
    trimmed === 'false' ||
    trimmed === 'null'
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }
  return value;
}

const previewMergeData = computed(() => {
  const mergeData: Record<string, unknown> = {};
  for (const tag of previewTags.value) {
    const value = sampleData[tag];
    if (value === undefined || value === '') continue;
    const parsed = parsePreviewValue(value);
    if (parsed !== undefined) mergeData[tag] = parsed;
  }
  return mergeData;
});
const previewHtml = computed(() =>
  editor.exportHtml({
    mergeData: previewMergeData.value,
    colorScheme: previewDark.value ? 'dark' : 'light',
  }),
);
const versionPreviewHtml = computed(() => {
  if (modal.value?.type !== 'version-preview') return '';
  return renderEmailHtml(modal.value.version.design, {
    customTools: editor.listTools(),
    displayMode: editor.getDisplayMode(),
  });
});
const canSendTest = computed(() => editor.hasSendTestPort());
const safeFilename = computed(() => {
  const slug = design.value.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'email';
});

const selectedRowForSave = computed(() => {
  const selected = state.value.selected;
  if (selected?.kind === 'row') return selected.id;
  if (selected?.kind === 'block') return findBlock(state.value.design, selected.id)?.row.id ?? null;
  return null;
});
const selectedBlockForSave = computed(() => {
  const selected = state.value.selected;
  if (selected?.kind !== 'block') return null;
  return findBlock(state.value.design, selected.id)?.block.id ?? null;
});

function renderPreviewHtml(target: Design, title: string): string {
  try {
    const tools = editor.listTools();
    const customRenderers: Record<string, (block: CustomBlock) => string> = {};
    for (const tool of tools) {
      if (tool.render) customRenderers[tool.name] = tool.render;
    }
    return renderEmailHtml(target, {
      customTools: tools,
      customRenderers,
      displayMode: editor.getDisplayMode(),
      title,
    });
  } catch {
    return '';
  }
}

const templatePreviews = computed<Record<string, string>>(() => {
  const previews: Record<string, string> = {};
  for (const template of templates.value) {
    previews[template.id] = renderPreviewHtml(template.design, template.name);
  }
  return previews;
});

const savedBlockPreviews = computed<Record<string, string>>(() => {
  const previews: Record<string, string> = {};
  for (const saved of savedBlocks.value) {
    const row = createRow('saved-preview-row', 1, ['saved-preview-col']);
    row.columns[0]!.blocks = [saved.block];
    const design: Design = { ...createEmptyDesign(), name: saved.name, rows: [row] };
    previews[saved.id] = renderPreviewHtml(design, saved.name);
  }
  return previews;
});

const savedRowPreviews = computed<Record<string, string>>(() => {
  const previews: Record<string, string> = {};
  for (const saved of savedRows.value) {
    const design: Design = { ...createEmptyDesign(), name: saved.name, rows: [saved.row] };
    previews[saved.id] = renderPreviewHtml(design, saved.name);
  }
  return previews;
});

const templateFilterCounts = computed(() => {
  const all = templates.value.length;
  const custom = templates.value.filter((template) => !template.builtIn).length;
  return { all, custom, starters: all - custom };
});

const templateFilters = computed<
  Array<{ id: 'all' | 'custom' | 'starters'; label: string; count: number }>
>(() => [
  { id: 'all', label: 'All', count: templateFilterCounts.value.all },
  { id: 'custom', label: 'My templates', count: templateFilterCounts.value.custom },
  { id: 'starters', label: 'Starters', count: templateFilterCounts.value.starters },
]);

const visibleTemplates = computed(() => {
  const query = templateSearch.value.trim().toLowerCase();
  return templates.value.filter((template) => {
    if (templateFilter.value === 'custom' && template.builtIn) return false;
    if (templateFilter.value === 'starters' && !template.builtIn) return false;
    if (!query) return true;
    return [template.name, template.description ?? '', template.design.name ?? ''].some((value) =>
      value.toLowerCase().includes(query),
    );
  });
});

const savedFilterCounts = computed(() => ({
  all: savedBlocks.value.length + savedRows.value.length,
  blocks: savedBlocks.value.length,
  rows: savedRows.value.length,
}));

const savedFilters = computed<
  Array<{ id: 'all' | 'blocks' | 'rows'; label: string; count: number }>
>(() => [
  { id: 'all', label: 'All', count: savedFilterCounts.value.all },
  { id: 'blocks', label: 'Blocks', count: savedFilterCounts.value.blocks },
  { id: 'rows', label: 'Rows', count: savedFilterCounts.value.rows },
]);

const visibleSavedBlocks = computed(() => {
  if (savedFilter.value === 'rows') return [];
  const query = savedSearch.value.trim().toLowerCase();
  if (!query) return savedBlocks.value;
  return savedBlocks.value.filter((saved) =>
    [saved.name, saved.block.type].some((value) => value.toLowerCase().includes(query)),
  );
});

const visibleSavedRows = computed(() => {
  if (savedFilter.value === 'blocks') return [];
  const query = savedSearch.value.trim().toLowerCase();
  if (!query) return savedRows.value;
  return savedRows.value.filter((saved) => saved.name.toLowerCase().includes(query));
});

function onSavedSearchInput(event: Event) {
  savedSearch.value = (event.target as HTMLInputElement).value;
}

function onTemplateSearchInput(event: Event) {
  templateSearch.value = (event.target as HTMLInputElement).value;
}

function savedKey(kind: 'block' | 'row', id: string): string {
  return `${kind}:${id}`;
}

function setStatus(message: string, action?: { label: string; run: () => void }) {
  status.value = message;
  statusAction.value = action ?? null;
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    if (status.value === message) {
      status.value = '';
      statusAction.value = null;
    }
  }, action ? 5000 : 2600);
}

function runStatusAction() {
  const action = statusAction.value;
  if (statusTimer) clearTimeout(statusTimer);
  status.value = '';
  statusAction.value = null;
  action?.run();
}

async function refreshSavedContent() {
  const token = ++savedRequestToken;
  savedLoading.value = true;
  savedError.value = '';
  try {
    const [rows, blocks] = await Promise.all([editor.listSavedRows(), editor.listSavedBlocks()]);
    if (token !== savedRequestToken) return;
    savedRows.value = rows;
    savedBlocks.value = blocks;
  } catch (error) {
    if (token !== savedRequestToken) return;
    savedRows.value = [];
    savedBlocks.value = [];
    savedError.value = error instanceof Error ? error.message : 'Could not load saved content';
  } finally {
    if (token === savedRequestToken) savedLoading.value = false;
  }
}

async function refreshTemplates() {
  const token = ++templateRequestToken;
  templatesLoading.value = true;
  templatesError.value = '';
  try {
    const result = await editor.listTemplates();
    if (token !== templateRequestToken) return;
    templates.value = result;
  } catch (error) {
    if (token !== templateRequestToken) return;
    templates.value = [];
    templatesError.value = error instanceof Error ? error.message : 'Could not load templates';
  } finally {
    if (token === templateRequestToken) templatesLoading.value = false;
  }
}

async function refreshVersions() {
  try {
    const search = versionSearch.value.trim();
    versions.value = await editor.listVersions(search ? { search } : {});
  } catch (error) {
    versions.value = [];
    historyError.value = error instanceof Error ? error.message : 'Could not load versions';
  }
}

async function refreshDesigns() {
  if (!editor.hasDesignLibrary()) {
    designs.value = [];
    designsLoading.value = false;
    return;
  }
  const token = ++designRequestToken;
  designsLoading.value = true;
  designsError.value = '';
  try {
    const search = designSearch.value.trim();
    const result = await editor.listDesigns(search ? { search } : {});
    if (token !== designRequestToken) return;
    designs.value = result;
  } catch (error) {
    if (token !== designRequestToken) return;
    designs.value = [];
    designsError.value = error instanceof Error ? error.message : 'Could not load drafts';
  } finally {
    if (token === designRequestToken) designsLoading.value = false;
  }
}

function onDesignSearchInput(event: Event) {
  designSearch.value = (event.target as HTMLInputElement).value;
  void refreshDesigns();
}

function onVersionSearchInput(event: Event) {
  versionSearch.value = (event.target as HTMLInputElement).value;
  void refreshVersions();
}

function draftStatusKind(item: DesignLibraryItem): string {
  if (activeDesignId.value !== item.id) return 'saved';
  if (!props.autosave) return dirty.value ? 'pending' : 'saved';
  switch (autosaveState.value) {
    case 'pending':
      return 'pending';
    case 'saving':
      return 'saving';
    case 'saved':
      return 'saved';
    case 'error':
      return 'error';
    default:
      return dirty.value ? 'pending' : 'saved';
  }
}

function draftStatusLabel(item: DesignLibraryItem): string {
  if (activeDesignId.value !== item.id) return 'Saved';
  if (!props.autosave) return dirty.value ? 'Unsaved changes' : 'Manual save';
  switch (autosaveState.value) {
    case 'pending':
      return 'Unsaved changes';
    case 'saving':
      return 'Saving…';
    case 'saved':
      return 'Saved';
    case 'error':
      return 'Autosave failed';
    default:
      return dirty.value ? 'Unsaved changes' : 'Saved';
  }
}

function selectTab(tab: Tab) {
  activeTab.value = tab;
  if (tab === 'saved') void refreshSavedContent();
  if (tab === 'designs') void refreshDesigns();
  if (tab === 'templates') void refreshTemplates();
  if (tab === 'history') {
    historyError.value = '';
    void refreshVersions();
  }
}

function clearAutosaveTimer() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = undefined;
  }
}

async function runAutosave() {
  autosaveState.value = 'saving';
  autosaveError.value = '';
  const task = (async () => {
    try {
      await editor.saveDesign();
      autosaveState.value = 'saved';
      dirty.value = false;
    } catch (error) {
      autosaveState.value = 'error';
      autosaveError.value = error instanceof Error ? error.message : 'Could not save design';
    }
  })();
  autosavePromise = task;
  try {
    await task;
  } finally {
    if (autosavePromise === task) autosavePromise = null;
  }
}

async function flushCurrentDraft(): Promise<boolean> {
  if (autosavePromise) {
    await autosavePromise;
    if (autosaveState.value === 'error') return false;
  }
  if (!activeDesignId.value || !dirty.value) return true;
  clearAutosaveTimer();
  autosaveState.value = 'saving';
  autosaveError.value = '';
  try {
    await editor.saveDesign();
    autosaveState.value = 'saved';
    dirty.value = false;
    return true;
  } catch (error) {
    autosaveState.value = 'error';
    autosaveError.value = error instanceof Error ? error.message : 'Could not save design';
    return false;
  }
}

async function withoutDirtyTracking<T>(fn: () => Promise<T>): Promise<T> {
  suppressDirty = true;
  try {
    const result = await fn();
    await nextTick();
    return result;
  } finally {
    suppressDirty = false;
  }
}

function resetDraftStatus() {
  clearAutosaveTimer();
  dirty.value = false;
  autosaveState.value = 'saved';
  autosaveError.value = '';
}

async function createBlankDraft() {
  if (!editor.hasDesignLibrary()) return;
  designActionError.value = '';
  designNameError.value = '';
  try {
    const saved = await flushCurrentDraft();
    if (!saved) {
      designActionError.value = autosaveError.value || 'Could not save the current draft';
      return;
    }
    if (!activeDesignId.value && designHasWork(design.value)) {
      const confirmed = await confirmDestructive({
        title: 'Create a new draft?',
        message:
          'The current design will be replaced by a blank draft. You can still recover it with Undo.',
        confirmLabel: 'New draft',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    const item = await editor.createDesign(newDesignName.value, editor.createDefaultDesign());
    newDesignName.value = '';
    await withoutDirtyTracking(async () => {
      await editor.openDesign(item.id);
    });
    resetDraftStatus();
    await refreshDesigns();
    setStatus(`Draft created: ${item.name}`);
  } catch (error) {
    designActionError.value = error instanceof Error ? error.message : 'Could not create draft';
  }
}

async function saveCurrentAsDraft() {
  if (!editor.hasDesignLibrary()) return;
  designActionError.value = '';
  designNameError.value = '';
  try {
    const existingName = design.value.name;
    const requested = newDesignName.value || existingName;
    const item = await withoutDirtyTracking(async () => {
      const created = await editor.saveDesignAs(requested);
      await nextTick();
      return created;
    });
    newDesignName.value = '';
    resetDraftStatus();
    await refreshDesigns();
    setStatus(`Draft saved: ${item.name}`);
  } catch (error) {
    designActionError.value = error instanceof Error ? error.message : 'Could not save draft';
  }
}

async function openDraft(item: DesignLibraryItem) {
  if (activeDesignId.value === item.id) return;
  designActionError.value = '';
  designNameError.value = '';
  try {
    const saved = await flushCurrentDraft();
    if (!saved) {
      designActionError.value = autosaveError.value || 'Could not save the current draft';
      return;
    }
    if (!activeDesignId.value && designHasWork(design.value)) {
      const confirmed = await confirmDestructive({
        title: `Open “${item.name}”?`,
        message:
          'The current unsaved design will be replaced by this draft. You can still recover it with Undo.',
        confirmLabel: 'Open draft',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    await withoutDirtyTracking(async () => {
      await editor.openDesign(item.id);
    });
    resetDraftStatus();
    await refreshDesigns();
    setStatus(`Opened draft: ${item.name}`);
  } catch (error) {
    designActionError.value = error instanceof Error ? error.message : 'Could not open draft';
  }
}

function startRenameDraft(item: DesignLibraryItem, index: number) {
  renamingDesignId.value = item.id;
  renameDesignValue.value = item.name;
  designNameError.value = '';
  void nextTick(() => {
    document
      .querySelector<HTMLInputElement>(`[data-testid="draft-rename-input-${index}"]`)
      ?.focus();
  });
}

function cancelRenameDraft() {
  renamingDesignId.value = null;
  renameDesignValue.value = '';
  designNameError.value = '';
}

async function commitRenameDraft(item: DesignLibraryItem) {
  designActionError.value = '';
  designNameError.value = '';
  try {
    const isActive = activeDesignId.value === item.id;
    await withoutDirtyTracking(async () => {
      await editor.renameDesign(item.id, renameDesignValue.value);
      if (isActive) await nextTick();
    });
    renamingDesignId.value = null;
    renameDesignValue.value = '';
    await refreshDesigns();
    setStatus('Draft renamed');
  } catch (error) {
    designNameError.value = error instanceof Error ? error.message : 'Could not rename draft';
  }
}

async function duplicateDraft(item: DesignLibraryItem) {
  designActionError.value = '';
  designNameError.value = '';
  try {
    if (activeDesignId.value === item.id) {
      const saved = await flushCurrentDraft();
      if (!saved) {
        designActionError.value = autosaveError.value || 'Could not save the current draft';
        return;
      }
    }
    const copy = await editor.duplicateDesign(item.id);
    await refreshDesigns();
    if (activeDesignId.value === item.id) resetDraftStatus();
    setStatus(`Draft duplicated: ${copy.name}`);
  } catch (error) {
    designActionError.value = error instanceof Error ? error.message : 'Could not duplicate draft';
  }
}

async function deleteDraft(item: DesignLibraryItem) {
  designActionError.value = '';
  const isActive = activeDesignId.value === item.id;
  const confirmed = await confirmDestructive({
    title: 'Delete draft?',
    message: isActive
      ? `“${item.name}” will be permanently removed from the draft library. The current canvas will stay open but will no longer be linked to a draft.`
      : `“${item.name}” will be permanently removed from the draft library.`,
    confirmLabel: 'Delete draft',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  if (!confirmed) return;
  try {
    if (autosavePromise) await autosavePromise;
    await editor.deleteDesign(item.id);
    renamingDesignId.value = null;
    await refreshDesigns();
    setStatus(isActive ? 'Draft deleted. Canvas unlinked.' : 'Draft deleted');
  } catch (error) {
    designActionError.value = error instanceof Error ? error.message : 'Could not delete draft';
  }
}

async function saveDesign() {
  clearAutosaveTimer();
  try {
    await editor.saveDesign();
    autosaveState.value = 'saved';
    autosaveError.value = '';
    dirty.value = false;
    setStatus('Design saved');
  } catch (error) {
    autosaveState.value = 'error';
    autosaveError.value = error instanceof Error ? error.message : 'Could not save design';
    setStatus(autosaveError.value);
  }
}

async function loadDesign() {
  try {
    await editor.loadDesign();
    await nextTick();
    dirty.value = false;
    setStatus('Saved design loaded');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not load design');
  }
}

async function confirmDestructive(request: ConfirmActionRequest): Promise<boolean> {
  if (props.confirmAction) return props.confirmAction(request);
  if (pendingConfirm.value) return false;
  return new Promise<boolean>((resolve) => {
    pendingConfirm.value = { request, resolve };
  });
}

function resolveConfirm(confirmed: boolean) {
  const pending = pendingConfirm.value;
  if (!pending) return;
  pendingConfirm.value = null;
  pending.resolve(confirmed);
}

async function newDesign() {
  if (designHasWork(design.value)) {
    const confirmed = await confirmDestructive({
      title: 'Start a new email?',
      message: 'The current design will be replaced. You can still recover it with Undo.',
      confirmLabel: 'New email',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;
  }
  editor.replaceDesign(editor.createDefaultDesign());
  editor.detachDesign();
  setStatus('New blank email');
}

function openModal(type: StandardModalType) {
  if (type === 'import-json') {
    importText.value = '';
    importError.value = '';
  }
  if (type === 'send-test') {
    sendTestError.value = '';
    sendTestSending.value = false;
  }
  modal.value = { type } as ModalState;
}

async function submitSendTest() {
  if (sendTestSending.value) return;
  sendTestError.value = '';
  sendTestSending.value = true;
  try {
    const recipient = sendTestTo.value.trim();
    await editor.sendTestEmail(recipient, { mergeData: previewMergeData.value });
    modal.value = null;
    setStatus(`Test email sent to ${recipient}`);
  } catch (error) {
    sendTestError.value = error instanceof Error ? error.message : 'Could not send test email';
  } finally {
    sendTestSending.value = false;
  }
}

async function closeModal() {
  if (modal.value?.type === 'import-json' && importText.value.trim()) {
    const confirmed = await confirmDestructive({
      title: 'Discard pasted JSON?',
      message: 'The JSON you pasted has not been imported yet and will be lost.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      tone: 'danger',
    });
    if (!confirmed) return;
  }
  modal.value = null;
}

function onBackdropClick() {
  if (props.closeOnBackdrop) void closeModal();
}
const topbarActions = {
  undo: () => editor.undo(),
  redo: () => editor.redo(),
  setPreviewMode: (mode: 'desktop' | 'mobile') => editor.setPreviewMode(mode),
  openModal: (type: StandardModalType) => openModal(type),
  sendTest: () => openModal('send-test'),
  save: saveDesign,
  load: loadDesign,
  createNew: newDesign,
  closeDrawers,
  toggleLeftDrawer,
  toggleRightDrawer,
};


watch(importText, () => {
  if (importError.value) importError.value = '';
});

async function applyImport() {
  try {
    const parsed = parseDesignJson(importText.value);
    if (designHasWork(design.value)) {
      const confirmed = await confirmDestructive({
        title: 'Replace the current design?',
        message: 'Importing this JSON will replace your current design. You can still recover it with Undo.',
        confirmLabel: 'Import design',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    editor.replaceDesign(parsed);
    importError.value = '';
    modal.value = null;
    setStatus('Design imported');
  } catch (error) {
    importError.value = error instanceof Error ? error.message : messages.invalidDesignJson;
  }
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    importText.value = await file.text();
    importError.value = '';
  } catch {
    importError.value = messages.unreadableFile;
  } finally {
    input.value = '';
  }
}

async function copyCode(content: string) {
  const ok = await copyToClipboard(content);
  setStatus(ok ? 'Copied to clipboard' : 'Copy failed — select the code and copy manually');
}

function downloadHtml() {
  if (exportHtmlOptions.includePlainText) {
    downloadTextFile(`${safeFilename.value}.eml`, exportHtml.value, 'message/rfc822');
  } else {
    downloadTextFile(`${safeFilename.value}.html`, exportHtml.value, 'text/html');
  }
}

function downloadJson() {
  downloadTextFile(`${safeFilename.value}.json`, exportJson.value, 'application/json');
}

function downloadText() {
  downloadTextFile(`${safeFilename.value}.txt`, exportText.value, 'text/plain');
}

async function saveSelectedRow() {
  const rowId = selectedRowForSave.value;
  if (!rowId) return;
  savedActionError.value = '';
  try {
    await editor.saveRow(rowName.value || 'Saved row', rowId);
    rowName.value = '';
    await refreshSavedContent();
    setStatus('Row saved');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save row';
    savedActionError.value = message;
    setStatus(message);
  }
}

async function insertSavedRow(id: string) {
  savedActionError.value = '';
  try {
    await editor.insertSavedRow(id);
    setStatus('Row inserted');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not insert row';
    savedActionError.value = message;
    setStatus(message);
  }
}

async function deleteSavedRow(id: string) {
  const confirmed = await confirmDestructive({
    title: 'Delete saved row?',
    message: 'This saved row will be permanently removed.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  if (!confirmed) return;
  savedActionError.value = '';
  try {
    await editor.deleteSavedRow(id);
    if (renamingSavedKey.value === savedKey('row', id)) cancelRenameSaved();
    await refreshSavedContent();
    setStatus('Saved row deleted');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete row';
    savedActionError.value = message;
    setStatus(message);
  }
}

function startRenameSaved(kind: 'block' | 'row', item: { id: string; name: string }, index: number) {
  renamingSavedKey.value = savedKey(kind, item.id);
  renameSavedValue.value = item.name;
  savedRenameError.value = '';
  savedActionError.value = '';
  void nextTick(() => {
    document
      .querySelector<HTMLInputElement>(`[data-testid="rename-saved-${kind}-input-${index}"]`)
      ?.focus();
  });
}

function cancelRenameSaved() {
  renamingSavedKey.value = null;
  renameSavedValue.value = '';
  savedRenameError.value = '';
}

async function commitRenameSavedBlock(saved: SavedBlock) {
  savedActionError.value = '';
  savedRenameError.value = '';
  try {
    await editor.renameSavedBlock(saved.id, renameSavedValue.value);
    renamingSavedKey.value = null;
    renameSavedValue.value = '';
    await refreshSavedContent();
    setStatus('Saved block renamed');
  } catch (error) {
    savedRenameError.value = error instanceof Error ? error.message : 'Could not rename saved block';
  }
}

async function commitRenameSavedRow(saved: SavedRow) {
  savedActionError.value = '';
  savedRenameError.value = '';
  try {
    await editor.renameSavedRow(saved.id, renameSavedValue.value);
    renamingSavedKey.value = null;
    renameSavedValue.value = '';
    await refreshSavedContent();
    setStatus('Saved row renamed');
  } catch (error) {
    savedRenameError.value = error instanceof Error ? error.message : 'Could not rename saved row';
  }
}

async function duplicateSavedBlock(id: string) {
  savedActionError.value = '';
  try {
    const copy = await editor.duplicateSavedBlock(id);
    await refreshSavedContent();
    setStatus(`Saved block duplicated: ${copy.name}`);
  } catch (error) {
    savedActionError.value = error instanceof Error ? error.message : 'Could not duplicate saved block';
  }
}

async function duplicateSavedRow(id: string) {
  savedActionError.value = '';
  try {
    const copy = await editor.duplicateSavedRow(id);
    await refreshSavedContent();
    setStatus(`Saved row duplicated: ${copy.name}`);
  } catch (error) {
    savedActionError.value = error instanceof Error ? error.message : 'Could not duplicate saved row';
  }
}

async function saveSelectedBlock() {
  const blockId = selectedBlockForSave.value;
  if (!blockId) return;
  savedActionError.value = '';
  try {
    await editor.saveBlock(blockName.value || 'Saved block', blockId);
    blockName.value = '';
    await refreshSavedContent();
    setStatus('Block saved');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save block';
    savedActionError.value = message;
    setStatus(message);
  }
}

async function insertSavedBlock(id: string) {
  savedActionError.value = '';
  try {
    await editor.insertSavedBlock(id);
    setStatus('Block inserted');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not insert block';
    savedActionError.value = message;
    setStatus(message);
  }
}

async function deleteSavedBlock(id: string) {
  const confirmed = await confirmDestructive({
    title: 'Delete saved block?',
    message: 'This saved block will be permanently removed.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  if (!confirmed) return;
  savedActionError.value = '';
  try {
    await editor.deleteSavedBlock(id);
    if (renamingSavedKey.value === savedKey('block', id)) cancelRenameSaved();
    await refreshSavedContent();
    setStatus('Saved block deleted');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete block';
    savedActionError.value = message;
    setStatus(message);
  }
}

async function useTemplate(template: Template) {
  templateActionError.value = '';
  try {
    if (designHasWork(design.value) || dirty.value) {
      const confirmed = await confirmDestructive({
        title: 'Use this template?',
        message: `“${template.name}” will replace your current design. You can still recover it with Undo.`,
        confirmLabel: 'Use template',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    await editor.loadTemplate(template.id);
    activeTab.value = 'blocks';
    setStatus(`Template applied: ${template.name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load template';
    templateActionError.value = message;
    setStatus(message);
  }
}

function startRenameTemplate(template: Template, index: number) {
  renamingTemplateId.value = template.id;
  renameTemplateValue.value = template.name;
  templateRenameError.value = '';
  templateActionError.value = '';
  void nextTick(() => {
    document
      .querySelector<HTMLInputElement>(`[data-testid="rename-template-input-${index}"]`)
      ?.focus();
  });
}

function cancelRenameTemplate() {
  renamingTemplateId.value = null;
  renameTemplateValue.value = '';
  templateRenameError.value = '';
}

async function commitRenameTemplate(template: Template) {
  templateActionError.value = '';
  templateRenameError.value = '';
  try {
    await editor.renameTemplate(template.id, renameTemplateValue.value);
    renamingTemplateId.value = null;
    renameTemplateValue.value = '';
    await refreshTemplates();
    setStatus('Template renamed');
  } catch (error) {
    templateRenameError.value = error instanceof Error ? error.message : 'Could not rename template';
  }
}

async function duplicateTemplateItem(id: string) {
  templateActionError.value = '';
  try {
    const copy = await editor.duplicateTemplate(id);
    await refreshTemplates();
    setStatus(`Template duplicated: ${copy.name}`);
  } catch (error) {
    templateActionError.value = error instanceof Error ? error.message : 'Could not duplicate template';
  }
}

async function saveTemplate() {
  templateSaveError.value = '';
  templateActionError.value = '';
  try {
    await editor.saveTemplate(templateName.value || design.value.name);
    templateName.value = '';
    await refreshTemplates();
    setStatus('Template saved');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save template';
    templateSaveError.value = message;
    setStatus(message);
  }
}

async function deleteTemplate(id: string) {
  const confirmed = await confirmDestructive({
    title: 'Delete template?',
    message: 'This saved template will be permanently removed.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  if (!confirmed) return;
  templateActionError.value = '';
  try {
    await editor.deleteTemplate(id);
    if (renamingTemplateId.value === id) cancelRenameTemplate();
    await refreshTemplates();
    setStatus('Template deleted');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete template';
    templateActionError.value = message;
    setStatus(message);
  }
}

async function saveVersion() {
  historyError.value = '';
  try {
    await editor.saveVersion(versionName.value || design.value.name);
    versionName.value = '';
    await refreshVersions();
    setStatus('Version saved');
  } catch (error) {
    historyError.value = error instanceof Error ? error.message : 'Could not save version';
    setStatus(historyError.value);
  }
}

function previewVersion(version: DesignVersion) {
  modal.value = { type: 'version-preview', version };
}

function startVersionRename(version: DesignVersion, index: number) {
  renamingVersionId.value = version.id;
  renameVersionValue.value = version.name;
  historyError.value = '';
  void nextTick(() => {
    document
      .querySelector<HTMLInputElement>(`[data-testid="rename-version-input-${index}"]`)
      ?.focus();
  });
}

function cancelVersionRename() {
  renamingVersionId.value = null;
  renameVersionValue.value = '';
}

async function commitVersionRename(version: DesignVersion) {
  historyError.value = '';
  try {
    await editor.renameVersion(version.id, renameVersionValue.value);
    renamingVersionId.value = null;
    renameVersionValue.value = '';
    await refreshVersions();
    setStatus('Version renamed');
  } catch (error) {
    historyError.value = error instanceof Error ? error.message : 'Could not rename version';
  }
}

async function restoreVersion(id: string) {
  historyError.value = '';
  try {
    if (designHasWork(design.value)) {
      const confirmed = await confirmDestructive({
        title: 'Restore this version?',
        message:
          'The current design will be auto-saved to history, then replaced by this saved version. You can also recover it with Undo.',
        confirmLabel: 'Restore version',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    await editor.restoreVersion(id);
    await refreshVersions();
    setStatus('Version restored · previous design auto-saved');
  } catch (error) {
    historyError.value = error instanceof Error ? error.message : 'Could not restore version';
    setStatus(historyError.value);
  }
}

async function deleteVersion(id: string) {
  historyError.value = '';
  const confirmed = await confirmDestructive({
    title: 'Delete version?',
    message: 'This saved version will be permanently removed.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  if (!confirmed) return;
  try {
    await editor.deleteVersion(id);
    await refreshVersions();
  } catch (error) {
    historyError.value = error instanceof Error ? error.message : 'Could not delete version';
    setStatus(historyError.value);
  }
}

function removeRowWithUndo(rowId: string) {
  editor.removeRow(rowId);
  setStatus('Row deleted', { label: 'Undo', run: () => editor.undo() });
}

function removeBlockWithUndo(blockId: string) {
  editor.removeBlock(blockId);
  setStatus('Block deleted', { label: 'Undo', run: () => editor.undo() });
}

function onCanvasDeleted(kind: 'row' | 'block') {
  setStatus(kind === 'row' ? 'Row deleted' : 'Block deleted', {
    label: 'Undo',
    run: () => editor.undo(),
  });
}

function formatVersionDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return String(timestamp);
  }
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  const editable =
    !!target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable);

  if (pendingConfirm.value) return;

  if (modal.value) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key === 'Tab') {
      const container = modalEl.value;
      if (!container) return;
      const focusables = focusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
    return;
  }

  if (event.key === 'Escape') {
    if (moreOpen.value) {
      moreOpen.value = false;
      return;
    }
    if (leftDrawerOpen.value || rightDrawerOpen.value) {
      closeDrawers();
      return;
    }
  }

  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();

  if (mod && key === 's') {
    event.preventDefault();
    void saveDesign();
    return;
  }
  if (editable) return;

  if (mod && key === 'z') {
    event.preventDefault();
    if (event.shiftKey) editor.redo();
    else editor.undo();
    return;
  }
  if (mod && key === 'y') {
    event.preventDefault();
    editor.redo();
    return;
  }
  if (mod && key === 'd') {
    const selected = editor.getState().selected;
    if (selected?.kind === 'block') {
      event.preventDefault();
      editor.duplicateBlock(selected.id);
    }
    return;
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    const selected = editor.getState().selected;
    if (selected?.kind === 'block') {
      event.preventDefault();
      removeBlockWithUndo(selected.id);
    } else if (selected?.kind === 'row') {
      event.preventDefault();
      removeRowWithUndo(selected.id);
    }
  }
}

watch(activeTab, (tab) => {
  if (tab === 'templates' && templates.value.length === 0) void refreshTemplates();
});

watch(modal, async (next, previous) => {
  if (next && !previous) {
    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await nextTick();
    const container = modalEl.value;
    if (!container) return;
    const initial =
      container.querySelector<HTMLElement>('[data-testid="modal-close"]') ??
      focusableElements(container)[0] ??
      container;
    initial.focus();
  } else if (!next && previous) {
    previouslyFocused?.focus?.();
    previouslyFocused = null;
  }
});

watch(
  () => state.value.design.body.contentWidth,
  () => syncPreviewModeToViewport(),
);

watch(
  () => state.value.design,
  () => {
    if (suppressDirty) return;
    dirty.value = true;
    if (!props.autosave) return;
    clearAutosaveTimer();
    autosaveState.value = 'pending';
    autosaveTimer = setTimeout(() => {
      autosaveTimer = undefined;
      void runAutosave();
    }, props.autosaveDelay);
  },
);

watch(
  () => props.autosave,
  (enabled) => {
    if (!enabled) {
      clearAutosaveTimer();
      autosaveState.value = 'idle';
      autosaveError.value = '';
      dirty.value = editor.getState().design.rows.length > 0;
    } else if (dirty.value) {
      autosaveState.value = 'pending';
      autosaveTimer = setTimeout(() => {
        autosaveTimer = undefined;
        void runAutosave();
      }, props.autosaveDelay);
    }
  },
);

function onBeforeUnload(event: BeforeUnloadEvent) {
  const unsaved =
    autosaveState.value === 'pending' ||
    autosaveState.value === 'saving' ||
    autosaveState.value === 'error' ||
    (!props.autosave && dirty.value);
  if (!unsaved) return;
  event.preventDefault();
  event.returnValue = '';
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', syncPreviewModeToViewport);
  window.addEventListener('beforeunload', onBeforeUnload);
  syncPreviewModeToViewport();
  void refreshSavedContent();
  void refreshTemplates();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('resize', syncPreviewModeToViewport);
  window.removeEventListener('beforeunload', onBeforeUnload);
  document.removeEventListener('pointerdown', onDocumentPointerDown, true);
  if (statusTimer) clearTimeout(statusTimer);
  clearAutosaveTimer();
});
</script>

<template>
  <div
    class="omb-shell"
    :class="`is-theme-${themeMode}`"
    :data-theme="config.theme"
    :style="shellStyle"
    data-testid="email-editor"
  >
    <slot
      name="topbar"
      :editor="editor"
      :state="state"
      :config="config"
      :messages="messages"
      :actions="topbarActions"
      :design="design"
      :autosave-state="autosaveState"
      :autosave-error="autosaveError"
      :dirty="dirty"
    >
    <header class="omb-topbar">
      <button
        type="button"
        class="omb-icon-btn omb-mobile-only"
        :class="{ active: leftDrawerOpen }"
        :aria-expanded="leftDrawerOpen"
        aria-controls="omb-blocks-panel"
        aria-label="Open blocks and layout panels"
        title="Blocks and layouts"
        data-testid="toggle-blocks-panel"
        @click="toggleLeftDrawer"
      >
        <AppIcon name="blocks" :size="18" />
      </button>
      <div class="omb-brand">
        <span v-if="brandLogo" class="omb-logo">
          <img :src="brandLogo" alt="" class="omb-logo-img" data-testid="brand-logo" />
        </span>
        <span v-else class="omb-logo" aria-hidden="true"><AppIcon name="sparkles" :size="18" /></span>
        <span v-if="showBrand" class="omb-brand-name" data-testid="brand-name">{{ brandName }}</span>
        <span class="omb-design-pill" :title="design.name">{{ design.name }}</span>
        <span
          v-if="autosave"
          class="omb-autosave"
          :class="`is-${autosaveState}`"
          :title="autosaveError || autosaveLabel"
          role="status"
          aria-live="polite"
          data-testid="autosave-status"
        >
          <span class="omb-autosave-dot" aria-hidden="true" />
          {{ autosaveLabel }}
        </span>
        <span
          v-else
          class="omb-autosave"
          :class="{ 'is-pending': dirty }"
          :title="dirty ? 'Autosave is off. Save manually to keep your changes.' : 'Autosave is off'"
          role="status"
          aria-live="polite"
          data-testid="autosave-off"
        >
          <span class="omb-autosave-dot" aria-hidden="true" />
          {{ dirty ? 'Unsaved changes' : 'Manual save' }}
        </span>
      </div>

      <div class="omb-toolbar-group">
        <button
          type="button"
          class="omb-icon-btn"
          :disabled="!canUndo"
          :title="`${messages.undo} (Ctrl+Z)`"
          :aria-label="messages.undo"
          data-testid="undo-btn"
          @click="editor.undo()"
        >
          <AppIcon name="undo" />
        </button>
        <button
          type="button"
          class="omb-icon-btn"
          :disabled="!canRedo"
          :title="`${messages.redo} (Ctrl+Shift+Z)`"
          :aria-label="messages.redo"
          data-testid="redo-btn"
          @click="editor.redo()"
        >
          <AppIcon name="redo" />
        </button>
        <span class="omb-divider" />
        <div class="omb-segmented" role="group" aria-label="Preview width">
          <button
            type="button"
            :class="{ active: !isMobile }"
            title="Desktop width"
            data-testid="desktop-btn"
            @click="editor.setPreviewMode('desktop')"
          >
            <AppIcon name="desktop" :size="16" /> {{ messages.desktop }}
          </button>
          <button
            type="button"
            :class="{ active: isMobile }"
            title="Mobile width"
            data-testid="mobile-btn"
            @click="editor.setPreviewMode('mobile')"
          >
            <AppIcon name="mobile" :size="16" /> {{ messages.mobile }}
          </button>
        </div>
      </div>

      <div class="omb-toolbar-group omb-toolbar-actions">
        <button type="button" class="omb-btn" data-testid="preview-btn" @click="openModal('preview')">
          <AppIcon name="eye" :size="16" /> {{ messages.preview }}
        </button>
        <button type="button" class="omb-btn" data-testid="save-btn" @click="saveDesign">
          <AppIcon name="save" :size="16" /> {{ messages.save }}
        </button>
        <div ref="moreEl" class="omb-more-wrap">
          <button
            type="button"
            class="omb-btn omb-more-btn"
            :aria-expanded="moreOpen"
            aria-controls="omb-more-actions"
            aria-haspopup="true"
            data-testid="more-actions-btn"
            @click="moreOpen = !moreOpen"
          >
            More
          </button>
          <div
            id="omb-more-actions"
            class="omb-topbar-more-body"
            :class="{ 'is-open': moreOpen }"
            @click="moreOpen = false"
          >
            <button
              v-if="canSendTest"
              type="button"
              class="omb-btn"
              data-testid="send-test-btn"
              @click="openModal('send-test')"
            >
              <AppIcon name="send" :size="16" /> {{ messages.sendTest }}
            </button>
            <button type="button" class="omb-btn" data-testid="export-html-btn" @click="openModal('export-html')">
              <AppIcon name="code" :size="16" /> {{ messages.exportHtml }}
            </button>
            <button type="button" class="omb-btn" data-testid="export-text-btn" @click="openModal('export-text')">
              {{ messages.plainText }}
            </button>
            <button type="button" class="omb-btn" data-testid="export-json-btn" @click="openModal('export-json')">
              {{ messages.json }}
            </button>
            <button type="button" class="omb-btn" data-testid="import-json-btn" @click="openModal('import-json')">
              {{ messages.import }}
            </button>
            <span class="omb-divider omb-more-divider" />
            <button type="button" class="omb-btn" data-testid="load-btn" @click="loadDesign">
              <AppIcon name="folder" :size="16" /> {{ messages.load }}
            </button>
            <button type="button" class="omb-btn omb-btn-ghost" data-testid="new-btn" @click="newDesign">
              {{ messages.new }}
            </button>
          </div>
        </div>
        <button
          type="button"
          class="omb-icon-btn omb-mobile-only"
          :class="{ active: rightDrawerOpen }"
          :aria-expanded="rightDrawerOpen"
          aria-controls="omb-properties-panel"
          aria-label="Open properties panel"
          title="Properties"
          data-testid="toggle-properties-panel"
          @click="toggleRightDrawer"
        >
          <AppIcon name="sliders" :size="18" />
        </button>
      </div>
    </header>
    </slot>

    <div
      v-if="autosave && autosaveState === 'error'"
      class="omb-autosave-banner"
      role="alert"
      data-testid="autosave-error"
    >
      <span>Autosave failed: {{ autosaveError || 'Could not save design' }}</span>
      <button
        type="button"
        class="omb-btn omb-btn-small"
        data-testid="autosave-retry"
        @click="runAutosave"
      >
        Retry
      </button>
    </div>

    <div class="omb-workspace">
      <div
        v-if="leftDrawerOpen || rightDrawerOpen"
        class="omb-scrim"
        aria-hidden="true"
        data-testid="drawer-scrim"
        @click="closeDrawers"
      />
      <slot
        name="sidebar-left"
        :editor="editor"
        :state="state"
        :messages="messages"
        :active-tab="activeTab"
        :select-tab="selectTab"
        :drawer-open="leftDrawerOpen"
        :toggle-drawer="toggleLeftDrawer"
        :close-drawer="() => (leftDrawerOpen = false)"
      >
      <aside
        id="omb-blocks-panel"
        class="omb-sidebar omb-sidebar-left"
        :class="{ 'is-open': leftDrawerOpen }"
      >
        <button
          type="button"
          class="omb-icon-btn omb-drawer-close"
          aria-label="Close panels"
          data-testid="close-left-panel"
          @click="leftDrawerOpen = false"
        >
          <AppIcon name="close" :size="16" />
        </button>
        <nav class="omb-tabs" role="tablist" aria-label="Builder panels">
          <button
            type="button"
            :id="'omb-tab-blocks'"
            role="tab"
            :aria-selected="activeTab === 'blocks'"
            :aria-controls="'omb-panel-blocks'"
            :tabindex="activeTab === 'blocks' ? 0 : -1"
            :class="{ active: activeTab === 'blocks' }"
            data-testid="blocks-tab"
            @click="selectTab('blocks')"
          >
            <AppIcon name="blocks" :size="16" /> {{ messages.blocks }}
          </button>
          <button
            type="button"
            :id="'omb-tab-rows'"
            role="tab"
            :aria-selected="activeTab === 'rows'"
            :aria-controls="'omb-panel-rows'"
            :tabindex="activeTab === 'rows' ? 0 : -1"
            :class="{ active: activeTab === 'rows' }"
            data-testid="rows-tab"
            @click="selectTab('rows')"
          >
            <AppIcon name="rows" :size="16" /> {{ messages.rows }}
          </button>
          <button
            type="button"
            :id="'omb-tab-saved'"
            role="tab"
            :aria-selected="activeTab === 'saved'"
            :aria-controls="'omb-panel-saved'"
            :tabindex="activeTab === 'saved' ? 0 : -1"
            :class="{ active: activeTab === 'saved' }"
            data-testid="saved-tab"
            @click="selectTab('saved')"
          >
            <AppIcon name="bookmark" :size="16" /> {{ messages.saved }}
          </button>
          <button
            type="button"
            :id="'omb-tab-designs'"
            role="tab"
            :aria-selected="activeTab === 'designs'"
            :aria-controls="'omb-panel-designs'"
            :tabindex="activeTab === 'designs' ? 0 : -1"
            :class="{ active: activeTab === 'designs' }"
            data-testid="designs-tab"
            @click="selectTab('designs')"
          >
            <AppIcon name="folder" :size="16" /> Designs
          </button>
          <button
            type="button"
            :id="'omb-tab-templates'"
            role="tab"
            :aria-selected="activeTab === 'templates'"
            :aria-controls="'omb-panel-templates'"
            :tabindex="activeTab === 'templates' ? 0 : -1"
            :class="{ active: activeTab === 'templates' }"
            data-testid="templates-tab"
            @click="selectTab('templates')"
          >
            <AppIcon name="templates" :size="16" /> {{ messages.templates }}
          </button>
          <button
            type="button"
            :id="'omb-tab-audit'"
            role="tab"
            :aria-selected="activeTab === 'audit'"
            :aria-controls="'omb-panel-audit'"
            :tabindex="activeTab === 'audit' ? 0 : -1"
            :class="{ active: activeTab === 'audit' }"
            data-testid="audit-tab"
            @click="selectTab('audit')"
          >
            <AppIcon name="check" :size="16" /> {{ messages.audit }}
            <span v-if="auditErrorCount" class="omb-tab-badge">{{ auditErrorCount }}</span>
          </button>
          <button
            type="button"
            :id="'omb-tab-history'"
            role="tab"
            :aria-selected="activeTab === 'history'"
            :aria-controls="'omb-panel-history'"
            :tabindex="activeTab === 'history' ? 0 : -1"
            :class="{ active: activeTab === 'history' }"
            data-testid="history-tab"
            @click="selectTab('history')"
          >
            <AppIcon name="history" :size="16" /> {{ messages.history }}
          </button>
        </nav>

        <div class="omb-sidebar-body">
          <div
            v-if="activeTab === 'blocks'"
            id="omb-panel-blocks"
            role="tabpanel"
            aria-labelledby="omb-tab-blocks"
          >
            <BlocksPanel :editor="editor" :state="state" />
          </div>

          <div
            v-else-if="activeTab === 'rows'"
            id="omb-panel-rows"
            role="tabpanel"
            aria-labelledby="omb-tab-rows"
            class="omb-panel-section"
            data-testid="rows-panel"
          >
            <h3 class="omb-panel-title">Add a row</h3>
            <div class="omb-layout-list">
              <button
                v-for="columns in [1, 2, 3, 4]"
                :key="columns"
                type="button"
                class="omb-layout-btn"
                :data-testid="`rows-add-row-${columns}`"
                :disabled="!canAddRow"
                @click="editor.addRow(columns)"
              >
                <span class="omb-layout-preview">
                  <span v-for="i in columns" :key="i" class="omb-layout-cell" />
                </span>
                <span>{{ columns }} column{{ columns > 1 ? 's' : '' }}</span>
              </button>
            </div>

            <LayersPanel
              class="omb-mt"
              :editor="editor"
              :state="state"
              @delete-row="removeRowWithUndo"
            />

            <h3 class="omb-panel-title omb-mt">Save selected row</h3>
            <p v-if="!selectedRowForSave" class="omb-panel-hint">
              Select a row or a block on the canvas to save its row for reuse.
            </p>
            <form class="omb-inline-form" @submit.prevent="saveSelectedRow">
              <input
                v-model="rowName"
                type="text"
                placeholder="Row name"
                data-testid="save-row-name"
                :disabled="!selectedRowForSave"
              />
              <button
                type="submit"
                class="omb-btn omb-btn-small"
                data-testid="save-row-btn"
                :disabled="!selectedRowForSave"
              >
                Save
              </button>
            </form>
          </div>

          <div
            v-else-if="activeTab === 'saved'"
            id="omb-panel-saved"
            role="tabpanel"
            aria-labelledby="omb-tab-saved"
            class="omb-panel-section"
            data-testid="saved-panel"
          >
            <div class="omb-panel-header-row">
              <h3 class="omb-panel-title">{{ messages.savedBlocksTitle }}</h3>
              <button
                type="button"
                class="omb-link-btn"
                data-testid="saved-refresh"
                @click="refreshSavedContent"
              >
                Refresh
              </button>
            </div>
            <p class="omb-panel-hint">
              Reuse saved blocks and rows in any email. Rename, duplicate or remove them safely.
            </p>
            <label class="omb-field omb-mt">
              <span>Search saved content</span>
              <input
                type="search"
                :value="savedSearch"
                placeholder="Search saved content"
                data-testid="saved-search"
                @input="onSavedSearchInput"
              />
            </label>
            <div class="omb-filter-row" role="group" aria-label="Filter saved content">
              <button
                v-for="filter in savedFilters"
                :key="filter.id"
                type="button"
                class="omb-filter-btn"
                :class="{ active: savedFilter === filter.id }"
                :aria-pressed="savedFilter === filter.id"
                :data-testid="`saved-filter-${filter.id}`"
                @click="savedFilter = filter.id"
              >
                <span>{{ filter.label }}</span>
                <span class="omb-filter-count">{{ filter.count }}</span>
              </button>
            </div>
            <p
              v-if="savedActionError"
              class="omb-error"
              role="alert"
              data-testid="saved-action-error"
            >
              {{ savedActionError }}
            </p>
            <p
              v-if="savedLoading"
              class="omb-panel-hint omb-mt"
              role="status"
              data-testid="saved-loading"
            >
              Loading saved content…
            </p>
            <div v-else-if="savedError" class="omb-error-row" role="alert">
              <p class="omb-error" data-testid="saved-error">{{ savedError }}</p>
              <button
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="saved-retry"
                @click="refreshSavedContent"
              >
                Retry
              </button>
            </div>

            <div data-testid="saved-blocks-panel">
              <h3 class="omb-panel-title omb-mt">Saved blocks</h3>
              <p v-if="!selectedBlockForSave" class="omb-panel-hint">
                Select a block on the canvas to save it for reuse.
              </p>
              <form class="omb-inline-form" @submit.prevent="saveSelectedBlock">
                <input
                  v-model="blockName"
                  type="text"
                  placeholder="Block name"
                  aria-label="Saved block name"
                  data-testid="save-block-name"
                  :disabled="!selectedBlockForSave"
                />
                <button
                  type="submit"
                  class="omb-btn omb-btn-small"
                  data-testid="save-block-btn"
                  :disabled="!selectedBlockForSave"
                >
                  Save
                </button>
              </form>

              <template v-if="!savedLoading && !savedError">
                <p
                  v-if="visibleSavedBlocks.length === 0"
                  class="omb-panel-hint omb-mt"
                  :data-testid="savedBlocks.length === 0 ? 'saved-blocks-empty' : 'saved-blocks-no-match'"
                >
                  {{
                    savedBlocks.length === 0
                      ? 'No saved blocks yet. Save a selected block to reuse it in any email.'
                      : 'No saved blocks match your search or filter.'
                  }}
                </p>
                <div v-else class="omb-list omb-mt" data-testid="saved-blocks-list">
                  <div
                    v-for="(saved, index) in visibleSavedBlocks"
                    :key="saved.id"
                    class="omb-content-card"
                    :data-testid="`saved-block-item-${index}`"
                  >
                    <div class="omb-content-card-main">
                      <div class="omb-content-preview" aria-hidden="true">
                        <iframe
                          class="omb-content-preview-frame"
                          :srcdoc="savedBlockPreviews[saved.id] ?? ''"
                          sandbox=""
                          tabindex="-1"
                          loading="lazy"
                          :title="`${saved.name} preview`"
                          :data-testid="`saved-block-preview-${index}`"
                        />
                      </div>
                      <div class="omb-list-main">
                        <form
                          v-if="renamingSavedKey === savedKey('block', saved.id)"
                          class="omb-inline-form omb-content-rename"
                          @submit.prevent="commitRenameSavedBlock(saved)"
                        >
                          <input
                            v-model="renameSavedValue"
                            type="text"
                            :aria-label="`Rename ${saved.name}`"
                            :data-testid="`rename-saved-block-input-${index}`"
                          />
                          <button
                            type="submit"
                            class="omb-btn omb-btn-small"
                            :data-testid="`rename-saved-block-save-${index}`"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            class="omb-btn omb-btn-small"
                            :data-testid="`rename-saved-block-cancel-${index}`"
                            @click="cancelRenameSaved"
                          >
                            Cancel
                          </button>
                        </form>
                        <template v-else>
                          <strong>{{ saved.name }}</strong>
                          <span>{{ saved.block.type }} block</span>
                        </template>
                        <p
                          v-if="savedRenameError && renamingSavedKey === savedKey('block', saved.id)"
                          class="omb-error"
                          role="alert"
                          :data-testid="`rename-saved-block-error-${index}`"
                        >
                          {{ savedRenameError }}
                        </p>
                      </div>
                    </div>
                    <div
                      v-if="renamingSavedKey !== savedKey('block', saved.id)"
                      class="omb-list-actions omb-content-actions"
                    >
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`insert-saved-block-${index}`"
                        @click="insertSavedBlock(saved.id)"
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`rename-saved-block-${index}`"
                        @click="startRenameSaved('block', saved, index)"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`duplicate-saved-block-${index}`"
                        @click="duplicateSavedBlock(saved.id)"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        class="omb-icon-btn omb-danger"
                        :title="`Delete ${saved.name}`"
                        :aria-label="`Delete saved block ${saved.name}`"
                        :data-testid="`delete-saved-block-${index}`"
                        @click="deleteSavedBlock(saved.id)"
                      >
                        <AppIcon name="trash" :size="14" />
                      </button>
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <div data-testid="saved-rows-panel">
              <h3 class="omb-panel-title omb-mt">{{ messages.savedRowsTitle }}</h3>
              <template v-if="!savedLoading && !savedError">
                <p
                  v-if="visibleSavedRows.length === 0"
                  class="omb-panel-hint"
                  :data-testid="savedRows.length === 0 ? 'saved-rows-empty' : 'saved-rows-no-match'"
                >
                  {{
                    savedRows.length === 0
                      ? 'No saved rows yet. Save a row from the Rows tab to reuse it in any email.'
                      : 'No saved rows match your search or filter.'
                  }}
                </p>
                <div v-else class="omb-list" data-testid="saved-rows-list">
                  <div
                    v-for="(saved, index) in visibleSavedRows"
                    :key="saved.id"
                    class="omb-content-card"
                    :data-testid="`saved-row-item-${index}`"
                  >
                    <div class="omb-content-card-main">
                      <div class="omb-content-preview" aria-hidden="true">
                        <iframe
                          class="omb-content-preview-frame"
                          :srcdoc="savedRowPreviews[saved.id] ?? ''"
                          sandbox=""
                          tabindex="-1"
                          loading="lazy"
                          :title="`${saved.name} preview`"
                          :data-testid="`saved-row-preview-${index}`"
                        />
                      </div>
                      <div class="omb-list-main">
                        <form
                          v-if="renamingSavedKey === savedKey('row', saved.id)"
                          class="omb-inline-form omb-content-rename"
                          @submit.prevent="commitRenameSavedRow(saved)"
                        >
                          <input
                            v-model="renameSavedValue"
                            type="text"
                            :aria-label="`Rename ${saved.name}`"
                            :data-testid="`rename-saved-row-input-${index}`"
                          />
                          <button
                            type="submit"
                            class="omb-btn omb-btn-small"
                            :data-testid="`rename-saved-row-save-${index}`"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            class="omb-btn omb-btn-small"
                            :data-testid="`rename-saved-row-cancel-${index}`"
                            @click="cancelRenameSaved"
                          >
                            Cancel
                          </button>
                        </form>
                        <template v-else>
                          <strong>{{ saved.name }}</strong>
                          <span>
                            {{ saved.row.columns.length }} column{{ saved.row.columns.length > 1 ? 's' : '' }}
                          </span>
                        </template>
                        <p
                          v-if="savedRenameError && renamingSavedKey === savedKey('row', saved.id)"
                          class="omb-error"
                          role="alert"
                          :data-testid="`rename-saved-row-error-${index}`"
                        >
                          {{ savedRenameError }}
                        </p>
                      </div>
                    </div>
                    <div
                      v-if="renamingSavedKey !== savedKey('row', saved.id)"
                      class="omb-list-actions omb-content-actions"
                    >
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`insert-saved-row-${index}`"
                        @click="insertSavedRow(saved.id)"
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`rename-saved-row-${index}`"
                        @click="startRenameSaved('row', saved, index)"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`duplicate-saved-row-${index}`"
                        @click="duplicateSavedRow(saved.id)"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        class="omb-icon-btn omb-danger"
                        :title="`Delete ${saved.name}`"
                        :aria-label="`Delete saved row ${saved.name}`"
                        :data-testid="`delete-saved-row-${index}`"
                        @click="deleteSavedRow(saved.id)"
                      >
                        <AppIcon name="trash" :size="14" />
                      </button>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <div
            v-else-if="activeTab === 'designs'"
            id="omb-panel-designs"
            role="tabpanel"
            aria-labelledby="omb-tab-designs"
            class="omb-panel-section"
            data-testid="designs-panel"
          >
            <div class="omb-panel-header-row">
              <h3 class="omb-panel-title">Design drafts</h3>
              <button
                type="button"
                class="omb-link-btn"
                data-testid="designs-refresh"
                @click="refreshDesigns"
              >
                Refresh
              </button>
            </div>
            <p class="omb-panel-hint">
              Save multiple drafts, switch between them safely, and keep autosave state per draft.
            </p>
            <form class="omb-inline-form" @submit.prevent="createBlankDraft">
              <input
                v-model="newDesignName"
                type="text"
                placeholder="Draft name"
                aria-label="New draft name"
                data-testid="draft-name-input"
              />
              <button
                type="submit"
                class="omb-btn omb-btn-small omb-btn-primary"
                data-testid="create-draft-btn"
              >
                New draft
              </button>
            </form>
            <div class="omb-draft-save-row">
              <button
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="save-as-draft-btn"
                @click="saveCurrentAsDraft"
              >
                Save current as new draft
              </button>
            </div>
            <p
              v-if="designActionError"
              class="omb-error"
              role="alert"
              data-testid="drafts-error"
            >
              {{ designActionError }}
            </p>
            <label class="omb-field omb-mt">
              <span>Search drafts</span>
              <input
                type="search"
                :value="designSearch"
                placeholder="Search drafts"
                data-testid="draft-search"
                @input="onDesignSearchInput"
              />
            </label>
            <p
              v-if="designsLoading"
              class="omb-panel-hint omb-mt"
              role="status"
              data-testid="designs-loading"
            >
              Loading drafts…
            </p>
            <div v-else-if="designsError" class="omb-error-row" role="alert">
              <p class="omb-error" data-testid="designs-error">{{ designsError }}</p>
              <button
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="designs-retry"
                @click="refreshDesigns"
              >
                Retry
              </button>
            </div>
            <p
              v-else-if="designs.length === 0"
              class="omb-panel-hint omb-mt"
              data-testid="designs-empty"
            >
              {{
                designSearch.trim()
                  ? 'No drafts match your search.'
                  : 'No drafts yet. Save the current email as a draft or create a new one.'
              }}
            </p>
            <div v-else class="omb-list omb-mt" data-testid="designs-list">
              <div
                v-for="(item, index) in designs"
                :key="item.id"
                class="omb-draft-item"
                :class="{ 'is-active': activeDesignId === item.id }"
                :data-testid="`draft-item-${index}`"
              >
                <div class="omb-draft-head">
                  <form
                    v-if="renamingDesignId === item.id"
                    class="omb-inline-form omb-draft-rename"
                    @submit.prevent="commitRenameDraft(item)"
                  >
                    <input
                      v-model="renameDesignValue"
                      type="text"
                      :aria-label="`Rename ${item.name}`"
                      :data-testid="`draft-rename-input-${index}`"
                    />
                    <button
                      type="submit"
                      class="omb-btn omb-btn-small"
                      :data-testid="`draft-rename-save-${index}`"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      class="omb-btn omb-btn-small"
                      :data-testid="`draft-rename-cancel-${index}`"
                      @click="cancelRenameDraft"
                    >
                      Cancel
                    </button>
                  </form>
                  <template v-else>
                    <strong class="omb-draft-name">{{ item.name }}</strong>
                    <span
                      v-if="activeDesignId === item.id"
                      class="omb-badge"
                      data-testid="draft-current-badge"
                    >
                      Current
                    </span>
                  </template>
                </div>
                <span class="omb-draft-meta">
                  {{ item.rowCount ?? 0 }} row{{ (item.rowCount ?? 0) === 1 ? '' : 's' }} ·
                  {{ item.blockCount ?? 0 }} block{{ (item.blockCount ?? 0) === 1 ? '' : 's' }} ·
                  Updated {{ formatVersionDate(item.updatedAt) }}
                </span>
                <span
                  class="omb-draft-state"
                  :class="`is-${draftStatusKind(item)}`"
                  role="status"
                  :data-testid="`draft-status-${index}`"
                >
                  <span class="omb-autosave-dot" aria-hidden="true" />
                  {{ draftStatusLabel(item) }}
                </span>
                <div class="omb-list-actions omb-draft-actions">
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :disabled="activeDesignId === item.id"
                    :data-testid="`open-draft-${index}`"
                    @click="openDraft(item)"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`rename-draft-${index}`"
                    @click="startRenameDraft(item, index)"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`duplicate-draft-${index}`"
                    @click="duplicateDraft(item)"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    class="omb-icon-btn omb-danger"
                    :title="`Delete ${item.name}`"
                    :aria-label="`Delete ${item.name}`"
                    :data-testid="`delete-draft-${index}`"
                    @click="deleteDraft(item)"
                  >
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
                <p
                  v-if="designNameError && renamingDesignId === item.id"
                  class="omb-error"
                  role="alert"
                  :data-testid="`draft-rename-error-${index}`"
                >
                  {{ designNameError }}
                </p>
              </div>
            </div>
          </div>

          <div
            v-else-if="activeTab === 'templates'"
            id="omb-panel-templates"
            role="tabpanel"
            aria-labelledby="omb-tab-templates"
            class="omb-panel-section"
            data-testid="templates-panel"
          >
            <div class="omb-panel-header-row">
              <h3 class="omb-panel-title">Templates</h3>
              <button
                type="button"
                class="omb-link-btn"
                data-testid="templates-refresh"
                @click="refreshTemplates"
              >
                Refresh
              </button>
            </div>
            <p class="omb-panel-hint">Start from a ready-made layout or reuse your own.</p>
            <label class="omb-field omb-mt">
              <span>Search templates</span>
              <input
                type="search"
                :value="templateSearch"
                placeholder="Search templates"
                data-testid="template-search"
                @input="onTemplateSearchInput"
              />
            </label>
            <div class="omb-filter-row" role="group" aria-label="Filter templates">
              <button
                v-for="filter in templateFilters"
                :key="filter.id"
                type="button"
                class="omb-filter-btn"
                :class="{ active: templateFilter === filter.id }"
                :aria-pressed="templateFilter === filter.id"
                :data-testid="`template-filter-${filter.id}`"
                @click="templateFilter = filter.id"
              >
                <span>{{ filter.label }}</span>
                <span class="omb-filter-count">{{ filter.count }}</span>
              </button>
            </div>
            <p
              v-if="templateActionError"
              class="omb-error"
              role="alert"
              data-testid="template-action-error"
            >
              {{ templateActionError }}
            </p>
            <p
              v-if="templatesLoading"
              class="omb-panel-hint omb-mt"
              role="status"
              data-testid="templates-loading"
            >
              Loading templates…
            </p>
            <div v-else-if="templatesError" class="omb-error-row" role="alert">
              <p class="omb-error" data-testid="templates-error">{{ templatesError }}</p>
              <button
                type="button"
                class="omb-btn omb-btn-small"
                data-testid="templates-retry"
                @click="refreshTemplates"
              >
                Retry
              </button>
            </div>
            <p
              v-else-if="visibleTemplates.length === 0"
              class="omb-panel-hint omb-mt"
              data-testid="templates-empty"
            >
              {{
                templateSearch.trim() || templateFilter !== 'all'
                  ? 'No templates match your search or filter.'
                  : 'No templates yet. Save the current email to create one.'
              }}
            </p>
            <div v-else class="omb-template-list omb-mt" data-testid="templates-list">
              <div
                v-for="(template, index) in visibleTemplates"
                :key="template.id"
                class="omb-template-card"
                :data-testid="`template-card-${index}`"
              >
                <div class="omb-content-card-main">
                  <div class="omb-content-preview" aria-hidden="true">
                    <iframe
                      class="omb-content-preview-frame"
                      :srcdoc="templatePreviews[template.id] ?? ''"
                      sandbox=""
                      tabindex="-1"
                      loading="lazy"
                      :title="`${template.name} preview`"
                      :data-testid="`template-preview-${index}`"
                    />
                  </div>
                  <div class="omb-template-info">
                    <form
                      v-if="renamingTemplateId === template.id"
                      class="omb-inline-form omb-content-rename"
                      @submit.prevent="commitRenameTemplate(template)"
                    >
                      <input
                        v-model="renameTemplateValue"
                        type="text"
                        :aria-label="`Rename ${template.name}`"
                        :data-testid="`rename-template-input-${index}`"
                      />
                      <button
                        type="submit"
                        class="omb-btn omb-btn-small"
                        :data-testid="`rename-template-save-${index}`"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        class="omb-btn omb-btn-small"
                        :data-testid="`rename-template-cancel-${index}`"
                        @click="cancelRenameTemplate"
                      >
                        Cancel
                      </button>
                    </form>
                    <template v-else>
                      <strong>{{ template.name }}</strong>
                      <span class="omb-badge">{{ template.builtIn ? 'Starter' : 'Custom' }}</span>
                    </template>
                    <p v-if="template.description">{{ template.description }}</p>
                    <span class="omb-template-meta">
                      {{ template.design.rows.length }} row{{ template.design.rows.length === 1 ? '' : 's' }}
                    </span>
                    <p
                      v-if="templateRenameError && renamingTemplateId === template.id"
                      class="omb-error"
                      role="alert"
                      :data-testid="`rename-template-error-${index}`"
                    >
                      {{ templateRenameError }}
                    </p>
                  </div>
                </div>
                <div class="omb-template-actions">
                  <button
                    type="button"
                    class="omb-btn omb-btn-small omb-btn-primary"
                    :data-testid="`use-template-${index}`"
                    @click="useTemplate(template)"
                  >
                    Use
                  </button>
                  <button
                    v-if="!template.builtIn"
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`rename-template-${index}`"
                    @click="startRenameTemplate(template, index)"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`duplicate-template-${index}`"
                    @click="duplicateTemplateItem(template.id)"
                  >
                    Duplicate
                  </button>
                  <button
                    v-if="!template.builtIn"
                    type="button"
                    class="omb-icon-btn omb-danger"
                    :title="`Delete ${template.name}`"
                    :aria-label="`Delete template ${template.name}`"
                    :data-testid="`delete-template-${index}`"
                    @click="deleteTemplate(template.id)"
                  >
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
              </div>
            </div>

            <h3 class="omb-panel-title omb-mt">Save current email</h3>
            <form class="omb-inline-form" @submit.prevent="saveTemplate">
              <input
                v-model="templateName"
                type="text"
                :placeholder="design.name"
                aria-label="Template name"
                data-testid="save-template-name"
              />
              <button type="submit" class="omb-btn omb-btn-small" data-testid="save-template-btn">
                Save
              </button>
            </form>
            <p
              v-if="templateSaveError"
              class="omb-error"
              role="alert"
              data-testid="template-save-error"
            >
              {{ templateSaveError }}
            </p>
          </div>

          <div
            v-else-if="activeTab === 'audit'"
            id="omb-panel-audit"
            role="tabpanel"
            aria-labelledby="omb-tab-audit"
            class="omb-panel-section"
            data-testid="audit-panel"
          >
            <div class="omb-panel-header-row">
              <h3 class="omb-panel-title">{{ messages.auditTitle }}</h3>
              <span class="omb-panel-hint">{{ auditIssues.length }} issue{{ auditIssues.length === 1 ? '' : 's' }}</span>
            </div>
            <div class="omb-audit-summary" role="group" aria-label="Filter audit issues">
              <button
                v-for="filter in auditFilters"
                :key="filter.id"
                type="button"
                class="omb-audit-filter"
                :class="[`is-${filter.id}`, { active: auditFilter === filter.id }]"
                :aria-pressed="auditFilter === filter.id"
                :data-testid="`audit-filter-${filter.id}`"
                @click="auditFilter = filter.id"
              >
                <span>{{ filter.label }}</span>
                <span class="omb-audit-filter-count" :data-testid="`audit-count-${filter.id}`">
                  {{ filter.count }}
                </span>
              </button>
            </div>
            <p v-if="auditIssues.length === 0" class="omb-panel-hint" data-testid="audit-empty">
              No issues found. Your email looks ready.
            </p>
            <p
              v-else-if="visibleAuditIssues.length === 0"
              class="omb-panel-hint"
              data-testid="audit-filter-empty"
            >
              No {{ auditFilter }} issues found.
            </p>
            <div v-else class="omb-list">
              <button
                v-for="(issue, index) in visibleAuditIssues"
                :key="`${issue.code}-${issue.blockId ?? issue.rowId ?? index}`"
                type="button"
                class="omb-list-item omb-audit-item"
                :class="`is-${issue.severity}`"
                :aria-label="`${auditSeverityLabel(issue.severity)}: ${issue.message} (${issue.code}). Select to edit`"
                :data-testid="`audit-issue-${index}`"
                @click="selectAuditIssue(issue)"
              >
                <span class="omb-audit-main">
                  <span class="omb-audit-severity">{{ issue.severity }}</span>
                  <strong>{{ issue.message }}</strong>
                  <span>{{ issue.code }} · Select to edit</span>
                </span>
              </button>
            </div>
          </div>

          <div
            v-else-if="activeTab === 'history'"
            id="omb-panel-history"
            role="tabpanel"
            aria-labelledby="omb-tab-history"
            class="omb-panel-section"
            data-testid="history-panel"
          >
            <div class="omb-panel-header-row">
              <h3 class="omb-panel-title">{{ messages.historyTitle }}</h3>
              <button type="button" class="omb-link-btn" @click="refreshVersions">Refresh</button>
            </div>
            <p class="omb-panel-hint">
              Save snapshots of the current email and restore an earlier version at any time.
              Restoring auto-saves the current design first.
            </p>
            <form class="omb-inline-form" @submit.prevent="saveVersion">
              <input
                v-model="versionName"
                type="text"
                :placeholder="design.name || 'Version name'"
                aria-label="Version name"
                data-testid="version-name"
              />
              <button type="submit" class="omb-btn omb-btn-small" data-testid="save-version-btn">
                Save version
              </button>
            </form>
            <label class="omb-field omb-mt">
              <span>Search versions</span>
              <input
                type="search"
                :value="versionSearch"
                placeholder="Search versions"
                data-testid="version-search"
                @input="onVersionSearchInput"
              />
            </label>
            <p
              v-if="historyError"
              class="omb-error"
              role="alert"
              data-testid="history-error"
            >
              {{ historyError }}
            </p>
            <p
              v-if="versions.length === 0"
              class="omb-panel-hint omb-mt"
              data-testid="history-empty"
            >
              {{
                versionSearch.trim()
                  ? 'No versions match your search.'
                  : 'No saved versions yet.'
              }}
            </p>
            <div v-else class="omb-list omb-mt">
              <div
                v-for="(version, index) in versions"
                :key="version.id"
                class="omb-list-item omb-history-item"
                :data-testid="`history-item-${index}`"
              >
                <div v-if="renamingVersionId === version.id" class="omb-history-rename">
                  <form
                    class="omb-inline-form"
                    @submit.prevent="commitVersionRename(version)"
                  >
                    <input
                      v-model="renameVersionValue"
                      type="text"
                      :aria-label="`Rename ${version.name}`"
                      :data-testid="`rename-version-input-${index}`"
                    />
                    <button
                      type="submit"
                      class="omb-btn omb-btn-small"
                      :data-testid="`rename-version-save-${index}`"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      class="omb-btn omb-btn-small"
                      :data-testid="`rename-version-cancel-${index}`"
                      @click="cancelVersionRename"
                    >
                      Cancel
                    </button>
                  </form>
                </div>
                <div v-else class="omb-list-main">
                  <div class="omb-history-name-row">
                    <strong>{{ version.name }}</strong>
                    <span
                      v-if="version.auto"
                      class="omb-badge"
                      data-testid="version-auto-badge"
                    >
                      Auto
                    </span>
                  </div>
                  <span>{{ formatVersionDate(version.createdAt) }}</span>
                </div>
                <div class="omb-list-actions omb-history-actions">
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`preview-version-${index}`"
                    @click="previewVersion(version)"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`restore-version-${index}`"
                    @click="restoreVersion(version.id)"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    class="omb-btn omb-btn-small"
                    :data-testid="`rename-version-${index}`"
                    @click="startVersionRename(version, index)"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    class="omb-icon-btn omb-danger"
                    title="Delete version"
                    aria-label="Delete version"
                    :data-testid="`delete-version-${index}`"
                    @click="deleteVersion(version.id)"
                  >
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
      </slot>

      <main ref="stageEl" class="omb-stage">
        <div class="omb-stage-bar">
          <span class="omb-stage-title">Canvas</span>
          <span class="omb-stage-meta">
            {{ isMobile ? 'Mobile · 375px' : `Desktop · ${design.body.contentWidth}px` }}
          </span>
        </div>
        <EmailCanvas
          :editor="editor"
          :state="state"
          @open-templates="selectTab('templates')"
          @deleted="onCanvasDeleted"
        />
      </main>

      <slot
        name="sidebar-right"
        :editor="editor"
        :state="state"
        :messages="messages"
        :drawer-open="rightDrawerOpen"
        :toggle-drawer="toggleRightDrawer"
        :close-drawer="() => (rightDrawerOpen = false)"
      >
      <aside
        id="omb-properties-panel"
        class="omb-sidebar omb-sidebar-right"
        :class="{ 'is-open': rightDrawerOpen }"
      >
        <button
          type="button"
          class="omb-icon-btn omb-drawer-close"
          aria-label="Close properties"
          data-testid="close-right-panel"
          @click="rightDrawerOpen = false"
        >
          <AppIcon name="close" :size="16" />
        </button>
        <PropertiesPanel :editor="editor" :state="state">
          <template #custom-inspector="slotProps">
            <slot name="custom-inspector" v-bind="slotProps" />
          </template>
        </PropertiesPanel>
      </aside>
      </slot>
    </div>

    <div v-if="status" class="omb-toast" role="status" data-testid="toast">
      <span>{{ status }}</span>
      <button
        v-if="statusAction"
        type="button"
        class="omb-toast-action"
        data-testid="toast-action"
        @click="runStatusAction"
      >
        {{ statusAction.label }}
      </button>
    </div>

    <div v-if="modal" class="omb-modal-backdrop" @click.self="onBackdropClick">
      <div
        ref="modalEl"
        class="omb-modal"
        :class="{ 'omb-modal-wide': modal.type === 'preview' || modal.type === 'version-preview' || modal.type === 'export-html' || modal.type === 'export-text' || modal.type === 'export-json' || modal.type === 'import-json' }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="omb-modal-title"
        tabindex="-1"
        data-testid="modal"
      >
        <header class="omb-modal-head">
          <h2 id="omb-modal-title" v-if="modal.type === 'preview'">Email preview</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'version-preview'">Version preview</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'send-test'">Send test email</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-html'">Export HTML</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-text'">{{ messages.plainTextVersion }}</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-json'">{{ messages.designJson }}</h2>
          <h2 id="omb-modal-title" v-else>{{ messages.importTitle }}</h2>
          <button type="button" class="omb-icon-btn" :aria-label="messages.close" data-testid="modal-close" @click="closeModal">
            <AppIcon name="close" />
          </button>
        </header>

        <div v-if="modal.type === 'preview'" class="omb-modal-body">
          <div class="omb-preview-controls">
            <div class="omb-segmented" role="group" aria-label="Preview width">
              <button
                type="button"
                :class="{ active: !isMobile }"
                data-testid="preview-desktop-btn"
                @click="editor.setPreviewMode('desktop')"
              >
                <AppIcon name="desktop" :size="14" /> Desktop
              </button>
              <button
                type="button"
                :class="{ active: isMobile }"
                data-testid="preview-mobile-btn"
                @click="editor.setPreviewMode('mobile')"
              >
                <AppIcon name="mobile" :size="14" /> Mobile
              </button>
            </div>
            <label class="omb-toggle">
              <input v-model="previewDark" type="checkbox" data-testid="preview-dark-toggle" />
              <span>Dark mode preview</span>
            </label>
          </div>
          <div v-if="previewTags.length" class="omb-preview-data">
            <p class="omb-panel-hint">
              Sample merge data: fill values for conditions and merge tags. Arrays/objects can be
              entered as JSON (for example <code>[{"name":"Tea"}]</code>) to preview loops. Exported
              HTML keeps the tags.
            </p>
            <div class="omb-preview-data-grid">
              <label v-for="tag in previewTags" :key="tag" class="omb-field">
                <span>{{ tag }}</span>
                <input
                  v-model="sampleData[tag]"
                  type="text"
                  :placeholder="`{{${tag}}}`"
                  :data-testid="`preview-data-${tag}`"
                />
              </label>
            </div>
          </div>
          <div
            class="omb-preview-stage"
            :class="{ 'is-dark': previewDark, 'is-mobile': isMobile }"
            data-testid="preview-stage"
          >
            <iframe
              class="omb-preview-frame"
              title="Email preview"
              sandbox=""
              data-testid="preview-frame"
              :srcdoc="previewHtml"
            />
          </div>
        </div>

        <div v-else-if="modal.type === 'send-test'" class="omb-modal-body">
          <p class="omb-panel-hint">
            Sends the current email with preview sample data applied through your configured send
            test port. The exported merge tags and layout remain unchanged.
          </p>
          <form class="omb-send-test-form" novalidate @submit.prevent="submitSendTest">
            <label class="omb-field">
              <span>Recipient email</span>
              <input
                v-model="sendTestTo"
                type="email"
                inputmode="email"
                autocomplete="email"
                placeholder="you@example.com"
                aria-label="Recipient email"
                data-testid="send-test-to"
              />
            </label>
            <p v-if="sendTestError" class="omb-error" role="alert" data-testid="send-test-error">
              {{ sendTestError }}
            </p>
            <button
              type="submit"
              class="omb-btn omb-btn-primary"
              :disabled="sendTestSending"
              data-testid="send-test-submit"
            >
              {{ sendTestSending ? 'Sending…' : 'Send test' }}
            </button>
          </form>
        </div>

        <div v-else-if="modal.type === 'export-html'" class="omb-modal-body">
          <p class="omb-panel-hint">{{ messages.exportHtmlHint }}</p>
          <div class="omb-export-options" role="group" :aria-label="messages.exportOptions">
            <label class="omb-toggle">
              <input
                v-model="exportHtmlOptions.minify"
                type="checkbox"
                data-testid="export-option-minify"
              />
              <span>{{ messages.minifyOption }}</span>
            </label>
            <label class="omb-toggle">
              <input
                v-model="exportHtmlOptions.inlineStyles"
                type="checkbox"
                data-testid="export-option-inline-styles"
              />
              <span>{{ messages.inlineStylesOption }}</span>
            </label>
            <label class="omb-toggle">
              <input
                v-model="exportHtmlOptions.includePlainText"
                type="checkbox"
                data-testid="export-option-plain-text"
              />
              <span>{{ messages.includePlainTextOption }}</span>
            </label>
          </div>
          <p v-if="exportHtmlOptions.includePlainText" class="omb-panel-hint" data-testid="export-plain-text-hint">
            {{ messages.includePlainTextHint }}
          </p>
          <CodeViewer
            :content="exportHtml"
            :label="messages.exportedHtml"
            testid="export-html-code"
            :search-label="`${messages.searchOutput}: ${messages.exportedHtml}`"
            :wrap-label="messages.wrapLines"
            :matches-label="messages.searchMatches"
            :previous-label="messages.previousMatch"
            :next-label="messages.nextMatch"
            :no-matches-label="messages.noMatches"
            :match-of-label="messages.matchOf"
          />
        </div>

        <div v-else-if="modal.type === 'export-text'" class="omb-modal-body">
          <p class="omb-panel-hint">{{ messages.exportTextHint }}</p>
          <CodeViewer
            :content="exportText"
            :label="messages.plainTextVersion"
            testid="export-text-code"
            :search-label="`${messages.searchOutput}: ${messages.plainTextVersion}`"
            :wrap-label="messages.wrapLines"
            :matches-label="messages.searchMatches"
            :previous-label="messages.previousMatch"
            :next-label="messages.nextMatch"
            :no-matches-label="messages.noMatches"
            :match-of-label="messages.matchOf"
          />
        </div>

        <div v-else-if="modal.type === 'export-json'" class="omb-modal-body">
          <div class="omb-export-options" role="group" :aria-label="messages.exportOptions">
            <label class="omb-toggle">
              <input
                v-model="exportJsonOptions.minify"
                type="checkbox"
                data-testid="export-json-minify"
              />
              <span>{{ messages.minifyOption }}</span>
            </label>
          </div>
          <CodeViewer
            :content="exportJson"
            :label="messages.designJson"
            testid="export-json-code"
            :search-label="`${messages.searchOutput}: ${messages.designJson}`"
            :wrap-label="messages.wrapLines"
            :matches-label="messages.searchMatches"
            :previous-label="messages.previousMatch"
            :next-label="messages.nextMatch"
            :no-matches-label="messages.noMatches"
            :match-of-label="messages.matchOf"
          />
        </div>

        <div v-else-if="modal.type === 'version-preview'" class="omb-modal-body">
          <p class="omb-panel-hint">
            <strong>{{ modal.version.name }}</strong> ·
            {{ formatVersionDate(modal.version.createdAt) }}
            <span v-if="modal.version.auto"> · Auto snapshot</span>
          </p>
          <div class="omb-preview-stage">
            <iframe
              class="omb-preview-frame"
              title="Saved version preview"
              sandbox=""
              data-testid="version-preview-frame"
              :srcdoc="versionPreviewHtml"
            />
          </div>
        </div>

        <div v-else class="omb-modal-body">
          <div class="omb-import-layout">
            <div class="omb-import-input-col">
              <p class="omb-panel-hint">{{ messages.importHint }}</p>
              <input
                type="file"
                accept="application/json,.json"
                :aria-label="messages.importFileLabel"
                data-testid="import-file"
                @change="onImportFile"
              />
              <textarea
                v-model="importText"
                class="omb-code-box omb-code-input"
                :aria-label="messages.importInputLabel"
                placeholder="{ &quot;schemaVersion&quot;: 1, ... }"
                data-testid="import-json-input"
              />
              <p
                v-if="displayImportError"
                class="omb-error"
                role="alert"
                data-testid="import-error"
              >
                {{ displayImportError }}
              </p>
              <div
                v-if="importPreview && !importPreview.valid && importPreview.line !== undefined"
                class="omb-import-error-location"
                data-testid="import-error-location"
              >
                <span>{{ messages.lineLabel }} {{ importPreview.line }}</span>
                <span v-if="importPreview.column !== undefined">
                  · {{ messages.columnLabel }} {{ importPreview.column }}
                </span>
                <code v-if="importErrorLineText" data-testid="import-error-line">{{ importPreview.line }} | {{ importErrorLineText }}</code>
              </div>
            </div>
            <aside class="omb-import-side">
              <section class="omb-import-guide" data-testid="import-schema-guide">
                <h3>{{ messages.importSchemaGuide }}</h3>
                <p>{{ messages.importSchemaHint }}</p>
                <pre aria-hidden="true">{
  "schemaVersion": 1,
  "body": { ... },
  "rows": [ ... ],
  "mergeTags": []
}</pre>
              </section>
              <section v-if="importPreview" class="omb-import-preview" data-testid="import-preview">
                <h3>{{ messages.importPreviewTitle }}</h3>
                <template v-if="importPreview.valid">
                  <p class="omb-import-valid" data-testid="import-preview-status">
                    <AppIcon name="check" :size="15" /> {{ messages.importValid }}
                  </p>
                  <dl v-if="importPreview.design" class="omb-import-summary">
                    <div>
                      <dt>{{ messages.schemaVersionLabel }}</dt>
                      <dd>{{ importPreview.design.schemaVersion }}</dd>
                    </div>
                    <div>
                      <dt>{{ messages.rowsSummary }}</dt>
                      <dd data-testid="import-preview-rows">{{ importPreview.rows ?? 0 }}</dd>
                    </div>
                    <div>
                      <dt>{{ messages.columnsSummary }}</dt>
                      <dd>{{ importPreview.columns ?? 0 }}</dd>
                    </div>
                    <div>
                      <dt>{{ messages.blocksSummary }}</dt>
                      <dd data-testid="import-preview-blocks">{{ importPreview.blocks ?? 0 }}</dd>
                    </div>
                    <div>
                      <dt>{{ messages.bytesSummary }}</dt>
                      <dd>{{ importPreview.bytes }}</dd>
                    </div>
                  </dl>
                  <iframe
                    class="omb-import-preview-frame"
                    :title="messages.importPreviewFrameTitle"
                    sandbox=""
                    data-testid="import-preview-frame"
                    :srcdoc="importPreviewHtml"
                  />
                </template>
                <template v-else>
                  <p class="omb-import-invalid" data-testid="import-preview-invalid">
                    <AppIcon name="close" :size="15" /> {{ messages.importInvalid }}
                  </p>
                </template>
              </section>
            </aside>
          </div>
        </div>

        <footer class="omb-modal-foot">
          <template v-if="modal.type === 'export-html'">
            <button type="button" class="omb-btn" @click="copyCode(exportHtml)">
              <AppIcon name="copy" :size="16" /> {{ messages.copyHtml }}
            </button>
            <button type="button" class="omb-btn omb-btn-primary" data-testid="download-html" @click="downloadHtml">
              <AppIcon name="download" :size="16" />
              {{ exportHtmlOptions.includePlainText ? messages.downloadEml : messages.downloadHtml }}
            </button>
            <button type="button" class="omb-btn" @click="closeModal">{{ messages.close }}</button>
          </template>
          <template v-else-if="modal.type === 'export-text'">
            <button type="button" class="omb-btn" @click="copyCode(exportText)">
              <AppIcon name="copy" :size="16" /> {{ messages.copyText }}
            </button>
            <button
              type="button"
              class="omb-btn omb-btn-primary"
              data-testid="download-text"
              @click="downloadText"
            >
              <AppIcon name="download" :size="16" /> {{ messages.downloadText }}
            </button>
            <button type="button" class="omb-btn" @click="closeModal">{{ messages.close }}</button>
          </template>
          <template v-else-if="modal.type === 'export-json'">
            <button type="button" class="omb-btn" @click="copyCode(exportJson)">
              <AppIcon name="copy" :size="16" /> {{ messages.copyJson }}
            </button>
            <button type="button" class="omb-btn omb-btn-primary" @click="downloadJson">
              <AppIcon name="download" :size="16" /> {{ messages.downloadJson }}
            </button>
            <button type="button" class="omb-btn" @click="closeModal">{{ messages.close }}</button>
          </template>
          <template v-else-if="modal.type === 'import-json'">
            <button type="button" class="omb-btn omb-btn-primary" data-testid="import-apply" @click="applyImport">
              {{ messages.importApply }}
            </button>
            <button type="button" class="omb-btn" @click="closeModal">{{ messages.cancel }}</button>
          </template>
          <template v-else>
            <button type="button" class="omb-btn" @click="closeModal">{{ messages.close }}</button>
          </template>
        </footer>
      </div>
    </div>

    <ConfirmDialog
      v-if="pendingConfirm"
      :request="pendingConfirm.request"
      @confirm="resolveConfirm(true)"
      @cancel="resolveConfirm(false)"
    />
  </div>
</template>
