<script setup lang="ts">
import { computed, provide, reactive, ref } from 'vue';
import {
  CONDITION_OPERATORS,
  SOCIAL_NETWORKS,
  collectConditionFields,
  collectMergeTags,
  customFieldOptions,
  customToolGroups,
  findBlock,
  linkTextHtml,
  resolveVideoThumbnailForHref,
  type BrandKit,
  type ConditionOperator,
  type DisplayCondition,
  type Editor,
  type EditorState,
  type LinkTarget,
  type MediaAsset,
  type MenuItem,
  type Padding,
  type SocialLink,
  type SocialNetwork,
} from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import ColorField from './ColorField.vue';
import LinkEditor from './LinkEditor.vue';
import InspectorSection from './InspectorSection.vue';
import MediaLibraryDialog from './MediaLibraryDialog.vue';
import { COLUMN_COUNTS, COLUMN_PRESETS, activeColumnPreset } from '../columnPresets.js';
import {
  activeTextBlockId,
  applyTextColorCommand,
  applyTextLinkCommand,
  clearTextSelection,
  insertTextSnippetCommand,
} from '../textEditing.js';

const props = defineProps<{ editor: Editor; state: EditorState }>();

const sectionState = reactive<Record<string, boolean>>({});
provide('ombInspectorSections', sectionState);

const design = computed(() => props.state.design);
const row = computed(() => {
  const selected = props.state.selected;
  if (selected?.kind !== 'row') return null;
  return props.state.design.rows.find((r) => r.id === selected.id) ?? null;
});

const selectedColumn = computed(() => {
  const selected = props.state.selected;
  if (selected?.kind !== 'column') return null;
  for (const candidate of props.state.design.rows) {
    const index = candidate.columns.findIndex((column) => column.id === selected.id);
    if (index !== -1) return { row: candidate, column: candidate.columns[index]!, index };
  }
  return null;
});

const block = computed(() => {
  const selected = props.state.selected;
  if (selected?.kind !== 'block') return null;
  return findBlock(props.state.design, selected.id)?.block ?? null;
});

const condition = computed<DisplayCondition | null>(() =>
  row.value?.condition ?? selectedColumn.value?.column.condition ?? block.value?.condition ?? null,
);
const isUnaryCondition = computed(
  () => condition.value?.operator === 'exists' || condition.value?.operator === 'notExists',
);
const conditionFieldOptions = computed(() => {
  const fields = new Set<string>(['first_name', 'last_name', 'email']);
  for (const tag of design.value.mergeTags) fields.add(tag);
  for (const tag of collectMergeTags(design.value)) fields.add(tag);
  for (const field of collectConditionFields(design.value)) fields.add(field);
  const current = condition.value?.field;
  if (current) fields.add(current);
  return [...fields];
});

const textBlock = computed(() => (block.value?.type === 'text' ? block.value : null));
const imageBlock = computed(() => (block.value?.type === 'image' ? block.value : null));
const buttonBlock = computed(() => (block.value?.type === 'button' ? block.value : null));
const dividerBlock = computed(() => (block.value?.type === 'divider' ? block.value : null));
const spacerBlock = computed(() => (block.value?.type === 'spacer' ? block.value : null));
const htmlBlock = computed(() => (block.value?.type === 'html' ? block.value : null));
const socialBlock = computed(() => (block.value?.type === 'social' ? block.value : null));
const videoBlock = computed(() => (block.value?.type === 'video' ? block.value : null));
const menuBlock = computed(() => (block.value?.type === 'menu' ? block.value : null));
const tableBlock = computed(() => (block.value?.type === 'table' ? block.value : null));
const customBlock = computed(() => (block.value?.type === 'custom' ? block.value : null));
const config = computed(() => props.editor.getConfig());
const messages = computed(() => config.value.messages);
const allowImageUpload = computed(() => config.value.restrictions.allowImageUpload !== false);
const hasMediaLibrary = computed(() => props.editor.hasMediaLibrary());
const customTool = computed(() => {
  const current = customBlock.value;
  if (!current) return null;
  return props.editor.listTools().find((tool) => tool.name === current.name) ?? null;
});
const customGroups = computed(() =>
  customTool.value ? customToolGroups(customTool.value) : [],
);
const blockBackground = computed(() => {
  const current = block.value;
  if (!current || current.type === 'button' || current.type === 'social') return null;
  return current;
});
const blockBoxStyle = computed(() => {
  const current = block.value;
  if (
    !current ||
    !['text', 'image', 'social', 'video', 'menu', 'html'].includes(current.type)
  ) {
    return null;
  }
  return current as typeof current & {
    borderWidth?: number;
    borderStyle?: 'solid' | 'dashed' | 'dotted';
    borderColor?: string;
    borderRadius?: number;
  };
});

const panelTitle = computed(() => {
  if (row.value) return 'Row settings';
  if (selectedColumn.value) return 'Column settings';
  if (block.value) {
    if (block.value.type === 'custom') return block.value.label;
    const labels: Record<string, string> = {
      text: 'Text',
      image: 'Image',
      button: 'Button',
      divider: 'Divider',
      spacer: 'Spacer',
      html: 'HTML',
      menu: 'Menu',
      table: 'Table',
      social: 'Social',
      video: 'Video',
    };
    return `${labels[block.value.type] ?? 'Block'} settings`;
  }
  return messages.value.emailSettings;
});

const panelIcon = computed(() => {
  if (row.value) return 'rows';
  if (selectedColumn.value) return 'columns';
  if (block.value) return block.value.type === 'custom' ? 'sparkles' : block.value.type;
  return 'sparkles';
});

const fontOptions = computed(() => config.value.fonts);
const colorGroups = computed(() => config.value.colorGroups);
const brand = computed(() => {
  // Read design so the computed updates when editor state changes.
  void design.value;
  return props.editor.getBrandKit();
});
const defaultBrand = computed(() => props.editor.getDefaultBrandKit());
const designBrandOverrides = computed(() => design.value.brand ?? {});
const brandFontOptions = computed(() => {
  const options = fontOptions.value;
  if (options.some((font) => font.family === brand.value.fontFamily)) return options;
  return [
    { name: brand.value.fontFamily || 'Custom', family: brand.value.fontFamily },
    ...options,
  ];
});
const textColorOverridden = computed(
  () => !!textBlock.value && textBlock.value.color !== brand.value.textColor,
);
const textFontOverridden = computed(() => {
  const current = textBlock.value?.fontFamily;
  return !!textBlock.value && !!current && current !== brand.value.fontFamily;
});
const buttonBrandOverrides = computed(() => {
  const current = buttonBlock.value;
  return {
    background: !!current && current.backgroundColor !== brand.value.primaryColor,
    color: !!current && current.color !== brand.value.buttonTextColor,
    radius: !!current && current.borderRadius !== brand.value.buttonBorderRadius,
    fontSize: !!current && current.fontSize !== brand.value.buttonFontSize,
    fontWeight:
      !!current &&
      (current.fontWeight ?? brand.value.buttonFontWeight) !== brand.value.buttonFontWeight,
  };
});
const dividerColorOverridden = computed(
  () => !!dividerBlock.value && dividerBlock.value.color !== brand.value.secondaryColor,
);
const socialBrandOverrides = computed(() => {
  const current = socialBlock.value;
  return {
    background: !!current && current.backgroundColor !== brand.value.primaryColor,
    color: !!current && current.color !== brand.value.buttonTextColor,
  };
});
const menuBrandOverrides = computed(() => {
  const current = menuBlock.value;
  return {
    color: !!current && current.color !== brand.value.primaryColor,
    fontFamily:
      !!current && current.fontFamily !== undefined && current.fontFamily !== brand.value.fontFamily,
  };
});
const tableBrandOverrides = computed(() => {
  const current = tableBlock.value;
  return {
    headerBackground: !!current && current.headerBackgroundColor !== brand.value.primaryColor,
    headerColor: !!current && current.headerColor !== brand.value.buttonTextColor,
    border: !!current && current.borderColor !== brand.value.secondaryColor,
    cell: !!current && current.cellColor !== brand.value.textColor,
  };
});
const blockPaddingOverridden = computed(() => {
  const current = block.value;
  if (!current || !('padding' in current) || !current.padding) return false;
  return !paddingMatchesBrand(current.padding, brand.value.blockPadding);
});

const newTag = ref('');
const uploadError = ref('');
const panelRoot = ref<HTMLElement | null>(null);
const mediaDialog = ref<null | { context: 'image' | 'video'; title: string; alt: string }>(null);
const mediaOverlayTarget = computed<string | HTMLElement>(
  () => panelRoot.value?.closest('.omb-shell') ?? 'body',
);

const paddingSides: (keyof Padding)[] = ['top', 'right', 'bottom', 'left'];

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
}

function inputNumber(event: Event): number {
  const value = Number(inputValue(event));
  return Number.isFinite(value) ? value : 0;
}

function inputOptionalNumber(event: Event): number | undefined {
  const raw = inputValue(event).trim();
  if (!raw) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function inputChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}

function paddingMatchesBrand(padding: Padding, value: number): boolean {
  return (
    padding.top === value &&
    padding.right === value &&
    padding.bottom === value &&
    padding.left === value
  );
}

function uniformPadding(value: number): Padding {
  return { top: value, right: value, bottom: value, left: value };
}

function bodyBrandOverridden(
  field: 'backgroundColor' | 'contentWidth' | 'fontFamily' | 'textColor' | 'linkColor',
): boolean {
  const current = field === 'linkColor' ? (design.value.body.linkColor ?? '') : design.value.body[field];
  return current !== brand.value[field];
}

function resetBodyBrand(
  field: 'backgroundColor' | 'contentWidth' | 'fontFamily' | 'textColor' | 'linkColor',
): void {
  if (field === 'linkColor') {
    updateBodyField('linkColor', brand.value.linkColor || undefined);
    return;
  }
  updateBodyField(field, brand.value[field]);
}

function rowPaddingOverridden(): boolean {
  const current = row.value;
  return !!current && !paddingMatchesBrand(current.padding, brand.value.rowPadding);
}

function resetRowPadding(): void {
  const current = row.value;
  if (!current) return;
  props.editor.updateRow(
    current.id,
    { padding: uniformPadding(brand.value.rowPadding) },
    { coalesceKey: `${current.id}:padding:brand` },
  );
}

function columnPaddingOverridden(): boolean {
  const current = selectedColumn.value;
  return !!current && !paddingMatchesBrand(current.column.padding, brand.value.columnPadding);
}

function resetColumnPadding(): void {
  const current = selectedColumn.value;
  if (!current) return;
  props.editor.updateColumn(
    current.row.id,
    current.column.id,
    { padding: uniformPadding(brand.value.columnPadding) },
    { coalesceKey: `${current.column.id}:padding:brand` },
  );
}

function resetTextColor(): void {
  updateBlockField('color', brand.value.textColor);
}

function resetTextFont(): void {
  updateBlockField('fontFamily', brand.value.fontFamily);
}

function resetButtonBrand(
  field: 'backgroundColor' | 'color' | 'borderRadius' | 'fontSize' | 'fontWeight',
): void {
  const value =
    field === 'backgroundColor'
      ? brand.value.primaryColor
      : field === 'color'
        ? brand.value.buttonTextColor
        : field === 'borderRadius'
          ? brand.value.buttonBorderRadius
          : field === 'fontSize'
            ? brand.value.buttonFontSize
            : brand.value.buttonFontWeight;
  updateBlockField(field, value);
}

function resetDividerColor(): void {
  updateBlockField('color', brand.value.secondaryColor);
}

function resetSocialBrand(field: 'backgroundColor' | 'color'): void {
  updateBlockField(
    field,
    field === 'backgroundColor' ? brand.value.primaryColor : brand.value.buttonTextColor,
  );
}

function resetMenuBrand(field: 'color' | 'fontFamily'): void {
  updateBlockField(field, field === 'color' ? brand.value.primaryColor : brand.value.fontFamily);
}

function resetTableBrand(
  field: 'headerBackgroundColor' | 'headerColor' | 'borderColor' | 'cellColor',
): void {
  const value =
    field === 'headerBackgroundColor'
      ? brand.value.primaryColor
      : field === 'headerColor'
        ? brand.value.buttonTextColor
        : field === 'borderColor'
          ? brand.value.secondaryColor
          : brand.value.textColor;
  updateBlockField(field, value);
}

function resetBlockPadding(): void {
  updateBlockField('padding', uniformPadding(brand.value.blockPadding));
}

function updateBrandField(field: keyof BrandKit, value: unknown): void {
  props.editor.updateBrandKit(
    { [field]: value } as Partial<BrandKit>,
    { coalesceKey: `brand:${field}` },
  );
}

function resetBrandField(field: keyof BrandKit): void {
  props.editor.resetBrandKit(field);
}

function resetAllBrand(): void {
  props.editor.resetBrandKit();
}

function brandFieldOverridden(field: keyof BrandKit): boolean {
  return designBrandOverrides.value[field] !== undefined;
}

function updateBodyField(field: string, value: unknown) {
  props.editor.updateBody({ [field]: value }, { coalesceKey: `body:${field}` });
}

function updateRowField(field: string, value: unknown) {
  const current = row.value;
  if (!current) return;
  props.editor.updateRow(current.id, { [field]: value }, { coalesceKey: `${current.id}:${field}` });
}

function updateRowPadding(side: keyof Padding, value: number) {
  const current = row.value;
  if (!current) return;
  props.editor.updateRow(
    current.id,
    { padding: { ...current.padding, [side]: value } },
    { coalesceKey: `${current.id}:padding:${side}` },
  );
}

function updateColumnField(field: string, value: unknown) {
  const current = selectedColumn.value;
  if (!current) return;
  props.editor.updateColumn(
    current.row.id,
    current.column.id,
    { [field]: value },
    { coalesceKey: `${current.column.id}:${field}` },
  );
}

function updateColumnPadding(side: keyof Padding, value: number) {
  const current = selectedColumn.value;
  if (!current) return;
  props.editor.updateColumn(
    current.row.id,
    current.column.id,
    { padding: { ...current.column.padding, [side]: value } },
    { coalesceKey: `${current.column.id}:padding:${side}` },
  );
}

function resizeSelectedColumn(value: number) {
  const current = selectedColumn.value;
  if (!current) return;
  props.editor.resizeColumn(current.row.id, current.index, value, {
    coalesceKey: `${current.row.id}:width:${current.index}`,
  });
}

function setRowColumnCount(count: number) {
  const current = row.value;
  if (!current) return;
  props.editor.setRowColumnCount(current.id, count, undefined, {
    coalesceKey: `${current.id}:columns`,
  });
}

function applyRowPreset(widths: number[]) {
  const current = row.value;
  if (!current) return;
  props.editor.setRowColumnCount(current.id, widths.length, widths, {
    coalesceKey: `${current.id}:columns`,
  });
}

function updateBlockField(field: string, value: unknown) {
  const current = block.value;
  if (!current) return;
  props.editor.updateBlock(
    current.id,
    { [field]: value },
    { coalesceKey: `${current.id}:${field}` },
  );
}

function updateCondition(next: DisplayCondition | undefined) {
  const currentRow = row.value;
  if (currentRow) {
    props.editor.updateRow(
      currentRow.id,
      { condition: next },
      { coalesceKey: `${currentRow.id}:condition` },
    );
    return;
  }
  const currentColumn = selectedColumn.value;
  if (currentColumn) {
    props.editor.updateColumn(
      currentColumn.row.id,
      currentColumn.column.id,
      { condition: next },
      { coalesceKey: `${currentColumn.column.id}:condition` },
    );
    return;
  }
  const currentBlock = block.value;
  if (currentBlock) {
    props.editor.updateBlock(
      currentBlock.id,
      { condition: next },
      { coalesceKey: `${currentBlock.id}:condition` },
    );
  }
}

function addCondition() {
  updateCondition({ field: 'first_name', operator: 'exists' });
}

function removeCondition() {
  updateCondition(undefined);
}

function updateConditionField(field: string) {
  const current = condition.value;
  if (!current) return;
  updateCondition({ ...current, field });
}

function updateConditionOperator(operator: ConditionOperator) {
  const current = condition.value;
  if (!current) return;
  const unary = operator === 'exists' || operator === 'notExists';
  updateCondition({
    field: current.field,
    operator,
    ...(unary ? {} : { value: current.value ?? '' }),
  });
}

function updateConditionValue(value: string) {
  const current = condition.value;
  if (!current) return;
  updateCondition({ ...current, value });
}

function updateBlockPadding(side: keyof Padding, value: number) {
  const current = block.value;
  if (!current || !('padding' in current) || !current.padding) return;
  props.editor.updateBlock(
    current.id,
    { padding: { ...current.padding, [side]: value } },
    { coalesceKey: `${current.id}:padding:${side}` },
  );
}

function updateCustomData(key: string, value: unknown) {
  const current = customBlock.value;
  if (!current) return;
  props.editor.updateBlock(
    current.id,
    { data: { ...current.data, [key]: value } },
    { coalesceKey: `${current.id}:data:${key}` },
  );
}

function updateSocialLink(index: number, patch: Partial<SocialLink>) {
  const current = socialBlock.value;
  if (!current) return;
  const links = current.links.map((link, i) => (i === index ? { ...link, ...patch } : link));
  props.editor.updateBlock(
    current.id,
    { links },
    { coalesceKey: `${current.id}:links:${index}` },
  );
}

function addSocialLink() {
  const current = socialBlock.value;
  if (!current) return;
  const used = new Set(current.links.map((link) => link.network));
  const network = SOCIAL_NETWORKS.find((item) => !used.has(item.id))?.id ?? 'website';
  props.editor.updateBlock(current.id, {
    links: [...current.links, { network, url: 'https://' }],
  });
}

function removeSocialLink(index: number) {
  const current = socialBlock.value;
  if (!current) return;
  props.editor.updateBlock(current.id, {
    links: current.links.filter((_, i) => i !== index),
  });
}

function updateMenuItem(index: number, patch: Partial<MenuItem>) {
  const current = menuBlock.value;
  if (!current) return;
  const items = current.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
  props.editor.updateBlock(current.id, { items }, { coalesceKey: `${current.id}:items:${index}` });
}

function addMenuItem() {
  const current = menuBlock.value;
  if (!current) return;
  props.editor.updateBlock(current.id, {
    items: [...current.items, { label: 'Item', href: 'https://' }],
  });
}

function removeMenuItem(index: number) {
  const current = menuBlock.value;
  if (!current) return;
  props.editor.updateBlock(current.id, {
    items: current.items.filter((_, i) => i !== index),
  });
}

function updateTableHeader(index: number, value: string) {
  const current = tableBlock.value;
  if (!current) return;
  const headers = current.headers.map((header, i) => (i === index ? value : header));
  props.editor.updateBlock(current.id, { headers }, { coalesceKey: `${current.id}:headers:${index}` });
}

function updateTableCell(rowIndex: number, colIndex: number, value: string) {
  const current = tableBlock.value;
  if (!current) return;
  const rows = current.rows.map((row, r) =>
    r === rowIndex ? row.map((cell, c) => (c === colIndex ? value : cell)) : row,
  );
  props.editor.updateBlock(
    current.id,
    { rows },
    { coalesceKey: `${current.id}:cell:${rowIndex}:${colIndex}` },
  );
}

function tableColumnCount(current: { headers: string[]; rows: string[][] }): number {
  return Math.max(current.headers.length, ...current.rows.map((row) => row.length), 1);
}

function addTableRow() {
  const current = tableBlock.value;
  if (!current) return;
  const columns = tableColumnCount(current);
  props.editor.updateBlock(current.id, {
    rows: [...current.rows, Array.from({ length: columns }, () => '')],
  });
}

function removeTableRow(rowIndex: number) {
  const current = tableBlock.value;
  if (!current) return;
  props.editor.updateBlock(current.id, {
    rows: current.rows.filter((_, index) => index !== rowIndex),
  });
}

function addTableColumn() {
  const current = tableBlock.value;
  if (!current) return;
  const nextHeaderCount = current.headers.length + 1;
  const columns = Math.max(nextHeaderCount, ...current.rows.map((row) => row.length));
  props.editor.updateBlock(current.id, {
    headers: [...current.headers, `Column ${current.headers.length + 1}`],
    rows: current.rows.map((row) => {
      const next = [...row];
      while (next.length < columns) next.push('');
      return next;
    }),
  });
}

function removeTableColumn(colIndex: number) {
  const current = tableBlock.value;
  if (!current) return;
  const columns = tableColumnCount(current);
  if (columns <= 1) return;
  props.editor.updateBlock(current.id, {
    headers: current.headers.filter((_, index) => index !== colIndex),
    rows: current.rows.map((row) => row.filter((_, index) => index !== colIndex)),
  });
}

function updateVideoHref(value: string) {
  const current = videoBlock.value;
  if (!current) return;
  const patch: Record<string, unknown> = { href: value };
  const autoThumbnail = current.provider === 'custom' ? '' : resolveVideoThumbnailForHref(value);
  if (
    autoThumbnail &&
    (!current.thumbnailSrc.trim() || current.thumbnailSrc.startsWith('https://placehold.co/'))
  ) {
    patch.thumbnailSrc = autoThumbnail;
  }
  props.editor.updateBlock(current.id, patch, { coalesceKey: `${current.id}:href` });
}

async function onVideoThumbnailFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !videoBlock.value) return;
  uploadError.value = '';
  try {
    const uploaded = await props.editor.uploadImage(file);
    updateBlockField('thumbnailSrc', uploaded.url);
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : 'Upload failed';
  } finally {
    input.value = '';
  }
}

function resizeColumn(index: number, value: number) {
  const current = row.value;
  if (!current) return;
  props.editor.resizeColumn(current.id, index, value, {
    coalesceKey: `${current.id}:width:${index}`,
  });
}

function addMergeTag() {
  const tag = newTag.value.trim();
  if (!tag) return;
  props.editor.setMergeTags([...design.value.mergeTags, tag]);
  newTag.value = '';
}

function removeMergeTag(tag: string) {
  props.editor.setMergeTags(design.value.mergeTags.filter((t) => t !== tag));
}

function appendMergeTag(tag: string) {
  const current = textBlock.value ?? htmlBlock.value;
  if (!current) return;
  const snippet = `{{${tag}}}`;
  if (
    current.type === 'text' &&
    activeTextBlockId.value === current.id &&
    insertTextSnippetCommand(snippet)
  ) {
    return;
  }
  props.editor.updateBlock(current.id, { content: `${current.content}${snippet}` });
}

function updateTextColor(value: string) {
  const current = textBlock.value;
  if (!current) return;
  if (applyTextColorCommand(value)) return;
  updateBlockField('color', value);
}

function onTextContentInput(event: Event) {
  clearTextSelection(textBlock.value?.id);
  updateBlockField('content', inputValue(event));
}

function applyTextLink(payload: { url: string; target: LinkTarget; noFollow: boolean }) {
  const current = textBlock.value;
  if (!current) return;
  const url = payload.url.trim();
  if (!url || url === '#') return;
  if (applyTextLinkCommand(url, payload.target, payload.noFollow)) return;
  const next = linkTextHtml(current.content, url, {
    target: payload.target,
    noFollow: payload.noFollow,
  });
  if (next === current.content) return;
  props.editor.updateBlock(
    current.id,
    { content: next },
    { coalesceKey: `${current.id}:content` },
  );
}

function openMediaDialog(context: 'image' | 'video') {
  if (context === 'image') {
    const current = imageBlock.value;
    if (!current) return;
    mediaDialog.value = { context, title: 'Choose image', alt: current.alt };
    return;
  }
  const current = videoBlock.value;
  if (!current) return;
  mediaDialog.value = { context, title: 'Choose video thumbnail', alt: current.thumbnailAlt };
}

function onMediaSelect(payload: { asset: MediaAsset; alt: string }) {
  const dialog = mediaDialog.value;
  if (!dialog) return;
  if (dialog.context === 'image') {
    const current = imageBlock.value;
    if (current) {
      props.editor.updateBlock(current.id, { src: payload.asset.url, alt: payload.alt });
    }
  } else {
    const current = videoBlock.value;
    if (current) {
      props.editor.updateBlock(current.id, {
        thumbnailSrc: payload.asset.url,
        thumbnailAlt: payload.alt,
      });
    }
  }
  mediaDialog.value = null;
}

async function onImageFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !imageBlock.value) return;
  uploadError.value = '';
  try {
    const uploaded = await props.editor.uploadImage(file);
    updateBlockField('src', uploaded.url);
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : 'Upload failed';
  } finally {
    input.value = '';
  }
}
</script>

<template>
<div ref="panelRoot" class="omb-props" data-testid="properties-panel">
  <div class="omb-props-head">
    <span class="omb-props-icon"><AppIcon :name="panelIcon" :size="16" /></span>
    <h3>{{ panelTitle }}</h3>
    <button
      v-if="selectedColumn"
      type="button"
      class="omb-link-btn"
      data-testid="column-back-to-row"
      @click="editor.select({ kind: 'row', id: selectedColumn.row.id })"
    >
      Row
    </button>
    <button
      v-if="row || block || selectedColumn"
      type="button"
      class="omb-link-btn"
      data-testid="props-back-to-design"
      @click="editor.select({ kind: 'design' })"
    >
      Email
    </button>
  </div>

  <!-- Row settings -->
  <template v-if="row">
    <InspectorSection title="Appearance" section-id="appearance">
      <label class="omb-field">
        <span>Background</span>
        <ColorField
          :model-value="row.backgroundColor"
          label="Row background"
          test-id="row-bg"
          @update:model-value="updateRowField('backgroundColor', $event)"
        />
      </label>

      <div class="omb-field">
        <div class="omb-field-head">
          <span>Padding</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: rowPaddingOverridden() }"
            data-testid="brand-state-row-padding"
          >
            {{ rowPaddingOverridden() ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="rowPaddingOverridden()"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-row-padding"
            @click="resetRowPadding"
          >
            Reset
          </button>
        </div>
        <div class="omb-padding-grid">
          <label v-for="side in paddingSides" :key="side">
            <span>{{ side }}</span>
            <input
              type="number"
              min="0"
              :value="row.padding[side]"
              :data-testid="`row-padding-${side}`"
              @input="updateRowPadding(side, inputNumber($event))"
            />
          </label>
        </div>
      </div>

      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Vertical align</span>
          <select
            :value="row.verticalAlign ?? 'top'"
            data-testid="row-valign"
            @change="updateRowField('verticalAlign', inputValue($event))"
          >
            <option value="top">Top</option>
            <option value="middle">Middle</option>
            <option value="bottom">Bottom</option>
          </select>
        </label>
        <label class="omb-field">
          <span>Border width</span>
          <input
            type="number"
            min="0"
            max="20"
            :value="row.borderWidth ?? 0"
            data-testid="row-border-width"
            @input="updateRowField('borderWidth', inputNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Border style</span>
          <select
            :value="row.borderStyle ?? 'solid'"
            data-testid="row-border-style"
            @change="updateRowField('borderStyle', inputValue($event))"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </label>
        <label class="omb-field">
          <span>Corner radius</span>
          <input
            type="number"
            min="0"
            max="100"
            :value="row.borderRadius ?? 0"
            data-testid="row-border-radius"
            @input="updateRowField('borderRadius', inputNumber($event))"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>Border color</span>
        <ColorField
          :model-value="row.borderColor ?? ''"
          label="Row border color"
          placeholder="None"
          test-id="row-border-color"
          @update:model-value="updateRowField('borderColor', $event || undefined)"
        />
      </label>
    </InspectorSection>
    <InspectorSection title="Visibility" section-id="visibility">
      <div class="omb-field-grid">
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="row.hideOnDesktop ?? false"
            data-testid="row-hide-desktop"
            @change="updateRowField('hideOnDesktop', inputChecked($event))"
          />
          <span>Hide on desktop</span>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="row.hideOnMobile ?? false"
            data-testid="row-hide-mobile"
            @change="updateRowField('hideOnMobile', inputChecked($event))"
          />
          <span>Hide on mobile</span>
        </label>
      </div>
    </InspectorSection>
    <InspectorSection title="Layout" section-id="row-layout" :hint="`${row.columns.length} columns`">
      <div class="omb-field" data-testid="row-columns-editor">
        <span>Columns</span>
        <div class="omb-column-count" role="group" aria-label="Column count">
          <button
            v-for="count in COLUMN_COUNTS"
            :key="count"
            type="button"
            class="omb-count-btn"
            :class="{ active: row.columns.length === count }"
            :data-testid="`row-column-count-${count}`"
            @click="setRowColumnCount(count)"
          >
            {{ count }}
          </button>
        </div>
      </div>

      <div class="omb-field">
        <span>Preset widths</span>
        <div class="omb-preset-list">
          <button
            v-for="preset in COLUMN_PRESETS[row.columns.length] ?? []"
            :key="preset.id"
            type="button"
            class="omb-layout-btn omb-preset-btn"
            :class="{ active: activeColumnPreset(row.columns.map((column) => column.width)) === preset.id }"
            :data-testid="`row-preset-${preset.id}`"
            @click="applyRowPreset(preset.widths)"
          >
            <span class="omb-layout-preview">
              <span
                v-for="(width, index) in preset.widths"
                :key="index"
                class="omb-layout-cell"
                :style="{ flexGrow: width, flexBasis: 0 }"
              />
            </span>
            <span>{{ preset.label }}</span>
          </button>
        </div>
      </div>

      <div class="omb-field">
        <span>Edit columns</span>
        <div class="omb-column-list">
          <button
            v-for="(column, index) in row.columns"
            :key="column.id"
            type="button"
            class="omb-column-item"
            :data-testid="`row-column-${index}`"
            @click="editor.select({ kind: 'column', id: column.id })"
          >
            <span>Column {{ index + 1 }}</span>
            <span class="omb-column-meta">
              {{ column.width }}%
              <template v-if="column.hideOnDesktop"> · Desktop hidden</template>
              <template v-if="column.hideOnMobile"> · Mobile hidden</template>
            </span>
          </button>
        </div>
      </div>

      <div v-if="row.columns.length > 1" class="omb-field">
        <span>Custom widths</span>
        <div v-for="(column, index) in row.columns" :key="column.id" class="omb-column-width">
          <div class="omb-column-width-head">
            <span>Column {{ index + 1 }}</span>
            <strong>{{ column.width }}%</strong>
          </div>
          <input
            type="range"
            min="10"
            max="90"
            step="1"
            :value="column.width"
            :data-testid="`column-width-${index}`"
            @input="resizeColumn(index, inputNumber($event))"
          />
        </div>
      </div>
    </InspectorSection>
  </template>

  <!-- Column settings -->
  <template v-else-if="selectedColumn">
    <InspectorSection title="Appearance" section-id="appearance">
      <label class="omb-field">
        <span>Background</span>
        <ColorField
          :model-value="selectedColumn.column.backgroundColor"
          label="Column background"
          test-id="column-bg"
          @update:model-value="updateColumnField('backgroundColor', $event)"
        />
      </label>

      <div class="omb-field">
        <div class="omb-field-head">
          <span>Padding</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: columnPaddingOverridden() }"
            data-testid="brand-state-column-padding"
          >
            {{ columnPaddingOverridden() ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="columnPaddingOverridden()"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-column-padding"
            @click="resetColumnPadding"
          >
            Reset
          </button>
        </div>
        <div class="omb-padding-grid">
          <label v-for="side in paddingSides" :key="side">
            <span>{{ side }}</span>
            <input
              type="number"
              min="0"
              :value="selectedColumn.column.padding[side]"
              :data-testid="`column-padding-${side}`"
              @input="updateColumnPadding(side, inputNumber($event))"
            />
          </label>
        </div>
      </div>

      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Border width</span>
          <input
            type="number"
            min="0"
            max="20"
            :value="selectedColumn.column.borderWidth ?? 0"
            data-testid="column-border-width"
            @input="updateColumnField('borderWidth', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Border style</span>
          <select
            :value="selectedColumn.column.borderStyle ?? 'solid'"
            data-testid="column-border-style"
            @change="updateColumnField('borderStyle', inputValue($event))"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </label>
      </div>

      <label class="omb-field">
        <span>Border color</span>
        <ColorField
          :model-value="selectedColumn.column.borderColor ?? ''"
          label="Column border color"
          placeholder="None"
          test-id="column-border-color"
          @update:model-value="updateColumnField('borderColor', $event || undefined)"
        />
      </label>

      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Corner radius</span>
          <input
            type="number"
            min="0"
            max="100"
            :value="selectedColumn.column.borderRadius ?? 0"
            data-testid="column-border-radius"
            @input="updateColumnField('borderRadius', inputNumber($event))"
          />
        </label>
        <label v-if="selectedColumn.row.columns.length > 1" class="omb-field">
          <span>Width: {{ selectedColumn.column.width }}%</span>
          <input
            type="range"
            min="10"
            max="90"
            step="1"
            :value="selectedColumn.column.width"
            data-testid="column-selected-width"
            @input="resizeSelectedColumn(inputNumber($event))"
          />
        </label>
      </div>

      <label class="omb-field">
        <span>Vertical align</span>
        <select
          :value="selectedColumn.column.verticalAlign ?? 'top'"
          data-testid="column-valign"
          @change="updateColumnField('verticalAlign', inputValue($event))"
        >
          <option value="top">Top</option>
          <option value="middle">Middle</option>
          <option value="bottom">Bottom</option>
        </select>
      </label>
    </InspectorSection>
    <InspectorSection title="Visibility" section-id="visibility">
      <div class="omb-field">
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="selectedColumn.column.hideOnDesktop ?? false"
            data-testid="column-hide-desktop"
            @change="updateColumnField('hideOnDesktop', inputChecked($event))"
          />
          <span>Hide on desktop</span>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="selectedColumn.column.hideOnMobile ?? false"
            data-testid="column-hide-mobile"
            @change="updateColumnField('hideOnMobile', inputChecked($event))"
          />
          <span>Hide on mobile</span>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Text block -->
  <template v-else-if="textBlock">
    <InspectorSection title="Content" section-id="content">
      <label class="omb-field">
        <span>Content (HTML supported)</span>
        <textarea
          rows="5"
          data-testid="prop-content"
          :value="textBlock.content"
          @input="onTextContentInput"
        />
      </label>
      <div v-if="design.mergeTags.length" class="omb-field">
        <span>Insert merge tag</span>
        <div class="omb-tag-list">
          <button
            v-for="tag in design.mergeTags"
            :key="tag"
            type="button"
            class="omb-tag omb-tag-btn"
            @click="appendMergeTag(tag)"
          >
            {{ tag }}
          </button>
        </div>
      </div>
    </InspectorSection>
    <InspectorSection title="Link & tracking" section-id="link">
      <div class="omb-field">
        <span>Link</span>
        <LinkEditor
          test-id-prefix="prop-link"
          url-test-id="format-link-input"
          button-test-id="format-link-btn"
          show-action
          action-label="Link"
          @submit="applyTextLink"
        />
      </div>
    </InspectorSection>
    <InspectorSection title="Typography" section-id="typography">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Line height</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="textBlock.lineHeight"
            @input="updateBlockField('lineHeight', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Letter spacing</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="textBlock.letterSpacing ?? 0"
            data-testid="prop-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Text color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: textColorOverridden }"
            data-testid="brand-state-text-color"
          >
            {{ textColorOverridden ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="textColorOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-text-color"
            @click="resetTextColor"
          >
            Reset
          </button>
        </div>
        <div v-if="colorGroups.length" class="omb-color-groups">
          <div v-for="group in colorGroups" :key="group.name" class="omb-color-group">
            <span class="omb-color-group-name">{{ group.name }}</span>
            <div class="omb-color-swatches">
              <button
                v-for="(color, index) in group.colors"
                :key="`${group.name}-${index}`"
                type="button"
                class="omb-color-swatch"
                :style="{ backgroundColor: color }"
                :title="color"
                :aria-label="`${group.name} ${color}`"
                :data-testid="`color-swatch-${group.name}-${index}`"
                @click="updateTextColor(color)"
              />
            </div>
          </div>
        </div>
        <span v-else class="omb-panel-hint">Use the formatting toolbar or color palette to override.</span>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Font family</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: textFontOverridden }"
            data-testid="brand-state-text-font"
          >
            {{ textFontOverridden ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="textFontOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-text-font"
            @click="resetTextFont"
          >
            Reset
          </button>
        </div>
        <select
          :value="textBlock.fontFamily ?? ''"
          data-testid="prop-text-font"
          aria-label="Font family"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">Use email default</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
    </InspectorSection>
  </template>

  <!-- Image block -->
  <template v-else-if="imageBlock">
    <InspectorSection title="Content" section-id="content">
      <label class="omb-field">
        <span>Image URL</span>
        <input
          type="text"
          :value="imageBlock.src"
          data-testid="prop-image-src"
          @input="updateBlockField('src', inputValue($event))"
        />
      </label>
      <label v-if="allowImageUpload" class="omb-field">
        <span>Upload image</span>
        <input type="file" accept="image/*" data-testid="prop-image-file" @change="onImageFile" />
      </label>
      <p v-if="uploadError" class="omb-error" role="alert">{{ uploadError }}</p>
      <div v-if="hasMediaLibrary" class="omb-media-picker-actions">
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="prop-image-library"
          @click="openMediaDialog('image')"
        >
          <AppIcon name="image" :size="14" />
          Replace image
        </button>
      </div>
      <label class="omb-field">
        <span>Alt text</span>
        <input
          type="text"
          :value="imageBlock.alt"
          data-testid="prop-image-alt"
          @input="updateBlockField('alt', inputValue($event))"
        />
      </label>
      <label class="omb-field">
        <span>Caption</span>
        <input
          type="text"
          :value="imageBlock.caption ?? ''"
          placeholder="Optional caption"
          data-testid="prop-image-caption"
          @input="updateBlockField('caption', inputValue($event) || undefined)"
        />
      </label>
    </InspectorSection>
    <InspectorSection title="Link & tracking" section-id="link">
      <div class="omb-field">
        <span>Link</span>
        <LinkEditor
          test-id-prefix="image-link"
          url-test-id="prop-image-href"
          :model-value="imageBlock.href"
          :target-value="imageBlock.target ?? '_blank'"
          :no-follow="imageBlock.noFollow ?? false"
          @update:model-value="updateBlockField('href', $event)"
          @update:target-value="updateBlockField('target', $event)"
          @update:no-follow="updateBlockField('noFollow', $event)"
        />
      </div>
    </InspectorSection>
    <InspectorSection title="Size & alignment" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Width: {{ imageBlock.width }}%</span>
          <input
            type="range"
            min="10"
            max="100"
            :value="imageBlock.width"
            @input="updateBlockField('width', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Height (px)</span>
          <input
            type="number"
            min="0"
            :value="imageBlock.height ?? 0"
            data-testid="prop-image-height"
            @input="updateBlockField('height', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Corner radius</span>
          <input
            type="number"
            min="0"
            :value="imageBlock.borderRadius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Alignment</span>
          <select :value="imageBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Button block -->
  <template v-else-if="buttonBlock">
    <InspectorSection title="Content" section-id="content">
      <label class="omb-field">
        <span>Label</span>
        <input
          type="text"
          :value="buttonBlock.text"
          data-testid="prop-button-text"
          @input="updateBlockField('text', inputValue($event))"
        />
      </label>
    </InspectorSection>
    <InspectorSection title="Link & tracking" section-id="link">
      <div class="omb-field">
        <span>Link</span>
        <LinkEditor
          test-id-prefix="button-link"
          url-test-id="prop-button-href"
          :model-value="buttonBlock.href"
          :target-value="buttonBlock.target ?? '_blank'"
          :no-follow="buttonBlock.noFollow ?? false"
          @update:model-value="updateBlockField('href', $event)"
          @update:target-value="updateBlockField('target', $event)"
          @update:no-follow="updateBlockField('noFollow', $event)"
        />
      </div>
    </InspectorSection>
    <InspectorSection title="Style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Background color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: buttonBrandOverrides.background }"
            data-testid="brand-state-button-bg"
          >
            {{ buttonBrandOverrides.background ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="buttonBrandOverrides.background"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-button-bg"
            @click="resetButtonBrand('backgroundColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="buttonBlock.backgroundColor"
          label="Button background color"
          test-id="prop-button-bg"
          @update:model-value="updateBlockField('backgroundColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Text color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: buttonBrandOverrides.color }"
            data-testid="brand-state-button-color"
          >
            {{ buttonBrandOverrides.color ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="buttonBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-button-color"
            @click="resetButtonBrand('color')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="buttonBlock.color"
          label="Button text color"
          test-id="prop-button-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Font size</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.fontSize }"
              data-testid="brand-state-button-size"
            >
              {{ buttonBrandOverrides.fontSize ? 'Overridden' : 'Inherited' }}
            </span>
            <button
              v-if="buttonBrandOverrides.fontSize"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-size"
              @click="resetButtonBrand('fontSize')"
            >
              Reset
            </button>
          </div>
          <input
            type="number"
            min="8"
            :value="buttonBlock.fontSize"
            aria-label="Button font size"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Corner radius</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.radius }"
              data-testid="brand-state-button-radius"
            >
              {{ buttonBrandOverrides.radius ? 'Overridden' : 'Inherited' }}
            </span>
            <button
              v-if="buttonBrandOverrides.radius"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-radius"
              @click="resetButtonBrand('borderRadius')"
            >
              Reset
            </button>
          </div>
          <input
            type="number"
            min="0"
            :value="buttonBlock.borderRadius"
            aria-label="Button corner radius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Height (px)</span>
          <input
            type="number"
            min="0"
            :value="buttonBlock.height ?? 0"
            data-testid="prop-button-height"
            @input="updateBlockField('height', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Letter spacing</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="buttonBlock.letterSpacing ?? 0"
            data-testid="prop-button-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Text transform</span>
          <select
            :value="buttonBlock.textTransform ?? 'none'"
            data-testid="prop-button-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option value="none">None</option>
            <option value="uppercase">Uppercase</option>
            <option value="lowercase">Lowercase</option>
            <option value="capitalize">Capitalize</option>
          </select>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="buttonBlock.fullWidth ?? false"
            data-testid="prop-button-full-width"
            @change="updateBlockField('fullWidth', inputChecked($event))"
          />
          <span>Full width</span>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Border width</span>
          <input
            type="number"
            min="0"
            max="20"
            :value="buttonBlock.borderWidth ?? 0"
            data-testid="prop-button-border-width"
            @input="updateBlockField('borderWidth', inputNumber($event))"
          />
        </label>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Font weight</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.fontWeight }"
              data-testid="brand-state-button-weight"
            >
              {{ buttonBrandOverrides.fontWeight ? 'Overridden' : 'Inherited' }}
            </span>
            <button
              v-if="buttonBrandOverrides.fontWeight"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-weight"
              @click="resetButtonBrand('fontWeight')"
            >
              Reset
            </button>
          </div>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="buttonBlock.fontWeight ?? 700"
            data-testid="prop-button-font-weight"
            aria-label="Button font weight"
            @input="updateBlockField('fontWeight', inputNumber($event))"
          />
        </div>
      </div>
      <label class="omb-field">
        <span>Border style</span>
        <select
          :value="buttonBlock.borderStyle ?? 'solid'"
          data-testid="prop-button-border-style"
          @change="updateBlockField('borderStyle', inputValue($event))"
        >
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
          <option value="dotted">Dotted</option>
        </select>
      </label>
      <label class="omb-field">
        <span>Border color</span>
        <ColorField
          :model-value="buttonBlock.borderColor ?? ''"
          label="Button border color"
          placeholder="None"
          test-id="prop-button-border-color"
          @update:model-value="updateBlockField('borderColor', $event || undefined)"
        />
      </label>
      <label class="omb-field">
        <span>Alignment</span>
        <select :value="buttonBlock.align" @change="updateBlockField('align', inputValue($event))">
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Divider block -->
  <template v-else-if="dividerBlock">
    <InspectorSection title="Style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: dividerColorOverridden }"
            data-testid="brand-state-divider-color"
          >
            {{ dividerColorOverridden ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="dividerColorOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-divider-color"
            @click="resetDividerColor"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="dividerBlock.color"
          label="Divider color"
          test-id="prop-divider-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Thickness</span>
          <input
            type="number"
            min="1"
            max="20"
            :value="dividerBlock.thickness"
            @input="updateBlockField('thickness', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Width: {{ dividerBlock.width }}%</span>
          <input
            type="range"
            min="10"
            max="100"
            :value="dividerBlock.width"
            @input="updateBlockField('width', inputNumber($event))"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>Alignment</span>
        <select
          :value="dividerBlock.align ?? 'center'"
          data-testid="prop-divider-align"
          @change="updateBlockField('align', inputValue($event))"
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
      </label>
      <label class="omb-field">
        <span>Line style</span>
        <select
          :value="dividerBlock.lineStyle ?? 'solid'"
          data-testid="prop-divider-linestyle"
          @change="updateBlockField('lineStyle', inputValue($event))"
        >
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
          <option value="dotted">Dotted</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Menu block -->
  <template v-else-if="menuBlock">
    <InspectorSection title="Items" section-id="menu-items">
      <div class="omb-field">
        <span>Menu items</span>
        <div v-for="(item, index) in menuBlock.items" :key="`${index}-${item.label}`" class="omb-menu-item-row">
          <input
            type="text"
            :value="item.label"
            aria-label="Menu label"
            :data-testid="`prop-menu-label-${index}`"
            @input="updateMenuItem(index, { label: inputValue($event) })"
          />
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            title="Remove item"
            aria-label="Remove item"
            :data-testid="`menu-remove-item-${index}`"
            @click="removeMenuItem(index)"
          >
            <AppIcon name="trash" :size="14" />
          </button>
          <div class="omb-menu-item-link">
            <LinkEditor
              compact
              :test-id-prefix="`menu-link-${index}`"
              :url-test-id="`prop-menu-href-${index}`"
              :model-value="item.href"
              :target-value="item.target ?? '_blank'"
              :no-follow="item.noFollow ?? false"
              @update:model-value="updateMenuItem(index, { href: $event })"
              @update:target-value="updateMenuItem(index, { target: $event })"
              @update:no-follow="updateMenuItem(index, { noFollow: $event })"
            />
          </div>
        </div>
        <button type="button" class="omb-btn omb-btn-small" data-testid="menu-add-item" @click="addMenuItem">
          <AppIcon name="plus" :size="14" /> Add item
        </button>
      </div>
    </InspectorSection>
    <InspectorSection title="Typography & style" section-id="typography">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Font size</span>
          <input
            type="number"
            min="8"
            max="36"
            :value="menuBlock.fontSize"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Font weight</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="menuBlock.fontWeight ?? 600"
            @input="updateBlockField('fontWeight', inputNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Letter spacing</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="menuBlock.letterSpacing ?? 0"
            data-testid="prop-menu-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Item spacing</span>
          <input
            type="number"
            min="0"
            max="40"
            :value="menuBlock.itemSpacing ?? 0"
            data-testid="prop-menu-item-spacing"
            @input="updateBlockField('itemSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Font family</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: menuBrandOverrides.fontFamily }"
            data-testid="brand-state-menu-font"
          >
            {{ menuBrandOverrides.fontFamily ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="menuBrandOverrides.fontFamily"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-menu-font"
            @click="resetMenuBrand('fontFamily')"
          >
            Reset
          </button>
        </div>
        <select
          :value="menuBlock.fontFamily ?? ''"
          data-testid="prop-menu-font"
          aria-label="Menu font family"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">Use email default</option>
          <option v-for="font in brandFontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Link color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: menuBrandOverrides.color }"
            data-testid="brand-state-menu-color"
          >
            {{ menuBrandOverrides.color ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="menuBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-menu-color"
            @click="resetMenuBrand('color')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="menuBlock.color"
          label="Menu link color"
          test-id="prop-menu-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <label class="omb-field">
        <span>Alignment</span>
        <select :value="menuBlock.align" @change="updateBlockField('align', inputValue($event))">
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Table block -->
  <template v-else-if="tableBlock">
    <InspectorSection title="Content" section-id="content">
      <div class="omb-field">
        <span>Headers</span>
        <div class="omb-table-header-grid">
          <div
            v-for="(header, index) in tableBlock.headers"
            :key="`header-${index}`"
            class="omb-table-editor-col"
          >
            <input
              type="text"
              :value="header"
              :aria-label="`Header ${index + 1}`"
              :data-testid="`prop-table-header-${index}`"
              @input="updateTableHeader(index, inputValue($event))"
            />
            <button
              v-if="tableBlock.headers.length > 1"
              type="button"
              class="omb-icon-btn omb-danger"
              title="Remove column"
              aria-label="Remove column"
              :data-testid="`table-remove-column-${index}`"
              @click="removeTableColumn(index)"
            >
              <AppIcon name="close" :size="12" />
            </button>
          </div>
        </div>
      </div>
      <div class="omb-field">
        <span>Rows</span>
        <div v-for="(tableRow, rowIndex) in tableBlock.rows" :key="`row-${rowIndex}`" class="omb-table-editor-row">
          <div class="omb-table-editor-cells">
            <input
              v-for="(cell, colIndex) in tableRow"
              :key="`cell-${rowIndex}-${colIndex}`"
              type="text"
              :value="cell"
              :aria-label="`Row ${rowIndex + 1} column ${colIndex + 1}`"
              :data-testid="`prop-table-cell-${rowIndex}-${colIndex}`"
              @input="updateTableCell(rowIndex, colIndex, inputValue($event))"
            />
          </div>
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            title="Remove row"
            aria-label="Remove row"
            :data-testid="`table-remove-row-${rowIndex}`"
            @click="removeTableRow(rowIndex)"
          >
            <AppIcon name="trash" :size="13" />
          </button>
        </div>
        <div class="omb-inline-form">
          <button type="button" class="omb-btn omb-btn-small" data-testid="table-add-row" @click="addTableRow">
            <AppIcon name="plus" :size="14" /> Row
          </button>
          <button type="button" class="omb-btn omb-btn-small" data-testid="table-add-column" @click="addTableColumn">
            <AppIcon name="plus" :size="14" /> Column
          </button>
        </div>
      </div>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="tableBlock.headerRow !== false"
          data-testid="prop-table-header-row"
          @change="updateBlockField('headerRow', inputChecked($event))"
        />
        <span>Show header row</span>
      </label>
    </InspectorSection>
    <InspectorSection title="Style" section-id="block-style">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Cell padding</span>
          <input
            type="number"
            min="0"
            max="40"
            :value="tableBlock.cellPadding ?? 10"
            data-testid="prop-table-cell-padding"
            @input="updateBlockField('cellPadding', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Cell align</span>
          <select
            :value="tableBlock.cellAlign ?? 'left'"
            data-testid="prop-table-cell-align"
            @change="updateBlockField('cellAlign', inputValue($event))"
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Border width</span>
          <input
            type="number"
            min="0"
            max="20"
            :value="tableBlock.borderWidth ?? 1"
            data-testid="prop-table-border-width"
            @input="updateBlockField('borderWidth', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Border style</span>
          <select
            :value="tableBlock.borderStyle ?? 'solid'"
            data-testid="prop-table-border-style"
            @change="updateBlockField('borderStyle', inputValue($event))"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>Corner radius</span>
        <input
          type="number"
          min="0"
          max="100"
          :value="tableBlock.borderRadius ?? 0"
          data-testid="prop-table-border-radius"
          @input="updateBlockField('borderRadius', inputNumber($event))"
        />
      </label>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Header background</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.headerBackground }"
            data-testid="brand-state-table-header-bg"
          >
            {{ tableBrandOverrides.headerBackground ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="tableBrandOverrides.headerBackground"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-header-bg"
            @click="resetTableBrand('headerBackgroundColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.headerBackgroundColor"
          label="Table header background"
          test-id="prop-table-header-bg"
          @update:model-value="updateBlockField('headerBackgroundColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Header text</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.headerColor }"
            data-testid="brand-state-table-header-color"
          >
            {{ tableBrandOverrides.headerColor ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="tableBrandOverrides.headerColor"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-header-color"
            @click="resetTableBrand('headerColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.headerColor"
          label="Table header text"
          test-id="prop-table-header-color"
          @update:model-value="updateBlockField('headerColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Border color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.border }"
            data-testid="brand-state-table-border-color"
          >
            {{ tableBrandOverrides.border ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="tableBrandOverrides.border"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-border-color"
            @click="resetTableBrand('borderColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.borderColor"
          label="Table border color"
          test-id="prop-table-border-color"
          @update:model-value="updateBlockField('borderColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Cell text</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.cell }"
            data-testid="brand-state-table-cell-color"
          >
            {{ tableBrandOverrides.cell ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="tableBrandOverrides.cell"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-cell-color"
            @click="resetTableBrand('cellColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.cellColor"
          label="Table cell text"
          test-id="prop-table-cell-color"
          @update:model-value="updateBlockField('cellColor', $event)"
        />
      </div>
      <label class="omb-field">
        <span>Font size</span>
        <input
          type="number"
          min="8"
          max="36"
          :value="tableBlock.fontSize"
          @input="updateBlockField('fontSize', inputNumber($event))"
        />
      </label>
    </InspectorSection>
  </template>

  <!-- Social block -->
  <template v-else-if="socialBlock">
    <InspectorSection title="Links" section-id="social-links">
      <div class="omb-field">
        <span>Links</span>
        <div
          v-for="(link, index) in socialBlock.links"
          :key="`${link.network}-${index}`"
          class="omb-social-link-item"
        >
          <div class="omb-social-link-row">
            <select
              :value="link.network"
              :data-testid="`prop-social-link-network-${index}`"
              @change="updateSocialLink(index, { network: inputValue($event) as SocialNetwork })"
            >
              <option v-for="network in SOCIAL_NETWORKS" :key="network.id" :value="network.id">
                {{ network.label }}
              </option>
            </select>
            <button
              type="button"
              class="omb-icon-btn omb-danger"
              title="Remove link"
              aria-label="Remove link"
              :data-testid="`social-remove-link-${index}`"
              @click="removeSocialLink(index)"
            >
              <AppIcon name="trash" :size="14" />
            </button>
          </div>
          <LinkEditor
            compact
            :test-id-prefix="`social-link-${index}`"
            :url-test-id="`prop-social-link-url-${index}`"
            :model-value="link.url"
            :target-value="link.target ?? '_blank'"
            :no-follow="link.noFollow ?? false"
            @update:model-value="updateSocialLink(index, { url: $event })"
            @update:target-value="updateSocialLink(index, { target: $event })"
            @update:no-follow="updateSocialLink(index, { noFollow: $event })"
          />
          <input
            type="text"
            :value="link.iconSrc ?? ''"
            placeholder="Custom logo URL (optional)"
            aria-label="Social icon URL"
            :data-testid="`prop-social-link-icon-${index}`"
            @input="updateSocialLink(index, { iconSrc: inputValue($event) || undefined })"
          />
        </div>
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="social-add-link"
          @click="addSocialLink"
        >
          <AppIcon name="plus" :size="14" /> Add link
        </button>
      </div>
    </InspectorSection>
    <InspectorSection title="Style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Text color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: socialBrandOverrides.color }"
            data-testid="brand-state-social-color"
          >
            {{ socialBrandOverrides.color ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="socialBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-social-color"
            @click="resetSocialBrand('color')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="socialBlock.color"
          label="Social text color"
          test-id="prop-social-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Background color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: socialBrandOverrides.background }"
            data-testid="brand-state-social-bg"
          >
            {{ socialBrandOverrides.background ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="socialBrandOverrides.background"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-social-bg"
            @click="resetSocialBrand('backgroundColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="socialBlock.backgroundColor"
          label="Social background color"
          test-id="prop-social-bg"
          @update:model-value="updateBlockField('backgroundColor', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Font size</span>
          <input
            type="number"
            min="8"
            max="36"
            :value="socialBlock.fontSize"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Alignment</span>
          <select :value="socialBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="socialBlock.iconOnly ?? false"
          data-testid="prop-social-icon-only"
          @change="updateBlockField('iconOnly', inputChecked($event))"
        />
        <span>Icons only (hide labels)</span>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Icon size</span>
          <input
            type="number"
            min="8"
            max="64"
            :value="socialBlock.iconSize ?? 16"
            data-testid="prop-social-icon-size"
            @input="updateBlockField('iconSize', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Icon spacing</span>
          <input
            type="number"
            min="0"
            max="40"
            :value="socialBlock.iconSpacing ?? 4"
            data-testid="prop-social-icon-spacing"
            @input="updateBlockField('iconSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>Icon radius</span>
        <input
          type="number"
          min="0"
          max="999"
          :value="socialBlock.iconRadius ?? 999"
          data-testid="prop-social-icon-radius"
          @input="updateBlockField('iconRadius', inputOptionalNumber($event))"
        />
      </label>
    </InspectorSection>
  </template>

  <!-- Video block -->
  <template v-else-if="videoBlock">
    <InspectorSection title="Content" section-id="content">
      <label class="omb-field">
        <span>Thumbnail URL</span>
        <input
          type="text"
          :value="videoBlock.thumbnailSrc"
          data-testid="prop-video-thumbnail-src"
          @input="updateBlockField('thumbnailSrc', inputValue($event))"
        />
      </label>
      <label v-if="allowImageUpload" class="omb-field">
        <span>Upload thumbnail</span>
        <input
          type="file"
          accept="image/*"
          data-testid="prop-video-thumbnail-file"
          @change="onVideoThumbnailFile"
        />
      </label>
      <p v-if="uploadError" class="omb-error" role="alert">{{ uploadError }}</p>
      <div v-if="hasMediaLibrary" class="omb-media-picker-actions">
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="prop-video-library"
          @click="openMediaDialog('video')"
        >
          <AppIcon name="upload" :size="14" />
          Choose from library
        </button>
      </div>
      <label class="omb-field">
        <span>Thumbnail alt text</span>
        <input
          type="text"
          :value="videoBlock.thumbnailAlt"
          data-testid="prop-video-thumbnail-alt"
          @input="updateBlockField('thumbnailAlt', inputValue($event))"
        />
      </label>
    </InspectorSection>
    <InspectorSection title="Link & tracking" section-id="link">
      <div class="omb-field">
        <span>Link</span>
        <LinkEditor
          test-id-prefix="video-link"
          url-test-id="prop-video-href"
          :model-value="videoBlock.href"
          :target-value="videoBlock.target ?? '_blank'"
          :no-follow="videoBlock.noFollow ?? false"
          @update:model-value="updateVideoHref($event)"
          @update:target-value="updateBlockField('target', $event)"
          @update:no-follow="updateBlockField('noFollow', $event)"
        />
      </div>
    </InspectorSection>
    <InspectorSection title="Playback" section-id="video-playback">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Provider</span>
          <select
            :value="videoBlock.provider ?? 'auto'"
            data-testid="prop-video-provider"
            @change="updateBlockField('provider', inputValue($event))"
          >
            <option value="auto">Auto-detect</option>
            <option value="youtube">YouTube</option>
            <option value="vimeo">Vimeo</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label class="omb-field">
          <span>Aspect ratio</span>
          <select
            :value="videoBlock.aspectRatio ?? 'auto'"
            data-testid="prop-video-aspect-ratio"
            @change="updateBlockField('aspectRatio', inputValue($event))"
          >
            <option value="auto">Auto</option>
            <option value="16:9">16:9</option>
            <option value="4:3">4:3</option>
            <option value="1:1">1:1</option>
          </select>
        </label>
      </div>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="videoBlock.showPlayIcon !== false"
          data-testid="prop-video-play-icon"
          @change="updateBlockField('showPlayIcon', ($event.target as HTMLInputElement).checked)"
        />
        <span>Show play overlay</span>
      </label>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="videoBlock.showProviderBadge ?? false"
          data-testid="prop-video-provider-badge"
          @change="updateBlockField('showProviderBadge', inputChecked($event))"
        />
        <span>Show provider badge</span>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Play icon size</span>
          <input
            type="number"
            min="24"
            max="120"
            :value="videoBlock.playIconSize ?? 48"
            data-testid="prop-video-play-size"
            @input="updateBlockField('playIconSize', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Play icon color</span>
          <ColorField
            :model-value="videoBlock.playIconColor ?? '#ffffff'"
            label="Play icon color"
            test-id="prop-video-play-color"
            @update:model-value="updateBlockField('playIconColor', $event)"
          />
        </label>
      </div>
    </InspectorSection>
    <InspectorSection title="Size & alignment" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Width: {{ videoBlock.width }}%</span>
          <input
            type="range"
            min="10"
            max="100"
            :value="videoBlock.width"
            data-testid="prop-video-width"
            @input="updateBlockField('width', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Height (px)</span>
          <input
            type="number"
            min="0"
            :value="videoBlock.height ?? 0"
            data-testid="prop-video-height"
            @input="updateBlockField('height', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Corner radius</span>
          <input
            type="number"
            min="0"
            :value="videoBlock.borderRadius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Alignment</span>
          <select :value="videoBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Spacer block -->
  <template v-else-if="spacerBlock">
    <InspectorSection title="Size" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Height: {{ spacerBlock.height }}px</span>
          <input
            type="range"
            min="4"
            max="200"
            :value="spacerBlock.height"
            data-testid="prop-spacer-height"
            @input="updateBlockField('height', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Width: {{ spacerBlock.width ?? 100 }}%</span>
          <input
            type="range"
            min="10"
            max="100"
            :value="spacerBlock.width ?? 100"
            data-testid="prop-spacer-width"
            @input="updateBlockField('width', inputOptionalNumber($event))"
          />
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- HTML block -->
  <template v-else-if="htmlBlock">
    <InspectorSection title="Content" section-id="content">
      <label class="omb-field">
        <span>Raw HTML</span>
        <textarea
          rows="8"
          class="omb-code-input"
          data-testid="prop-html-content"
          :value="htmlBlock.content"
          @input="updateBlockField('content', inputValue($event))"
        />
      </label>
      <div v-if="design.mergeTags.length" class="omb-field">
        <span>Insert merge tag</span>
        <div class="omb-tag-list">
          <button
            v-for="tag in design.mergeTags"
            :key="tag"
            type="button"
            class="omb-tag omb-tag-btn"
            @click="appendMergeTag(tag)"
          >
            {{ tag }}
          </button>
        </div>
      </div>
    </InspectorSection>
  </template>

  <!-- Custom block -->
  <template v-else-if="customBlock">
    <p class="omb-panel-hint">{{ customBlock.label }} (custom block)</p>
    <template v-if="customGroups.length">
      <InspectorSection
        v-for="group in customGroups"
        :key="group.title"
        class="omb-custom-group"
        :title="group.title"
        :section-id="`custom-${group.title}`"
        :default-open="!group.collapsed"
        :test-id="`custom-group-${group.title}`"
      >
        <label v-for="field in group.fields" :key="field.key" class="omb-field">
          <span>{{ field.label }}</span>
          <select
            v-if="field.type === 'select'"
            :value="String(customBlock.data[field.key] ?? '')"
            :data-testid="`prop-custom-${field.key}`"
            @change="updateCustomData(field.key, inputValue($event))"
          >
            <option
              v-for="option in customFieldOptions(field)"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
          <textarea
            v-else-if="field.type === 'textarea'"
            rows="3"
            :value="String(customBlock.data[field.key] ?? '')"
            :placeholder="field.placeholder"
            :data-testid="`prop-custom-${field.key}`"
            @input="updateCustomData(field.key, inputValue($event))"
          />
          <ColorField
            v-else-if="field.type === 'color'"
            :model-value="String(customBlock.data[field.key] ?? '#000000')"
            :label="field.label"
            :test-id="`prop-custom-${field.key}`"
            @update:model-value="updateCustomData(field.key, $event)"
          />
          <input
            v-else-if="field.type === 'number'"
            type="number"
            :min="field.min"
            :max="field.max"
            :value="Number(customBlock.data[field.key] ?? 0)"
            :data-testid="`prop-custom-${field.key}`"
            @input="updateCustomData(field.key, inputNumber($event))"
          />
          <input
            v-else-if="field.type === 'boolean'"
            type="checkbox"
            :checked="Boolean(customBlock.data[field.key])"
            :data-testid="`prop-custom-${field.key}`"
            @change="updateCustomData(field.key, inputChecked($event))"
          />
          <input
            v-else
            type="text"
            :value="String(customBlock.data[field.key] ?? '')"
            :placeholder="field.placeholder"
            :data-testid="`prop-custom-${field.key}`"
            @input="updateCustomData(field.key, inputValue($event))"
          />
          <small v-if="field.helpText" class="omb-panel-hint">{{ field.helpText }}</small>
        </label>
      </InspectorSection>
    </template>
    <template v-else>
      <InspectorSection title="Content" section-id="custom-content">
        <label v-for="(value, key) in customBlock.data" :key="key" class="omb-field">
          <span>{{ key }}</span>
          <input
            type="text"
            :value="String(value ?? '')"
            :data-testid="`prop-custom-${key}`"
            @input="updateCustomData(key, inputValue($event))"
          />
        </label>
      </InspectorSection>
    </template>
    <slot
      name="custom-inspector"
      :block="customBlock"
      :editor="editor"
      :update-data="updateCustomData"
    />
  </template>

  <!-- Shared block appearance -->
  <InspectorSection
    v-if="block && (blockBackground || blockBoxStyle)"
    title="Appearance"
    section-id="block-appearance"
    :hint="block.type"
  >
    <!-- Background for block types without a dedicated color control -->
    <label v-if="blockBackground" class="omb-field">
      <span>Background</span>
      <ColorField
        :model-value="blockBackground.backgroundColor ?? 'transparent'"
        label="Block background"
        :test-id="`prop-${blockBackground.type}-bg`"
        @update:model-value="updateBlockField('backgroundColor', $event)"
      />
    </label>

    <template v-if="blockBoxStyle">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Border width</span>
          <input
            type="number"
            min="0"
            max="20"
            :value="blockBoxStyle.borderWidth ?? 0"
            :data-testid="`prop-${blockBoxStyle.type}-border-width`"
            @input="updateBlockField('borderWidth', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>Border style</span>
          <select
            :value="blockBoxStyle.borderStyle ?? 'solid'"
            :data-testid="`prop-${blockBoxStyle.type}-border-style`"
            @change="updateBlockField('borderStyle', inputValue($event))"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>Border color</span>
        <ColorField
          :model-value="blockBoxStyle.borderColor ?? ''"
          label="Block border color"
          placeholder="None"
          :test-id="`prop-${blockBoxStyle.type}-border-color`"
          @update:model-value="updateBlockField('borderColor', $event || undefined)"
        />
      </label>
      <label v-if="blockBoxStyle.type !== 'image'" class="omb-field">
        <span>Corner radius</span>
        <input
          type="number"
          min="0"
          max="100"
          :value="blockBoxStyle.borderRadius ?? 0"
          :data-testid="`prop-${blockBoxStyle.type}-border-radius`"
          @input="updateBlockField('borderRadius', inputNumber($event))"
        />
      </label>
    </template>
  </InspectorSection>

  <InspectorSection
    v-if="block && 'padding' in block && block.padding"
    title="Spacing"
    section-id="spacing"
  >
    <div class="omb-field omb-padding-section">
      <div class="omb-field-head">
        <span>Padding</span>
        <span
          class="omb-brand-flag"
          :class="{ overridden: blockPaddingOverridden }"
          data-testid="brand-state-block-padding"
        >
          {{ blockPaddingOverridden ? 'Overridden' : 'Inherited' }}
        </span>
        <button
          v-if="blockPaddingOverridden"
          type="button"
          class="omb-brand-reset"
          data-testid="brand-reset-block-padding"
          @click="resetBlockPadding"
        >
          Reset
        </button>
      </div>
      <div class="omb-padding-grid">
        <label v-for="side in paddingSides" :key="side">
          <span>{{ side }}</span>
          <input
            type="number"
            min="0"
            :value="block.padding[side]"
            @input="updateBlockPadding(side, inputNumber($event))"
          />
        </label>
      </div>
    </div>
  </InspectorSection>

  <InspectorSection v-if="block" title="Visibility" section-id="visibility">
    <div class="omb-field-grid">
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="block.hideOnDesktop ?? false"
          data-testid="prop-block-hide-desktop"
          @change="updateBlockField('hideOnDesktop', inputChecked($event))"
        />
        <span>Hide on desktop</span>
      </label>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="block.hideOnMobile ?? false"
          data-testid="prop-block-hide-mobile"
          @change="updateBlockField('hideOnMobile', inputChecked($event))"
        />
        <span>Hide on mobile</span>
      </label>
    </div>
  </InspectorSection>

  <InspectorSection
    v-if="row || selectedColumn || block"
    title="Display condition"
    section-id="condition"
    hint="Optional"
  >
    <div class="omb-field omb-condition-editor" data-testid="condition-editor">
      <span>Display condition</span>
      <template v-if="condition">
        <div class="omb-condition-grid">
          <input
            type="text"
            :value="condition.field"
            list="omb-condition-field-options"
            placeholder="Merge field"
            aria-label="Condition field"
            data-testid="prop-condition-field"
            @input="updateConditionField(inputValue($event))"
          />
          <datalist id="omb-condition-field-options">
            <option v-for="field in conditionFieldOptions" :key="field" :value="field" />
          </datalist>
          <select
            :value="condition.operator"
            aria-label="Condition operator"
            data-testid="prop-condition-operator"
            @change="updateConditionOperator(inputValue($event) as ConditionOperator)"
          >
            <option v-for="operator in CONDITION_OPERATORS" :key="operator.id" :value="operator.id">
              {{ operator.label }}
            </option>
          </select>
        </div>
        <input
          v-if="!isUnaryCondition"
          type="text"
          :value="condition.value ?? ''"
          placeholder="Value"
          aria-label="Condition value"
          data-testid="prop-condition-value"
          @input="updateConditionValue(inputValue($event))"
        />
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="condition-remove"
          @click="removeCondition"
        >
          Remove condition
        </button>
      </template>
      <button
        v-else
        type="button"
        class="omb-btn omb-btn-small"
        data-testid="condition-add"
        @click="addCondition"
      >
        <AppIcon name="plus" :size="14" /> Add condition
      </button>
      <p class="omb-panel-hint">Show this content only when a merge field matches the preview data.</p>
    </div>
  </InspectorSection>

  <!-- Design settings -->
  <template v-if="!row && !block && !selectedColumn">
    <InspectorSection title="Details" section-id="design-details">
      <label class="omb-field">
        <span>Email name</span>
        <input
          type="text"
          :value="design.name"
          data-testid="prop-email-name"
          @input="editor.setDesignName(inputValue($event), { coalesceKey: 'design:name' })"
        />
      </label>
      <label class="omb-field">
        <span>Preheader</span>
        <input
          type="text"
          :value="design.body.preheader ?? ''"
          placeholder="Preview text shown in inboxes"
          data-testid="prop-body-preheader"
          @input="updateBodyField('preheader', inputValue($event) || undefined)"
        />
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Language</span>
          <input
            type="text"
            :value="design.body.lang ?? ''"
            placeholder="en"
            data-testid="prop-body-lang"
            @input="updateBodyField('lang', inputValue($event) || undefined)"
          />
        </label>
        <label class="omb-field">
          <span>Page title</span>
          <input
            type="text"
            :value="design.body.pageTitle ?? ''"
            placeholder="Defaults to email name"
            data-testid="prop-body-page-title"
            @input="updateBodyField('pageTitle', inputValue($event) || undefined)"
          />
        </label>
      </div>
    </InspectorSection>
    <InspectorSection title="Layout & typography" section-id="design-theme">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Background</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('backgroundColor') }"
            data-testid="brand-state-body-bg"
          >
            {{ bodyBrandOverridden('backgroundColor') ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="bodyBrandOverridden('backgroundColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-bg"
            @click="resetBodyBrand('backgroundColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="design.body.backgroundColor"
          label="Email background"
          test-id="prop-body-bg"
          @update:model-value="updateBodyField('backgroundColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Content width: {{ design.body.contentWidth }}px</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('contentWidth') }"
            data-testid="brand-state-body-width"
          >
            {{ bodyBrandOverridden('contentWidth') ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="bodyBrandOverridden('contentWidth')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-width"
            @click="resetBodyBrand('contentWidth')"
          >
            Reset
          </button>
        </div>
        <input
          type="range"
          min="320"
          max="900"
          step="10"
          :value="design.body.contentWidth"
          data-testid="prop-content-width"
          aria-label="Content width"
          @input="updateBodyField('contentWidth', inputNumber($event))"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Font family</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('fontFamily') }"
            data-testid="brand-state-body-font"
          >
            {{ bodyBrandOverridden('fontFamily') ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="bodyBrandOverridden('fontFamily')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-font"
            @click="resetBodyBrand('fontFamily')"
          >
            Reset
          </button>
        </div>
        <select
          :value="design.body.fontFamily"
          data-testid="prop-body-font"
          aria-label="Font family"
          @change="updateBodyField('fontFamily', inputValue($event))"
        >
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Default text color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('textColor') }"
            data-testid="brand-state-body-text"
          >
            {{ bodyBrandOverridden('textColor') ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="bodyBrandOverridden('textColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-text"
            @click="resetBodyBrand('textColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="design.body.textColor"
          label="Default text color"
          test-id="prop-body-text-color"
          @update:model-value="updateBodyField('textColor', $event)"
        />
      </div>
      <div v-if="colorGroups.length" class="omb-color-groups">
        <div v-for="group in colorGroups" :key="group.name" class="omb-color-group">
          <span class="omb-color-group-name">{{ group.name }}</span>
          <div class="omb-color-swatches">
            <button
              v-for="(color, index) in group.colors"
              :key="`${group.name}-${index}`"
              type="button"
              class="omb-color-swatch"
              :style="{ backgroundColor: color }"
              :title="color"
              :aria-label="`${group.name} ${color}`"
              :data-testid="`color-swatch-${group.name}-${index}`"
              @click="updateBodyField('textColor', color)"
            />
          </div>
        </div>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Link color</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('linkColor') }"
            data-testid="brand-state-body-link"
          >
            {{ bodyBrandOverridden('linkColor') ? 'Overridden' : 'Inherited' }}
          </span>
          <button
            v-if="bodyBrandOverridden('linkColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-link"
            @click="resetBodyBrand('linkColor')"
          >
            Reset
          </button>
        </div>
        <ColorField
          :model-value="design.body.linkColor ?? ''"
          label="Link color"
          placeholder="Default"
          test-id="prop-body-link-color"
          @update:model-value="updateBodyField('linkColor', $event || undefined)"
        />
      </div>
    </InspectorSection>
    <InspectorSection title="Brand styles" section-id="design-brand-kit">
      <p class="omb-panel-hint">
        Global defaults inherited by new designs, rows and blocks. Override any element in its
        inspector, then reset it back to these brand styles.
      </p>
      <div class="omb-brand-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Primary color</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('primaryColor') }" data-testid="brand-state-primaryColor">
              {{ brandFieldOverridden('primaryColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('primaryColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-primaryColor" @click="resetBrandField('primaryColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.primaryColor"
            label="Brand primary color"
            test-id="brand-primary-color"
            @update:model-value="updateBrandField('primaryColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Secondary color</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('secondaryColor') }" data-testid="brand-state-secondaryColor">
              {{ brandFieldOverridden('secondaryColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('secondaryColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-secondaryColor" @click="resetBrandField('secondaryColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.secondaryColor"
            label="Brand secondary color"
            test-id="brand-secondary-color"
            @update:model-value="updateBrandField('secondaryColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Background</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('backgroundColor') }" data-testid="brand-state-backgroundColor">
              {{ brandFieldOverridden('backgroundColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('backgroundColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-backgroundColor" @click="resetBrandField('backgroundColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.backgroundColor"
            label="Brand background color"
            test-id="brand-background-color"
            @update:model-value="updateBrandField('backgroundColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Text color</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('textColor') }" data-testid="brand-state-textColor">
              {{ brandFieldOverridden('textColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('textColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-textColor" @click="resetBrandField('textColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.textColor"
            label="Brand text color"
            test-id="brand-text-color"
            @update:model-value="updateBrandField('textColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Link color</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('linkColor') }" data-testid="brand-state-linkColor">
              {{ brandFieldOverridden('linkColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('linkColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-linkColor" @click="resetBrandField('linkColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.linkColor"
            label="Brand link color"
            placeholder="Default"
            test-id="brand-link-color"
            @update:model-value="updateBrandField('linkColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Font family</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('fontFamily') }" data-testid="brand-state-fontFamily">
              {{ brandFieldOverridden('fontFamily') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('fontFamily')" type="button" class="omb-brand-reset" data-testid="brand-reset-fontFamily" @click="resetBrandField('fontFamily')">Reset</button>
          </div>
          <select
            :value="brand.fontFamily"
            aria-label="Brand font family"
            data-testid="brand-font"
            @change="updateBrandField('fontFamily', inputValue($event))"
          >
            <option v-for="font in brandFontOptions" :key="font.family" :value="font.family">
              {{ font.name }}
            </option>
          </select>
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Button text color</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonTextColor') }" data-testid="brand-state-buttonTextColor">
              {{ brandFieldOverridden('buttonTextColor') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('buttonTextColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonTextColor" @click="resetBrandField('buttonTextColor')">Reset</button>
          </div>
          <ColorField
            :model-value="brand.buttonTextColor"
            label="Brand button text color"
            test-id="brand-button-text-color"
            @update:model-value="updateBrandField('buttonTextColor', $event)"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Button radius</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonBorderRadius') }" data-testid="brand-state-buttonBorderRadius">
              {{ brandFieldOverridden('buttonBorderRadius') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('buttonBorderRadius')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonBorderRadius" @click="resetBrandField('buttonBorderRadius')">Reset</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.buttonBorderRadius"
            data-testid="brand-button-radius"
            aria-label="Brand button radius"
            @input="updateBrandField('buttonBorderRadius', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Button font size</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonFontSize') }" data-testid="brand-state-buttonFontSize">
              {{ brandFieldOverridden('buttonFontSize') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('buttonFontSize')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonFontSize" @click="resetBrandField('buttonFontSize')">Reset</button>
          </div>
          <input
            type="number"
            min="8"
            :value="brand.buttonFontSize"
            data-testid="brand-button-font-size"
            aria-label="Brand button font size"
            @input="updateBrandField('buttonFontSize', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Button font weight</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonFontWeight') }" data-testid="brand-state-buttonFontWeight">
              {{ brandFieldOverridden('buttonFontWeight') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('buttonFontWeight')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonFontWeight" @click="resetBrandField('buttonFontWeight')">Reset</button>
          </div>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="brand.buttonFontWeight"
            data-testid="brand-button-font-weight"
            aria-label="Brand button font weight"
            @input="updateBrandField('buttonFontWeight', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Content width: {{ brand.contentWidth }}px</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('contentWidth') }" data-testid="brand-state-contentWidth">
              {{ brandFieldOverridden('contentWidth') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('contentWidth')" type="button" class="omb-brand-reset" data-testid="brand-reset-contentWidth" @click="resetBrandField('contentWidth')">Reset</button>
          </div>
          <input
            type="range"
            min="320"
            max="900"
            step="10"
            :value="brand.contentWidth"
            data-testid="brand-content-width"
            aria-label="Brand content width"
            @input="updateBrandField('contentWidth', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Row spacing</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('rowPadding') }" data-testid="brand-state-rowPadding">
              {{ brandFieldOverridden('rowPadding') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('rowPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-rowPadding" @click="resetBrandField('rowPadding')">Reset</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.rowPadding"
            data-testid="brand-row-padding"
            aria-label="Brand row spacing"
            @input="updateBrandField('rowPadding', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>Column spacing</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('columnPadding') }" data-testid="brand-state-columnPadding">
              {{ brandFieldOverridden('columnPadding') ? 'Customized' : 'Default' }}
            </span>
            <button v-if="brandFieldOverridden('columnPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-columnPadding" @click="resetBrandField('columnPadding')">Reset</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.columnPadding"
            data-testid="brand-column-padding"
            aria-label="Brand column spacing"
            @input="updateBrandField('columnPadding', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>Block spacing</span>
          <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('blockPadding') }" data-testid="brand-state-blockPadding">
            {{ brandFieldOverridden('blockPadding') ? 'Customized' : 'Default' }}
          </span>
          <button v-if="brandFieldOverridden('blockPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-blockPadding" @click="resetBrandField('blockPadding')">Reset</button>
        </div>
        <input
          type="number"
          min="0"
          :value="brand.blockPadding"
          data-testid="brand-block-padding"
          aria-label="Brand block spacing"
          @input="updateBrandField('blockPadding', inputNumber($event))"
        />
      </div>
      <div class="omb-brand-actions">
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="brand-reset-all"
          :disabled="!design.brand || Object.keys(design.brand).length === 0"
          @click="resetAllBrand"
        >
          Reset brand styles
        </button>
        <span class="omb-panel-hint">
          Config defaults: {{ defaultBrand.primaryColor }} · {{ defaultBrand.fontFamily }}
        </span>
      </div>
    </InspectorSection>
    <InspectorSection title="Merge tags" section-id="design-merge-tags">
      <div class="omb-field">
        <span>Merge tags</span>
        <div v-if="design.mergeTags.length" class="omb-tag-list">
          <span v-for="tag in design.mergeTags" :key="tag" class="omb-tag">
            {{ tag }}
            <button type="button" aria-label="Remove tag" @click="removeMergeTag(tag)">
              <AppIcon name="close" :size="11" />
            </button>
          </span>
        </div>
        <form class="omb-inline-form" @submit.prevent="addMergeTag">
          <input
            v-model="newTag"
            type="text"
            aria-label="New merge tag"
            placeholder="e.g. first_name"
            data-testid="merge-tag-input"
          />
          <button type="submit" class="omb-btn omb-btn-small" data-testid="merge-tag-add">Add</button>
        </form>
      </div>
    </InspectorSection>
    <div class="omb-stats">
      <div>
        <strong>{{ design.rows.length }}</strong>
        <span>Rows</span>
      </div>
      <div>
        <strong>{{ design.rows.reduce((sum, r) => sum + r.columns.reduce((s, c) => s + c.blocks.length, 0), 0) }}</strong>
        <span>Blocks</span>
      </div>
    </div>
  </template>
  <MediaLibraryDialog
    v-if="mediaDialog"
    :editor="editor"
    :title="mediaDialog.title"
    :alt="mediaDialog.alt"
    :teleport-to="mediaOverlayTarget"
    @select="onMediaSelect"
    @close="mediaDialog = null"
  />
</div>
</template>
