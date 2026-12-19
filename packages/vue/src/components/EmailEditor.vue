<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  collectConditionFields,
  collectMergeTags,
  findBlock,
  parseDesignJson,
  type AuditIssue,
  type CustomToolDefinition,
  type DesignVersion,
  type Editor,
  type SavedBlock,
  type SavedRow,
  type Template,
} from '@openmailbuilder/core';
import { copyToClipboard, downloadTextFile } from '@openmailbuilder/dom';
import AppIcon from './AppIcon.vue';
import BlocksPanel from './BlocksPanel.vue';
import ConfirmDialog from './ConfirmDialog.vue';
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

type Tab = 'blocks' | 'rows' | 'saved' | 'templates' | 'audit' | 'history';
type ModalState =
  | { type: 'preview' }
  | { type: 'send-test' }
  | { type: 'export-html' }
  | { type: 'export-text' }
  | { type: 'export-json' }
  | { type: 'import-json' }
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
const templates = ref<Template[]>([]);
const versions = ref<DesignVersion[]>([]);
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

const exportHtml = computed(() => editor.exportHtml());
const exportText = computed(() => editor.exportText());
const exportJson = computed(() => editor.exportJson());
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

async function refreshSavedRows() {
  try {
    savedRows.value = await editor.listSavedRows();
  } catch {
    savedRows.value = [];
  }
}

async function refreshSavedBlocks() {
  try {
    savedBlocks.value = await editor.listSavedBlocks();
  } catch {
    savedBlocks.value = [];
  }
}

async function refreshTemplates() {
  try {
    templates.value = await editor.listTemplates();
  } catch {
    templates.value = [];
  }
}

async function refreshVersions() {
  try {
    versions.value = await editor.listVersions();
  } catch {
    versions.value = [];
  }
}

function selectTab(tab: Tab) {
  activeTab.value = tab;
  if (tab === 'saved') {
    void refreshSavedRows();
    void refreshSavedBlocks();
  }
  if (tab === 'templates') void refreshTemplates();
  if (tab === 'history') void refreshVersions();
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
  try {
    await editor.saveDesign();
    autosaveState.value = 'saved';
    dirty.value = false;
  } catch (error) {
    autosaveState.value = 'error';
    autosaveError.value = error instanceof Error ? error.message : 'Could not save design';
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
  setStatus('New blank email');
}

function openModal(type: Exclude<ModalState, null>['type']) {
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
  openModal: (type: Exclude<ModalState, null>['type']) => openModal(type),
  sendTest: () => openModal('send-test'),
  save: saveDesign,
  load: loadDesign,
  createNew: newDesign,
  closeDrawers,
  toggleLeftDrawer,
  toggleRightDrawer,
};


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
    importError.value = error instanceof Error ? error.message : 'Invalid design JSON';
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
    importError.value = 'Could not read file';
  } finally {
    input.value = '';
  }
}

async function copyCode(content: string) {
  const ok = await copyToClipboard(content);
  setStatus(ok ? 'Copied to clipboard' : 'Copy failed — select the code and copy manually');
}

function downloadHtml() {
  downloadTextFile(`${safeFilename.value}.html`, exportHtml.value, 'text/html');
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
  try {
    await editor.saveRow(rowName.value || 'Saved row', rowId);
    rowName.value = '';
    await refreshSavedRows();
    setStatus('Row saved');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not save row');
  }
}

async function insertSavedRow(id: string) {
  try {
    await editor.insertSavedRow(id);
    setStatus('Row inserted');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not insert row');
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
  try {
    await editor.deleteSavedRow(id);
    await refreshSavedRows();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not delete row');
  }
}

async function saveSelectedBlock() {
  const blockId = selectedBlockForSave.value;
  if (!blockId) return;
  try {
    await editor.saveBlock(blockName.value || 'Saved block', blockId);
    blockName.value = '';
    await refreshSavedBlocks();
    setStatus('Block saved');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not save block');
  }
}

async function insertSavedBlock(id: string) {
  try {
    await editor.insertSavedBlock(id);
    setStatus('Block inserted');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not insert block');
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
  try {
    await editor.deleteSavedBlock(id);
    await refreshSavedBlocks();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not delete block');
  }
}

async function useTemplate(template: Template) {
  try {
    if (designHasWork(design.value)) {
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
    setStatus(error instanceof Error ? error.message : 'Could not load template');
  }
}

async function saveTemplate() {
  try {
    await editor.saveTemplate(templateName.value || design.value.name);
    templateName.value = '';
    await refreshTemplates();
    setStatus('Template saved');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not save template');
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
  try {
    await editor.deleteTemplate(id);
    await refreshTemplates();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not delete template');
  }
}

async function saveVersion() {
  try {
    await editor.saveVersion(versionName.value || design.value.name);
    versionName.value = '';
    await refreshVersions();
    setStatus('Version saved');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not save version');
  }
}

async function restoreVersion(id: string) {
  try {
    if (designHasWork(design.value)) {
      const confirmed = await confirmDestructive({
        title: 'Restore this version?',
        message: 'The current design will be replaced by this saved version. You can still recover it with Undo.',
        confirmLabel: 'Restore version',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    await editor.restoreVersion(id);
    setStatus('Version restored');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Could not restore version');
  }
}

async function deleteVersion(id: string) {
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
    setStatus(error instanceof Error ? error.message : 'Could not delete version');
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
  void refreshSavedRows();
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

            <h3 class="omb-panel-title omb-mt">Rows in this email</h3>
            <p v-if="design.rows.length === 0" class="omb-panel-hint">No rows yet.</p>
            <div v-else class="omb-list">
              <div
                v-for="(row, index) in design.rows"
                :key="row.id"
                class="omb-list-item"
                :class="{ active: state.selected?.kind === 'row' && state.selected.id === row.id }"
              >
                <button
                  type="button"
                  class="omb-list-main"
                  @click="editor.select({ kind: 'row', id: row.id })"
                >
                  <strong>Row {{ index + 1 }}</strong>
                  <span>{{ row.columns.length }} col · {{ row.columns.reduce((s, c) => s + c.blocks.length, 0) }} blocks</span>
                </button>
                <div class="omb-list-actions">
                  <button
                    v-if="index > 0"
                    type="button"
                    class="omb-icon-btn"
                    title="Move up"
                    aria-label="Move row up"
                    @click="editor.moveRow(row.id, index - 1)"
                  >
                    <AppIcon name="chevronUp" :size="14" />
                  </button>
                  <button
                    v-if="index < design.rows.length - 1"
                    type="button"
                    class="omb-icon-btn"
                    title="Move down"
                    aria-label="Move row down"
                    @click="editor.moveRow(row.id, index + 1)"
                  >
                    <AppIcon name="chevronDown" :size="14" />
                  </button>
                  <button
                    type="button"
                    class="omb-icon-btn omb-danger"
                    title="Delete row"
                    aria-label="Delete row"
                    @click="removeRowWithUndo(row.id)"
                  >
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
              </div>
            </div>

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
                @click="refreshSavedBlocks(); refreshSavedRows()"
              >
                Refresh
              </button>
            </div>
            <div data-testid="saved-blocks-panel">
              <p v-if="!selectedBlockForSave" class="omb-panel-hint">
                Select a block on the canvas to save it for reuse.
              </p>
              <form class="omb-inline-form" @submit.prevent="saveSelectedBlock">
                <input
                  v-model="blockName"
                  type="text"
                  placeholder="Block name"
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
              <p
                v-if="savedBlocks.length === 0"
                class="omb-panel-hint omb-mt"
                data-testid="saved-blocks-empty"
              >
                No saved blocks yet. Save a selected block to reuse it in any email.
              </p>
              <div v-else class="omb-list omb-mt">
                <div v-for="(saved, index) in savedBlocks" :key="saved.id" class="omb-list-item">
                  <div class="omb-list-main">
                    <strong>{{ saved.name }}</strong>
                    <span>{{ saved.block.type }} block</span>
                  </div>
                  <div class="omb-list-actions">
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
                      class="omb-icon-btn omb-danger"
                      title="Delete saved block"
                      aria-label="Delete saved block"
                      :data-testid="`delete-saved-block-${index}`"
                      @click="deleteSavedBlock(saved.id)"
                    >
                      <AppIcon name="trash" :size="14" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <h3 class="omb-panel-title omb-mt">{{ messages.savedRowsTitle }}</h3>
            <p v-if="savedRows.length === 0" class="omb-panel-hint">
              No saved rows yet. Save a row from the Rows tab to reuse it in any email.
            </p>
            <div v-else class="omb-list">
              <div v-for="(saved, index) in savedRows" :key="saved.id" class="omb-list-item">
                <div class="omb-list-main">
                  <strong>{{ saved.name }}</strong>
                  <span>{{ saved.row.columns.length }} column{{ saved.row.columns.length > 1 ? 's' : '' }}</span>
                </div>
                <div class="omb-list-actions">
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
                    class="omb-icon-btn omb-danger"
                    title="Delete saved row"
                    aria-label="Delete saved row"
                    @click="deleteSavedRow(saved.id)"
                  >
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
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
            <h3 class="omb-panel-title">Templates</h3>
            <p class="omb-panel-hint">Start from a ready-made layout or reuse your own.</p>
            <div class="omb-template-list">
              <div v-for="(template, index) in templates" :key="template.id" class="omb-template-card">
                <div class="omb-template-info">
                  <strong>{{ template.name }}</strong>
                  <span v-if="template.builtIn" class="omb-badge">Starter</span>
                  <p v-if="template.description">{{ template.description }}</p>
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
                    class="omb-icon-btn omb-danger"
                    title="Delete template"
                    aria-label="Delete template"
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
                data-testid="save-template-name"
              />
              <button type="submit" class="omb-btn omb-btn-small" data-testid="save-template-btn">
                Save
              </button>
            </form>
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
            </p>
            <form class="omb-inline-form" @submit.prevent="saveVersion">
              <input
                v-model="versionName"
                type="text"
                :placeholder="design.name || 'Version name'"
                data-testid="version-name"
              />
              <button type="submit" class="omb-btn omb-btn-small" data-testid="save-version-btn">
                Save version
              </button>
            </form>
            <p
              v-if="versions.length === 0"
              class="omb-panel-hint omb-mt"
              data-testid="history-empty"
            >
              No saved versions yet.
            </p>
            <div v-else class="omb-list omb-mt">
              <div
                v-for="(version, index) in versions"
                :key="version.id"
                class="omb-list-item"
                :data-testid="`history-item-${index}`"
              >
                <div class="omb-list-main">
                  <strong>{{ version.name }}</strong>
                  <span>{{ formatVersionDate(version.createdAt) }}</span>
                </div>
                <div class="omb-list-actions">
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
        :class="{ 'omb-modal-wide': modal.type === 'preview' }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="omb-modal-title"
        tabindex="-1"
        data-testid="modal"
      >
        <header class="omb-modal-head">
          <h2 id="omb-modal-title" v-if="modal.type === 'preview'">Email preview</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'send-test'">Send test email</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-html'">Export HTML</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-text'">Plain-text version</h2>
          <h2 id="omb-modal-title" v-else-if="modal.type === 'export-json'">Design JSON</h2>
          <h2 id="omb-modal-title" v-else>Import design JSON</h2>
          <button type="button" class="omb-icon-btn" aria-label="Close" data-testid="modal-close" @click="closeModal">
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
          <p class="omb-panel-hint">
            Table-based, inline-styled HTML ready for your email provider. Merge tags are preserved.
          </p>
          <textarea
            class="omb-code-box"
            readonly
            aria-label="Exported HTML"
            data-testid="export-html-code"
            :value="exportHtml"
          />
        </div>

        <div v-else-if="modal.type === 'export-text'" class="omb-modal-body">
          <p class="omb-panel-hint">
            Plain-text alternative for multipart emails. Merge tags are preserved.
          </p>
          <textarea
            class="omb-code-box"
            readonly
            aria-label="Plain-text version"
            data-testid="export-text-code"
            :value="exportText"
          />
        </div>

        <div v-else-if="modal.type === 'export-json'" class="omb-modal-body">
          <textarea
            class="omb-code-box"
            readonly
            aria-label="Design JSON"
            data-testid="export-json-code"
            :value="exportJson"
          />
        </div>

        <div v-else class="omb-modal-body">
          <p class="omb-panel-hint">Paste a design JSON document or choose a file.</p>
          <input
            type="file"
            accept="application/json,.json"
            aria-label="Choose design JSON file"
            data-testid="import-file"
            @change="onImportFile"
          />
          <textarea
            v-model="importText"
            class="omb-code-box"
            aria-label="Design JSON to import"
            placeholder="{ &quot;schemaVersion&quot;: 1, ... }"
            data-testid="import-json-input"
          />
          <p v-if="importError" class="omb-error" role="alert" data-testid="import-error">{{ importError }}</p>
        </div>

        <footer class="omb-modal-foot">
          <template v-if="modal.type === 'export-html'">
            <button type="button" class="omb-btn" @click="copyCode(exportHtml)">
              <AppIcon name="copy" :size="16" /> Copy HTML
            </button>
            <button type="button" class="omb-btn omb-btn-primary" data-testid="download-html" @click="downloadHtml">
              <AppIcon name="download" :size="16" /> Download .html
            </button>
            <button type="button" class="omb-btn" @click="closeModal">Close</button>
          </template>
          <template v-else-if="modal.type === 'export-text'">
            <button type="button" class="omb-btn" @click="copyCode(exportText)">
              <AppIcon name="copy" :size="16" /> Copy text
            </button>
            <button
              type="button"
              class="omb-btn omb-btn-primary"
              data-testid="download-text"
              @click="downloadText"
            >
              <AppIcon name="download" :size="16" /> Download .txt
            </button>
            <button type="button" class="omb-btn" @click="closeModal">Close</button>
          </template>
          <template v-else-if="modal.type === 'export-json'">
            <button type="button" class="omb-btn" @click="copyCode(exportJson)">
              <AppIcon name="copy" :size="16" /> Copy JSON
            </button>
            <button type="button" class="omb-btn omb-btn-primary" @click="downloadJson">
              <AppIcon name="download" :size="16" /> Download .json
            </button>
            <button type="button" class="omb-btn" @click="closeModal">Close</button>
          </template>
          <template v-else-if="modal.type === 'import-json'">
            <button type="button" class="omb-btn omb-btn-primary" data-testid="import-apply" @click="applyImport">
              Import design
            </button>
            <button type="button" class="omb-btn" @click="closeModal">Cancel</button>
          </template>
          <template v-else>
            <button type="button" class="omb-btn" @click="closeModal">Close</button>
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
