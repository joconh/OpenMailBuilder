export type Align = 'left' | 'center' | 'right';
export type LinkTarget = '_blank' | '_self';
export type BorderStyle = 'solid' | 'dashed' | 'dotted';

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ZERO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 };

export type ConditionOperator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'lt'
  | 'exists'
  | 'notExists';

export interface DisplayCondition {
  field: string;
  operator: ConditionOperator;
  value?: string;
}

export interface ConditionalElement {
  condition?: DisplayCondition;
  hideOnDesktop?: boolean;
  hideOnMobile?: boolean;
}

export interface BoxStyle {
  borderWidth?: number;
  borderStyle?: BorderStyle;
  borderColor?: string;
  borderRadius?: number;
}

export interface LinkBehavior {
  target?: LinkTarget;
  noFollow?: boolean;
}

export interface TextBlock extends ConditionalElement, BoxStyle {
  id: string;
  type: 'text';
  content: string;
  color: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  align: Align;
  fontFamily?: string;
  backgroundColor?: string;
  padding: Padding;
}

export interface ImageBlock extends ConditionalElement, BoxStyle, LinkBehavior {
  id: string;
  type: 'image';
  src: string;
  alt: string;
  href: string;
  width: number;
  height?: number;
  align: Align;
  borderRadius: number;
  backgroundColor?: string;
  padding: Padding;
  caption?: string;
}

export interface ButtonBlock extends ConditionalElement, LinkBehavior {
  id: string;
  type: 'button';
  text: string;
  href: string;
  backgroundColor: string;
  color: string;
  fontSize: number;
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  height?: number;
  fullWidth?: boolean;
  borderRadius: number;
  align: Align;
  padding: Padding;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  fontWeight?: number;
}

export interface DividerBlock extends ConditionalElement {
  id: string;
  type: 'divider';
  color: string;
  thickness: number;
  width: number;
  align?: Align;
  backgroundColor?: string;
  padding: Padding;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
}

export type SocialNetwork =
  | 'website'
  | 'email'
  | 'facebook'
  | 'x'
  | 'instagram'
  | 'linkedin'
  | 'youtube'
  | 'vimeo'
  | 'tiktok'
  | 'pinterest'
  | 'whatsapp'
  | 'telegram'
  | 'github';

export interface SocialLink extends LinkBehavior {
  network: SocialNetwork;
  url: string;
  iconSrc?: string;
}

export interface SocialBlock extends ConditionalElement, BoxStyle {
  id: string;
  type: 'social';
  links: SocialLink[];
  align: Align;
  color: string;
  backgroundColor: string;
  fontSize: number;
  iconOnly?: boolean;
  iconSize?: number;
  iconSpacing?: number;
  iconRadius?: number;
  padding: Padding;
}

export type VideoBlockProvider = 'auto' | 'youtube' | 'vimeo' | 'custom';

export interface VideoBlock extends ConditionalElement, BoxStyle, LinkBehavior {
  id: string;
  type: 'video';
  thumbnailSrc: string;
  thumbnailAlt: string;
  href: string;
  provider?: VideoBlockProvider;
  width: number;
  height?: number;
  aspectRatio?: 'auto' | '16:9' | '4:3' | '1:1';
  align: Align;
  borderRadius: number;
  backgroundColor?: string;
  padding: Padding;
  showPlayIcon?: boolean;
  playIconColor?: string;
  playIconSize?: number;
  showProviderBadge?: boolean;
}

export interface MenuItem extends LinkBehavior {
  label: string;
  href: string;
}

export interface MenuBlock extends ConditionalElement, BoxStyle {
  id: string;
  type: 'menu';
  items: MenuItem[];
  align: Align;
  color: string;
  fontSize: number;
  fontWeight?: number;
  fontFamily?: string;
  letterSpacing?: number;
  itemSpacing?: number;
  backgroundColor?: string;
  padding: Padding;
}

export interface TableBlock extends ConditionalElement, BoxStyle {
  id: string;
  type: 'table';
  headers: string[];
  rows: string[][];
  headerRow?: boolean;
  headerBackgroundColor: string;
  headerColor: string;
  borderColor: string;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  cellPadding?: number;
  cellAlign?: Align;
  cellColor: string;
  backgroundColor?: string;
  fontSize: number;
  padding: Padding;
}

export interface SpacerBlock extends ConditionalElement {
  id: string;
  type: 'spacer';
  height: number;
  width?: number;
  backgroundColor?: string;
}

export interface HtmlBlock extends ConditionalElement, BoxStyle {
  id: string;
  type: 'html';
  content: string;
  backgroundColor?: string;
  padding: Padding;
}

export interface CustomBlock extends ConditionalElement {
  id: string;
  type: 'custom';
  name: string;
  label: string;
  html: string;
  data: Record<string, unknown>;
  backgroundColor?: string;
  padding?: Padding;
}

export type Block =
  | TextBlock
  | ImageBlock
  | ButtonBlock
  | DividerBlock
  | SpacerBlock
  | HtmlBlock
  | SocialBlock
  | VideoBlock
  | MenuBlock
  | TableBlock
  | CustomBlock;

export type BuiltInBlockType = Exclude<Block['type'], 'custom'>;

export interface Column extends ConditionalElement {
  id: string;
  width: number;
  backgroundColor: string;
  padding: Padding;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  blocks: Block[];
}

export interface Row extends ConditionalElement, BoxStyle {
  id: string;
  backgroundColor: string;
  padding: Padding;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  columns: Column[];
}

export interface BodySettings {
  backgroundColor: string;
  contentWidth: number;
  fontFamily: string;
  textColor: string;
  linkColor?: string;
  preheader?: string;
  lang?: string;
  pageTitle?: string;
}

export interface Design {
  schemaVersion: 1;
  name: string;
  body: BodySettings;
  rows: Row[];
  mergeTags: string[];
  /** Design-specific brand overrides layered over the editor configuration brand kit. */
  brand?: Partial<BrandKit>;
}

export interface BrandKit {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  linkColor: string;
  fontFamily: string;
  buttonTextColor: string;
  buttonBorderRadius: number;
  buttonFontSize: number;
  buttonFontWeight: number;
  contentWidth: number;
  rowPadding: number;
  columnPadding: number;
  blockPadding: number;
}

export type ResolvedBrandKit = Readonly<BrandKit>;

export type Selection =
  | { kind: 'design' }
  | { kind: 'row'; id: string }
  | { kind: 'column'; id: string }
  | { kind: 'block'; id: string };

export type PreviewMode = 'desktop' | 'mobile';

export interface EditorState {
  design: Design;
  selected: Selection | null;
  previewMode: PreviewMode;
  canUndo: boolean;
  canRedo: boolean;
  /** Draft id in the configured DesignLibraryPort, or null when detached. */
  activeDesignId?: string | null;
}

export interface BlockTarget {
  rowId: string;
  columnId: string;
  index?: number;
}

export interface SavedRow {
  id: string;
  name: string;
  row: Row;
  createdAt: number;
}

export interface SavedBlock {
  id: string;
  name: string;
  block: Block;
  createdAt: number;
}

export interface Template {
  id: string;
  name: string;
  description?: string;
  design: Design;
  builtIn?: boolean;
}

export interface DesignVersion {
  id: string;
  name: string;
  design: Design;
  createdAt: number;
  /** True for snapshots created automatically before restoring a version. */
  auto?: boolean;
}

export type DisplayMode = 'email' | 'web';

export type CustomFieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'color';

export interface CustomFieldOption {
  label: string;
  value: string;
}

export interface CustomToolField {
  key: string;
  label: string;
  type: CustomFieldType;
  defaultValue?: unknown;
  required?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  helpText?: string;
  options?: (string | CustomFieldOption)[];
}

export interface CustomToolGroup {
  title: string;
  position?: number;
  collapsed?: boolean;
  fields: CustomToolField[];
}

export interface CustomToolValidationIssue {
  code?: string;
  severity?: AuditSeverity;
  message: string;
}

export type CustomToolValidationResult =
  | string
  | CustomToolValidationIssue
  | (string | CustomToolValidationIssue)[]
  | null
  | undefined
  | void;

export interface CustomToolDefinition {
  name: string;
  label: string;
  icon?: string;
  supportedDisplayModes?: DisplayMode[];
  groups?: CustomToolGroup[];
  create: (id: string) => CustomBlock;
  render?: (block: CustomBlock) => string;
  validator?: (block: CustomBlock) => CustomToolValidationResult;
}

export interface UploadedImage {
  url: string;
  alt?: string;
}

export interface ImageUploadPort {
  upload(file: Blob): Promise<UploadedImage>;
}

export interface MediaAsset {
  id: string;
  url: string;
  name: string;
  alt?: string;
  width?: number;
  height?: number;
  size?: number;
  mimeType?: string;
  createdAt?: number;
}

export interface MediaLibraryQuery {
  search?: string;
  limit?: number;
  offset?: number;
}

export interface MediaUploadProgress {
  loaded: number;
  total?: number;
  percent?: number;
}

export interface MediaUploadOptions {
  signal?: AbortSignal;
  onProgress?: (progress: MediaUploadProgress) => void;
}

export interface MediaLibraryStatus {
  count?: number;
  usedBytes?: number;
  quotaBytes?: number;
  warning?: string;
}

export interface MediaLibraryPort {
  list(query?: MediaLibraryQuery): Promise<MediaAsset[]>;
  upload(file: Blob, options?: MediaUploadOptions): Promise<MediaAsset>;
  remove(id: string): Promise<void>;
  status?(): Promise<MediaLibraryStatus>;
}

export interface DesignStorePort {
  save(design: Design): Promise<void>;
  load(): Promise<Design | null>;
  clear(): Promise<void>;
}

export interface DesignLibraryItem {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  rowCount?: number;
  blockCount?: number;
}

export interface DesignLibraryQuery {
  search?: string;
  sort?: 'updated' | 'created' | 'name';
  limit?: number;
  offset?: number;
}

export interface DesignLibraryPort {
  list(query?: DesignLibraryQuery): Promise<DesignLibraryItem[]>;
  create(name: string, design: Design): Promise<DesignLibraryItem>;
  rename(id: string, name: string): Promise<DesignLibraryItem>;
  duplicate(id: string, name?: string): Promise<DesignLibraryItem>;
  remove(id: string): Promise<void>;
  load(id: string): Promise<Design | null>;
  save(id: string, design: Design): Promise<DesignLibraryItem>;
}

export interface VersionHistoryQuery {
  search?: string;
}

export interface SavedRowStorePort {
  list(): Promise<SavedRow[]>;
  save(row: SavedRow): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface SavedBlockStorePort {
  list(): Promise<SavedBlock[]>;
  save(block: SavedBlock): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface TemplateStorePort {
  list(): Promise<Template[]>;
  save(template: Template): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface VersionHistoryStorePort {
  list(): Promise<DesignVersion[]>;
  save(version: DesignVersion): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface TestEmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  design: Design;
}

export interface SendTestPort {
  send(message: TestEmailMessage): Promise<void>;
}

export interface ExportOptions {
  /** Collapse inter-tag HTML whitespace and omit JSON pretty-printing. Defaults to `false`. */
  minify?: boolean;
  /** Keep inline `style` attributes on rendered HTML. Defaults to `true`. */
  inlineStyles?: boolean;
  /** Wrap HTML output with a plain-text alternative in a multipart/alternative MIME message. Defaults to `false`. */
  includePlainText?: boolean;
}

export interface RenderEmailOptions extends ExportOptions {
  title?: string;
  lang?: string;
  preheader?: string;
  customRenderers?: Record<string, (block: CustomBlock) => string>;
  customTools?: CustomToolDefinition[];
  displayMode?: DisplayMode;
  mergeData?: Record<string, unknown>;
  /** Preview-only color translation. Exported emails default to `light`. */
  colorScheme?: 'light' | 'dark';
}

export interface JsonExportOptions {
  /** Omit indentation to emit compact JSON. Defaults to `false`. */
  minify?: boolean;
}

export interface ImportValidationResult {
  valid: boolean;
  design?: Design;
  error?: string;
  line?: number;
  column?: number;
  path?: string;
  bytes: number;
  rows?: number;
  columns?: number;
  blocks?: number;
  name?: string;
}

export type AuditSeverity = 'error' | 'warning' | 'info';

export interface AuditIssue {
  code: string;
  severity: AuditSeverity;
  message: string;
  rowId?: string;
  columnId?: string;
  blockId?: string;
}

export type AuditValidator = (design: Design) => AuditIssue[];

export interface AuditOptions {
  validators?: AuditValidator[];
  customTools?: CustomToolDefinition[];
  displayMode?: DisplayMode;
}

export interface EditorEventMap {
  change: { design: Design; previousDesign: Design };
  selectionChange: {
    selected: Selection | null;
    previousSelection: Selection | null;
  };
  save: { design: Design };
  load: { design: Design };
  versionCreate: { version: DesignVersion };
  versionRestore: { version: DesignVersion };
  versionDelete: { versionId: string };
  versionRename: { version: DesignVersion };
  designCreate: { item: DesignLibraryItem };
  designOpen: { id: string; design: Design };
  designSave: { id: string; item: DesignLibraryItem };
  designRename: { item: DesignLibraryItem };
  designDuplicate: { item: DesignLibraryItem };
  designDelete: { id: string };
}

export type EditorEventName = keyof EditorEventMap;

export type EditorEventHandler<K extends EditorEventName> = (
  payload: EditorEventMap[K],
) => void;

export type EditorTheme = 'light' | 'dark' | 'auto';

export interface EditorBranding {
  name?: string;
  logoUrl?: string;
  accentColor?: string;
  showBrand?: boolean;
}

export interface ColorGroup {
  name: string;
  colors: string[];
}

export interface EditorFont {
  name: string;
  family: string;
}

export type EditorFontInput = string | Partial<EditorFont> & { family: string };

export interface EditorMessages {
  blocks: string;
  rows: string;
  history: string;
  saved: string;
  templates: string;
  audit: string;
  undo: string;
  redo: string;
  desktop: string;
  mobile: string;
  preview: string;
  sendTest: string;
  exportHtml: string;
  plainText: string;
  json: string;
  import: string;
  save: string;
  load: string;
  new: string;
  blocksTitle: string;
  blocksHint: string;
  layouts: string;
  emailSettings: string;
  savedTitle: string;
  savedBlocksTitle: string;
  savedRowsTitle: string;
  templatesTitle: string;
  auditTitle: string;
  historyTitle: string;
  exportOptions: string;
  minifyOption: string;
  inlineStylesOption: string;
  includePlainTextOption: string;
  searchOutput: string;
  wrapLines: string;
  searchMatches: string;
  previousMatch: string;
  nextMatch: string;
  noMatches: string;
  matchOf: string;
  copyHtml: string;
  copyText: string;
  copyJson: string;
  downloadHtml: string;
  downloadEml: string;
  downloadText: string;
  downloadJson: string;
  close: string;
  exportedHtml: string;
  plainTextVersion: string;
  designJson: string;
  exportHtmlHint: string;
  exportTextHint: string;
  includePlainTextHint: string;
  importTitle: string;
  importHint: string;
  importFileLabel: string;
  importInputLabel: string;
  importSchemaGuide: string;
  importSchemaHint: string;
  importPreviewTitle: string;
  importPreviewFrameTitle: string;
  importValid: string;
  importInvalid: string;
  importApply: string;
  cancel: string;
  lineLabel: string;
  columnLabel: string;
  schemaVersionLabel: string;
  rowsSummary: string;
  columnsSummary: string;
  blocksSummary: string;
  bytesSummary: string;
  unreadableFile: string;
  invalidDesignJson: string;
}

export interface EditorLocalization {
  locale?: string;
  messages?: Partial<EditorMessages>;
  dictionaries?: Record<string, Partial<EditorMessages>>;
}

export interface EditorDefaults {
  body?: Partial<BodySettings>;
  row?: Partial<Pick<Row, 'backgroundColor' | 'padding'>>;
  blocks?: {
    [K in BuiltInBlockType]?: Partial<Extract<Block, { type: K }>>;
  };
  /** Brand defaults applied before explicit body/row/block defaults. */
  brandKit?: Partial<BrandKit>;
}

export interface EditorRestrictions {
  allowedBlocks?: string[];
  maxRows?: number;
  maxBlocksPerColumn?: number;
  allowCustomTools?: boolean;
  allowImageUpload?: boolean;
}

export interface EditorConfiguration {
  theme?: EditorTheme;
  branding?: EditorBranding;
  fonts?: EditorFontInput[];
  colorGroups?: ColorGroup[];
  localization?: EditorLocalization;
  restrictions?: EditorRestrictions;
  defaults?: EditorDefaults;
  /** Global brand defaults inherited by new designs, rows and blocks. */
  brandKit?: Partial<BrandKit>;
}

export interface ResolvedEditorConfiguration {
  theme: EditorTheme;
  branding: EditorBranding;
  fonts: EditorFont[];
  colorGroups: ColorGroup[];
  locale: string;
  messages: EditorMessages;
  restrictions: EditorRestrictions;
  defaults: EditorDefaults;
  /** Read-only resolved brand defaults from configuration. */
  brandKit: ResolvedBrandKit;
}

export interface EditorOptions {
  idGenerator?: (prefix: string) => string;
  now?: () => number;
  designStore?: DesignStorePort;
  designLibrary?: DesignLibraryPort;
  savedRowStore?: SavedRowStorePort;
  savedBlockStore?: SavedBlockStorePort;
  templateStore?: TemplateStorePort;
  versionStore?: VersionHistoryStorePort;
  imageUploader?: ImageUploadPort;
  mediaLibrary?: MediaLibraryPort;
  sendTestPort?: SendTestPort;
  initialDesign?: Design;
  auditValidators?: AuditValidator[];
  displayMode?: DisplayMode;
  config?: EditorConfiguration;
}
