import { imageCropKey, imagePixelWidth } from './image-crop.js';
import { safeImageUrl } from './entities.js';
import { resolveVideoThumbnailForHref } from './video.js';
import { auditDesign } from './audit.js';
import {
  BRAND_KIT_KEYS,
  brandKitsEqual,
  propagateBrandChange,
  resolveBrandKit,
  validateBrandKitInput,
} from './brand.js';
import {
  applyBlockDefaults,
  applyDesignDefaults,
  applyRowDefaults,
  isBlockTypeAllowed,
  resolveEditorConfiguration,
  validateDesignRestrictions,
} from './config.js';
import { applyCustomFieldDefaults, validateCustomToolDefinition } from './custom-tools.js';
import {
  DesignValidationError,
  addBlock as addBlockToDesign,
  addRow as addRowToDesign,
  cloneRowWithNewIds,
  createBlock,
  createEmptyDesign,
  createRow,
  defaultId,
  deepClone,
  duplicateBlock as duplicateBlockInDesign,
  findBlock,
  moveBlock as moveBlockInDesign,
  moveRow as moveRowInDesign,
  parseDesign,
  parseDesignJson,
  removeBlock as removeBlockFromDesign,
  removeRow as removeRowFromDesign,
  setColumnWidths,
  setMobileColumnOrder as setMobileColumnOrderInDesign,
  setRowColumnCount as setRowColumnCountInDesign,
  setDesignName,
  setMergeTags as setMergeTagsInDesign,
  updateBlock as updateBlockInDesign,
  updateBody as updateBodyInDesign,
  updateRow as updateRowInDesign,
} from './design.js';
import { cleanDesignName, validateDesignName } from './design-library.js';
import { cleanContentName, validateContentName, type SavedContentKind } from './saved-content.js';
import { renderEmailText } from './plain-text.js';
import { renderEmailHtml } from './renderer.js';
import { cloneStarterTemplates } from './templates.js';
import {
  ZERO_PADDING,
  type AuditIssue,
  type AuditOptions,
  type Block,
  type BlockTarget,
  type BodySettings,
  type BrandKit,
  type ResolvedBrandKit,
  type BuiltInBlockType,
  type Column,
  type CustomBlock,
  type CustomToolDefinition,
  type Design,
  type DesignLibraryItem,
  type DesignLibraryPort,
  type DesignLibraryQuery,
  type DesignVersion,
  type JsonExportOptions,
  type EditorEventHandler,
  type EditorEventMap,
  type EditorEventName,
  type EditorOptions,
  type EditorState,
  type DisplayMode,
  type ResolvedEditorConfiguration,
  type PreviewMode,
  type RenderEmailOptions,
  type Row,
  type SavedBlock,
  type SavedRow,
  type Selection,
  type Template,
  type UploadedImage,
  type VersionHistoryQuery,
  type MediaAsset,
  type MediaLibraryQuery,
  type MediaLibraryStatus,
  type MediaUploadOptions,
} from './types.js';

export interface DetailsPatchOptions {
  coalesceKey?: string;
}

interface HistoryEntry {
  design: Design;
  selected: Selection | null;
  activeDesignId?: string | null;
}

/**
 * The framework-agnostic editor: holds the design, selection and undo history,
 * and talks to storage, uploads and sending through ports.
 */
export class Editor {
  private readonly idGenerator: (prefix: string) => string;
  private readonly now: () => number;
  private readonly options: EditorOptions;
  private readonly config: ResolvedEditorConfiguration;
  private readonly listeners = new Set<(state: EditorState) => void>();
  private readonly eventListeners = new Map<
    EditorEventName,
    Set<(payload: EditorEventMap[EditorEventName]) => void>
  >();
  private readonly tools = new Map<string, CustomToolDefinition>();
  private state: EditorState;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private lastCoalesce: { key: string; time: number } | null = null;

  constructor(options: EditorOptions = {}) {
    this.options = options;
    this.config = resolveEditorConfiguration(options.config);
    this.idGenerator = options.idGenerator ?? defaultId;
    this.now = options.now ?? (() => Date.now());
    const initial = options.initialDesign ? parseDesign(options.initialDesign) : this.createDefaultDesign();
    this.assertDesignRestrictions(initial);
    this.state = {
      design: initial,
      selected: null,
      previewMode: 'desktop',
      canUndo: false,
      canRedo: false,
      activeDesignId: null,
    };
  }

  getState(): EditorState {
    return this.state;
  }

  getConfig(): ResolvedEditorConfiguration {
    return this.config;
  }

  createDefaultDesign(): Design {
    return applyDesignDefaults(createEmptyDesign(), this.config.defaults, this.config.brandKit);
  }

  /** Read-only brand defaults resolved from editor configuration. */
  getDefaultBrandKit(): ResolvedBrandKit {
    return this.config.brandKit;
  }

  /** Read-only brand styles for the current design (config defaults + design overrides). */
  getBrandKit(): ResolvedBrandKit {
    return resolveBrandKit(this.config.brandKit, this.state.design.brand);
  }

  private sameBrandOverrides(a: Partial<BrandKit>, b: Partial<BrandKit>): boolean {
    return BRAND_KIT_KEYS.every((key) => a[key] === b[key]);
  }

  private applyBrandOverrides(
    nextOverrides: Partial<BrandKit>,
    opts?: DetailsPatchOptions,
  ): void {
    const oldDesign = this.state.design;
    const oldOverrides = oldDesign.brand ?? {};
    const oldBrand = this.getBrandKit();
    const newBrand = resolveBrandKit(this.config.brandKit, nextOverrides);
    if (brandKitsEqual(oldBrand, newBrand) && this.sameBrandOverrides(oldOverrides, nextOverrides)) {
      return;
    }
    let nextDesign = propagateBrandChange(oldDesign, oldBrand, newBrand);
    if (Object.keys(nextOverrides).length === 0) {
      const { brand: _brand, ...rest } = nextDesign;
      nextDesign = rest as Design;
    } else {
      nextDesign = { ...nextDesign, brand: deepClone(nextOverrides) };
    }
    this.commit(nextDesign, { coalesceKey: opts?.coalesceKey });
  }

  /**
   * Update design-level brand styles. Values equal to the configured brand
   * defaults clear the design override. Already-inherited body, row, column
   * and block styles follow the change; explicit overrides are preserved.
   */
  updateBrandKit(patch: Partial<BrandKit>, opts?: DetailsPatchOptions): void {
    const validated = validateBrandKitInput(patch, 'brand') as Partial<BrandKit>;
    const nextOverrides: Partial<BrandKit> = { ...(this.state.design.brand ?? {}) };
    for (const key of BRAND_KIT_KEYS) {
      if (!(key in patch)) continue;
      const value = validated[key];
      if (value === undefined || value === this.config.brandKit[key]) {
        delete nextOverrides[key];
      } else {
        (nextOverrides as Record<string, unknown>)[key] = value;
      }
    }
    this.applyBrandOverrides(nextOverrides, opts);
  }

  /** Reset one brand field (or all brand overrides) to configured defaults. */
  resetBrandKit(key?: keyof BrandKit, opts?: DetailsPatchOptions): void {
    if (key === undefined) {
      this.applyBrandOverrides({}, opts);
      return;
    }
    if (!BRAND_KIT_KEYS.includes(key)) {
      throw new Error(`Unknown brand field: ${String(key)}`);
    }
    const nextOverrides: Partial<BrandKit> = { ...(this.state.design.brand ?? {}) };
    delete nextOverrides[key];
    this.applyBrandOverrides(nextOverrides, opts);
  }

  private assertDesignRestrictions(design: Design): void {
    const issues = validateDesignRestrictions(design, this.config.restrictions);
    if (issues.length > 0) throw new Error(issues[0]);
  }

  getDisplayMode(): DisplayMode {
    return this.options.displayMode ?? 'email';
  }

  subscribe(listener: (state: EditorState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  on<K extends EditorEventName>(event: K, handler: EditorEventHandler<K>): () => void {
    let set = this.eventListeners.get(event);
    if (!set) {
      set = new Set();
      this.eventListeners.set(event, set);
    }
    const stored = handler as unknown as (
      payload: EditorEventMap[EditorEventName],
    ) => void;
    set.add(stored);
    return () => {
      set.delete(stored);
      if (set.size === 0) this.eventListeners.delete(event);
    };
  }

  private emitEvent<K extends EditorEventName>(
    event: K,
    payload: EditorEventMap[K],
  ): void {
    const set = this.eventListeners.get(event);
    if (!set) return;
    for (const handler of [...set]) handler(payload);
  }

  private emit(): void {
    this.state = {
      ...this.state,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
    };
    for (const listener of this.listeners) listener(this.state);
  }

  private sameSelection(a: Selection | null, b: Selection | null): boolean {
    if (a === b) return true;
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'design' || b.kind === 'design') return true;
    return a.id === b.id;
  }

  private resolveSelection(selection: Selection | null, design: Design): Selection | null {
    if (!selection) return null;
    if (selection.kind === 'design') return selection;
    if (selection.kind === 'row') {
      return design.rows.some((r) => r.id === selection.id) ? selection : null;
    }
    if (selection.kind === 'column') {
      return design.rows.some((r) => r.columns.some((c) => c.id === selection.id))
        ? selection
        : null;
    }
    return findBlock(design, selection.id) ? selection : null;
  }

  /** Commit a field edit, refusing one that would leave a design that cannot be opened again. */
  private commitEdit(next: Design, opts?: DetailsPatchOptions): void {
    parseDesign(next);
    this.commit(next, { coalesceKey: opts?.coalesceKey });
  }

  private commit(
    nextDesign: Design,
    opts: { selected?: Selection | null; coalesceKey?: string } = {},
  ): void {
    const previous = this.state.design;
    const now = this.now();
    const key = opts.coalesceKey;
    const canCoalesce =
      key !== undefined &&
      this.lastCoalesce !== null &&
      this.lastCoalesce.key === key &&
      now - this.lastCoalesce.time <= 1000 &&
      this.undoStack.length > 0;

    if (!canCoalesce) {
      this.undoStack.push({
        design: previous,
        selected: this.state.selected,
        activeDesignId: this.state.activeDesignId ?? null,
      });
      if (this.undoStack.length > 100) this.undoStack.shift();
    }
    this.redoStack = [];
    if (key !== undefined) {
      this.lastCoalesce = { key, time: now };
    } else {
      this.lastCoalesce = null;
    }

    const previousSelection = this.state.selected;
    const selection = opts.selected !== undefined ? opts.selected : this.state.selected;
    this.state = {
      ...this.state,
      design: nextDesign,
      selected: this.resolveSelection(selection, nextDesign),
    };
    this.emit();
    if (previous !== nextDesign) {
      this.emitEvent('change', { design: nextDesign, previousDesign: previous });
    }
    if (!this.sameSelection(previousSelection, this.state.selected)) {
      this.emitEvent('selectionChange', {
        previousSelection,
        selected: this.state.selected,
      });
    }
  }

  private requireDesignStore() {
    if (!this.options.designStore) throw new Error('No design store configured');
    return this.options.designStore;
  }

  private requireSavedRowStore() {
    if (!this.options.savedRowStore) throw new Error('No saved row store configured');
    return this.options.savedRowStore;
  }

  private requireSavedBlockStore() {
    if (!this.options.savedBlockStore) throw new Error('No saved block store configured');
    return this.options.savedBlockStore;
  }

  private requireTemplateStore() {
    if (!this.options.templateStore) throw new Error('No template store configured');
    return this.options.templateStore;
  }

  private normalizeSaveName(name: string, fallback: string, kind: SavedContentKind): string {
    const trimmed = name.trim();
    if (!trimmed) return cleanContentName('', fallback);
    const error = validateContentName(trimmed, kind);
    if (error) throw new Error(error);
    return trimmed;
  }

  // --- Selection & preview -------------------------------------------------

  select(selection: Selection | null): void {
    const previousSelection = this.state.selected;
    this.state = {
      ...this.state,
      selected: this.resolveSelection(selection, this.state.design),
    };
    this.emit();
    if (!this.sameSelection(previousSelection, this.state.selected)) {
      this.emitEvent('selectionChange', {
        previousSelection,
        selected: this.state.selected,
      });
    }
  }

  setPreviewMode(mode: PreviewMode): void {
    this.state = { ...this.state, previewMode: mode };
    this.emit();
  }

  // --- Rows & columns ------------------------------------------------------

  addRow(columnCount = 1, index?: number): Row {
    const row = applyRowDefaults(
      createRow(this.idGenerator('row'), columnCount),
      this.config.defaults,
      this.getBrandKit(),
    );
    const next = addRowToDesign(this.state.design, row, index);
    this.assertDesignRestrictions(next);
    this.commit(next, { selected: { kind: 'row', id: row.id } });
    return row;
  }

  removeRow(rowId: string): void {
    this.commit(removeRowFromDesign(this.state.design, rowId));
  }

  moveRow(rowId: string, toIndex: number): void {
    this.commit(moveRowInDesign(this.state.design, rowId, toIndex));
  }

  updateRow(rowId: string, patch: Partial<Omit<Row, 'id' | 'columns'>>, opts?: DetailsPatchOptions): void {
    this.commitEdit(updateRowInDesign(this.state.design, rowId, patch), opts);
  }

  updateColumn(
    rowId: string,
    columnId: string,
    patch: Partial<Omit<Column, 'id' | 'blocks'>>,
    opts?: DetailsPatchOptions,
  ): void {
    const design = deepClone(this.state.design);
    const column = design.rows.find((r) => r.id === rowId)?.columns.find((c) => c.id === columnId);
    if (column) Object.assign(column, deepClone(patch));
    this.commitEdit(design, opts);
  }

  /** Set the order columns stack on mobile (desktop column order is unchanged). */
  setMobileColumnOrder(
    rowId: string,
    orderedColumnIds: string[],
    opts?: DetailsPatchOptions,
  ): void {
    this.commit(setMobileColumnOrderInDesign(this.state.design, rowId, orderedColumnIds), {
      coalesceKey: opts?.coalesceKey,
    });
  }

  setRowColumnCount(
    rowId: string,
    columnCount: number,
    widths?: number[],
    opts?: DetailsPatchOptions,
  ): void {
    const current = this.state.design.rows.find((row) => row.id === rowId);
    if (!current) throw new Error(`Row not found: ${rowId}`);
    const count = Math.max(1, Math.min(4, Math.floor(columnCount)));
    if (current.columns.length === count && (!widths || widths.length !== count)) return;
    const columnIds = Array.from({ length: count }, (_, index) =>
      index < current.columns.length ? current.columns[index]!.id : this.idGenerator('col'),
    );
    const next = setRowColumnCountInDesign(this.state.design, rowId, count, widths, columnIds);
    const existingIds = new Set(current.columns.map((column) => column.id));
    const brand = this.getBrandKit();
    for (const row of next.rows) {
      for (const column of row.columns) {
        if (existingIds.has(column.id)) continue;
        column.padding = {
          top: brand.columnPadding,
          right: brand.columnPadding,
          bottom: brand.columnPadding,
          left: brand.columnPadding,
        };
      }
    }
    this.assertDesignRestrictions(next);
    const currentSelection = this.state.selected;
    const selected =
      currentSelection?.kind === 'column' &&
      !next.rows.some((row) => row.columns.some((column) => column.id === currentSelection.id))
        ? { kind: 'row' as const, id: rowId }
        : undefined;
    this.commit(next, { coalesceKey: opts?.coalesceKey, ...(selected ? { selected } : {}) });
  }

  resizeColumn(rowId: string, columnIndex: number, width: number, opts?: DetailsPatchOptions): void {
    const row = this.state.design.rows.find((r) => r.id === rowId);
    if (!row) throw new Error(`Row not found: ${rowId}`);
    if (row.columns.length < 2) return;
    const target = row.columns[columnIndex];
    if (!target) throw new Error(`Column index out of range: ${columnIndex}`);
    const clamped = Math.max(10, Math.min(90, width));
    const remaining = 100 - clamped;
    const others = row.columns.filter((_, i) => i !== columnIndex);
    const otherSum = others.reduce((sum, c) => sum + c.width, 0) || others.length;
    const widths = row.columns.map((column, i) => {
      if (i === columnIndex) return clamped;
      return (column.width / otherSum) * remaining;
    });
    this.commit(setColumnWidths(this.state.design, rowId, widths), { coalesceKey: opts?.coalesceKey });
  }

  // --- Blocks --------------------------------------------------------------

  addBlock(type: BuiltInBlockType | `custom:${string}` | string, target?: BlockTarget, index?: number): Block {
    if (type.startsWith('custom:') && this.config.restrictions.allowCustomTools === false) {
      throw new Error('Custom tools are not allowed');
    }
    if (!isBlockTypeAllowed(this.config.restrictions, type)) {
      throw new Error(`Block type not allowed: ${type}`);
    }
    const id = this.idGenerator('block');
    let block: Block;
    if (type.startsWith('custom:')) {
      const name = type.slice('custom:'.length);
      const tool = this.tools.get(name);
      if (!tool) throw new Error(`Unknown custom tool: ${name}`);
      block = tool.create(id);
      if (block.type === 'custom') {
        block.data = applyCustomFieldDefaults(tool, block.data ?? {});
      }
      if (!block.padding) block.padding = { ...ZERO_PADDING };
      if (!block.backgroundColor) block.backgroundColor = 'transparent';
    } else {
      block = createBlock(type as BuiltInBlockType, id);
    }
    block = applyBlockDefaults(block, this.config.defaults, this.getBrandKit());

    const design = this.state.design;
    let resolved: BlockTarget | undefined = target;
    if (!resolved) {
      if (this.state.selected?.kind === 'block') {
        const found = findBlock(design, this.state.selected.id);
        if (found) {
          resolved = { rowId: found.row.id, columnId: found.column.id, index: found.index + 1 };
        }
      } else if (this.state.selected?.kind === 'row') {
        const selectedRowId = this.state.selected.id;
        const row = design.rows.find((r) => r.id === selectedRowId);
        const col = row?.columns[0];
        if (row && col) resolved = { rowId: row.id, columnId: col.id };
      } else if (this.state.selected?.kind === 'column') {
        const columnId = this.state.selected.id;
        for (const row of design.rows) {
          const column = row.columns.find((c) => c.id === columnId);
          if (column) {
            resolved = { rowId: row.id, columnId: column.id };
            break;
          }
        }
      }
      if (!resolved) {
        const lastRow = design.rows[design.rows.length - 1];
        const col = lastRow?.columns[0];
        if (lastRow && col) resolved = { rowId: lastRow.id, columnId: col.id };
      }
    }

    if (!resolved) {
      const row = applyRowDefaults(createRow(this.idGenerator('row'), 1), this.config.defaults);
      let next = addRowToDesign(design, row);
      const col = row.columns[0]!;
      next = addBlockToDesign(next, { rowId: row.id, columnId: col.id }, block, 0);
      this.assertDesignRestrictions(next);
      this.commit(next, { selected: { kind: 'block', id: block.id } });
      return block;
    }

    const next = addBlockToDesign(design, resolved, block, index);
    this.assertDesignRestrictions(next);
    this.commit(next, { selected: { kind: 'block', id: block.id } });
    return block;
  }

  updateBlock(blockId: string, patch: Partial<Block> | Record<string, unknown>, opts?: DetailsPatchOptions): void {
    const next = updateBlockInDesign(this.state.design, blockId, patch);
    this.assertDesignRestrictions(next);
    this.commitEdit(next, opts);
  }

  removeBlock(blockId: string): void {
    this.commit(removeBlockFromDesign(this.state.design, blockId));
  }

  moveBlock(blockId: string, target: BlockTarget): void {
    const next = moveBlockInDesign(this.state.design, blockId, target);
    this.assertDesignRestrictions(next);
    this.commit(next);
  }

  duplicateBlock(blockId: string): Block | null {
    const source = findBlock(this.state.design, blockId);
    if (!source) return null;
    const newId = this.idGenerator('block');
    const next = duplicateBlockInDesign(this.state.design, blockId, newId);
    this.assertDesignRestrictions(next);
    const copy = findBlock(next, newId)?.block ?? null;
    this.commit(next, { selected: { kind: 'block', id: newId } });
    return copy;
  }

  // --- Design-level --------------------------------------------------------

  updateBody(patch: Partial<BodySettings>, opts?: DetailsPatchOptions): void {
    this.commitEdit(updateBodyInDesign(this.state.design, patch), opts);
  }

  setDesignName(name: string, opts?: DetailsPatchOptions): void {
    this.commit(setDesignName(this.state.design, name), { coalesceKey: opts?.coalesceKey });
  }

  setMergeTags(tags: string[]): void {
    this.commit(setMergeTagsInDesign(this.state.design, tags));
  }

  setDesign(design: Design): void {
    const parsed = parseDesign(design);
    this.assertDesignRestrictions(parsed);
    const previousDesign = this.state.design;
    const previousSelection = this.state.selected;
    this.undoStack = [];
    this.redoStack = [];
    this.lastCoalesce = null;
    this.state = {
      ...this.state,
      design: parsed,
      selected: null,
      activeDesignId: null,
    };
    this.emit();
    if (previousDesign !== parsed) {
      this.emitEvent('change', { design: parsed, previousDesign });
    }
    if (!this.sameSelection(previousSelection, null)) {
      this.emitEvent('selectionChange', { previousSelection, selected: null });
    }
  }

  /**
   * Replace the current design while keeping the previous design on the undo
   * stack. Use this for user-initiated replacements (new, template, import,
   * restore) so current work can be recovered via undo.
   */
  replaceDesign(design: Design): void {
    const parsed = parseDesign(design);
    this.assertDesignRestrictions(parsed);
    const previousDesign = this.state.design;
    const previousSelection = this.state.selected;
    this.undoStack.push({
      design: previousDesign,
      selected: previousSelection,
      activeDesignId: this.state.activeDesignId ?? null,
    });
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.lastCoalesce = null;
    this.state = {
      ...this.state,
      design: parsed,
      selected: null,
    };
    this.emit();
    if (previousDesign !== parsed) {
      this.emitEvent('change', { design: parsed, previousDesign });
    }
    if (!this.sameSelection(previousSelection, null)) {
      this.emitEvent('selectionChange', { previousSelection, selected: null });
    }
  }

  // --- History -------------------------------------------------------------

  undo(): void {
    const previous = this.undoStack.pop();
    if (!previous) return;
    const previousDesign = this.state.design;
    const previousSelection = this.state.selected;
    this.redoStack.push({
      design: previousDesign,
      selected: previousSelection,
      activeDesignId: this.state.activeDesignId ?? null,
    });
    this.lastCoalesce = null;
    this.state = {
      ...this.state,
      design: previous.design,
      selected: this.resolveSelection(previous.selected, previous.design),
      activeDesignId: previous.activeDesignId ?? null,
    };
    this.emit();
    this.emitEvent('change', { design: previous.design, previousDesign });
    if (!this.sameSelection(previousSelection, this.state.selected)) {
      this.emitEvent('selectionChange', {
        previousSelection,
        selected: this.state.selected,
      });
    }
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    const previousDesign = this.state.design;
    const previousSelection = this.state.selected;
    this.undoStack.push({
      design: previousDesign,
      selected: previousSelection,
      activeDesignId: this.state.activeDesignId ?? null,
    });
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.lastCoalesce = null;
    this.state = {
      ...this.state,
      design: next.design,
      selected: this.resolveSelection(next.selected, next.design),
      activeDesignId: next.activeDesignId ?? null,
    };
    this.emit();
    this.emitEvent('change', { design: next.design, previousDesign });
    if (!this.sameSelection(previousSelection, this.state.selected)) {
      this.emitEvent('selectionChange', {
        previousSelection,
        selected: this.state.selected,
      });
    }
  }

  // --- Serialization -------------------------------------------------------

  exportJson(options: JsonExportOptions = {}): string {
    return JSON.stringify(this.state.design, null, options.minify ? undefined : 2);
  }

  importJson(json: string): void {
    const design = parseDesignJson(json);
    this.replaceDesign(design);
  }

  private customRenderers(): Record<string, (block: CustomBlock) => string> {
    const customRenderers: Record<string, (block: CustomBlock) => string> = {};
    for (const [name, tool] of this.tools) {
      if (tool.render) customRenderers[name] = tool.render;
    }
    return customRenderers;
  }

  exportHtml(options: RenderEmailOptions = {}): string {
    return renderEmailHtml(this.state.design, {
      customRenderers: this.customRenderers(),
      customTools: this.listTools(),
      assetBaseUrl: this.config.assetBaseUrl,
      countdownImageUrl: this.config.countdownImageUrl,
      ...options,
      displayMode: options.displayMode ?? this.getDisplayMode(),
    });
  }

  exportText(options: RenderEmailOptions = {}): string {
    return renderEmailText(this.state.design, {
      customRenderers: this.customRenderers(),
      customTools: this.listTools(),
      ...options,
      displayMode: options.displayMode ?? this.getDisplayMode(),
    });
  }

  hasSendTestPort(): boolean {
    return Boolean(this.options.sendTestPort);
  }

  async sendTestEmail(to: string, options: RenderEmailOptions = {}): Promise<void> {
    const port = this.options.sendTestPort;
    if (!port) throw new Error('No send test port configured');
    const recipient = to.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      throw new Error('Enter a valid email address');
    }
    const subject =
      options.title?.trim() ||
      this.state.design.body.pageTitle?.trim() ||
      this.state.design.name?.trim() ||
      'Email preview';
    await port.send({
      to: recipient,
      subject,
      html: this.exportHtml(options),
      text: this.exportText(options),
      design: deepClone(this.state.design),
    });
  }

  audit(options: AuditOptions = {}): AuditIssue[] {
    return auditDesign(this.state.design, {
      validators: options.validators ?? this.options.auditValidators,
      customTools: this.tools.size > 0 ? this.listTools() : options.customTools,
      displayMode: options.displayMode ?? this.getDisplayMode(),
    });
  }

  // --- Persistence ports ---------------------------------------------------

  async saveDesign(): Promise<void> {
    const designStore = this.options.designStore;
    const library = this.options.designLibrary;
    const activeId = this.state.activeDesignId ?? null;
    if (!designStore && !(library && activeId)) throw new Error('No design store configured');
    const snapshot = deepClone(this.state.design);
    if (designStore) await designStore.save(deepClone(snapshot));
    if (library && activeId) {
      const item = await library.save(activeId, deepClone(snapshot));
      this.emitEvent('designSave', { id: activeId, item });
    }
    this.emitEvent('save', { design: snapshot });
  }

  async loadDesign(): Promise<void> {
    const stored = await this.requireDesignStore().load();
    if (!stored) {
      this.setDesign(this.createDefaultDesign());
      this.emitEvent('load', { design: deepClone(this.state.design) });
      return;
    }
    let design: Design;
    try {
      design = parseDesign(stored);
    } catch (error) {
      if (error instanceof DesignValidationError) throw error;
      throw new DesignValidationError(String(error));
    }
    this.assertDesignRestrictions(design);
    this.commit(design, { selected: null });
    this.emitEvent('load', { design: deepClone(this.state.design) });
  }

  async clearSavedDesign(): Promise<void> {
    await this.requireDesignStore().clear();
  }

  // --- Design library (multi-draft) ---------------------------------------

  hasDesignLibrary(): boolean {
    return Boolean(this.options.designLibrary);
  }

  getActiveDesignId(): string | null {
    return this.state.activeDesignId ?? null;
  }

  private requireDesignLibrary(): DesignLibraryPort {
    if (!this.options.designLibrary) throw new Error('No design library configured');
    return this.options.designLibrary;
  }

  private updateActiveDesignId(id: string | null): void {
    if ((this.state.activeDesignId ?? null) === id) return;
    this.state = { ...this.state, activeDesignId: id };
    this.emit();
  }

  /** Detach the canvas from the active library draft (for blank/new designs). */
  detachDesign(): void {
    this.updateActiveDesignId(null);
  }

  async listDesigns(query?: DesignLibraryQuery): Promise<DesignLibraryItem[]> {
    return this.options.designLibrary ? this.options.designLibrary.list(query) : [];
  }

  async createDesign(name: string, design?: Design): Promise<DesignLibraryItem> {
    const library = this.requireDesignLibrary();
    const base = design ?? this.state.design;
    const clean = cleanDesignName(name, base.name);
    const prepared = setDesignName(deepClone(base), clean);
    const item = await library.create(clean, prepared);
    this.emitEvent('designCreate', { item });
    return item;
  }

  async saveDesignAs(name: string): Promise<DesignLibraryItem> {
    const library = this.requireDesignLibrary();
    const clean = cleanDesignName(name, this.state.design.name);
    const currentName = this.state.design.name;
    const prepared = setDesignName(deepClone(this.state.design), clean);
    const item = await library.create(clean, prepared);
    if (clean !== currentName) this.setDesignName(clean);
    this.updateActiveDesignId(item.id);
    this.emitEvent('designCreate', { item });
    return item;
  }

  async openDesign(id: string): Promise<Design> {
    const library = this.requireDesignLibrary();
    const stored = await library.load(id);
    if (!stored) throw new Error(`Design not found: ${id}`);
    let design: Design;
    try {
      design = parseDesign(stored);
    } catch (error) {
      if (error instanceof DesignValidationError) throw error;
      throw new DesignValidationError(String(error));
    }
    this.replaceDesign(deepClone(design));
    this.updateActiveDesignId(id);
    const opened = deepClone(this.state.design);
    this.emitEvent('designOpen', { id, design: opened });
    return opened;
  }

  async renameDesign(id: string, name: string): Promise<DesignLibraryItem> {
    const error = validateDesignName(name);
    if (error) throw new Error(error);
    const library = this.requireDesignLibrary();
    const item = await library.rename(id, name);
    if ((this.state.activeDesignId ?? null) === id && this.state.design.name !== item.name) {
      this.setDesignName(item.name);
    }
    this.emitEvent('designRename', { item });
    return item;
  }

  async duplicateDesign(id: string, name?: string): Promise<DesignLibraryItem> {
    const library = this.requireDesignLibrary();
    let clean: string | undefined;
    if (name !== undefined) {
      const error = validateDesignName(name);
      if (error) throw new Error(error);
      clean = name.trim();
    }
    const item = await library.duplicate(id, clean);
    this.emitEvent('designDuplicate', { item });
    return item;
  }

  async deleteDesign(id: string): Promise<void> {
    const library = this.requireDesignLibrary();
    await library.remove(id);
    if ((this.state.activeDesignId ?? null) === id) this.updateActiveDesignId(null);
    this.emitEvent('designDelete', { id });
  }

  private requireVersionStore() {
    if (!this.options.versionStore) throw new Error('No version store configured');
    return this.options.versionStore;
  }

  async saveVersion(name = ''): Promise<DesignVersion> {
    const store = this.requireVersionStore();
    const version: DesignVersion = {
      id: this.idGenerator('version'),
      name: name.trim() || 'Untitled version',
      design: deepClone(this.state.design),
      createdAt: this.now(),
    };
    await store.save(deepClone(version));
    this.emitEvent('versionCreate', { version });
    return version;
  }

  async listVersions(query: VersionHistoryQuery = {}): Promise<DesignVersion[]> {
    if (!this.options.versionStore) return [];
    const versions = await this.options.versionStore.list();
    const search = query.search?.trim().toLowerCase();
    if (!search) return versions;
    return versions.filter(
      (version) =>
        version.name.toLowerCase().includes(search) ||
        (version.design.name ?? '').toLowerCase().includes(search),
    );
  }

  async renameVersion(versionId: string, name: string): Promise<DesignVersion> {
    const store = this.requireVersionStore();
    const versions = await store.list();
    const existing = versions.find((item) => item.id === versionId);
    if (!existing) throw new Error(`Version not found: ${versionId}`);
    const updated: DesignVersion = {
      ...deepClone(existing),
      name: name.trim() || 'Untitled version',
    };
    await store.save(deepClone(updated));
    this.emitEvent('versionRename', { version: updated });
    return updated;
  }

  async restoreVersion(versionId: string): Promise<DesignVersion> {
    const store = this.requireVersionStore();
    const versions = await store.list();
    const version = versions.find((item) => item.id === versionId);
    if (!version) throw new Error(`Version not found: ${versionId}`);
    const snapshot: DesignVersion = {
      id: this.idGenerator('version'),
      name: `Auto-snapshot before restoring “${version.name}”`,
      design: deepClone(this.state.design),
      createdAt: this.now(),
      auto: true,
    };
    await store.save(deepClone(snapshot));
    this.emitEvent('versionCreate', { version: snapshot });
    this.replaceDesign(deepClone(version.design));
    this.emitEvent('versionRestore', { version });
    return version;
  }

  async deleteVersion(versionId: string): Promise<void> {
    await this.requireVersionStore().remove(versionId);
    this.emitEvent('versionDelete', { versionId });
  }

  async saveRow(name: string, rowId?: string): Promise<SavedRow> {
    let id = rowId;
    if (!id && this.state.selected?.kind === 'row') id = this.state.selected.id;
    if (!id && this.state.selected?.kind === 'block') {
      id = findBlock(this.state.design, this.state.selected.id)?.row.id;
    }
    if (!id) throw new Error('Select a row to save');
    const row = this.state.design.rows.find((r) => r.id === id);
    if (!row) throw new Error(`Row not found: ${id}`);
    const saved: SavedRow = {
      id: this.idGenerator('saved-row'),
      name: this.normalizeSaveName(name, 'Untitled row', 'row'),
      row: deepClone(row),
      createdAt: this.now(),
    };
    await this.requireSavedRowStore().save(deepClone(saved));
    return saved;
  }

  async listSavedRows(): Promise<SavedRow[]> {
    return this.options.savedRowStore ? this.options.savedRowStore.list() : [];
  }

  async insertSavedRow(savedRowId: string, index?: number): Promise<Row> {
    const rows = await this.requireSavedRowStore().list();
    const saved = rows.find((r) => r.id === savedRowId);
    if (!saved) throw new Error(`Saved row not found: ${savedRowId}`);
    const row = cloneRowWithNewIds(saved.row, this.idGenerator);
    const next = addRowToDesign(this.state.design, row, index);
    this.assertDesignRestrictions(next);
    this.commit(next, { selected: { kind: 'row', id: row.id } });
    return row;
  }

  async renameSavedRow(savedRowId: string, name: string): Promise<SavedRow> {
    const error = validateContentName(name, 'row');
    if (error) throw new Error(error);
    const store = this.requireSavedRowStore();
    const rows = await store.list();
    const existing = rows.find((item) => item.id === savedRowId);
    if (!existing) throw new Error(`Saved row not found: ${savedRowId}`);
    const updated: SavedRow = {
      ...deepClone(existing),
      name: cleanContentName(name, existing.name),
    };
    await store.save(deepClone(updated));
    return updated;
  }

  async duplicateSavedRow(savedRowId: string, name?: string): Promise<SavedRow> {
    let explicit: string | undefined;
    if (name !== undefined) {
      const error = validateContentName(name, 'row');
      if (error) throw new Error(error);
      explicit = name.trim();
    }
    const store = this.requireSavedRowStore();
    const rows = await store.list();
    const source = rows.find((item) => item.id === savedRowId);
    if (!source) throw new Error(`Saved row not found: ${savedRowId}`);
    const copyName = explicit ?? cleanContentName(`${source.name} (copy)`, 'Untitled row copy');
    const copy: SavedRow = {
      id: this.idGenerator('saved-row'),
      name: copyName,
      row: deepClone(source.row),
      createdAt: this.now(),
    };
    await store.save(deepClone(copy));
    return copy;
  }

  async deleteSavedRow(savedRowId: string): Promise<void> {
    await this.requireSavedRowStore().remove(savedRowId);
  }

  async saveBlock(name: string, blockId?: string): Promise<SavedBlock> {
    let id = blockId;
    if (!id && this.state.selected?.kind === 'block') id = this.state.selected.id;
    if (!id) throw new Error('Select a block to save');
    const found = findBlock(this.state.design, id);
    if (!found) throw new Error(`Block not found: ${id}`);
    const saved: SavedBlock = {
      id: this.idGenerator('saved-block'),
      name: this.normalizeSaveName(name, 'Untitled block', 'block'),
      block: deepClone(found.block),
      createdAt: this.now(),
    };
    await this.requireSavedBlockStore().save(deepClone(saved));
    return saved;
  }

  async listSavedBlocks(): Promise<SavedBlock[]> {
    return this.options.savedBlockStore ? this.options.savedBlockStore.list() : [];
  }

  async insertSavedBlock(savedBlockId: string, target?: BlockTarget): Promise<Block> {
    const blocks = await this.requireSavedBlockStore().list();
    const saved = blocks.find((block) => block.id === savedBlockId);
    if (!saved) throw new Error(`Saved block not found: ${savedBlockId}`);
    const copy = deepClone(saved.block);
    copy.id = this.idGenerator('block');

    let destination: BlockTarget;
    if (target) {
      destination = target;
    } else if (this.state.selected?.kind === 'block') {
      const selected = findBlock(this.state.design, this.state.selected.id);
      if (!selected) throw new Error('Select a block or row to insert saved block');
      destination = {
        rowId: selected.row.id,
        columnId: selected.column.id,
        index: selected.index + 1,
      };
    } else if (this.state.selected?.kind === 'row') {
      const rowId = this.state.selected.id;
      const row = this.state.design.rows.find((item) => item.id === rowId);
      const column = row?.columns[0];
      if (!column) throw new Error('Select a block or row to insert saved block');
      destination = {
        rowId: row.id,
        columnId: column.id,
        index: column.blocks.length,
      };
    } else {
      const row = applyRowDefaults(createRow(this.idGenerator('row'), 1), this.config.defaults);
      const base = addRowToDesign(this.state.design, row);
      destination = { rowId: row.id, columnId: row.columns[0]!.id, index: 0 };
      const next = addBlockToDesign(base, destination, copy);
      this.assertDesignRestrictions(next);
      this.commit(next, { selected: { kind: 'block', id: copy.id } });
      return copy;
    }
    const next = addBlockToDesign(this.state.design, destination, copy);
    this.assertDesignRestrictions(next);
    this.commit(next, { selected: { kind: 'block', id: copy.id } });
    return copy;
  }

  async renameSavedBlock(savedBlockId: string, name: string): Promise<SavedBlock> {
    const error = validateContentName(name, 'block');
    if (error) throw new Error(error);
    const store = this.requireSavedBlockStore();
    const blocks = await store.list();
    const existing = blocks.find((item) => item.id === savedBlockId);
    if (!existing) throw new Error(`Saved block not found: ${savedBlockId}`);
    const updated: SavedBlock = {
      ...deepClone(existing),
      name: cleanContentName(name, existing.name),
    };
    await store.save(deepClone(updated));
    return updated;
  }

  async duplicateSavedBlock(savedBlockId: string, name?: string): Promise<SavedBlock> {
    let explicit: string | undefined;
    if (name !== undefined) {
      const error = validateContentName(name, 'block');
      if (error) throw new Error(error);
      explicit = name.trim();
    }
    const store = this.requireSavedBlockStore();
    const blocks = await store.list();
    const source = blocks.find((item) => item.id === savedBlockId);
    if (!source) throw new Error(`Saved block not found: ${savedBlockId}`);
    const copyName = explicit ?? cleanContentName(`${source.name} (copy)`, 'Untitled block copy');
    const copy: SavedBlock = {
      id: this.idGenerator('saved-block'),
      name: copyName,
      block: deepClone(source.block),
      createdAt: this.now(),
    };
    await store.save(deepClone(copy));
    return copy;
  }

  async deleteSavedBlock(savedBlockId: string): Promise<void> {
    await this.requireSavedBlockStore().remove(savedBlockId);
  }

  async listTemplates(): Promise<Template[]> {
    const builtIn = cloneStarterTemplates();
    if (!this.options.templateStore) return builtIn;
    const custom = await this.options.templateStore.list();
    return [...builtIn, ...custom];
  }

  async saveTemplate(name: string, design?: Design): Promise<Template> {
    const template: Template = {
      id: this.idGenerator('template'),
      name: this.normalizeSaveName(name, 'Untitled template', 'template'),
      design: deepClone(design ?? this.state.design),
    };
    await this.requireTemplateStore().save(deepClone(template));
    return template;
  }

  async renameTemplate(templateId: string, name: string): Promise<Template> {
    const error = validateContentName(name, 'template');
    if (error) throw new Error(error);
    if (cloneStarterTemplates().some((template) => template.id === templateId)) {
      throw new Error('Built-in templates cannot be modified');
    }
    const store = this.requireTemplateStore();
    const templates = await store.list();
    const existing = templates.find((template) => template.id === templateId);
    if (!existing) throw new Error(`Template not found: ${templateId}`);
    const updated: Template = {
      ...deepClone(existing),
      name: cleanContentName(name, existing.name),
    };
    await store.save(deepClone(updated));
    return updated;
  }

  async duplicateTemplate(templateId: string, name?: string): Promise<Template> {
    let explicit: string | undefined;
    if (name !== undefined) {
      const error = validateContentName(name, 'template');
      if (error) throw new Error(error);
      explicit = name.trim();
    }
    const store = this.requireTemplateStore();
    const stored = await store.list();
    const source =
      stored.find((template) => template.id === templateId) ??
      cloneStarterTemplates().find((template) => template.id === templateId);
    if (!source) throw new Error(`Template not found: ${templateId}`);
    const copyName =
      explicit ?? cleanContentName(`${source.name} (copy)`, 'Untitled template copy');
    const copy: Template = {
      id: this.idGenerator('template'),
      name: copyName,
      ...(source.description ? { description: source.description } : {}),
      design: setDesignName(deepClone(source.design), copyName),
    };
    await store.save(deepClone(copy));
    return copy;
  }

  loadTemplate(templateId: string): Promise<void>;

  loadTemplate(template: Template): void;

  async loadTemplate(input: string | Template): Promise<void> {
    if (typeof input === 'string') {
      const templates = await this.listTemplates();
      const template = templates.find((t) => t.id === input);
      if (!template) throw new Error(`Template not found: ${input}`);
      this.replaceDesign(template.design);
      return;
    }
    this.replaceDesign(input.design);
  }

  async deleteTemplate(templateId: string): Promise<void> {
    await this.requireTemplateStore().remove(templateId);
  }

  hasImageCropper(): boolean {
    return Boolean(
      this.options.imageCropper &&
        this.options.imageUploader &&
        this.config.restrictions.allowImageUpload !== false,
    );
  }

  /**
   * Cut a real copy of a cropped image, upload it and remember it on the block.
   * Returns `false` if there is nothing to cut or the block changed meanwhile.
   */
  async bakeImageCrop(blockId: string): Promise<boolean> {
    const cropper = this.options.imageCropper;
    if (!cropper || !this.hasImageCropper()) throw new Error('No image cropper configured');
    const current = () => {
      const block = findBlock(this.state.design, blockId)?.block;
      if (block?.type !== 'image') return null;
      const key = imageCropKey(this.state.design, block);
      return key ? { block, key } : null;
    };
    const before = current();
    if (!before) return false;
    const { block, key } = before;
    const { blob, width, height } = await cropper.crop(block.src, {
      frameWidth: imagePixelWidth(this.state.design, block),
      ...(block.height && block.height > 0 ? { frameHeight: block.height } : {}),
      crop: block.crop!,
    });
    const { url } = await this.uploadImage(blob);
    if (current()?.key !== key) return false;
    this.updateBlock(blockId, { croppedImage: { src: url, key, width, height } });
    return true;
  }

  /** The provider's thumbnail for a video link, falling back to the offline default. */
  async resolveVideoThumbnail(href: string): Promise<string> {
    const fallback = resolveVideoThumbnailForHref(href);
    if (!fallback) return '';
    try {
      const url = safeImageUrl((await this.options.videoThumbnails?.resolve(href)) ?? '');
      return url && url !== '#' ? url : fallback;
    } catch {
      return fallback;
    }
  }

  async uploadImage(file: Blob): Promise<UploadedImage> {
    if (this.config.restrictions.allowImageUpload === false) {
      throw new Error('Image uploads are disabled');
    }
    if (!this.options.imageUploader) throw new Error('No image uploader configured');
    return this.options.imageUploader.upload(file);
  }

  hasMediaLibrary(): boolean {
    return Boolean(this.options.mediaLibrary);
  }

  private requireMediaLibrary() {
    if (!this.options.mediaLibrary) throw new Error('No media library configured');
    return this.options.mediaLibrary;
  }

  async listMedia(query: MediaLibraryQuery = {}): Promise<MediaAsset[]> {
    return this.requireMediaLibrary().list(query);
  }

  async uploadMedia(file: Blob, options?: MediaUploadOptions): Promise<MediaAsset> {
    if (this.config.restrictions.allowImageUpload === false) {
      throw new Error('Image uploads are disabled');
    }
    return this.requireMediaLibrary().upload(file, options);
  }

  async deleteMedia(id: string): Promise<void> {
    await this.requireMediaLibrary().remove(id);
  }

  async getMediaStatus(): Promise<MediaLibraryStatus | null> {
    const port = this.options.mediaLibrary;
    if (!port?.status) return null;
    return port.status();
  }

  // --- Custom tools --------------------------------------------------------

  registerTool(tool: CustomToolDefinition): void {
    if (!tool.name || !/^[a-z0-9-]+$/i.test(tool.name)) {
      throw new Error('Custom tool name must contain only letters, numbers and dashes');
    }
    validateCustomToolDefinition(tool);
    if (this.tools.has(tool.name)) {
      throw new Error(`Custom tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
  }

  listTools(): CustomToolDefinition[] {
    return [...this.tools.values()];
  }
}
