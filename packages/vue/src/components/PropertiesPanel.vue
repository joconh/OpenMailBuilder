<script setup lang="ts">
import { computed, nextTick, provide, reactive, ref, watch } from 'vue';
import {
  BUTTON_ICON_NAMES,
  CONDITION_OPERATORS,
  COUNTDOWN_UNITS,
  MAX_CARD_ITEMS,
  MIN_CARD_ITEMS,
  SOCIAL_NETWORKS,
  collectConditionFields,
  collectMergeTags,
  customFieldOptions,
  customToolGroups,
  findBlock,
  DesignValidationError,
  imageCropKey,
  DEFAULT_COUNTDOWN_DEADLINE_TEXT,
  hasCustomMobileOrder,
  linkTextHtml,
  resolveCountdownUnits,
  resolveVideoThumbnailForHref,
  sortColumnsForMobile,
  type BackgroundImage,
  type BrandKit,
  type CardItem,
  type ConditionOperator,
  type CountdownUnit,
  type DisplayCondition,
  type Editor,
  type EditorState,
  type ImageCrop,
  type LinkTarget,
  type MediaAsset,
  type MenuItem,
  type Padding,
  type SocialLink,
  type SocialNetwork,
} from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import BackgroundEditor from './BackgroundEditor.vue';
import ColorField from './ColorField.vue';
import DateTimePicker from './DateTimePicker.vue';
import LinkEditor from './LinkEditor.vue';
import InspectorSection from './InspectorSection.vue';
import MediaLibraryDialog from './MediaLibraryDialog.vue';
import { COLUMN_COUNTS, COLUMN_PRESETS, activeColumnPreset } from '../columnPresets.js';
import {
  formatMessage,
  localizedButtonIconLabel,
  localizedConditionOperatorLabel,
  localizedSocialNetworkLabel,
} from '../messages.js';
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
const mobileOrderedRowColumns = computed(() =>
  row.value ? sortColumnsForMobile(row.value.columns) : [],
);
const rowMobileOrderCustom = computed(() => {
  const current = row.value;
  return current ? current.mobileStack !== false && hasCustomMobileOrder(current) : false;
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
const countdownBlock = computed(() => (block.value?.type === 'countdown' ? block.value : null));
const cardsBlock = computed(() => (block.value?.type === 'cards' ? block.value : null));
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
    !['text', 'image', 'social', 'video', 'menu', 'html', 'countdown', 'cards'].includes(current.type)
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
  const copy = messages.value;
  if (row.value) return copy.rowSettings;
  if (selectedColumn.value) return copy.columnSettings;
  if (block.value) {
    if (block.value.type === 'custom') return block.value.label;
    const labels: Record<string, string> = {
      text: copy.blockText,
      image: copy.blockImage,
      button: copy.blockButton,
      divider: copy.blockDivider,
      spacer: copy.blockSpacer,
      html: copy.blockHtml,
      menu: copy.blockMenu,
      table: copy.blockTable,
      countdown: copy.blockCountdown,
      cards: copy.blockCards,
      social: copy.blockSocial,
      video: copy.blockVideo,
    };
    return formatMessage(copy.blockSettings, { type: labels[block.value.type] ?? copy.block });
  }
  return copy.emailSettings;
});
const paddingSides: (keyof Padding)[] = ['top', 'right', 'bottom', 'left'];
function paddingSideLabel(side: keyof Padding): string {
  const copy = messages.value;
  return {
    top: copy.paddingTop,
    right: copy.paddingRight,
    bottom: copy.paddingBottom,
    left: copy.paddingLeft,
  }[side];
}
function presetLabel(preset: { label: string }): string {
  return preset.label === 'Equal' ? messages.value.equal : preset.label;
}

const panelIcon = computed(() => {
  if (row.value) return 'rows';
  if (selectedColumn.value) return 'columns';
  if (block.value) return block.value.type === 'custom' ? 'sparkles' : block.value.type;
  return 'sparkles';
});

const fontOptions = computed(() => config.value.fonts);
const directionOptions = computed(() => [
  { value: 'ltr', label: messages.value.directionLtr },
  { value: 'rtl', label: messages.value.directionRtl },
  { value: 'auto', label: messages.value.directionAuto },
]);
const fontStyleOptions = computed(() => [
  { value: 'normal', label: messages.value.fontStyleNormal },
  { value: 'italic', label: messages.value.fontStyleItalic },
]);
const textTransformOptions = computed(() => [
  { value: 'none', label: messages.value.none },
  { value: 'uppercase', label: messages.value.uppercase },
  { value: 'lowercase', label: messages.value.lowercase },
  { value: 'capitalize', label: messages.value.capitalize },
]);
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
    { name: brand.value.fontFamily || messages.value.custom, family: brand.value.fontFamily },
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
const countdownBrandOverrides = computed(() => {
  const current = countdownBlock.value;
  return {
    color: !!current && current.color !== brand.value.primaryColor,
    labelColor: !!current && current.labelColor !== brand.value.textColor,
    border: !!current && current.cellBorderColor !== brand.value.secondaryColor,
    fontFamily:
      !!current && current.fontFamily !== undefined && current.fontFamily !== brand.value.fontFamily,
  };
});
const countdownUnits = computed(() => resolveCountdownUnits(countdownBlock.value?.units));
const countdownUnitOptions = computed(() => [
  { value: 'days' as const, label: messages.value.countdownUnitDays, field: 'daysLabel' as const },
  { value: 'hours' as const, label: messages.value.countdownUnitHours, field: 'hoursLabel' as const },
  { value: 'minutes' as const, label: messages.value.countdownUnitMinutes, field: 'minutesLabel' as const },
  { value: 'seconds' as const, label: messages.value.countdownUnitSeconds, field: 'secondsLabel' as const },
]);
const blockPaddingOverridden = computed(() => {
  const current = block.value;
  if (!current || !('padding' in current) || !current.padding) return false;
  return !paddingMatchesBrand(current.padding, brand.value.blockPadding);
});

const newTag = ref('');
const uploadError = ref('');
const panelRoot = ref<HTMLElement | null>(null);
const mediaDialog = ref<null | {
  context: 'image' | 'video' | 'background-image' | 'card-image';
  title: string;
  alt: string;
  blockId?: string;
  cardIndex?: number;
}>(null);
const mediaOverlayTarget = computed<string | HTMLElement>(
  () => panelRoot.value?.closest('.omb-shell') ?? 'body',
);

type FieldWrites = Pick<Editor, 'updateBlock' | 'updateRow' | 'updateColumn' | 'updateBody' | 'updateBrandKit'>;

/** A value out of range, often mid-typing, is not applied. */
function attempt(write: () => void): void {
  try {
    write();
  } catch (error) {
    if (!(error instanceof DesignValidationError)) throw error;
  }
}

const writer: FieldWrites = {
  updateBlock: (...args) => attempt(() => props.editor.updateBlock(...args)),
  updateRow: (...args) => attempt(() => props.editor.updateRow(...args)),
  updateColumn: (...args) => attempt(() => props.editor.updateColumn(...args)),
  updateBody: (...args) => attempt(() => props.editor.updateBody(...args)),
  updateBrandKit: (...args) => attempt(() => props.editor.updateBrandKit(...args)),
};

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
  writer.updateRow(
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
  writer.updateColumn(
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

function resetCountdownBrand(field: 'color' | 'labelColor' | 'cellBorderColor' | 'fontFamily'): void {
  const value =
    field === 'color'
      ? brand.value.primaryColor
      : field === 'labelColor'
        ? brand.value.textColor
        : field === 'cellBorderColor'
          ? brand.value.secondaryColor
          : brand.value.fontFamily;
  updateBlockField(field, value);
}

function updateBrandField(field: keyof BrandKit, value: unknown): void {
  writer.updateBrandKit(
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
  writer.updateBody({ [field]: value }, { coalesceKey: `body:${field}` });
}

function updateRowField(field: string, value: unknown) {
  const current = row.value;
  if (!current) return;
  writer.updateRow(current.id, { [field]: value }, { coalesceKey: `${current.id}:${field}` });
}

function updateRowPadding(side: keyof Padding, value: number) {
  const current = row.value;
  if (!current) return;
  writer.updateRow(
    current.id,
    { padding: { ...current.padding, [side]: value } },
    { coalesceKey: `${current.id}:padding:${side}` },
  );
}

function updateColumnField(field: string, value: unknown) {
  const current = selectedColumn.value;
  if (!current) return;
  writer.updateColumn(
    current.row.id,
    current.column.id,
    { [field]: value },
    { coalesceKey: `${current.column.id}:${field}` },
  );
}

function updateColumnPadding(side: keyof Padding, value: number) {
  const current = selectedColumn.value;
  if (!current) return;
  writer.updateColumn(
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

function setRowMobileStack(stack: boolean) {
  updateRowField('mobileStack', stack ? undefined : false);
}

function mobileColumnLabel(columnId: string): string {
  const current = row.value;
  if (!current) return '';
  const index = current.columns.findIndex((column) => column.id === columnId);
  return formatMessage(messages.value.columnLabel, { index: index + 1 });
}

function focusMobileOrderControl(columnId: string, preferred: 'up' | 'down') {
  const current = row.value;
  const root = panelRoot.value;
  if (!current || !root) return;
  const ordered = sortColumnsForMobile(current.columns);
  const position = ordered.findIndex((column) => column.id === columnId);
  if (position === -1) return;
  const candidates =
    preferred === 'down'
      ? [`mobile-order-down-${position}`, `mobile-order-up-${position}`]
      : [`mobile-order-up-${position}`, `mobile-order-down-${position}`];
  const targetId = candidates.find((id) => {
    const candidate = root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    return candidate !== null && !candidate.disabled;
  }) ?? candidates[0];
  const button = root.querySelector<HTMLButtonElement>(`[data-testid="${targetId}"]`);
  if (button && !button.disabled) button.focus();
}

async function moveMobileColumn(columnId: string, delta: -1 | 1) {
  const current = row.value;
  if (!current) return;
  const ordered = sortColumnsForMobile(current.columns).map((column) => column.id);
  const from = ordered.indexOf(columnId);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= ordered.length) return;
  [ordered[from], ordered[to]] = [ordered[to]!, ordered[from]!];
  props.editor.setMobileColumnOrder(current.id, ordered, {
    coalesceKey: `${current.id}:mobile-order`,
  });
  await nextTick();
  focusMobileOrderControl(columnId, delta === 1 ? 'down' : 'up');
}

async function resetMobileColumnOrder() {
  const current = row.value;
  if (!current) return;
  const firstId = current.columns[0]?.id;
  props.editor.setMobileColumnOrder(
    current.id,
    current.columns.map((column) => column.id),
    { coalesceKey: `${current.id}:mobile-order` },
  );
  await nextTick();
  if (firstId) focusMobileOrderControl(firstId, 'down');
}

function updateBlockField(field: string, value: unknown) {
  const current = block.value;
  if (!current) return;
  writer.updateBlock(
    current.id,
    { [field]: value },
    { coalesceKey: `${current.id}:${field}` },
  );
}

const imageCropRatioPresets = [
  { value: 1, label: '1:1' },
  { value: 4 / 3, label: '4:3' },
  { value: 3 / 2, label: '3:2' },
  { value: 16 / 9, label: '16:9' },
  { value: 3 / 4, label: '3:4' },
  { value: 9 / 16, label: '9:16' },
];
const imageCropRatioCustomMode = ref(false);
watch(
  () => imageBlock.value?.id,
  () => {
    imageCropRatioCustomMode.value = false;
  },
);
const imageCropRatioValue = computed(() => {
  const ratio = imageBlock.value?.crop?.aspectRatio;
  if (ratio === undefined) return '';
  if (imageCropRatioCustomMode.value) return 'custom';
  const preset = imageCropRatioPresets.find(
    (option) => Math.abs(option.value - ratio) < 0.005,
  );
  return preset ? String(preset.value) : 'custom';
});
const imageCustomAspectRatio = computed(() => {
  const ratio = imageBlock.value?.crop?.aspectRatio;
  if (ratio === undefined) return '';
  const preset = imageCropRatioPresets.find(
    (option) => Math.abs(option.value - ratio) < 0.005,
  );
  return preset ? '' : String(ratio);
});

function updateImageCropField(field: keyof ImageCrop, value: unknown) {
  const current = imageBlock.value;
  if (!current) return;
  const next: ImageCrop = { ...(current.crop ?? {}) };
  if (value === undefined || value === '') delete next[field];
  else (next as Record<string, unknown>)[field] = value;
  updateBlockField('crop', Object.keys(next).length > 0 ? next : undefined);
}

function setImageCropRatio(raw: string) {
  imageCropRatioCustomMode.value = raw === 'custom';
  if (!raw) {
    updateImageCropField('aspectRatio', undefined);
    return;
  }
  if (raw === 'custom') {
    const current = imageBlock.value?.crop?.aspectRatio;
    updateImageCropField('aspectRatio', current ?? 1);
    return;
  }
  const value = Number(raw);
  if (Number.isFinite(value)) updateImageCropField('aspectRatio', value);
}

function setImageCustomAspectRatio(event: Event) {
  const value = inputOptionalNumber(event);
  if (value === undefined) {
    updateImageCropField('aspectRatio', undefined);
    return;
  }
  updateImageCropField('aspectRatio', Math.min(10, Math.max(0.1, value)));
}

const buttonIconMode = computed<string>(() => {
  const icon = buttonBlock.value?.icon;
  if (!icon) return 'none';
  if (icon.src && icon.src.trim()) return 'custom';
  if (icon.name) return icon.name;
  return 'custom';
});

function setButtonIconMode(mode: string) {
  const current = buttonBlock.value;
  if (!current) return;
  if (mode === 'none') {
    updateBlockField('icon', undefined);
    return;
  }
  const existing = current.icon ?? {};
  if (mode === 'custom') {
    const next = { ...existing, src: existing.src ?? '' };
    delete next.name;
    writer.updateBlock(
      current.id,
      { icon: next },
      { coalesceKey: `${current.id}:icon.mode` },
    );
    return;
  }
  const next = { ...existing, name: mode };
  delete next.src;
  writer.updateBlock(
    current.id,
    { icon: next },
    { coalesceKey: `${current.id}:icon.mode` },
  );
}

function updateButtonIconField(field: string, value: unknown) {
  const current = buttonBlock.value;
  if (!current?.icon) return;
  const next: Record<string, unknown> = { ...current.icon, [field]: value };
  if (value === undefined) delete next[field];
  writer.updateBlock(
    current.id,
    { icon: next },
    { coalesceKey: `${current.id}:icon.${field}` },
  );
}

function activeBackgroundImage(): BackgroundImage | undefined {
  if (row.value) return row.value.backgroundImage;
  if (selectedColumn.value) return selectedColumn.value.column.backgroundImage;
  if (block.value) return block.value.backgroundImage;
  return design.value.body.backgroundImage;
}

function setActiveBackgroundImage(value: BackgroundImage | undefined) {
  if (row.value) {
    updateRowField('backgroundImage', value);
    return;
  }
  if (selectedColumn.value) {
    updateColumnField('backgroundImage', value);
    return;
  }
  if (block.value) {
    updateBlockField('backgroundImage', value);
    return;
  }
  updateBodyField('backgroundImage', value);
}

function chooseBackgroundImage() {
  if (!hasMediaLibrary.value) return;
  mediaDialog.value = { context: 'background-image', title: messages.value.chooseImage, alt: '' };
}

function updateCondition(next: DisplayCondition | undefined) {
  const currentRow = row.value;
  if (currentRow) {
    writer.updateRow(
      currentRow.id,
      { condition: next },
      { coalesceKey: `${currentRow.id}:condition` },
    );
    return;
  }
  const currentColumn = selectedColumn.value;
  if (currentColumn) {
    writer.updateColumn(
      currentColumn.row.id,
      currentColumn.column.id,
      { condition: next },
      { coalesceKey: `${currentColumn.column.id}:condition` },
    );
    return;
  }
  const currentBlock = block.value;
  if (currentBlock) {
    writer.updateBlock(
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
  writer.updateBlock(
    current.id,
    { padding: { ...current.padding, [side]: value } },
    { coalesceKey: `${current.id}:padding:${side}` },
  );
}

function updateCustomData(key: string, value: unknown) {
  const current = customBlock.value;
  if (!current) return;
  writer.updateBlock(
    current.id,
    { data: { ...current.data, [key]: value } },
    { coalesceKey: `${current.id}:data:${key}` },
  );
}

function updateSocialLink(index: number, patch: Partial<SocialLink>) {
  const current = socialBlock.value;
  if (!current) return;
  const links = current.links.map((link, i) => (i === index ? { ...link, ...patch } : link));
  writer.updateBlock(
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
  writer.updateBlock(current.id, {
    links: [...current.links, { network, url: 'https://' }],
  });
}

function removeSocialLink(index: number) {
  const current = socialBlock.value;
  if (!current) return;
  writer.updateBlock(current.id, {
    links: current.links.filter((_, i) => i !== index),
  });
}

function updateMenuItem(index: number, patch: Partial<MenuItem>) {
  const current = menuBlock.value;
  if (!current) return;
  const items = current.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
  writer.updateBlock(current.id, { items }, { coalesceKey: `${current.id}:items:${index}` });
}

function addMenuItem() {
  const current = menuBlock.value;
  if (!current) return;
  writer.updateBlock(current.id, {
    items: [...current.items, { label: messages.value.menuItemDefault, href: 'https://' }],
  });
}

function removeMenuItem(index: number) {
  const current = menuBlock.value;
  if (!current) return;
  writer.updateBlock(current.id, {
    items: current.items.filter((_, i) => i !== index),
  });
}

function updateTableHeader(index: number, value: string) {
  const current = tableBlock.value;
  if (!current) return;
  const headers = current.headers.map((header, i) => (i === index ? value : header));
  writer.updateBlock(current.id, { headers }, { coalesceKey: `${current.id}:headers:${index}` });
}

function updateTableCell(rowIndex: number, colIndex: number, value: string) {
  const current = tableBlock.value;
  if (!current) return;
  const rows = current.rows.map((row, r) =>
    r === rowIndex ? row.map((cell, c) => (c === colIndex ? value : cell)) : row,
  );
  writer.updateBlock(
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
  writer.updateBlock(current.id, {
    rows: [...current.rows, Array.from({ length: columns }, () => '')],
  });
}

function removeTableRow(rowIndex: number) {
  const current = tableBlock.value;
  if (!current) return;
  writer.updateBlock(current.id, {
    rows: current.rows.filter((_, index) => index !== rowIndex),
  });
}

function addTableColumn() {
  const current = tableBlock.value;
  if (!current) return;
  const nextHeaderCount = current.headers.length + 1;
  const columns = Math.max(nextHeaderCount, ...current.rows.map((row) => row.length));
  writer.updateBlock(current.id, {
    headers: [...current.headers, formatMessage(messages.value.columnLabel, { index: current.headers.length + 1 })],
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
  writer.updateBlock(current.id, {
    headers: current.headers.filter((_, index) => index !== colIndex),
    rows: current.rows.map((row) => row.filter((_, index) => index !== colIndex)),
  });
}

function toggleCountdownUnit(unit: CountdownUnit, checked: boolean) {
  const selected = new Set(countdownUnits.value);
  if (checked) selected.add(unit);
  else selected.delete(unit);
  updateBlockField(
    'units',
    COUNTDOWN_UNITS.filter((candidate) => selected.has(candidate)),
  );
}

const openCard = ref(0);
watch(
  () => cardsBlock.value?.id,
  () => {
    openCard.value = 0;
  },
);
const cardFields = computed(() => [
  { key: 'badge' as const, label: messages.value.cardBadge },
  { key: 'description' as const, label: messages.value.cardDescription },
  { key: 'price' as const, label: messages.value.cardPrice },
  { key: 'compareAtPrice' as const, label: messages.value.cardCompareAtPrice },
  { key: 'buttonText' as const, label: messages.value.cardButtonText },
]);

function findCards(blockId: string) {
  for (const designRow of props.editor.getState().design.rows) {
    for (const column of designRow.columns) {
      const found = column.blocks.find((candidate) => candidate.id === blockId);
      if (found?.type === 'cards') return found;
    }
  }
  return null;
}

function patchCard(blockId: string, index: number, patch: Partial<CardItem>, coalesceKey?: string) {
  const current = findCards(blockId);
  if (!current) return;
  writer.updateBlock(
    blockId,
    { items: current.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) },
    coalesceKey ? { coalesceKey } : undefined,
  );
}

function updateCardField(index: number, field: keyof CardItem, value: unknown) {
  const current = cardsBlock.value;
  if (!current) return;
  patchCard(current.id, index, { [field]: value }, `${current.id}:items:${index}:${field}`);
}

function setCards(items: CardItem[]) {
  const current = cardsBlock.value;
  if (current) writer.updateBlock(current.id, { items });
}

function addCard() {
  const current = cardsBlock.value;
  if (!current || current.items.length >= MAX_CARD_ITEMS) return;
  openCard.value = current.items.length;
  setCards([...current.items, { title: messages.value.cardNewTitle, href: 'https://' }]);
}

function duplicateCard(index: number) {
  const current = cardsBlock.value;
  if (!current || current.items.length >= MAX_CARD_ITEMS) return;
  openCard.value = index + 1;
  setCards(current.items.flatMap((item, i) => (i === index ? [item, { ...item }] : [item])));
}

function removeCard(index: number) {
  const current = cardsBlock.value;
  if (!current || current.items.length <= MIN_CARD_ITEMS) return;
  openCard.value = Math.max(0, index - 1);
  setCards(current.items.filter((_, i) => i !== index));
}

async function moveCard(index: number, delta: -1 | 1) {
  const current = cardsBlock.value;
  const to = index + delta;
  if (!current || to < 0 || to >= current.items.length) return;
  const items = [...current.items];
  [items[index], items[to]] = [items[to]!, items[index]!];
  openCard.value = to;
  setCards(items);
  await nextTick();
  const [preferred, other] = delta === -1 ? ['up', 'down'] : ['down', 'up'];
  const button = [preferred, other]
    .map((name) => panelRoot.value?.querySelector<HTMLButtonElement>(`[data-testid="card-${name}-${to}"]`))
    .find((candidate) => candidate && !candidate.disabled);
  button?.focus();
}

async function onCardImageFile(index: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const current = cardsBlock.value;
  const card = current?.items[index];
  if (!file || !current || !card) return;
  const blockId = current.id;
  // Cards can be reordered while the upload runs, so find the chosen one again.
  const isChosen = (item?: CardItem) =>
    !!item && item.title === card.title && item.href === card.href && item.imageSrc === card.imageSrc;
  uploadError.value = '';
  try {
    const uploaded = await props.editor.uploadImage(file);
    const items = findCards(blockId)?.items ?? [];
    const target = isChosen(items[index]) ? index : items.findIndex(isChosen);
    if (target === -1) uploadError.value = messages.value.uploadCanceled;
    else patchCard(blockId, target, { imageSrc: uploaded.url });
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : messages.value.uploadFailed;
  } finally {
    input.value = '';
  }
}

function openCardMedia(index: number) {
  const current = cardsBlock.value;
  if (!current) return;
  mediaDialog.value = {
    context: 'card-image',
    title: messages.value.chooseImage,
    alt: current.items[index]?.imageAlt ?? '',
    blockId: current.id,
    cardIndex: index,
  };
}

type CardsBrandField =
  | 'titleColor'
  | 'textColor'
  | 'priceColor'
  | 'cardBorderColor'
  | 'buttonBackgroundColor'
  | 'buttonColor'
  | 'buttonBorderRadius'
  | 'fontFamily';

const cardsBrandValues = computed<Record<CardsBrandField, string | number>>(() => ({
  titleColor: brand.value.textColor,
  textColor: brand.value.textColor,
  priceColor: brand.value.primaryColor,
  cardBorderColor: brand.value.secondaryColor,
  buttonBackgroundColor: brand.value.primaryColor,
  buttonColor: brand.value.buttonTextColor,
  buttonBorderRadius: brand.value.buttonBorderRadius,
  fontFamily: brand.value.fontFamily,
}));

function cardsOverridden(field: string): boolean {
  const value = cardsBlock.value?.[field as CardsBrandField];
  return value !== undefined && value !== cardsBrandValues.value[field as CardsBrandField];
}

const cardsColors = computed(() => [
  { key: 'titleColor' as const, label: messages.value.cardTitleColor, branded: true },
  { key: 'textColor' as const, label: messages.value.cardTextColor, branded: true },
  { key: 'priceColor' as const, label: messages.value.cardPriceColor, branded: true },
  { key: 'cardBackgroundColor' as const, label: messages.value.cardBackground, branded: false },
  { key: 'cardBorderColor' as const, label: messages.value.cardBorder, branded: true },
  { key: 'badgeColor' as const, label: messages.value.cardBadgeColor, branded: false },
  { key: 'badgeBackgroundColor' as const, label: messages.value.cardBadgeBackground, branded: false },
  { key: 'buttonBackgroundColor' as const, label: messages.value.buttonBackgroundColor, branded: true },
  { key: 'buttonColor' as const, label: messages.value.buttonTextColor, branded: true },
]);

const cardsNumbers = computed(() => [
  { key: 'titleFontSize' as const, label: messages.value.cardTitleSize, min: 8, required: true },
  { key: 'titleFontWeight' as const, label: messages.value.cardTitleWeight, min: 100, required: false },
  { key: 'textFontSize' as const, label: messages.value.cardTextSize, min: 8, required: true },
  { key: 'cardPadding' as const, label: messages.value.cardPadding, min: 0, required: false },
  { key: 'cardBorderRadius' as const, label: messages.value.cardRadius, min: 0, required: false },
  { key: 'buttonBorderRadius' as const, label: messages.value.buttonCornerRadius, min: 0, required: false },
]);

// Placeholder and provider images follow the link; anything else was chosen by the user.
const AUTO_THUMBNAIL = /^https:\/\/(placehold\.co|img\.youtube\.com|i\.ytimg\.com|vumbnail\.com|i\.vimeocdn\.com)\//;

function updateVideoHref(value: string) {
  const current = videoBlock.value;
  if (!current) return;
  const { id, thumbnailSrc } = current;
  const patch: Record<string, unknown> = { href: value };
  const fallback = current.provider === 'custom' ? '' : resolveVideoThumbnailForHref(value);
  const replace = !!fallback && (!thumbnailSrc.trim() || AUTO_THUMBNAIL.test(thumbnailSrc));
  if (replace) patch.thumbnailSrc = fallback;
  writer.updateBlock(id, patch, { coalesceKey: `${id}:href` });
  if (!replace) return;
  void props.editor.resolveVideoThumbnail(value).then((url) => {
    const latest = findBlock(props.editor.getState().design, id)?.block;
    if (latest?.type !== 'video' || latest.href !== value || latest.thumbnailSrc !== fallback) return;
    if (url !== fallback) {
      writer.updateBlock(id, { thumbnailSrc: url }, { coalesceKey: `${id}:href` });
    }
  });
}

function updateCountdownTarget(change: { value: string; timeZone: string }) {
  if (!countdownBlock.value) return;
  writer.updateBlock(countdownBlock.value.id, {
    targetDate: change.value,
    timeZone: change.timeZone,
  });
}

const staticCountdown = computed(
  () => countdownBlock.value?.emailDisplay === 'timer' && !props.editor.getConfig().countdownImageUrl,
);
const cropSaving = ref(false);
const cropError = ref('');
const savedCrop = computed(() => {
  const block = imageBlock.value;
  if (!block?.croppedImage) return null;
  const key = imageCropKey(props.state.design, block);
  return block.croppedImage.key === key ? block.croppedImage : null;
});
const savedCropIsDataUrl = computed(() => savedCrop.value?.src.startsWith('data:') ?? false);
const isGif = computed(() => /^data:image\/gif|\.gif($|[?#])/i.test(imageBlock.value?.src ?? ''));
const cropStatus = computed(() => {
  if (cropSaving.value) return messages.value.croppedImageSaving;
  if (cropError.value) return `${messages.value.croppedImageFailed} ${cropError.value}`;
  return savedCrop.value ? messages.value.croppedImageSaved : messages.value.croppedImageOutdated;
});
// An error belongs to the block and settings it happened with.
watch(
  () => [imageBlock.value?.id, imageBlock.value?.src, JSON.stringify(imageBlock.value?.crop)].join(),
  () => (cropError.value = ''),
);

async function saveCrop() {
  const block = imageBlock.value;
  if (!block) return;
  cropSaving.value = true;
  cropError.value = '';
  try {
    await props.editor.bakeImageCrop(block.id);
  } catch (error) {
    if (imageBlock.value?.id === block.id) {
      cropError.value = error instanceof Error ? error.message : String(error);
    }
  } finally {
    cropSaving.value = false;
  }
}

// The selection can change, or the block be deleted, while an upload runs.
function setUploadedUrl(blockId: string, field: 'src' | 'thumbnailSrc', url: string) {
  if (!findBlock(props.editor.getState().design, blockId)) return;
  writer.updateBlock(blockId, { [field]: url }, { coalesceKey: `${blockId}:${field}` });
}

async function onVideoThumbnailFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const blockId = videoBlock.value?.id;
  if (!file || !blockId) return;
  uploadError.value = '';
  try {
    const uploaded = await props.editor.uploadImage(file);
    setUploadedUrl(blockId, 'thumbnailSrc', uploaded.url);
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : messages.value.uploadFailed;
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
  writer.updateBlock(current.id, { content: `${current.content}${snippet}` });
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
  writer.updateBlock(
    current.id,
    { content: next },
    { coalesceKey: `${current.id}:content` },
  );
}

function openMediaDialog(context: 'image' | 'video') {
  if (context === 'image') {
    const current = imageBlock.value;
    if (!current) return;
    mediaDialog.value = { context, title: messages.value.chooseImage, alt: current.alt };
    return;
  }
  const current = videoBlock.value;
  if (!current) return;
  mediaDialog.value = { context, title: messages.value.chooseVideoThumbnail, alt: current.thumbnailAlt };
}

function onMediaSelect(payload: { asset: MediaAsset; alt: string }) {
  const dialog = mediaDialog.value;
  if (!dialog) return;
  if (dialog.context === 'card-image') {
    patchCard(dialog.blockId!, dialog.cardIndex!, {
      imageSrc: payload.asset.url,
      imageAlt: payload.alt,
    });
  } else if (dialog.context === 'background-image') {
    const existing = activeBackgroundImage();
    setActiveBackgroundImage({ ...(existing ?? {}), url: payload.asset.url });
  } else if (dialog.context === 'image') {
    const current = imageBlock.value;
    if (current) {
      writer.updateBlock(current.id, { src: payload.asset.url, alt: payload.alt });
    }
  } else {
    const current = videoBlock.value;
    if (current) {
      writer.updateBlock(current.id, {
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
  const blockId = imageBlock.value?.id;
  if (!file || !blockId) return;
  uploadError.value = '';
  try {
    const uploaded = await props.editor.uploadImage(file);
    setUploadedUrl(blockId, 'src', uploaded.url);
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : messages.value.uploadFailed;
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
      {{ messages.row }}
    </button>
    <button
      v-if="row || block || selectedColumn"
      type="button"
      class="omb-link-btn"
      data-testid="props-back-to-design"
      @click="editor.select({ kind: 'design' })"
    >
      {{ messages.email }}
    </button>
  </div>

  <!-- Row settings -->
  <template v-if="row">
    <InspectorSection :title="messages.appearance" section-id="appearance">
      <label class="omb-field">
        <span>{{ messages.background }}</span>
        <ColorField
          :model-value="row.backgroundColor"
          :label="messages.rowBackground"
          test-id="row-bg"
          @update:model-value="updateRowField('backgroundColor', $event)"
        />
      </label>
      <BackgroundEditor
        :background-image="row.backgroundImage"
        :background-gradient="row.backgroundGradient"
        :color="row.backgroundColor"
        test-id-prefix="row"
        :can-choose-image="hasMediaLibrary"
        @update:background-image="updateRowField('backgroundImage', $event)"
        @update:background-gradient="updateRowField('backgroundGradient', $event)"
        @choose-image="chooseBackgroundImage"
      />

      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.padding }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: rowPaddingOverridden() }"
            data-testid="brand-state-row-padding"
          >
            {{ rowPaddingOverridden() ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="rowPaddingOverridden()"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-row-padding"
            @click="resetRowPadding"
          >
            {{ messages.reset }}
          </button>
        </div>
        <div class="omb-padding-grid">
          <label v-for="side in paddingSides" :key="side">
            <span>{{ paddingSideLabel(side) }}</span>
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
          <span>{{ messages.verticalAlign }}</span>
          <select
            :value="row.verticalAlign ?? 'top'"
            data-testid="row-valign"
            @change="updateRowField('verticalAlign', inputValue($event))"
          >
            <option value="top">{{ messages.top }}</option>
            <option value="middle">{{ messages.middle }}</option>
            <option value="bottom">{{ messages.bottom }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.borderWidth }}</span>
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
          <span>{{ messages.borderStyle }}</span>
          <select
            :value="row.borderStyle ?? 'solid'"
            data-testid="row-border-style"
            @change="updateRowField('borderStyle', inputValue($event))"
          >
            <option value="solid">{{ messages.solid }}</option>
            <option value="dashed">{{ messages.dashed }}</option>
            <option value="dotted">{{ messages.dotted }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.cornerRadius }}</span>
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
        <span>{{ messages.borderColor }}</span>
        <ColorField
          :model-value="row.borderColor ?? ''"
          :label="messages.rowBorderColor"
          :placeholder="messages.none"
          test-id="row-border-color"
          @update:model-value="updateRowField('borderColor', $event || undefined)"
        />
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.visibility" section-id="visibility">
      <div class="omb-field-grid">
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="row.hideOnDesktop ?? false"
            data-testid="row-hide-desktop"
            @change="updateRowField('hideOnDesktop', inputChecked($event))"
          />
          <span>{{ messages.hideOnDesktop }}</span>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="row.hideOnMobile ?? false"
            data-testid="row-hide-mobile"
            @change="updateRowField('hideOnMobile', inputChecked($event))"
          />
          <span>{{ messages.hideOnMobile }}</span>
        </label>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.layout" section-id="row-layout" :hint="formatMessage(messages.columnsCount, { count: row.columns.length })">
      <div class="omb-field" data-testid="row-columns-editor">
        <span>{{ messages.columns }}</span>
        <div class="omb-column-count" role="group" :aria-label="messages.columnCount">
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
        <span>{{ messages.presetWidths }}</span>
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
            <span>{{ presetLabel(preset) }}</span>
          </button>
        </div>
      </div>

      <div class="omb-field">
        <span>{{ messages.editColumns }}</span>
        <div class="omb-column-list">
          <button
            v-for="(column, index) in row.columns"
            :key="column.id"
            type="button"
            class="omb-column-item"
            :data-testid="`row-column-${index}`"
            @click="editor.select({ kind: 'column', id: column.id })"
          >
            <span>{{ formatMessage(messages.columnLabel, { index: index + 1 }) }}</span>
            <span class="omb-column-meta">
              {{ column.width }}%
              <template v-if="column.hideOnDesktop"> · {{ messages.desktopHidden }}</template>
              <template v-if="column.hideOnMobile"> · {{ messages.mobileHidden }}</template>
            </span>
          </button>
        </div>
      </div>

      <div v-if="row.columns.length > 1" class="omb-field">
        <span>{{ messages.customWidths }}</span>
        <div v-for="(column, index) in row.columns" :key="column.id" class="omb-column-width">
          <div class="omb-column-width-head">
            <span>{{ formatMessage(messages.columnLabel, { index: index + 1 }) }}</span>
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

      <div v-if="row.columns.length > 1" class="omb-field" data-testid="row-mobile-layout">
        <span>{{ messages.mobileLayout }}</span>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="row.mobileStack !== false"
            data-testid="row-mobile-stack"
            @change="setRowMobileStack(inputChecked($event))"
          />
          <span>{{ messages.stackColumnsOnMobile }}</span>
        </label>
        <template v-if="row.mobileStack !== false">
          <p class="omb-field-hint">{{ messages.mobileColumnOrderHint }}</p>
          <div
            class="omb-mobile-order"
            role="list"
            :aria-label="messages.mobileColumnOrder"
            data-testid="row-mobile-order"
          >
            <div
              v-for="(column, position) in mobileOrderedRowColumns"
              :key="column.id"
              class="omb-mobile-order-item"
              role="listitem"
              :data-testid="`mobile-order-item-${position}`"
              :data-column-id="column.id"
            >
              <span class="omb-mobile-order-position" aria-hidden="true">{{ position + 1 }}</span>
              <span class="omb-mobile-order-label">{{ mobileColumnLabel(column.id) }}</span>
              <div class="omb-mobile-order-actions">
                <button
                  type="button"
                  class="omb-icon-btn"
                  :disabled="position === 0"
                  :title="
                    formatMessage(messages.moveMobileColumnUp, {
                      column: mobileColumnLabel(column.id),
                    })
                  "
                  :aria-label="
                    formatMessage(messages.moveMobileColumnUp, {
                      column: mobileColumnLabel(column.id),
                    })
                  "
                  :data-testid="`mobile-order-up-${position}`"
                  @click="moveMobileColumn(column.id, -1)"
                >
                  <AppIcon name="chevronUp" :size="14" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn"
                  :disabled="position === mobileOrderedRowColumns.length - 1"
                  :title="
                    formatMessage(messages.moveMobileColumnDown, {
                      column: mobileColumnLabel(column.id),
                    })
                  "
                  :aria-label="
                    formatMessage(messages.moveMobileColumnDown, {
                      column: mobileColumnLabel(column.id),
                    })
                  "
                  :data-testid="`mobile-order-down-${position}`"
                  @click="moveMobileColumn(column.id, 1)"
                >
                  <AppIcon name="chevronDown" :size="14" />
                </button>
              </div>
            </div>
          </div>
          <button
            v-if="rowMobileOrderCustom"
            type="button"
            class="omb-link-btn"
            data-testid="mobile-order-reset"
            @click="resetMobileColumnOrder"
          >
            {{ messages.resetMobileColumnOrder }}
          </button>
        </template>
        <p v-else class="omb-field-hint" data-testid="row-mobile-no-stack-hint">
          {{ messages.mobileColumnsNoStackHint }}
        </p>
      </div>
    </InspectorSection>
  </template>

  <!-- Column settings -->
  <template v-else-if="selectedColumn">
    <InspectorSection :title="messages.appearance" section-id="appearance">
      <label class="omb-field">
        <span>{{ messages.background }}</span>
        <ColorField
          :model-value="selectedColumn.column.backgroundColor"
          :label="messages.columnBackground"
          test-id="column-bg"
          @update:model-value="updateColumnField('backgroundColor', $event)"
        />
      </label>
      <BackgroundEditor
        :background-image="selectedColumn.column.backgroundImage"
        :background-gradient="selectedColumn.column.backgroundGradient"
        :color="selectedColumn.column.backgroundColor"
        test-id-prefix="column"
        :can-choose-image="hasMediaLibrary"
        @update:background-image="updateColumnField('backgroundImage', $event)"
        @update:background-gradient="updateColumnField('backgroundGradient', $event)"
        @choose-image="chooseBackgroundImage"
      />

      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.padding }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: columnPaddingOverridden() }"
            data-testid="brand-state-column-padding"
          >
            {{ columnPaddingOverridden() ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="columnPaddingOverridden()"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-column-padding"
            @click="resetColumnPadding"
          >
            {{ messages.reset }}
          </button>
        </div>
        <div class="omb-padding-grid">
          <label v-for="side in paddingSides" :key="side">
            <span>{{ paddingSideLabel(side) }}</span>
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
          <span>{{ messages.borderWidth }}</span>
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
          <span>{{ messages.borderStyle }}</span>
          <select
            :value="selectedColumn.column.borderStyle ?? 'solid'"
            data-testid="column-border-style"
            @change="updateColumnField('borderStyle', inputValue($event))"
          >
            <option value="solid">{{ messages.solid }}</option>
            <option value="dashed">{{ messages.dashed }}</option>
            <option value="dotted">{{ messages.dotted }}</option>
          </select>
        </label>
      </div>

      <label class="omb-field">
        <span>{{ messages.borderColor }}</span>
        <ColorField
          :model-value="selectedColumn.column.borderColor ?? ''"
          :label="messages.columnBorderColor"
          :placeholder="messages.none"
          test-id="column-border-color"
          @update:model-value="updateColumnField('borderColor', $event || undefined)"
        />
      </label>

      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cornerRadius }}</span>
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
          <span>{{ formatMessage(messages.widthValue, { value: selectedColumn.column.width }) }}</span>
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
        <span>{{ messages.verticalAlign }}</span>
        <select
          :value="selectedColumn.column.verticalAlign ?? 'top'"
          data-testid="column-valign"
          @change="updateColumnField('verticalAlign', inputValue($event))"
        >
          <option value="top">{{ messages.top }}</option>
          <option value="middle">{{ messages.middle }}</option>
          <option value="bottom">{{ messages.bottom }}</option>
        </select>
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.visibility" section-id="visibility">
      <div class="omb-field">
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="selectedColumn.column.hideOnDesktop ?? false"
            data-testid="column-hide-desktop"
            @change="updateColumnField('hideOnDesktop', inputChecked($event))"
          />
          <span>{{ messages.hideOnDesktop }}</span>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="selectedColumn.column.hideOnMobile ?? false"
            data-testid="column-hide-mobile"
            @change="updateColumnField('hideOnMobile', inputChecked($event))"
          />
          <span>{{ messages.hideOnMobile }}</span>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Text block -->
  <template v-else-if="textBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <label class="omb-field">
        <span>{{ messages.contentHtmlSupported }}</span>
        <textarea
          rows="5"
          data-testid="prop-content"
          :value="textBlock.content"
          @input="onTextContentInput"
        />
      </label>
      <div v-if="design.mergeTags.length" class="omb-field">
        <span>{{ messages.insertMergeTag }}</span>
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
    <InspectorSection :title="messages.linkTracking" section-id="link">
      <div class="omb-field">
        <span>{{ messages.link }}</span>
        <LinkEditor
          test-id-prefix="prop-link"
          url-test-id="format-link-input"
          button-test-id="format-link-btn"
          show-action
          :action-label="messages.link"
          @submit="applyTextLink"
        />
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.typography" section-id="typography">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="textBlock.lineHeight"
            @input="updateBlockField('lineHeight', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.letterSpacing }}</span>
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
          <span>{{ messages.textColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: textColorOverridden }"
            data-testid="brand-state-text-color"
          >
            {{ textColorOverridden ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="textColorOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-text-color"
            @click="resetTextColor"
          >
            {{ messages.reset }}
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
        <span v-else class="omb-panel-hint">{{ messages.overrideHint }}</span>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.fontFamily }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: textFontOverridden }"
            data-testid="brand-state-text-font"
          >
            {{ textFontOverridden ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="textFontOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-text-font"
            @click="resetTextFont"
          >
            {{ messages.reset }}
          </button>
        </div>
        <select
          :value="textBlock.fontFamily ?? ''"
          data-testid="prop-text-font"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="textBlock.fontWeight ?? ''"
            placeholder="400"
            data-testid="prop-text-font-weight"
            @input="updateBlockField('fontWeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.fontStyle }}</span>
          <select
            :value="textBlock.fontStyle ?? 'normal'"
            data-testid="prop-text-font-style"
            @change="updateBlockField('fontStyle', inputValue($event))"
          >
            <option v-for="option in fontStyleOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.textTransform }}</span>
          <select
            :value="textBlock.textTransform ?? 'none'"
            data-testid="prop-text-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option v-for="option in textTransformOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.direction }}</span>
          <select
            :value="textBlock.direction ?? ''"
            data-testid="prop-text-direction"
            @change="updateBlockField('direction', inputValue($event) || undefined)"
          >
            <option value="">{{ messages.default }}</option>
            <option v-for="option in directionOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Image block -->
  <template v-else-if="imageBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <label class="omb-field">
        <span>{{ messages.imageUrl }}</span>
        <input
          type="text"
          :value="imageBlock.src"
          data-testid="prop-image-src"
          @input="updateBlockField('src', inputValue($event))"
        />
      </label>
      <label v-if="allowImageUpload" class="omb-field">
        <span>{{ messages.uploadImage }}</span>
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
          {{ messages.replaceImage }}
        </button>
      </div>
      <label class="omb-field">
        <span>{{ messages.altText }}</span>
        <input
          type="text"
          :value="imageBlock.alt"
          data-testid="prop-image-alt"
          @input="updateBlockField('alt', inputValue($event))"
        />
      </label>
      <label class="omb-field">
        <span>{{ messages.caption }}</span>
        <input
          type="text"
          :value="imageBlock.caption ?? ''"
          :placeholder="messages.optionalCaption"
          data-testid="prop-image-caption"
          @input="updateBlockField('caption', inputValue($event) || undefined)"
        />
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.linkTracking" section-id="link">
      <div class="omb-field">
        <span>{{ messages.link }}</span>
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
    <InspectorSection :title="messages.cropAndFocalPoint" section-id="image-crop">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cropFit }}</span>
          <select
            :value="imageBlock.crop?.fit ?? 'cover'"
            data-testid="prop-image-crop-fit"
            @change="updateImageCropField('fit', inputValue($event) || undefined)"
          >
            <option value="cover">{{ messages.cropFitCover }}</option>
            <option value="contain">{{ messages.cropFitContain }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.cropAspectRatio }}</span>
          <select
            :value="imageCropRatioValue"
            data-testid="prop-image-crop-ratio"
            @change="setImageCropRatio(inputValue($event))"
          >
            <option value="">{{ messages.cropRatioOriginal }}</option>
            <option
              v-for="preset in imageCropRatioPresets"
              :key="preset.label"
              :value="String(preset.value)"
            >
              {{ preset.label }}
            </option>
            <option value="custom">{{ messages.cropRatioCustom }}</option>
          </select>
        </label>
      </div>
      <label v-if="imageCropRatioValue === 'custom'" class="omb-field">
        <span>{{ messages.cropAspectRatio }} ({{ imageCustomAspectRatio || '1' }})</span>
        <input
          type="number"
          min="0.1"
          max="10"
          step="0.01"
          :value="imageCustomAspectRatio || '1'"
          data-testid="prop-image-crop-ratio-custom"
          @input="setImageCustomAspectRatio($event)"
        />
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cropZoom }} ({{ imageBlock.crop?.zoom ?? 1 }}×)</span>
          <input
            type="range"
            min="1"
            max="4"
            step="0.05"
            :value="imageBlock.crop?.zoom ?? 1"
            data-testid="prop-image-crop-zoom"
            @input="updateImageCropField('zoom', inputNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cropFocalX }} ({{ imageBlock.crop?.focalX ?? 50 }}%)</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            :value="imageBlock.crop?.focalX ?? 50"
            data-testid="prop-image-crop-focal-x"
            @input="updateImageCropField('focalX', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.cropFocalY }} ({{ imageBlock.crop?.focalY ?? 50 }}%)</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            :value="imageBlock.crop?.focalY ?? 50"
            data-testid="prop-image-crop-focal-y"
            @input="updateImageCropField('focalY', inputNumber($event))"
          />
        </label>
      </div>
      <div class="omb-media-picker-actions">
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="prop-image-crop-reset"
          :disabled="!imageBlock.crop"
          @click="updateBlockField('crop', undefined)"
        >
          {{ messages.cropReset }}
        </button>
        <template v-if="imageBlock.crop && editor.hasImageCropper()">
          <button
            type="button"
            class="omb-btn omb-btn-small"
            data-testid="prop-image-crop-save"
            :disabled="cropSaving"
            @click="saveCrop"
          >
            {{ messages.saveCroppedImage }}
          </button>
          <p class="omb-panel-hint" role="status" data-testid="crop-status">{{ cropStatus }}</p>
          <p v-if="savedCropIsDataUrl" class="omb-panel-hint" data-testid="crop-data-url">
            {{ messages.croppedImageDataUrl }}
          </p>
          <p v-if="isGif" class="omb-panel-hint">{{ messages.croppedImageGif }}</p>
        </template>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.sizeAlignment" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ formatMessage(messages.widthValue, { value: imageBlock.width }) }}</span>
          <input
            type="range"
            min="10"
            max="100"
            :value="imageBlock.width"
            @input="updateBlockField('width', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.heightPx }}</span>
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
          <span>{{ messages.cornerRadius }}</span>
          <input
            type="number"
            min="0"
            :value="imageBlock.borderRadius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.alignment }}</span>
          <select :value="imageBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Button block -->
  <template v-else-if="buttonBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <label class="omb-field">
        <span>{{ messages.label }}</span>
        <input
          type="text"
          :value="buttonBlock.text"
          data-testid="prop-button-text"
          @input="updateBlockField('text', inputValue($event))"
        />
      </label>
      <label class="omb-field">
        <span>{{ messages.buttonIcon }}</span>
        <select
          :value="buttonIconMode"
          data-testid="prop-button-icon"
          @change="setButtonIconMode(inputValue($event))"
        >
          <option value="none">{{ messages.buttonIconNone }}</option>
          <option v-for="name in BUTTON_ICON_NAMES" :key="name" :value="name">
            {{ localizedButtonIconLabel(messages, name) }}
          </option>
          <option value="custom">{{ messages.buttonIconCustom }}</option>
        </select>
      </label>
      <template v-if="buttonBlock.icon">
        <label v-if="buttonIconMode === 'custom'" class="omb-field">
          <span>{{ messages.buttonIconUrl }}</span>
          <input
            type="text"
            :value="buttonBlock.icon.src ?? ''"
            placeholder="https://example.com/icon.png"
            data-testid="prop-button-icon-src"
            @input="updateButtonIconField('src', inputValue($event))"
          />
        </label>
        <div class="omb-field-grid">
          <label class="omb-field">
            <span>{{ messages.buttonIconPosition }}</span>
            <select
              :value="buttonBlock.icon.position ?? 'left'"
              data-testid="prop-button-icon-position"
              @change="updateButtonIconField('position', inputValue($event))"
            >
              <option value="left">{{ messages.buttonIconBefore }}</option>
              <option value="right">{{ messages.buttonIconAfter }}</option>
            </select>
          </label>
          <label class="omb-field">
            <span>{{ messages.buttonIconSize }}</span>
            <input
              type="number"
              min="8"
              max="64"
              :value="buttonBlock.icon.size ?? 16"
              data-testid="prop-button-icon-size"
              @input="updateButtonIconField('size', inputNumber($event))"
            />
          </label>
        </div>
        <div class="omb-field-grid">
          <label class="omb-field">
            <span>{{ messages.buttonIconGap }}</span>
            <input
              type="number"
              min="0"
              max="32"
              :value="buttonBlock.icon.gap ?? 8"
              data-testid="prop-button-icon-gap"
              @input="updateButtonIconField('gap', inputNumber($event))"
            />
          </label>
          <div class="omb-field">
            <span>{{ messages.buttonIconColor }}</span>
            <ColorField
              :model-value="buttonBlock.icon.color ?? ''"
              :label="messages.buttonIconColor"
              :placeholder="messages.buttonTextColor"
              test-id="prop-button-icon-color"
              @update:model-value="updateButtonIconField('color', $event || undefined)"
            />
          </div>
        </div>
      </template>
    </InspectorSection>
    <InspectorSection :title="messages.linkTracking" section-id="link">
      <div class="omb-field">
        <span>{{ messages.link }}</span>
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
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.backgroundColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: buttonBrandOverrides.background }"
            data-testid="brand-state-button-bg"
          >
            {{ buttonBrandOverrides.background ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="buttonBrandOverrides.background"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-button-bg"
            @click="resetButtonBrand('backgroundColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="buttonBlock.backgroundColor"
          :label="messages.buttonBackgroundColor"
          test-id="prop-button-bg"
          @update:model-value="updateBlockField('backgroundColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.textColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: buttonBrandOverrides.color }"
            data-testid="brand-state-button-color"
          >
            {{ buttonBrandOverrides.color ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="buttonBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-button-color"
            @click="resetButtonBrand('color')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="buttonBlock.color"
          :label="messages.buttonTextColor"
          test-id="prop-button-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.fontSize }}</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.fontSize }"
              data-testid="brand-state-button-size"
            >
              {{ buttonBrandOverrides.fontSize ? messages.overridden : messages.inherited }}
            </span>
            <button
              v-if="buttonBrandOverrides.fontSize"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-size"
              @click="resetButtonBrand('fontSize')"
            >
              {{ messages.reset }}
            </button>
          </div>
          <input
            type="number"
            min="8"
            :value="buttonBlock.fontSize"
            :aria-label="messages.buttonFontSize"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.cornerRadius }}</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.radius }"
              data-testid="brand-state-button-radius"
            >
              {{ buttonBrandOverrides.radius ? messages.overridden : messages.inherited }}
            </span>
            <button
              v-if="buttonBrandOverrides.radius"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-radius"
              @click="resetButtonBrand('borderRadius')"
            >
              {{ messages.reset }}
            </button>
          </div>
          <input
            type="number"
            min="0"
            :value="buttonBlock.borderRadius"
            :aria-label="messages.buttonCornerRadius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.heightPx }}</span>
          <input
            type="number"
            min="0"
            :value="buttonBlock.height ?? 0"
            data-testid="prop-button-height"
            @input="updateBlockField('height', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.letterSpacing }}</span>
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
          <span>{{ messages.textTransform }}</span>
          <select
            :value="buttonBlock.textTransform ?? 'none'"
            data-testid="prop-button-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option value="none">{{ messages.none }}</option>
            <option value="uppercase">{{ messages.uppercase }}</option>
            <option value="lowercase">{{ messages.lowercase }}</option>
            <option value="capitalize">{{ messages.capitalize }}</option>
          </select>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="buttonBlock.fullWidth ?? false"
            data-testid="prop-button-full-width"
            @change="updateBlockField('fullWidth', inputChecked($event))"
          />
          <span>{{ messages.fullWidth }}</span>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.borderWidth }}</span>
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
            <span>{{ messages.fontWeight }}</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: buttonBrandOverrides.fontWeight }"
              data-testid="brand-state-button-weight"
            >
              {{ buttonBrandOverrides.fontWeight ? messages.overridden : messages.inherited }}
            </span>
            <button
              v-if="buttonBrandOverrides.fontWeight"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-button-weight"
              @click="resetButtonBrand('fontWeight')"
            >
              {{ messages.reset }}
            </button>
          </div>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="buttonBlock.fontWeight ?? 700"
            data-testid="prop-button-font-weight"
            :aria-label="messages.buttonFontWeight"
            @input="updateBlockField('fontWeight', inputNumber($event))"
          />
        </div>
      </div>
      <label class="omb-field">
        <span>{{ messages.fontFamily }}</span>
        <select
          :value="buttonBlock.fontFamily ?? ''"
          data-testid="prop-button-font-family"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="buttonBlock.lineHeight ?? ''"
            placeholder="1"
            data-testid="prop-button-line-height"
            @input="updateBlockField('lineHeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.fontStyle }}</span>
          <select
            :value="buttonBlock.fontStyle ?? 'normal'"
            data-testid="prop-button-font-style"
            @change="updateBlockField('fontStyle', inputValue($event))"
          >
            <option v-for="option in fontStyleOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.direction }}</span>
        <select
          :value="buttonBlock.direction ?? ''"
          data-testid="prop-button-direction"
          @change="updateBlockField('direction', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.default }}</option>
          <option v-for="option in directionOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
      <label class="omb-field">
        <span>{{ messages.borderStyle }}</span>
        <select
          :value="buttonBlock.borderStyle ?? 'solid'"
          data-testid="prop-button-border-style"
          @change="updateBlockField('borderStyle', inputValue($event))"
        >
          <option value="solid">{{ messages.solid }}</option>
          <option value="dashed">{{ messages.dashed }}</option>
          <option value="dotted">{{ messages.dotted }}</option>
        </select>
      </label>
      <label class="omb-field">
        <span>{{ messages.borderColor }}</span>
        <ColorField
          :model-value="buttonBlock.borderColor ?? ''"
          :label="messages.buttonBorderColor"
          :placeholder="messages.none"
          test-id="prop-button-border-color"
          @update:model-value="updateBlockField('borderColor', $event || undefined)"
        />
      </label>
      <label class="omb-field">
        <span>{{ messages.alignment }}</span>
        <select :value="buttonBlock.align" @change="updateBlockField('align', inputValue($event))">
          <option value="left">{{ messages.left }}</option>
          <option value="center">{{ messages.center }}</option>
          <option value="right">{{ messages.right }}</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Divider block -->
  <template v-else-if="dividerBlock">
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.color }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: dividerColorOverridden }"
            data-testid="brand-state-divider-color"
          >
            {{ dividerColorOverridden ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="dividerColorOverridden"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-divider-color"
            @click="resetDividerColor"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="dividerBlock.color"
          :label="messages.dividerColor"
          test-id="prop-divider-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.thickness }}</span>
          <input
            type="number"
            min="1"
            max="20"
            :value="dividerBlock.thickness"
            @input="updateBlockField('thickness', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ formatMessage(messages.widthValue, { value: dividerBlock.width }) }}</span>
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
        <span>{{ messages.alignment }}</span>
        <select
          :value="dividerBlock.align ?? 'center'"
          data-testid="prop-divider-align"
          @change="updateBlockField('align', inputValue($event))"
        >
          <option value="left">{{ messages.left }}</option>
          <option value="center">{{ messages.center }}</option>
          <option value="right">{{ messages.right }}</option>
        </select>
      </label>
      <label class="omb-field">
        <span>{{ messages.lineStyle }}</span>
        <select
          :value="dividerBlock.lineStyle ?? 'solid'"
          data-testid="prop-divider-linestyle"
          @change="updateBlockField('lineStyle', inputValue($event))"
        >
          <option value="solid">{{ messages.solid }}</option>
          <option value="dashed">{{ messages.dashed }}</option>
          <option value="dotted">{{ messages.dotted }}</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Menu block -->
  <template v-else-if="menuBlock">
    <InspectorSection :title="messages.items" section-id="menu-items">
      <div class="omb-field">
        <span>{{ messages.menuItems }}</span>
        <div v-for="(item, index) in menuBlock.items" :key="`${index}-${item.label}`" class="omb-menu-item-row">
          <input
            type="text"
            :value="item.label"
            :aria-label="messages.menuItemDefault"
            :data-testid="`prop-menu-label-${index}`"
            @input="updateMenuItem(index, { label: inputValue($event) })"
          />
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            :title="messages.removeItem"
            :aria-label="messages.removeItem"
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
          <AppIcon name="plus" :size="14" /> {{ messages.addItem }}
        </button>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.typographyStyle" section-id="typography">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontSize }}</span>
          <input
            type="number"
            min="8"
            max="36"
            :value="menuBlock.fontSize"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.fontWeight }}</span>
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
          <span>{{ messages.letterSpacing }}</span>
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
          <span>{{ messages.itemSpacing }}</span>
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
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="menuBlock.lineHeight ?? ''"
            placeholder="1.4"
            data-testid="prop-menu-line-height"
            @input="updateBlockField('lineHeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.textTransform }}</span>
          <select
            :value="menuBlock.textTransform ?? 'none'"
            data-testid="prop-menu-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option v-for="option in textTransformOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontStyle }}</span>
          <select
            :value="menuBlock.fontStyle ?? 'normal'"
            data-testid="prop-menu-font-style"
            @change="updateBlockField('fontStyle', inputValue($event))"
          >
            <option v-for="option in fontStyleOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.direction }}</span>
          <select
            :value="menuBlock.direction ?? ''"
            data-testid="prop-menu-direction"
            @change="updateBlockField('direction', inputValue($event) || undefined)"
          >
            <option value="">{{ messages.default }}</option>
            <option v-for="option in directionOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.fontFamily }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: menuBrandOverrides.fontFamily }"
            data-testid="brand-state-menu-font"
          >
            {{ menuBrandOverrides.fontFamily ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="menuBrandOverrides.fontFamily"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-menu-font"
            @click="resetMenuBrand('fontFamily')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <select
          :value="menuBlock.fontFamily ?? ''"
          data-testid="prop-menu-font"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in brandFontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.linkColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: menuBrandOverrides.color }"
            data-testid="brand-state-menu-color"
          >
            {{ menuBrandOverrides.color ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="menuBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-menu-color"
            @click="resetMenuBrand('color')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="menuBlock.color"
          :label="messages.menuLinkColor"
          test-id="prop-menu-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <label class="omb-field">
        <span>{{ messages.alignment }}</span>
        <select :value="menuBlock.align" @change="updateBlockField('align', inputValue($event))">
          <option value="left">{{ messages.left }}</option>
          <option value="center">{{ messages.center }}</option>
          <option value="right">{{ messages.right }}</option>
        </select>
      </label>
    </InspectorSection>
  </template>

  <!-- Table block -->
  <template v-else-if="tableBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <div class="omb-field">
        <span>{{ messages.headers }}</span>
        <div class="omb-table-header-grid">
          <div
            v-for="(header, index) in tableBlock.headers"
            :key="`header-${index}`"
            class="omb-table-editor-col"
          >
            <input
              type="text"
              :value="header"
              :aria-label="formatMessage(messages.tableHeaderLabel, { index: index + 1 })"
              :data-testid="`prop-table-header-${index}`"
              @input="updateTableHeader(index, inputValue($event))"
            />
            <button
              v-if="tableBlock.headers.length > 1"
              type="button"
              class="omb-icon-btn omb-danger"
              :title="messages.removeColumn"
              :aria-label="messages.removeColumn"
              :data-testid="`table-remove-column-${index}`"
              @click="removeTableColumn(index)"
            >
              <AppIcon name="close" :size="12" />
            </button>
          </div>
        </div>
      </div>
      <div class="omb-field">
        <span>{{ messages.rows }}</span>
        <div v-for="(tableRow, rowIndex) in tableBlock.rows" :key="`row-${rowIndex}`" class="omb-table-editor-row">
          <div class="omb-table-editor-cells">
            <input
              v-for="(cell, colIndex) in tableRow"
              :key="`cell-${rowIndex}-${colIndex}`"
              type="text"
              :value="cell"
              :aria-label="formatMessage(messages.tableCellLabel, { row: rowIndex + 1, column: colIndex + 1 })"
              :data-testid="`prop-table-cell-${rowIndex}-${colIndex}`"
              @input="updateTableCell(rowIndex, colIndex, inputValue($event))"
            />
          </div>
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            :title="messages.removeRow"
            :aria-label="messages.removeRow"
            :data-testid="`table-remove-row-${rowIndex}`"
            @click="removeTableRow(rowIndex)"
          >
            <AppIcon name="trash" :size="13" />
          </button>
        </div>
        <div class="omb-inline-form">
          <button type="button" class="omb-btn omb-btn-small" data-testid="table-add-row" @click="addTableRow">
            <AppIcon name="plus" :size="14" /> {{ messages.row }}
          </button>
          <button type="button" class="omb-btn omb-btn-small" data-testid="table-add-column" @click="addTableColumn">
            <AppIcon name="plus" :size="14" /> {{ messages.column }}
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
        <span>{{ messages.showHeaderRow }}</span>
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cellPadding }}</span>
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
          <span>{{ messages.cellAlign }}</span>
          <select
            :value="tableBlock.cellAlign ?? 'left'"
            data-testid="prop-table-cell-align"
            @change="updateBlockField('cellAlign', inputValue($event))"
          >
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.borderWidth }}</span>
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
          <span>{{ messages.borderStyle }}</span>
          <select
            :value="tableBlock.borderStyle ?? 'solid'"
            data-testid="prop-table-border-style"
            @change="updateBlockField('borderStyle', inputValue($event))"
          >
            <option value="solid">{{ messages.solid }}</option>
            <option value="dashed">{{ messages.dashed }}</option>
            <option value="dotted">{{ messages.dotted }}</option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.cornerRadius }}</span>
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
          <span>{{ messages.headerBackground }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.headerBackground }"
            data-testid="brand-state-table-header-bg"
          >
            {{ tableBrandOverrides.headerBackground ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="tableBrandOverrides.headerBackground"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-header-bg"
            @click="resetTableBrand('headerBackgroundColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.headerBackgroundColor"
          :label="messages.tableHeaderBackground"
          test-id="prop-table-header-bg"
          @update:model-value="updateBlockField('headerBackgroundColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.headerText }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.headerColor }"
            data-testid="brand-state-table-header-color"
          >
            {{ tableBrandOverrides.headerColor ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="tableBrandOverrides.headerColor"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-header-color"
            @click="resetTableBrand('headerColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.headerColor"
          :label="messages.tableHeaderText"
          test-id="prop-table-header-color"
          @update:model-value="updateBlockField('headerColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.borderColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.border }"
            data-testid="brand-state-table-border-color"
          >
            {{ tableBrandOverrides.border ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="tableBrandOverrides.border"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-border-color"
            @click="resetTableBrand('borderColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.borderColor"
          :label="messages.tableBorderColor"
          test-id="prop-table-border-color"
          @update:model-value="updateBlockField('borderColor', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.cellText }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: tableBrandOverrides.cell }"
            data-testid="brand-state-table-cell-color"
          >
            {{ tableBrandOverrides.cell ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="tableBrandOverrides.cell"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-table-cell-color"
            @click="resetTableBrand('cellColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="tableBlock.cellColor"
          :label="messages.tableCellText"
          test-id="prop-table-cell-color"
          @update:model-value="updateBlockField('cellColor', $event)"
        />
      </div>
      <label class="omb-field">
        <span>{{ messages.fontSize }}</span>
        <input
          type="number"
          min="8"
          max="36"
          :value="tableBlock.fontSize"
          @input="updateBlockField('fontSize', inputNumber($event))"
        />
      </label>
      <label class="omb-field">
        <span>{{ messages.fontFamily }}</span>
        <select
          :value="tableBlock.fontFamily ?? ''"
          data-testid="prop-table-font-family"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="tableBlock.lineHeight ?? ''"
            data-testid="prop-table-line-height"
            @input="updateBlockField('lineHeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.letterSpacing }}</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="tableBlock.letterSpacing ?? ''"
            data-testid="prop-table-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="tableBlock.fontWeight ?? ''"
            placeholder="400"
            data-testid="prop-table-font-weight"
            @input="updateBlockField('fontWeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.headerFontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="tableBlock.headerFontWeight ?? ''"
            placeholder="700"
            data-testid="prop-table-header-font-weight"
            @input="updateBlockField('headerFontWeight', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.textTransform }}</span>
          <select
            :value="tableBlock.textTransform ?? 'none'"
            data-testid="prop-table-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option v-for="option in textTransformOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.direction }}</span>
          <select
            :value="tableBlock.direction ?? ''"
            data-testid="prop-table-direction"
            @change="updateBlockField('direction', inputValue($event) || undefined)"
          >
            <option value="">{{ messages.default }}</option>
            <option v-for="option in directionOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Countdown block -->
  <template v-else-if="countdownBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <DateTimePicker
        :key="countdownBlock.id"
        :label="messages.countdownTarget"
        :value="countdownBlock.targetDate"
        :time-zone="countdownBlock.timeZone ?? 'UTC'"
        :locale="editor.getConfig().locale"
        :messages="messages"
        test-id="prop-countdown"
        @change="updateCountdownTarget"
      />
      <p class="omb-panel-hint">{{ messages.countdownTargetHint }}</p>
      <div class="omb-field">
        <span>{{ messages.countdownUnits }}</span>
        <div class="omb-field-grid">
          <label v-for="unit in countdownUnitOptions" :key="unit.value" class="omb-toggle">
            <input
              type="checkbox"
              :checked="countdownUnits.includes(unit.value)"
              :data-testid="`prop-countdown-unit-${unit.value}`"
              @change="toggleCountdownUnit(unit.value, inputChecked($event))"
            />
            <span>{{ unit.label }}</span>
          </label>
        </div>
      </div>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="countdownBlock.showLabels !== false"
          data-testid="prop-countdown-show-labels"
          @change="updateBlockField('showLabels', inputChecked($event))"
        />
        <span>{{ messages.countdownShowLabels }}</span>
      </label>
      <template v-if="countdownBlock.showLabels !== false">
        <div class="omb-field">
          <span>{{ messages.countdownLabels }}</span>
          <div class="omb-field-grid">
            <label v-for="unit in countdownUnitOptions" :key="unit.value" class="omb-field">
              <span>{{ unit.label }}</span>
              <input
                type="text"
                :value="countdownBlock[unit.field] ?? ''"
                :placeholder="unit.label"
                :data-testid="`prop-countdown-${unit.value}-label`"
                @input="updateBlockField(unit.field, inputValue($event) || undefined)"
              />
            </label>
          </div>
        </div>
      </template>
      <label v-if="!editor.getConfig().countdownImageUrl" class="omb-field">
        <span>{{ messages.countdownEmailShows }}</span>
        <select
          :value="countdownBlock.emailDisplay ?? 'text'"
          data-testid="prop-countdown-email"
          @change="updateBlockField('emailDisplay', inputValue($event) === 'timer' ? 'timer' : undefined)"
        >
          <option value="text">{{ messages.countdownEmailAsText }}</option>
          <option value="timer">{{ messages.countdownEmailAsTimer }}</option>
        </select>
      </label>
      <label v-if="!staticCountdown" class="omb-field">
        <span>{{ messages.countdownDeadlineText }}</span>
        <input
          type="text"
          :value="countdownBlock.deadlineText ?? ''"
          :placeholder="DEFAULT_COUNTDOWN_DEADLINE_TEXT"
          data-testid="prop-countdown-deadline"
          @input="updateBlockField('deadlineText', inputValue($event) || undefined)"
        />
      </label>
      <p class="omb-panel-hint" data-testid="countdown-email-hint">
        {{
          editor.getConfig().countdownImageUrl
            ? messages.countdownEmailImage
            : staticCountdown
              ? messages.countdownEmailStatic
              : messages.countdownEmailText
        }}
      </p>
      <label class="omb-field">
        <span>{{ messages.countdownCompletedText }}</span>
        <input
          type="text"
          :value="countdownBlock.completedText ?? ''"
          :placeholder="messages.countdownCompletedPlaceholder"
          data-testid="prop-countdown-completed"
          @input="updateBlockField('completedText', inputValue($event) || undefined)"
        />
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.alignment }}</span>
          <select
            :value="countdownBlock.align"
            data-testid="prop-countdown-align"
            @change="updateBlockField('align', inputValue($event))"
          >
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.direction }}</span>
          <select
            :value="countdownBlock.direction ?? ''"
            data-testid="prop-countdown-direction"
            @change="updateBlockField('direction', inputValue($event) || undefined)"
          >
            <option value="">{{ messages.default }}</option>
            <option v-for="option in directionOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.fontFamily }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: countdownBrandOverrides.fontFamily }"
            data-testid="brand-state-countdown-font"
          >
            {{ countdownBrandOverrides.fontFamily ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="countdownBrandOverrides.fontFamily"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-countdown-font"
            @click="resetCountdownBrand('fontFamily')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <select
          :value="countdownBlock.fontFamily ?? ''"
          data-testid="prop-countdown-font-family"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontSize }}</span>
          <input
            type="number"
            min="8"
            max="96"
            :value="countdownBlock.fontSize"
            data-testid="prop-countdown-font-size"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.fontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="countdownBlock.fontWeight ?? ''"
            placeholder="700"
            data-testid="prop-countdown-font-weight"
            @input="updateBlockField('fontWeight', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="160"
            :value="countdownBlock.lineHeight ?? ''"
            data-testid="prop-countdown-line-height"
            @input="updateBlockField('lineHeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.letterSpacing }}</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="countdownBlock.letterSpacing ?? ''"
            data-testid="prop-countdown-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.countdownLabelSize }}</span>
          <input
            type="number"
            min="6"
            max="48"
            :value="countdownBlock.labelFontSize ?? ''"
            placeholder="12"
            data-testid="prop-countdown-label-size"
            @input="updateBlockField('labelFontSize', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.countdownLabelFontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="countdownBlock.labelFontWeight ?? ''"
            placeholder="600"
            data-testid="prop-countdown-label-font-weight"
            @input="updateBlockField('labelFontWeight', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.countdownNumberColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: countdownBrandOverrides.color }"
            data-testid="brand-state-countdown-color"
          >
            {{ countdownBrandOverrides.color ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="countdownBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-countdown-color"
            @click="resetCountdownBrand('color')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="countdownBlock.color"
          :label="messages.countdownNumberColor"
          test-id="prop-countdown-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.countdownLabelColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: countdownBrandOverrides.labelColor }"
            data-testid="brand-state-countdown-label-color"
          >
            {{ countdownBrandOverrides.labelColor ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="countdownBrandOverrides.labelColor"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-countdown-label-color"
            @click="resetCountdownBrand('labelColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="countdownBlock.labelColor ?? countdownBlock.color"
          :label="messages.countdownLabelColor"
          test-id="prop-countdown-label-color"
          @update:model-value="updateBlockField('labelColor', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <span>{{ messages.countdownCellBackground }}</span>
          <ColorField
            :model-value="countdownBlock.cellBackgroundColor ?? ''"
            :label="messages.countdownCellBackground"
            :placeholder="messages.none"
            test-id="prop-countdown-cell-bg"
            @update:model-value="updateBlockField('cellBackgroundColor', $event || undefined)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.countdownCellBorder }}</span>
            <span
              class="omb-brand-flag"
              :class="{ overridden: countdownBrandOverrides.border }"
              data-testid="brand-state-countdown-border"
            >
              {{ countdownBrandOverrides.border ? messages.overridden : messages.inherited }}
            </span>
            <button
              v-if="countdownBrandOverrides.border"
              type="button"
              class="omb-brand-reset"
              data-testid="brand-reset-countdown-border"
              @click="resetCountdownBrand('cellBorderColor')"
            >
              {{ messages.reset }}
            </button>
          </div>
          <ColorField
            :model-value="countdownBlock.cellBorderColor ?? ''"
            :label="messages.countdownCellBorder"
            :placeholder="messages.none"
            test-id="prop-countdown-cell-border"
            @update:model-value="updateBlockField('cellBorderColor', $event || undefined)"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.countdownCellRadius }}</span>
          <input
            type="number"
            min="0"
            max="100"
            :value="countdownBlock.cellBorderRadius ?? 0"
            data-testid="prop-countdown-cell-radius"
            @input="updateBlockField('cellBorderRadius', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.countdownCellGap }}</span>
          <input
            type="number"
            min="0"
            max="64"
            :value="countdownBlock.cellGap ?? 8"
            data-testid="prop-countdown-cell-gap"
            @input="updateBlockField('cellGap', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.cellPadding }}</span>
        <input
          type="number"
          min="0"
          max="64"
          :value="countdownBlock.cellPadding ?? 10"
          data-testid="prop-countdown-cell-padding"
          @input="updateBlockField('cellPadding', inputOptionalNumber($event))"
        />
      </label>
    </InspectorSection>
  </template>

  <!-- Cards block -->
  <template v-else-if="cardsBlock">
    <InspectorSection :title="messages.content" section-id="content">
      <p v-if="uploadError" class="omb-error" role="alert">{{ uploadError }}</p>
      <div v-for="(card, index) in cardsBlock.items" :key="index" class="omb-card-editor">
        <div class="omb-card-editor-head">
          <button
            type="button"
            class="omb-card-editor-toggle"
            :aria-expanded="openCard === index"
            :data-testid="`card-toggle-${index}`"
            @click="openCard = openCard === index ? -1 : index"
          >
            <span>{{ formatMessage(messages.cardNumber, { index: index + 1 }) }}</span>
            <small>{{ card.title }}</small>
          </button>
          <button
            type="button"
            class="omb-icon-btn"
            :disabled="index === 0"
            :title="messages.moveCardUp"
            :aria-label="messages.moveCardUp"
            :data-testid="`card-up-${index}`"
            @click="moveCard(index, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="omb-icon-btn"
            :disabled="index === cardsBlock.items.length - 1"
            :title="messages.moveCardDown"
            :aria-label="messages.moveCardDown"
            :data-testid="`card-down-${index}`"
            @click="moveCard(index, 1)"
          >
            ↓
          </button>
          <button
            type="button"
            class="omb-icon-btn"
            :disabled="cardsBlock.items.length >= MAX_CARD_ITEMS"
            :title="messages.duplicateCard"
            :aria-label="messages.duplicateCard"
            :data-testid="`card-duplicate-${index}`"
            @click="duplicateCard(index)"
          >
            <AppIcon name="copy" :size="14" />
          </button>
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            :disabled="cardsBlock.items.length <= MIN_CARD_ITEMS"
            :title="messages.removeCard"
            :aria-label="messages.removeCard"
            :data-testid="`card-remove-${index}`"
            @click="removeCard(index)"
          >
            <AppIcon name="trash" :size="14" />
          </button>
        </div>
        <div v-show="openCard === index" class="omb-card-editor-body">
          <label class="omb-field">
            <span>{{ messages.cardTitle }}</span>
            <input
              type="text"
              :value="card.title"
              :data-testid="`prop-card-title-${index}`"
              @input="updateCardField(index, 'title', inputValue($event))"
            />
          </label>
          <label class="omb-field">
            <span>{{ messages.imageUrl }}</span>
            <input
              type="text"
              :value="card.imageSrc ?? ''"
              :data-testid="`prop-card-image-${index}`"
              @input="updateCardField(index, 'imageSrc', inputValue($event) || undefined)"
            />
          </label>
          <label v-if="allowImageUpload" class="omb-field">
            <span>{{ messages.uploadImage }}</span>
            <input
              type="file"
              accept="image/*"
              :data-testid="`prop-card-file-${index}`"
              @change="onCardImageFile(index, $event)"
            />
          </label>
          <button
            v-if="hasMediaLibrary"
            type="button"
            class="omb-btn omb-btn-small"
            :data-testid="`prop-card-library-${index}`"
            @click="openCardMedia(index)"
          >
            <AppIcon name="image" :size="14" />
            {{ messages.chooseFromLibrary }}
          </button>
          <label class="omb-field">
            <span>{{ messages.altText }}</span>
            <input
              type="text"
              :value="card.imageAlt ?? ''"
              :data-testid="`prop-card-imageAlt-${index}`"
              @input="updateCardField(index, 'imageAlt', inputValue($event) || undefined)"
            />
          </label>
          <label v-for="field in cardFields" :key="field.key" class="omb-field">
            <span>{{ field.label }}</span>
            <input
              type="text"
              :value="card[field.key] ?? ''"
              :data-testid="`prop-card-${field.key}-${index}`"
              @input="updateCardField(index, field.key, inputValue($event) || undefined)"
            />
          </label>
          <div class="omb-field">
            <span>{{ messages.link }}</span>
            <LinkEditor
              compact
              :test-id-prefix="`card-link-${index}`"
              :url-test-id="`prop-card-href-${index}`"
              :model-value="card.href"
              :target-value="card.target ?? '_blank'"
              :no-follow="card.noFollow ?? false"
              @update:model-value="updateCardField(index, 'href', $event)"
              @update:target-value="updateCardField(index, 'target', $event)"
              @update:no-follow="updateCardField(index, 'noFollow', $event)"
            />
          </div>
        </div>
      </div>
      <button
        type="button"
        class="omb-btn omb-btn-small"
        data-testid="card-add"
        :disabled="cardsBlock.items.length >= MAX_CARD_ITEMS"
        @click="addCard"
      >
        <AppIcon name="plus" :size="14" /> {{ messages.addCard }}
      </button>
    </InspectorSection>
    <InspectorSection :title="messages.layout" section-id="cards-layout">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.cardsPerRow }}</span>
          <select
            :value="cardsBlock.columns"
            data-testid="prop-cards-columns"
            @change="updateBlockField('columns', Number(inputValue($event)))"
          >
            <option v-for="count in 4" :key="count" :value="count">{{ count }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.cardsGap }}</span>
          <input
            type="number"
            min="0"
            max="64"
            :value="cardsBlock.gap ?? 16"
            data-testid="prop-cards-gap"
            @input="updateBlockField('gap', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.alignment }}</span>
          <select
            :value="cardsBlock.align"
            data-testid="prop-cards-align"
            @change="updateBlockField('align', inputValue($event))"
          >
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.direction }}</span>
          <select
            :value="cardsBlock.direction ?? ''"
            data-testid="prop-cards-direction"
            @change="updateBlockField('direction', inputValue($event) || undefined)"
          >
            <option value="">{{ messages.default }}</option>
            <option v-for="option in directionOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="cardsBlock.mobileStack !== false"
          data-testid="prop-cards-stack"
          @change="updateBlockField('mobileStack', inputChecked($event))"
        />
        <span>{{ messages.cardsStackOnMobile }}</span>
      </label>
      <label class="omb-field">
        <span>{{ messages.cardImageRatio }}</span>
        <select
          :value="cardsBlock.imageAspectRatio === undefined ? '' : String(cardsBlock.imageAspectRatio)"
          data-testid="prop-cards-image-ratio"
          @change="updateBlockField('imageAspectRatio', Number(inputValue($event)) || undefined)"
        >
          <option value="">{{ messages.cropRatioOriginal }}</option>
          <option v-for="preset in imageCropRatioPresets" :key="preset.label" :value="String(preset.value)">
            {{ preset.label }}
          </option>
        </select>
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.fontFamily }}</span>
          <span class="omb-brand-flag" :class="{ overridden: cardsOverridden('fontFamily') }" data-testid="brand-state-cards-fontFamily">
            {{ cardsOverridden('fontFamily') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="cardsOverridden('fontFamily')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-cards-fontFamily"
            @click="updateBlockField('fontFamily', cardsBrandValues.fontFamily)"
          >
            {{ messages.reset }}
          </button>
        </div>
        <select
          :value="cardsBlock.fontFamily ?? ''"
          data-testid="prop-cards-font-family"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div v-for="color in cardsColors" :key="color.key" class="omb-field">
        <div class="omb-field-head">
          <span>{{ color.label }}</span>
          <template v-if="color.branded">
            <span class="omb-brand-flag" :class="{ overridden: cardsOverridden(color.key) }" :data-testid="`brand-state-cards-${color.key}`">
              {{ cardsOverridden(color.key) ? messages.overridden : messages.inherited }}
            </span>
            <button
              v-if="cardsOverridden(color.key)"
              type="button"
              class="omb-brand-reset"
              :data-testid="`brand-reset-cards-${color.key}`"
              @click="updateBlockField(color.key, cardsBrandValues[color.key as keyof typeof cardsBrandValues])"
            >
              {{ messages.reset }}
            </button>
          </template>
        </div>
        <ColorField
          :model-value="cardsBlock[color.key] ?? ''"
          :label="color.label"
          :placeholder="messages.none"
          :test-id="`prop-cards-${color.key}`"
          @update:model-value="updateBlockField(color.key, $event)"
        />
      </div>
      <div class="omb-field-grid">
        <label v-for="number in cardsNumbers" :key="number.key" class="omb-field">
          <span>{{ number.label }}</span>
          <input
            type="number"
            :min="number.min"
            :value="cardsBlock[number.key] ?? ''"
            :data-testid="`prop-cards-${number.key}`"
            @input="updateBlockField(number.key, number.required ? inputNumber($event) || undefined : inputOptionalNumber($event))"
          />
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Social block -->
  <template v-else-if="socialBlock">
    <InspectorSection :title="messages.links" section-id="social-links">
      <div class="omb-field">
        <span>{{ messages.links }}</span>
        <div
          v-for="(link, index) in socialBlock.links"
          :key="`${link.network}-${index}`"
          class="omb-social-link-item"
        >
          <div class="omb-social-link-row">
            <select
              :value="link.network"
              :data-testid="`prop-social-link-network-${index}`"
              :aria-label="messages.socialNetwork"
              @change="updateSocialLink(index, { network: inputValue($event) as SocialNetwork })"
            >
              <option v-for="network in SOCIAL_NETWORKS" :key="network.id" :value="network.id">
                {{ localizedSocialNetworkLabel(messages, network.id) }}
              </option>
            </select>
            <button
              type="button"
              class="omb-icon-btn omb-danger"
              :title="messages.removeLink"
              :aria-label="messages.removeLink"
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
          <label class="omb-field">
            <span>{{ messages.socialLinkText }}</span>
            <input
              type="text"
              :value="link.label ?? ''"
              :placeholder="localizedSocialNetworkLabel(messages, link.network)"
              :data-testid="`prop-social-link-label-${index}`"
              @input="updateSocialLink(index, { label: inputValue($event) || undefined })"
            />
          </label>
          <input
            type="text"
            :value="link.iconSrc ?? ''"
            :placeholder="messages.customLogoUrl"
            :aria-label="messages.socialIconUrl"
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
          <AppIcon name="plus" :size="14" /> {{ messages.addLink }}
        </button>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.style" section-id="block-style">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.textColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: socialBrandOverrides.color }"
            data-testid="brand-state-social-color"
          >
            {{ socialBrandOverrides.color ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="socialBrandOverrides.color"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-social-color"
            @click="resetSocialBrand('color')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="socialBlock.color"
          :label="messages.socialTextColor"
          test-id="prop-social-color"
          @update:model-value="updateBlockField('color', $event)"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.backgroundColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: socialBrandOverrides.background }"
            data-testid="brand-state-social-bg"
          >
            {{ socialBrandOverrides.background ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="socialBrandOverrides.background"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-social-bg"
            @click="resetSocialBrand('backgroundColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="socialBlock.backgroundColor"
          :label="messages.socialBackgroundColor"
          test-id="prop-social-bg"
          @update:model-value="updateBlockField('backgroundColor', $event)"
        />
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.fontSize }}</span>
          <input
            type="number"
            min="8"
            max="36"
            :value="socialBlock.fontSize"
            @input="updateBlockField('fontSize', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.alignment }}</span>
          <select :value="socialBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.fontFamily }}</span>
        <select
          :value="socialBlock.fontFamily ?? ''"
          data-testid="prop-social-font-family"
          :aria-label="messages.fontFamily"
          @change="updateBlockField('fontFamily', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.useEmailDefault }}</option>
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.lineHeight }}</span>
          <input
            type="number"
            min="8"
            max="120"
            :value="socialBlock.lineHeight ?? ''"
            placeholder="1"
            data-testid="prop-social-line-height"
            @input="updateBlockField('lineHeight', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.fontWeight }}</span>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="socialBlock.fontWeight ?? ''"
            placeholder="700"
            data-testid="prop-social-font-weight"
            @input="updateBlockField('fontWeight', inputOptionalNumber($event))"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.letterSpacing }}</span>
          <input
            type="number"
            min="-5"
            max="20"
            step="0.5"
            :value="socialBlock.letterSpacing ?? ''"
            data-testid="prop-social-letter-spacing"
            @input="updateBlockField('letterSpacing', inputOptionalNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.textTransform }}</span>
          <select
            :value="socialBlock.textTransform ?? 'none'"
            data-testid="prop-social-text-transform"
            @change="updateBlockField('textTransform', inputValue($event))"
          >
            <option v-for="option in textTransformOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.direction }}</span>
        <select
          :value="socialBlock.direction ?? ''"
          data-testid="prop-social-direction"
          @change="updateBlockField('direction', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.default }}</option>
          <option v-for="option in directionOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="socialBlock.iconOnly ?? false"
          data-testid="prop-social-icon-only"
          @change="updateBlockField('iconOnly', inputChecked($event))"
        />
        <span>{{ messages.iconsOnly }}</span>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.iconSize }}</span>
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
          <span>{{ messages.iconSpacing }}</span>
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
        <span>{{ messages.iconRadius }}</span>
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
    <InspectorSection :title="messages.content" section-id="content">
      <label class="omb-field">
        <span>{{ messages.thumbnailUrl }}</span>
        <input
          type="text"
          :value="videoBlock.thumbnailSrc"
          data-testid="prop-video-thumbnail-src"
          @input="updateBlockField('thumbnailSrc', inputValue($event))"
        />
      </label>
      <label v-if="allowImageUpload" class="omb-field">
        <span>{{ messages.uploadThumbnail }}</span>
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
          {{ messages.chooseFromLibrary }}
        </button>
      </div>
      <label class="omb-field">
        <span>{{ messages.thumbnailAltText }}</span>
        <input
          type="text"
          :value="videoBlock.thumbnailAlt"
          data-testid="prop-video-thumbnail-alt"
          @input="updateBlockField('thumbnailAlt', inputValue($event))"
        />
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.linkTracking" section-id="link">
      <div class="omb-field">
        <span>{{ messages.link }}</span>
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
    <InspectorSection :title="messages.playback" section-id="video-playback">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.provider }}</span>
          <select
            :value="videoBlock.provider ?? 'auto'"
            data-testid="prop-video-provider"
            @change="updateBlockField('provider', inputValue($event))"
          >
            <option value="auto">{{ messages.autoDetect }}</option>
            <option value="youtube">{{ messages.youtube }}</option>
            <option value="vimeo">{{ messages.vimeo }}</option>
            <option value="custom">{{ messages.custom }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.aspectRatio }}</span>
          <select
            :value="videoBlock.aspectRatio ?? 'auto'"
            data-testid="prop-video-aspect-ratio"
            @change="updateBlockField('aspectRatio', inputValue($event))"
          >
            <option value="auto">{{ messages.auto }}</option>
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
        <span>{{ messages.showPlayOverlay }}</span>
      </label>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="videoBlock.showProviderBadge ?? false"
          data-testid="prop-video-provider-badge"
          @change="updateBlockField('showProviderBadge', inputChecked($event))"
        />
        <span>{{ messages.showProviderBadge }}</span>
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.playIconSize }}</span>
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
          <span>{{ messages.playIconColor }}</span>
          <ColorField
            :model-value="videoBlock.playIconColor ?? '#ffffff'"
            :label="messages.playIconColor"
            test-id="prop-video-play-color"
            @update:model-value="updateBlockField('playIconColor', $event)"
          />
        </label>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.sizeAlignment" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ formatMessage(messages.widthValue, { value: videoBlock.width }) }}</span>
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
          <span>{{ messages.heightPx }}</span>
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
          <span>{{ messages.cornerRadius }}</span>
          <input
            type="number"
            min="0"
            :value="videoBlock.borderRadius"
            @input="updateBlockField('borderRadius', inputNumber($event))"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.alignment }}</span>
          <select :value="videoBlock.align" @change="updateBlockField('align', inputValue($event))">
            <option value="left">{{ messages.left }}</option>
            <option value="center">{{ messages.center }}</option>
            <option value="right">{{ messages.right }}</option>
          </select>
        </label>
      </div>
    </InspectorSection>
  </template>

  <!-- Spacer block -->
  <template v-else-if="spacerBlock">
    <InspectorSection :title="messages.size" section-id="block-size">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ formatMessage(messages.heightValue, { value: spacerBlock.height }) }}</span>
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
          <span>{{ formatMessage(messages.widthValue, { value: spacerBlock.width ?? 100 }) }}</span>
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
    <InspectorSection :title="messages.content" section-id="content">
      <label class="omb-field">
        <span>{{ messages.rawHtml }}</span>
        <textarea
          rows="8"
          class="omb-code-input"
          data-testid="prop-html-content"
          :value="htmlBlock.content"
          @input="updateBlockField('content', inputValue($event))"
        />
      </label>
      <div v-if="design.mergeTags.length" class="omb-field">
        <span>{{ messages.insertMergeTag }}</span>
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
    <p class="omb-panel-hint">{{ customBlock.label }} {{ messages.customBlock }}</p>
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
      <InspectorSection :title="messages.content" section-id="custom-content">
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
    v-if="block"
    :title="messages.appearance"
    section-id="block-appearance"
    :hint="block.type"
  >
    <!-- Background for block types without a dedicated color control -->
    <label v-if="blockBackground" class="omb-field">
      <span>{{ messages.background }}</span>
      <ColorField
        :model-value="blockBackground.backgroundColor ?? 'transparent'"
        :label="messages.blockBackground"
        :test-id="`prop-${blockBackground.type}-bg`"
        @update:model-value="updateBlockField('backgroundColor', $event)"
      />
    </label>
    <BackgroundEditor
      :background-image="block.backgroundImage"
      :background-gradient="block.backgroundGradient"
      :color="block.backgroundColor"
      :test-id-prefix="`prop-${block.type}`"
      :can-choose-image="hasMediaLibrary"
      @update:background-image="updateBlockField('backgroundImage', $event)"
      @update:background-gradient="updateBlockField('backgroundGradient', $event)"
      @choose-image="chooseBackgroundImage"
    />

    <template v-if="blockBoxStyle">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.borderWidth }}</span>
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
          <span>{{ messages.borderStyle }}</span>
          <select
            :value="blockBoxStyle.borderStyle ?? 'solid'"
            :data-testid="`prop-${blockBoxStyle.type}-border-style`"
            @change="updateBlockField('borderStyle', inputValue($event))"
          >
            <option value="solid">{{ messages.solid }}</option>
            <option value="dashed">{{ messages.dashed }}</option>
            <option value="dotted">{{ messages.dotted }}</option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.borderColor }}</span>
        <ColorField
          :model-value="blockBoxStyle.borderColor ?? ''"
          :label="messages.blockBorderColor"
          :placeholder="messages.none"
          :test-id="`prop-${blockBoxStyle.type}-border-color`"
          @update:model-value="updateBlockField('borderColor', $event || undefined)"
        />
      </label>
      <label v-if="blockBoxStyle.type !== 'image'" class="omb-field">
        <span>{{ messages.cornerRadius }}</span>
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
    :title="messages.spacing"
    section-id="spacing"
  >
    <div class="omb-field omb-padding-section">
      <div class="omb-field-head">
        <span>{{ messages.padding }}</span>
        <span
          class="omb-brand-flag"
          :class="{ overridden: blockPaddingOverridden }"
          data-testid="brand-state-block-padding"
        >
          {{ blockPaddingOverridden ? messages.overridden : messages.inherited }}
        </span>
        <button
          v-if="blockPaddingOverridden"
          type="button"
          class="omb-brand-reset"
          data-testid="brand-reset-block-padding"
          @click="resetBlockPadding"
        >
          {{ messages.reset }}
        </button>
      </div>
      <div class="omb-padding-grid">
        <label v-for="side in paddingSides" :key="side">
          <span>{{ paddingSideLabel(side) }}</span>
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

  <InspectorSection v-if="block" :title="messages.visibility" section-id="visibility">
    <div class="omb-field-grid">
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="block.hideOnDesktop ?? false"
          data-testid="prop-block-hide-desktop"
          @change="updateBlockField('hideOnDesktop', inputChecked($event))"
        />
        <span>{{ messages.hideOnDesktop }}</span>
      </label>
      <label class="omb-toggle">
        <input
          type="checkbox"
          :checked="block.hideOnMobile ?? false"
          data-testid="prop-block-hide-mobile"
          @change="updateBlockField('hideOnMobile', inputChecked($event))"
        />
        <span>{{ messages.hideOnMobile }}</span>
      </label>
    </div>
  </InspectorSection>

  <InspectorSection
    v-if="row || selectedColumn || block"
    :title="messages.displayCondition"
    section-id="condition"
    :hint="messages.optional"
  >
    <div class="omb-field omb-condition-editor" data-testid="condition-editor">
      <span>{{ messages.displayCondition }}</span>
      <template v-if="condition">
        <div class="omb-condition-grid">
          <input
            type="text"
            :value="condition.field"
            list="omb-condition-field-options"
            :placeholder="messages.mergeField"
            :aria-label="messages.conditionField"
            data-testid="prop-condition-field"
            @input="updateConditionField(inputValue($event))"
          />
          <datalist id="omb-condition-field-options">
            <option v-for="field in conditionFieldOptions" :key="field" :value="field" />
          </datalist>
          <select
            :value="condition.operator"
            :aria-label="messages.conditionOperator"
            data-testid="prop-condition-operator"
            @change="updateConditionOperator(inputValue($event) as ConditionOperator)"
          >
            <option v-for="operator in CONDITION_OPERATORS" :key="operator.id" :value="operator.id">
              {{ localizedConditionOperatorLabel(messages, operator.id) }}
            </option>
          </select>
        </div>
        <input
          v-if="!isUnaryCondition"
          type="text"
          :value="condition.value ?? ''"
          :placeholder="messages.value"
          :aria-label="messages.conditionValue"
          data-testid="prop-condition-value"
          @input="updateConditionValue(inputValue($event))"
        />
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="condition-remove"
          @click="removeCondition"
        >
          {{ messages.removeCondition }}
        </button>
      </template>
      <button
        v-else
        type="button"
        class="omb-btn omb-btn-small"
        data-testid="condition-add"
        @click="addCondition"
      >
        <AppIcon name="plus" :size="14" /> {{ messages.addCondition }}
      </button>
      <p class="omb-panel-hint">{{ messages.conditionHint }}</p>
    </div>
  </InspectorSection>

  <!-- Design settings -->
  <template v-if="!row && !block && !selectedColumn">
    <InspectorSection :title="messages.details" section-id="design-details">
      <label class="omb-field">
        <span>{{ messages.emailName }}</span>
        <input
          type="text"
          :value="design.name"
          data-testid="prop-email-name"
          @input="editor.setDesignName(inputValue($event), { coalesceKey: 'design:name' })"
        />
      </label>
      <label class="omb-field">
        <span>{{ messages.preheader }}</span>
        <input
          type="text"
          :value="design.body.preheader ?? ''"
          :placeholder="messages.previewTextPlaceholder"
          data-testid="prop-body-preheader"
          @input="updateBodyField('preheader', inputValue($event) || undefined)"
        />
      </label>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.language }}</span>
          <input
            type="text"
            :value="design.body.lang ?? ''"
            placeholder="en"
            data-testid="prop-body-lang"
            @input="updateBodyField('lang', inputValue($event) || undefined)"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.pageTitle }}</span>
          <input
            type="text"
            :value="design.body.pageTitle ?? ''"
            :placeholder="messages.pageTitlePlaceholder"
            data-testid="prop-body-page-title"
            @input="updateBodyField('pageTitle', inputValue($event) || undefined)"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.direction }}</span>
        <select
          :value="design.body.direction ?? ''"
          data-testid="prop-body-direction"
          @change="updateBodyField('direction', inputValue($event) || undefined)"
        >
          <option value="">{{ messages.default }}</option>
          <option v-for="option in directionOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
    </InspectorSection>
    <InspectorSection :title="messages.layoutTypography" section-id="design-theme">
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.background }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('backgroundColor') }"
            data-testid="brand-state-body-bg"
          >
            {{ bodyBrandOverridden('backgroundColor') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="bodyBrandOverridden('backgroundColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-bg"
            @click="resetBodyBrand('backgroundColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="design.body.backgroundColor"
          :label="messages.emailBackground"
          test-id="prop-body-bg"
          @update:model-value="updateBodyField('backgroundColor', $event)"
        />
      </div>
      <BackgroundEditor
        :background-image="design.body.backgroundImage"
        :background-gradient="design.body.backgroundGradient"
        :color="design.body.backgroundColor"
        test-id-prefix="body"
        :can-choose-image="hasMediaLibrary"
        @update:background-image="updateBodyField('backgroundImage', $event)"
        @update:background-gradient="updateBodyField('backgroundGradient', $event)"
        @choose-image="chooseBackgroundImage"
      />
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ formatMessage(messages.contentWidthValue, { value: design.body.contentWidth }) }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('contentWidth') }"
            data-testid="brand-state-body-width"
          >
            {{ bodyBrandOverridden('contentWidth') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="bodyBrandOverridden('contentWidth')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-width"
            @click="resetBodyBrand('contentWidth')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <input
          type="range"
          min="320"
          max="900"
          step="10"
          :value="design.body.contentWidth"
          data-testid="prop-content-width"
          :aria-label="messages.contentWidth"
          @input="updateBodyField('contentWidth', inputNumber($event))"
        />
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.fontFamily }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('fontFamily') }"
            data-testid="brand-state-body-font"
          >
            {{ bodyBrandOverridden('fontFamily') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="bodyBrandOverridden('fontFamily')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-font"
            @click="resetBodyBrand('fontFamily')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <select
          :value="design.body.fontFamily"
          data-testid="prop-body-font"
          :aria-label="messages.fontFamily"
          @change="updateBodyField('fontFamily', inputValue($event))"
        >
          <option v-for="font in fontOptions" :key="font.family" :value="font.family">
            {{ font.name }}
          </option>
        </select>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.defaultTextColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('textColor') }"
            data-testid="brand-state-body-text"
          >
            {{ bodyBrandOverridden('textColor') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="bodyBrandOverridden('textColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-text"
            @click="resetBodyBrand('textColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="design.body.textColor"
          :label="messages.defaultTextColor"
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
          <span>{{ messages.linkColor }}</span>
          <span
            class="omb-brand-flag"
            :class="{ overridden: bodyBrandOverridden('linkColor') }"
            data-testid="brand-state-body-link"
          >
            {{ bodyBrandOverridden('linkColor') ? messages.overridden : messages.inherited }}
          </span>
          <button
            v-if="bodyBrandOverridden('linkColor')"
            type="button"
            class="omb-brand-reset"
            data-testid="brand-reset-body-link"
            @click="resetBodyBrand('linkColor')"
          >
            {{ messages.reset }}
          </button>
        </div>
        <ColorField
          :model-value="design.body.linkColor ?? ''"
          :label="messages.linkColor"
          :placeholder="messages.default"
          test-id="prop-body-link-color"
          @update:model-value="updateBodyField('linkColor', $event || undefined)"
        />
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.brandStyles" section-id="design-brand-kit">
      <p class="omb-panel-hint">{{ messages.brandStylesHint }}</p>
      <div class="omb-brand-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.primaryColor }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('primaryColor') }" data-testid="brand-state-primaryColor">
              {{ brandFieldOverridden('primaryColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('primaryColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-primaryColor" @click="resetBrandField('primaryColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.primaryColor"
            :label="messages.brandPrimaryColor"
            test-id="brand-primary-color"
            @update:model-value="updateBrandField('primaryColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.secondaryColor }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('secondaryColor') }" data-testid="brand-state-secondaryColor">
              {{ brandFieldOverridden('secondaryColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('secondaryColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-secondaryColor" @click="resetBrandField('secondaryColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.secondaryColor"
            :label="messages.brandSecondaryColor"
            test-id="brand-secondary-color"
            @update:model-value="updateBrandField('secondaryColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.background }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('backgroundColor') }" data-testid="brand-state-backgroundColor">
              {{ brandFieldOverridden('backgroundColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('backgroundColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-backgroundColor" @click="resetBrandField('backgroundColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.backgroundColor"
            :label="messages.brandBackgroundColor"
            test-id="brand-background-color"
            @update:model-value="updateBrandField('backgroundColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.textColor }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('textColor') }" data-testid="brand-state-textColor">
              {{ brandFieldOverridden('textColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('textColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-textColor" @click="resetBrandField('textColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.textColor"
            :label="messages.brandTextColor"
            test-id="brand-text-color"
            @update:model-value="updateBrandField('textColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.linkColor }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('linkColor') }" data-testid="brand-state-linkColor">
              {{ brandFieldOverridden('linkColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('linkColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-linkColor" @click="resetBrandField('linkColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.linkColor"
            :label="messages.brandLinkColor"
            :placeholder="messages.default"
            test-id="brand-link-color"
            @update:model-value="updateBrandField('linkColor', $event)"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.fontFamily }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('fontFamily') }" data-testid="brand-state-fontFamily">
              {{ brandFieldOverridden('fontFamily') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('fontFamily')" type="button" class="omb-brand-reset" data-testid="brand-reset-fontFamily" @click="resetBrandField('fontFamily')">{{ messages.reset }}</button>
          </div>
          <select
            :value="brand.fontFamily"
            :aria-label="messages.brandFontFamily"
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
            <span>{{ messages.buttonTextColor }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonTextColor') }" data-testid="brand-state-buttonTextColor">
              {{ brandFieldOverridden('buttonTextColor') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('buttonTextColor')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonTextColor" @click="resetBrandField('buttonTextColor')">{{ messages.reset }}</button>
          </div>
          <ColorField
            :model-value="brand.buttonTextColor"
            :label="messages.brandButtonTextColor"
            test-id="brand-button-text-color"
            @update:model-value="updateBrandField('buttonTextColor', $event)"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.buttonRadius }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonBorderRadius') }" data-testid="brand-state-buttonBorderRadius">
              {{ brandFieldOverridden('buttonBorderRadius') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('buttonBorderRadius')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonBorderRadius" @click="resetBrandField('buttonBorderRadius')">{{ messages.reset }}</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.buttonBorderRadius"
            data-testid="brand-button-radius"
            :aria-label="messages.brandButtonRadius"
            @input="updateBrandField('buttonBorderRadius', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.buttonFontSize }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonFontSize') }" data-testid="brand-state-buttonFontSize">
              {{ brandFieldOverridden('buttonFontSize') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('buttonFontSize')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonFontSize" @click="resetBrandField('buttonFontSize')">{{ messages.reset }}</button>
          </div>
          <input
            type="number"
            min="8"
            :value="brand.buttonFontSize"
            data-testid="brand-button-font-size"
            :aria-label="messages.brandButtonFontSize"
            @input="updateBrandField('buttonFontSize', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.buttonFontWeight }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('buttonFontWeight') }" data-testid="brand-state-buttonFontWeight">
              {{ brandFieldOverridden('buttonFontWeight') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('buttonFontWeight')" type="button" class="omb-brand-reset" data-testid="brand-reset-buttonFontWeight" @click="resetBrandField('buttonFontWeight')">{{ messages.reset }}</button>
          </div>
          <input
            type="number"
            min="100"
            max="900"
            step="100"
            :value="brand.buttonFontWeight"
            data-testid="brand-button-font-weight"
            :aria-label="messages.brandButtonFontWeight"
            @input="updateBrandField('buttonFontWeight', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ formatMessage(messages.contentWidthValue, { value: brand.contentWidth }) }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('contentWidth') }" data-testid="brand-state-contentWidth">
              {{ brandFieldOverridden('contentWidth') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('contentWidth')" type="button" class="omb-brand-reset" data-testid="brand-reset-contentWidth" @click="resetBrandField('contentWidth')">{{ messages.reset }}</button>
          </div>
          <input
            type="range"
            min="320"
            max="900"
            step="10"
            :value="brand.contentWidth"
            data-testid="brand-content-width"
            :aria-label="messages.brandContentWidth"
            @input="updateBrandField('contentWidth', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field-grid">
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.rowSpacing }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('rowPadding') }" data-testid="brand-state-rowPadding">
              {{ brandFieldOverridden('rowPadding') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('rowPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-rowPadding" @click="resetBrandField('rowPadding')">{{ messages.reset }}</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.rowPadding"
            data-testid="brand-row-padding"
            :aria-label="messages.rowSpacing"
            @input="updateBrandField('rowPadding', inputNumber($event))"
          />
        </div>
        <div class="omb-field">
          <div class="omb-field-head">
            <span>{{ messages.columnSpacing }}</span>
            <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('columnPadding') }" data-testid="brand-state-columnPadding">
              {{ brandFieldOverridden('columnPadding') ? messages.customized : messages.default }}
            </span>
            <button v-if="brandFieldOverridden('columnPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-columnPadding" @click="resetBrandField('columnPadding')">{{ messages.reset }}</button>
          </div>
          <input
            type="number"
            min="0"
            :value="brand.columnPadding"
            data-testid="brand-column-padding"
            :aria-label="messages.columnSpacing"
            @input="updateBrandField('columnPadding', inputNumber($event))"
          />
        </div>
      </div>
      <div class="omb-field">
        <div class="omb-field-head">
          <span>{{ messages.blockSpacing }}</span>
          <span class="omb-brand-flag" :class="{ overridden: brandFieldOverridden('blockPadding') }" data-testid="brand-state-blockPadding">
            {{ brandFieldOverridden('blockPadding') ? messages.customized : messages.default }}
          </span>
          <button v-if="brandFieldOverridden('blockPadding')" type="button" class="omb-brand-reset" data-testid="brand-reset-blockPadding" @click="resetBrandField('blockPadding')">{{ messages.reset }}</button>
        </div>
        <input
          type="number"
          min="0"
          :value="brand.blockPadding"
          data-testid="brand-block-padding"
          :aria-label="messages.blockSpacing"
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
          {{ messages.resetBrandStyles }}
        </button>
        <span class="omb-panel-hint">
          {{ messages.configDefaults }} {{ defaultBrand.primaryColor }} · {{ defaultBrand.fontFamily }}
        </span>
      </div>
    </InspectorSection>
    <InspectorSection :title="messages.mergeTags" section-id="design-merge-tags">
      <div class="omb-field">
        <span>{{ messages.mergeTags }}</span>
        <div v-if="design.mergeTags.length" class="omb-tag-list">
          <span v-for="tag in design.mergeTags" :key="tag" class="omb-tag">
            {{ tag }}
            <button type="button" :aria-label="messages.removeTag" @click="removeMergeTag(tag)">
              <AppIcon name="close" :size="11" />
            </button>
          </span>
        </div>
        <form class="omb-inline-form" @submit.prevent="addMergeTag">
          <input
            v-model="newTag"
            type="text"
            :aria-label="messages.newMergeTag"
            :placeholder="messages.mergeTagPlaceholder"
            data-testid="merge-tag-input"
          />
          <button type="submit" class="omb-btn omb-btn-small" data-testid="merge-tag-add">{{ messages.add }}</button>
        </form>
      </div>
    </InspectorSection>
    <div class="omb-stats">
      <div>
        <strong>{{ design.rows.length }}</strong>
        <span>{{ messages.rows }}</span>
      </div>
      <div>
        <strong>{{ design.rows.reduce((sum, r) => sum + r.columns.reduce((s, c) => s + c.blocks.length, 0), 0) }}</strong>
        <span>{{ messages.blocks }}</span>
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
