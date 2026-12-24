export type Align = 'left' | 'center' | 'right';
export type LinkTarget = '_blank' | '_self';
export type BorderStyle = 'solid' | 'dashed' | 'dotted';
export type TextDirection = 'ltr' | 'rtl' | 'auto';
export type FontStyleValue = 'normal' | 'italic';
export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';
export type BackgroundImageSize = 'cover' | 'contain' | 'auto';
export type BackgroundImageRepeat = 'no-repeat' | 'repeat' | 'repeat-x' | 'repeat-y';
export type BackgroundImagePosition =
  | 'center'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top left'
  | 'top right'
  | 'bottom left'
  | 'bottom right';
export type BackgroundGradientType = 'linear' | 'radial';

export interface BackgroundImage {
  url: string;
  size?: BackgroundImageSize;
  repeat?: BackgroundImageRepeat;
  position?: BackgroundImagePosition;
}

export interface BackgroundGradientStop {
  color: string;
  /** Stop position as a percentage from 0 to 100. */
  position?: number;
}

export interface BackgroundGradient {
  type: BackgroundGradientType;
  /** Angle in degrees for linear gradients. Defaults to 180 (top to bottom). */
  angle?: number;
  stops: BackgroundGradientStop[];
}

export interface BackgroundStyle {
  backgroundImage?: BackgroundImage;
  backgroundGradient?: BackgroundGradient;
}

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

export interface TextBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'text';
  content: string;
  color: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  align: Align;
  fontFamily?: string;
  fontWeight?: number;
  textTransform?: TextTransform;
  fontStyle?: FontStyleValue;
  direction?: TextDirection;
  backgroundColor?: string;
  padding: Padding;
}

export type ImageCropFit = 'cover' | 'contain';

export interface ImageCrop {
  /** Crop aspect ratio (width / height). Omit to keep natural ratio or explicit height. */
  aspectRatio?: number;
  /** Crop to fill the frame or fit the whole image inside it. Defaults to cover. */
  fit?: ImageCropFit;
  /** Zoom factor between 1 and 4. Defaults to 1. */
  zoom?: number;
  /** Horizontal focal point percentage from left (0–100). Defaults to 50. */
  focalX?: number;
  /** Vertical focal point percentage from top (0–100). Defaults to 50. */
  focalY?: number;
}

export interface ImageBlock extends ConditionalElement, BoxStyle, LinkBehavior, BackgroundStyle {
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
  crop?: ImageCrop;
  /** A real cropped copy for mail apps that ignore CSS cropping. */
  croppedImage?: CroppedImage;
}

export interface CroppedImage {
  src: string;
  /** Identifies the source and crop settings the copy was cut from. */
  key: string;
  width: number;
  height: number;
}

/** What to cut from an image. Sizes are the displayed size in the email, in pixels. */
export interface ImageCropSpec {
  frameWidth: number;
  /** Omit to use the crop's aspect ratio, or else the image's own. */
  frameHeight?: number;
  crop: ImageCrop;
}

export interface ImageCropperPort {
  /** Cut the image at `src` and return the new file with its size. */
  crop(src: string, spec: ImageCropSpec): Promise<{ blob: Blob; width: number; height: number }>;
}

export type ButtonIconName =
  | 'arrow-right'
  | 'arrow-left'
  | 'calendar'
  | 'cart'
  | 'check'
  | 'chevron-right'
  | 'download'
  | 'email'
  | 'external'
  | 'heart'
  | 'link'
  | 'lock'
  | 'phone'
  | 'play'
  | 'search'
  | 'send'
  | 'star'
  | 'user';

export interface ButtonIcon {
  /** Built-in icon preset. */
  name?: ButtonIconName;
  /** Custom icon image URL. When safe, it takes precedence over the preset name. */
  src?: string;
  /** Where the icon appears relative to the label. Defaults to left. */
  position?: 'left' | 'right';
  /** Rendered square size in pixels. Defaults to 16. */
  size?: number;
  /** Space between icon and label in pixels. Defaults to 8. */
  gap?: number;
  /** Icon color for built-in presets. Defaults to the button text color. */
  color?: string;
}

export interface ButtonBlock extends ConditionalElement, LinkBehavior, BackgroundStyle {
  id: string;
  type: 'button';
  text: string;
  href: string;
  backgroundColor: string;
  color: string;
  fontSize: number;
  letterSpacing?: number;
  textTransform?: TextTransform;
  height?: number;
  fullWidth?: boolean;
  borderRadius: number;
  align: Align;
  padding: Padding;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  fontWeight?: number;
  fontFamily?: string;
  lineHeight?: number;
  fontStyle?: FontStyleValue;
  direction?: TextDirection;
  icon?: ButtonIcon;
}

export interface DividerBlock extends ConditionalElement, BackgroundStyle {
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
  /** Text shown for the link. Defaults to the network name. */
  label?: string;
}

export interface SocialBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'social';
  links: SocialLink[];
  align: Align;
  color: string;
  backgroundColor: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: number;
  letterSpacing?: number;
  textTransform?: TextTransform;
  lineHeight?: number;
  direction?: TextDirection;
  iconOnly?: boolean;
  iconSize?: number;
  iconSpacing?: number;
  iconRadius?: number;
  padding: Padding;
}

export type VideoBlockProvider = 'auto' | 'youtube' | 'vimeo' | 'custom';

export interface VideoBlock extends ConditionalElement, BoxStyle, LinkBehavior, BackgroundStyle {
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

export interface MenuBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'menu';
  items: MenuItem[];
  align: Align;
  color: string;
  fontSize: number;
  fontWeight?: number;
  fontFamily?: string;
  letterSpacing?: number;
  textTransform?: TextTransform;
  lineHeight?: number;
  fontStyle?: FontStyleValue;
  direction?: TextDirection;
  itemSpacing?: number;
  backgroundColor?: string;
  padding: Padding;
}

export interface TableBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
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
  fontFamily?: string;
  lineHeight?: number;
  fontWeight?: number;
  headerFontWeight?: number;
  letterSpacing?: number;
  textTransform?: TextTransform;
  direction?: TextDirection;
  padding: Padding;
}

export type CountdownUnit = 'days' | 'hours' | 'minutes' | 'seconds';

export interface CountdownBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'countdown';
  /** Target date/time as an ISO 8601 string. Date-time values without an offset are treated as UTC. */
  targetDate: string;
  /** IANA zone the deadline is written in, such as `America/Lima`. Defaults to UTC. */
  timeZone?: string;
  /** Units to display in canonical order. Defaults to all units. */
  units?: CountdownUnit[];
  /** Show unit labels beneath the values. Defaults to true. */
  showLabels?: boolean;
  daysLabel?: string;
  hoursLabel?: string;
  minutesLabel?: string;
  secondsLabel?: string;
  /** Message shown once the target date/time has passed. */
  completedText?: string;
  /**
   * What the email shows without a live timer address: a sentence with the deadline
   * (default), or a static timer with the time left at export.
   */
  emailDisplay?: 'text' | 'timer';
  /** Line shown in the email in place of a timer. `{date}` is the target in UTC. */
  deadlineText?: string;
  align: Align;
  color: string;
  labelColor?: string;
  backgroundColor?: string;
  cellBackgroundColor?: string;
  cellBorderColor?: string;
  cellBorderRadius?: number;
  cellPadding?: number;
  cellGap?: number;
  fontSize: number;
  labelFontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  labelFontWeight?: number;
  letterSpacing?: number;
  lineHeight?: number;
  direction?: TextDirection;
  padding: Padding;
}

export interface CardItem extends LinkBehavior {
  title: string;
  /** Destination for the image, title and button. */
  href: string;
  imageSrc?: string;
  imageAlt?: string;
  badge?: string;
  description?: string;
  /** Free-form so hosts can use any currency format or a merge tag. */
  price?: string;
  compareAtPrice?: string;
  buttonText?: string;
}

export interface CardsBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'cards';
  items: CardItem[];
  /** Cards per row, 1 to 4. */
  columns: number;
  gap?: number;
  /** Stack cards vertically on mobile. Defaults to true. */
  mobileStack?: boolean;
  align: Align;
  direction?: TextDirection;
  backgroundColor?: string;
  cardBackgroundColor?: string;
  cardBorderColor?: string;
  cardBorderRadius?: number;
  cardPadding?: number;
  /** Shared image ratio (width / height). Omit to keep each image's natural ratio. */
  imageAspectRatio?: number;
  fontFamily?: string;
  titleColor: string;
  titleFontSize: number;
  titleFontWeight?: number;
  textColor: string;
  textFontSize: number;
  priceColor?: string;
  badgeColor?: string;
  badgeBackgroundColor?: string;
  buttonColor?: string;
  buttonBackgroundColor?: string;
  buttonBorderRadius?: number;
  padding: Padding;
}

export interface SpacerBlock extends ConditionalElement, BackgroundStyle {
  id: string;
  type: 'spacer';
  height: number;
  width?: number;
  backgroundColor?: string;
}

export interface HtmlBlock extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  type: 'html';
  content: string;
  backgroundColor?: string;
  padding: Padding;
}

export interface CustomBlock extends ConditionalElement, BackgroundStyle {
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
  | CountdownBlock
  | CardsBlock
  | CustomBlock;

export type BuiltInBlockType = Exclude<Block['type'], 'custom'>;

export interface Column extends ConditionalElement, BackgroundStyle {
  id: string;
  width: number;
  backgroundColor: string;
  padding: Padding;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  /** 0-based order when the row stacks columns on mobile. Omit for desktop order. */
  mobileOrder?: number;
  blocks: Block[];
}

export interface Row extends ConditionalElement, BoxStyle, BackgroundStyle {
  id: string;
  backgroundColor: string;
  padding: Padding;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  /** Whether columns stack vertically on mobile. Defaults to true. */
  mobileStack?: boolean;
  columns: Column[];
}

export interface BodySettings extends BackgroundStyle {
  backgroundColor: string;
  contentWidth: number;
  fontFamily: string;
  textColor: string;
  linkColor?: string;
  preheader?: string;
  lang?: string;
  pageTitle?: string;
  direction?: TextDirection;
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

/** Stores an uploaded image and returns its URL. */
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

/** Lists, uploads and removes the files offered by the media picker. */
export interface MediaLibraryPort {
  list(query?: MediaLibraryQuery): Promise<MediaAsset[]>;
  upload(file: Blob, options?: MediaUploadOptions): Promise<MediaAsset>;
  remove(id: string): Promise<void>;
  status?(): Promise<MediaLibraryStatus>;
}

/** Saves and loads the current design. */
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

/** Manages multiple named drafts. */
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

/** Stores rows saved for reuse. */
export interface SavedRowStorePort {
  list(): Promise<SavedRow[]>;
  save(row: SavedRow): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Stores blocks saved for reuse. */
export interface SavedBlockStorePort {
  list(): Promise<SavedBlock[]>;
  save(block: SavedBlock): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Stores user templates. */
export interface TemplateStorePort {
  list(): Promise<Template[]>;
  save(template: Template): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Stores named snapshots of a design. */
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

/** Sends a test email. The "Send test" action appears only when this is provided. */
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
  /** Timestamp used to render countdown blocks. Defaults to the current time. */
  now?: number | string | Date;
  /** Folder URL of the logo PNGs used by social and video blocks. */
  assetBaseUrl?: string;
  /** Address of a live timer image, with `{target}` and color placeholders. */
  countdownImageUrl?: string;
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
  confirm: string;
  delete: string;
  retry: string;
  text: string;
  uploadImage: string;
  searchImages: string;
  searchMedia: string;
  chooseImage: string;
  chooseImageHint: string;
  dropImageHint: string;
  uploadCanceled: string;
  uploadFailed: string;
  imageUploadProgress: string;
  mediaLoadError: string;
  mediaDeleteError: string;
  loadingLibrary: string;
  noImagesMatch: string;
  noImagesYet: string;
  mediaDeleteConfirm: string;
  deleteAsset: string;
  mediaAltLabel: string;
  mediaAltPlaceholder: string;
  mediaAltHelp: string;
  useImage: string;
  blockText: string;
  blockImage: string;
  blockButton: string;
  blockDivider: string;
  blockSpacer: string;
  blockHtml: string;
  blockMenu: string;
  blockTable: string;
  blockSocial: string;
  blockVideo: string;
  blockCountdown: string;
  blockCards: string;
  cardsLabel: string;
  cardNumber: string;
  cardNewTitle: string;
  cardTitle: string;
  cardDescription: string;
  cardBadge: string;
  cardPrice: string;
  cardCompareAtPrice: string;
  cardButtonText: string;
  addCard: string;
  duplicateCard: string;
  removeCard: string;
  moveCardUp: string;
  moveCardDown: string;
  cardsPerRow: string;
  cardsGap: string;
  cardsStackOnMobile: string;
  cardImageRatio: string;
  cardBackground: string;
  cardBorder: string;
  cardRadius: string;
  cardPadding: string;
  cardTitleColor: string;
  cardTitleSize: string;
  cardTitleWeight: string;
  cardTextColor: string;
  cardTextSize: string;
  cardPriceColor: string;
  cardBadgeColor: string;
  cardBadgeBackground: string;
  oneColumn: string;
  twoColumns: string;
  threeColumns: string;
  fourColumns: string;
  addRowAria: string;
  layers: string;
  layersItems: string;
  noRowsYet: string;
  emailLayers: string;
  emptyText: string;
  spacerLabel: string;
  menuLabel: string;
  tableLabel: string;
  countdownLabel: string;
  countdownAria: string;
  socialLabel: string;
  rowLabel: string;
  rowMeta: string;
  columnMeta: string;
  rowAria: string;
  columnAria: string;
  blockAria: string;
  collapse: string;
  expand: string;
  moveRowUp: string;
  moveRowDown: string;
  deleteRow: string;
  inlineTextFormatting: string;
  textStyle: string;
  paragraph: string;
  heading1: string;
  heading2: string;
  heading3: string;
  heading4: string;
  heading5: string;
  heading6: string;
  fontSize: string;
  bold: string;
  italic: string;
  underline: string;
  strikethrough: string;
  superscript: string;
  subscript: string;
  alignLeft: string;
  alignCenter: string;
  alignRight: string;
  bulletedList: string;
  numberedList: string;
  textColor: string;
  textBackgroundColor: string;
  link: string;
  clearFormatting: string;
  writeSomething: string;
  textBlockContent: string;
  dragToResize: string;
  resizeImageFromLeft: string;
  resizeImageFromRight: string;
  imageCaption: string;
  buttonLabel: string;
  buttonIcon: string;
  buttonIconNone: string;
  buttonIconCustom: string;
  buttonIconUrl: string;
  buttonIconPosition: string;
  buttonIconBefore: string;
  buttonIconAfter: string;
  buttonIconSize: string;
  buttonIconGap: string;
  buttonIconColor: string;
  buttonIconArrowRight: string;
  buttonIconArrowLeft: string;
  buttonIconCalendar: string;
  buttonIconCart: string;
  buttonIconCheck: string;
  buttonIconChevronRight: string;
  buttonIconDownload: string;
  buttonIconEmail: string;
  buttonIconExternal: string;
  buttonIconHeart: string;
  buttonIconLink: string;
  buttonIconLock: string;
  buttonIconPhone: string;
  buttonIconPlay: string;
  buttonIconSearch: string;
  buttonIconSend: string;
  buttonIconStar: string;
  buttonIconUser: string;
  emailMenu: string;
  menuItemLabel: string;
  tableColumnHeader: string;
  tableCell: string;
  color: string;
  colorPicker: string;
  colorOpacity: string;
  target: string;
  newTab: string;
  sameTab: string;
  noFollow: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
  utmSourcePlaceholder: string;
  utmMediumPlaceholder: string;
  utmCampaignPlaceholder: string;
  utmTermPlaceholder: string;
  utmContentPlaceholder: string;
  linkType: string;
  linkUrl: string;
  invalidUrl: string;
  removeLink: string;
  nothingToPreview: string;
  emptyTitle: string;
  emptyHint: string;
  addRow: string;
  browseTemplates: string;
  dragReorderRow: string;
  dragRow: string;
  conditional: string;
  conditionTitle: string;
  insertRowBelow: string;
  dragBlock: string;
  insertTextBlockBelow: string;
  duplicateBlock: string;
  deleteBlock: string;
  addTextBlock: string;
  apply: string;
  row: string;
  email: string;
  block: string;
  overridden: string;
  inherited: string;
  reset: string;
  none: string;
  default: string;
  optional: string;
  rowSettings: string;
  columnSettings: string;
  blockSettings: string;
  chooseVideoThumbnail: string;
  menuItemDefault: string;
  appearance: string;
  visibility: string;
  layout: string;
  content: string;
  linkTracking: string;
  typography: string;
  sizeAlignment: string;
  style: string;
  items: string;
  typographyStyle: string;
  playback: string;
  size: string;
  spacing: string;
  displayCondition: string;
  details: string;
  layoutTypography: string;
  brandStyles: string;
  links: string;
  mergeTags: string;
  background: string;
  padding: string;
  verticalAlign: string;
  top: string;
  middle: string;
  bottom: string;
  borderWidth: string;
  borderStyle: string;
  solid: string;
  dashed: string;
  dotted: string;
  cornerRadius: string;
  borderColor: string;
  hideOnDesktop: string;
  hideOnMobile: string;
  columns: string;
  columnCount: string;
  presetWidths: string;
  editColumns: string;
  customWidths: string;
  mobileLayout: string;
  stackColumnsOnMobile: string;
  mobileColumnOrder: string;
  mobileColumnOrderHint: string;
  moveMobileColumnUp: string;
  moveMobileColumnDown: string;
  resetMobileColumnOrder: string;
  mobileColumnsNoStackHint: string;
  desktopHidden: string;
  mobileHidden: string;
  widthLabel: string;
  rowBackground: string;
  rowBorderColor: string;
  columnBackground: string;
  columnBorderColor: string;
  contentHtmlSupported: string;
  insertMergeTag: string;
  lineHeight: string;
  letterSpacing: string;
  overrideHint: string;
  fontFamily: string;
  useEmailDefault: string;
  imageUrl: string;
  cropAndFocalPoint: string;
  cropFit: string;
  cropFitCover: string;
  cropFitContain: string;
  cropAspectRatio: string;
  cropRatioOriginal: string;
  cropRatioCustom: string;
  cropZoom: string;
  cropFocalX: string;
  cropFocalY: string;
  cropReset: string;
  replaceImage: string;
  altText: string;
  caption: string;
  optionalCaption: string;
  heightPx: string;
  alignment: string;
  left: string;
  center: string;
  right: string;
  label: string;
  backgroundColor: string;
  buttonBackgroundColor: string;
  buttonTextColor: string;
  buttonFontSize: string;
  buttonCornerRadius: string;
  textTransform: string;
  uppercase: string;
  lowercase: string;
  capitalize: string;
  fullWidth: string;
  fontWeight: string;
  headerFontWeight: string;
  fontStyle: string;
  fontStyleNormal: string;
  fontStyleItalic: string;
  direction: string;
  directionAuto: string;
  directionLtr: string;
  directionRtl: string;
  buttonFontWeight: string;
  buttonBorderColor: string;
  dividerColor: string;
  thickness: string;
  lineStyle: string;
  menuItems: string;
  removeItem: string;
  addItem: string;
  itemSpacing: string;
  linkColor: string;
  menuLinkColor: string;
  headers: string;
  removeColumn: string;
  removeRow: string;
  showHeaderRow: string;
  cellPadding: string;
  cellAlign: string;
  headerBackground: string;
  tableHeaderBackground: string;
  headerText: string;
  tableHeaderText: string;
  tableBorderColor: string;
  cellText: string;
  tableCellText: string;
  countdownTarget: string;
  countdownTargetHint: string;
  countdownTimeZone: string;
  socialNetwork: string;
  datePickerChoose: string;
  datePickerPreviousMonth: string;
  datePickerNextMonth: string;
  datePickerMonth: string;
  datePickerYear: string;
  datePickerHour: string;
  datePickerMinute: string;
  countdownUnits: string;
  countdownUnitDays: string;
  countdownUnitHours: string;
  countdownUnitMinutes: string;
  countdownUnitSeconds: string;
  countdownShowLabels: string;
  countdownLabels: string;
  countdownDaysLabel: string;
  countdownHoursLabel: string;
  countdownMinutesLabel: string;
  countdownSecondsLabel: string;
  countdownCompletedText: string;
  countdownDeadlineText: string;
  countdownEmailText: string;
  countdownEmailImage: string;
  countdownEmailShows: string;
  countdownEmailAsText: string;
  countdownEmailAsTimer: string;
  countdownEmailStatic: string;
  saveCroppedImage: string;
  croppedImageSaving: string;
  croppedImageSaved: string;
  croppedImageOutdated: string;
  croppedImageFailed: string;
  croppedImageDataUrl: string;
  croppedImageGif: string;
  countdownCompletedPlaceholder: string;
  countdownNumberColor: string;
  countdownLabelColor: string;
  countdownCellBackground: string;
  countdownCellBorder: string;
  countdownCellRadius: string;
  countdownCellGap: string;
  countdownLabelSize: string;
  countdownLabelFontWeight: string;
  customLogoUrl: string;
  socialIconUrl: string;
  socialLinkText: string;
  addLink: string;
  socialTextColor: string;
  socialBackgroundColor: string;
  iconsOnly: string;
  iconSize: string;
  iconSpacing: string;
  iconRadius: string;
  thumbnailUrl: string;
  uploadThumbnail: string;
  chooseFromLibrary: string;
  thumbnailAltText: string;
  provider: string;
  autoDetect: string;
  custom: string;
  aspectRatio: string;
  auto: string;
  showPlayOverlay: string;
  showProviderBadge: string;
  playIconSize: string;
  playIconColor: string;
  rawHtml: string;
  customBlock: string;
  blockBackground: string;
  blockBorderColor: string;
  mergeField: string;
  conditionField: string;
  conditionOperator: string;
  conditionValue: string;
  value: string;
  removeCondition: string;
  addCondition: string;
  conditionHint: string;
  emailName: string;
  preheader: string;
  previewTextPlaceholder: string;
  language: string;
  pageTitle: string;
  pageTitlePlaceholder: string;
  emailBackground: string;
  contentWidth: string;
  defaultTextColor: string;
  brandStylesHint: string;
  primaryColor: string;
  secondaryColor: string;
  brandPrimaryColor: string;
  brandSecondaryColor: string;
  brandBackgroundColor: string;
  brandTextColor: string;
  brandLinkColor: string;
  brandFontFamily: string;
  brandButtonTextColor: string;
  brandButtonRadius: string;
  brandButtonFontSize: string;
  brandButtonFontWeight: string;
  brandContentWidth: string;
  buttonRadius: string;
  rowSpacing: string;
  columnSpacing: string;
  blockSpacing: string;
  resetBrandStyles: string;
  configDefaults: string;
  removeTag: string;
  newMergeTag: string;
  mergeTagPlaceholder: string;
  add: string;
  equal: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  customized: string;
  heightLabel: string;
  widthValue: string;
  heightValue: string;
  columnsCount: string;
  youtube: string;
  vimeo: string;
  tableHeaderLabel: string;
  tableCellLabel: string;
  contentWidthValue: string;
  autosaveUnsaved: string;
  autosaveSaving: string;
  autosaveSaved: string;
  autosaveFailed: string;
  autosaveOn: string;
  autosaveOffHint: string;
  autosaveOff: string;
  manualSave: string;
  autosaveFailedBanner: string;
  couldNotSaveDesign: string;
  openBlocksPanels: string;
  blocksLayoutsTitle: string;
  previewWidth: string;
  desktopWidth: string;
  mobileWidth: string;
  more: string;
  openPropertiesPanel: string;
  properties: string;
  closePanels: string;
  builderPanels: string;
  designs: string;
  closeProperties: string;
  canvas: string;
  stageMobile: string;
  stageDesktop: string;
  refresh: string;
  selectRowHint: string;
  rowName: string;
  saveSelectedRow: string;
  savedHint: string;
  searchSavedContent: string;
  filterSavedContent: string;
  loadingSavedContent: string;
  saveBlockHint: string;
  blockName: string;
  savedBlockName: string;
  noSavedBlocks: string;
  noSavedBlocksMatch: string;
  noSavedRows: string;
  noSavedRowsMatch: string;
  renameItem: string;
  deleteItem: string;
  deleteSavedBlockLabel: string;
  deleteSavedRowLabel: string;
  insert: string;
  renameAction: string;
  duplicate: string;
  columnCountOne: string;
  columnCountMany: string;
  rowCountOne: string;
  rowCountMany: string;
  blockCountOne: string;
  blockCountMany: string;
  issueCountOne: string;
  issueCountMany: string;
  updatedAt: string;
  blockTypeLabel: string;
  couldNotLoadSavedContent: string;
  couldNotLoadTemplates: string;
  couldNotLoadVersions: string;
  couldNotLoadDrafts: string;
  designDrafts: string;
  designsHint: string;
  draftName: string;
  newDraftName: string;
  newDraft: string;
  saveCurrentAsDraft: string;
  searchDrafts: string;
  loadingDrafts: string;
  noDraftsMatch: string;
  noDrafts: string;
  current: string;
  draftMeta: string;
  draftCreated: string;
  draftSaved: string;
  openedDraft: string;
  draftRenamed: string;
  draftDuplicated: string;
  draftDeleted: string;
  draftDeletedUnlinked: string;
  couldNotSaveCurrentDraft: string;
  couldNotCreateDraft: string;
  couldNotSaveDraft: string;
  couldNotOpenDraft: string;
  couldNotRenameDraft: string;
  couldNotDuplicateDraft: string;
  couldNotDeleteDraft: string;
  createNewDraftTitle: string;
  createNewDraftMessage: string;
  openDraftTitle: string;
  openDraftMessage: string;
  openDraftConfirm: string;
  deleteDraftTitle: string;
  deleteDraftMessageActive: string;
  deleteDraftMessage: string;
  deleteDraftConfirm: string;
  openDraftAction: string;
  templatesHint: string;
  searchTemplates: string;
  filterTemplates: string;
  loadingTemplates: string;
  noTemplatesMatch: string;
  noTemplates: string;
  starter: string;
  myTemplates: string;
  starters: string;
  useAction: string;
  useTemplateTitle: string;
  useTemplateMessage: string;
  useTemplateConfirm: string;
  templateApplied: string;
  templateSaved: string;
  templateDeleted: string;
  templateRenamed: string;
  templateDuplicated: string;
  couldNotLoadTemplate: string;
  couldNotRenameTemplate: string;
  couldNotDuplicateTemplate: string;
  couldNotSaveTemplate: string;
  couldNotDeleteTemplate: string;
  deleteTemplateTitle: string;
  deleteTemplateMessage: string;
  deleteTemplateLabel: string;
  saveCurrentEmail: string;
  templateName: string;
  allFilter: string;
  errorsFilter: string;
  warningsFilter: string;
  infoFilter: string;
  errorSeverity: string;
  warningSeverity: string;
  infoSeverity: string;
  filterAuditIssues: string;
  auditEmpty: string;
  auditFilterEmpty: string;
  selectToEdit: string;
  selectToEditShort: string;
  historyHint: string;
  saveVersion: string;
  versionName: string;
  searchVersions: string;
  noVersionsMatch: string;
  noVersions: string;
  autoLabel: string;
  restore: string;
  deleteVersion: string;
  versionSaved: string;
  versionRenamed: string;
  versionRestored: string;
  couldNotSaveVersion: string;
  couldNotRenameVersion: string;
  couldNotRestoreVersion: string;
  couldNotDeleteVersion: string;
  restoreVersionTitle: string;
  restoreVersionMessage: string;
  restoreVersionConfirm: string;
  deleteVersionTitle: string;
  deleteVersionMessage: string;
  rowSaved: string;
  blockSaved: string;
  rowInserted: string;
  blockInserted: string;
  savedRowDeleted: string;
  savedBlockDeleted: string;
  savedBlockRenamed: string;
  savedRowRenamed: string;
  savedBlockDuplicated: string;
  savedRowDuplicated: string;
  savedRowDefault: string;
  savedBlockDefault: string;
  couldNotSaveRow: string;
  couldNotInsertRow: string;
  couldNotDeleteRow: string;
  couldNotRenameSavedBlock: string;
  couldNotRenameSavedRow: string;
  couldNotDuplicateSavedBlock: string;
  couldNotDuplicateSavedRow: string;
  couldNotSaveBlock: string;
  couldNotInsertBlock: string;
  couldNotDeleteBlock: string;
  deleteSavedRowTitle: string;
  deleteSavedRowMessage: string;
  deleteSavedBlockTitle: string;
  deleteSavedBlockMessage: string;
  designSaved: string;
  savedDesignLoaded: string;
  couldNotLoadDesign: string;
  startNewEmailTitle: string;
  startNewEmailMessage: string;
  newEmailConfirm: string;
  newBlankEmail: string;
  testEmailSent: string;
  couldNotSendTestEmail: string;
  discardPastedJsonTitle: string;
  discardPastedJsonMessage: string;
  discard: string;
  keepEditing: string;
  replaceDesignTitle: string;
  replaceDesignMessage: string;
  importDesignConfirm: string;
  designImported: string;
  copiedToClipboard: string;
  copyFailed: string;
  emailPreviewTitle: string;
  versionPreviewTitle: string;
  sendTestEmailTitle: string;
  darkModePreview: string;
  sampleMergeDataBefore: string;
  sampleMergeDataAfter: string;
  emailPreviewFrameTitle: string;
  sendTestHint: string;
  recipientEmail: string;
  sendTestSending: string;
  autoSnapshot: string;
  savedVersionPreviewTitle: string;
  rowDeleted: string;
  blockDeleted: string;
  previewOf: string;
  column: string;
  linkTypeWeb: string;
  linkTypeEmail: string;
  linkTypePhone: string;
  linkTypeSms: string;
  linkTypeFile: string;
  linkTypeSpecial: string;
  operatorEquals: string;
  operatorNotEquals: string;
  operatorContains: string;
  operatorNotContains: string;
  operatorStartsWith: string;
  operatorEndsWith: string;
  operatorGt: string;
  operatorLt: string;
  operatorExists: string;
  operatorNotExists: string;
  socialWebsite: string;
  socialEmail: string;
  backgroundImage: string;
  backgroundImageUrl: string;
  backgroundImageUrlPlaceholder: string;
  removeBackgroundImage: string;
  backgroundImageSize: string;
  sizeCover: string;
  sizeContain: string;
  backgroundImageRepeat: string;
  repeatNoRepeat: string;
  repeatRepeat: string;
  repeatRepeatX: string;
  repeatRepeatY: string;
  backgroundImagePosition: string;
  positionTopLeft: string;
  positionTopRight: string;
  positionBottomLeft: string;
  positionBottomRight: string;
  backgroundGradient: string;
  addBackgroundGradient: string;
  gradientType: string;
  gradientLinear: string;
  gradientRadial: string;
  gradientAngle: string;
  gradientStop: string;
  gradientStopColor: string;
  gradientStopPosition: string;
  removeGradientStop: string;
  addGradientStop: string;
  removeBackgroundGradient: string;

}

export type EditorDirection = 'ltr' | 'rtl';

export interface EditorLocalization {
  locale?: string;
  /** Text direction for the editor shell. Defaults to RTL for Arabic, Hebrew, Persian, Urdu and related locales. */
  direction?: EditorDirection;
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

export interface VideoThumbnailPort {
  /** Resolve the provider's thumbnail for a video link, or `null` when there is none. */
  resolve(url: string): Promise<string | null>;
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
  /** Folder URL of the logo PNGs used by social and video blocks. */
  assetBaseUrl?: string;
  /** Address of a live timer image used by countdown blocks in exported emails. */
  countdownImageUrl?: string;
}

export interface ResolvedEditorConfiguration {
  theme: EditorTheme;
  branding: EditorBranding;
  fonts: EditorFont[];
  colorGroups: ColorGroup[];
  locale: string;
  direction: EditorDirection;
  messages: EditorMessages;
  restrictions: EditorRestrictions;
  defaults: EditorDefaults;
  /** Read-only resolved brand defaults from configuration. */
  brandKit: ResolvedBrandKit;
  assetBaseUrl: string;
  countdownImageUrl: string;
}

/** Options for `new Editor()`. Every port is optional. */
export interface EditorOptions {
  /** Creates ids for new rows, columns and blocks. */
  idGenerator?: (prefix: string) => string;
  /** Clock, in epoch milliseconds. */
  now?: () => number;
  designStore?: DesignStorePort;
  designLibrary?: DesignLibraryPort;
  savedRowStore?: SavedRowStorePort;
  savedBlockStore?: SavedBlockStorePort;
  templateStore?: TemplateStorePort;
  versionStore?: VersionHistoryStorePort;
  imageUploader?: ImageUploadPort;
  /** Cuts cropped copies of images. Needs `imageUploader` to store them. */
  imageCropper?: ImageCropperPort;
  /** Looks up YouTube and Vimeo thumbnails. */
  videoThumbnails?: VideoThumbnailPort;
  mediaLibrary?: MediaLibraryPort;
  /** Enables sending test emails. */
  sendTestPort?: SendTestPort;
  /** Design to open with. */
  initialDesign?: Design;
  /** Extra checks run by `audit()`. */
  auditValidators?: AuditValidator[];
  /** Hides custom tools that do not support this mode. */
  displayMode?: DisplayMode;
  /** Theme, branding, language, restrictions and brand defaults. */
  config?: EditorConfiguration;
}
