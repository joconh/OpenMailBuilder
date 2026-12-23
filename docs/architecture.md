# Architecture

OpenMailBuilder follows hexagonal (ports & adapters) architecture with a pure TypeScript core and a Vue 3 UI adapter.

```
                 ┌──────────────────────────────────────────┐
                 │             Driving side                 │
                 │   packages/vue  (EmailEditor, canvas,    │
                 │   properties panel, drag/drop, modals)   │
                 └───────────────────┬──────────────────────┘
                                     │ commands / state snapshots
┌────────────────────────────────────▼─────────────────────────────────────┐
│                         @openmailbuilder/core                             │
│                                                                          │
│  Application:  Editor (use-case facade, history, selection, ports)        │
│                         │                                                │
│  Domain:       design.ts (immutable operations, validation)             │
│                renderer.ts / plain-text.ts (HTML + text output)          │
│                sanitize.ts / entities.ts (allowlist HTML sanitization)   │
│                merge-tags.ts / rich-text.ts (helpers)                    │
│                templates.ts (starter designs)                            │
│                saved-content.ts (template/row/block name validation)     │
│                                                                          │
│  Ports:        DesignStorePort  SavedRowStorePort  SavedBlockStorePort  │
│                TemplateStorePort  VersionHistoryStorePort  ImageUploadPort│
│                MediaLibraryPort  DesignLibraryPort                       │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │ implemented by
                 ┌───────────────────▼──────────────────────┐
                 │            Driven side                   │
                 │  packages/dom (localStorage, DataURL,    │
                 │  clipboard/download) + your own adapters │
                 └──────────────────────────────────────────┘
```

## Packages

### `@openmailbuilder/core` (zero runtime dependencies)

- **Domain model (`src/types.ts`)** — `Design` → `Row[]` → `Column[]` → `Block[]`. `Block` is a discriminated union: `text`, `image`, `button`, `divider`, `spacer`, `html`, `menu`, `table`, `social`, `video`, `custom`. All documents carry `schemaVersion: 1`. Body, rows, columns, built-in blocks and custom blocks share the reusable `BackgroundStyle` layers (`backgroundImage`: url/size/repeat/position; `backgroundGradient`: linear/radial with 2–8 stops).
- **Backgrounds (`backgrounds.ts`)** — pure background schema validation, `sanitizeCssColor` / `sanitizeBackgroundImageUrl` sanitizers, gradient renderer with angle normalization, `resolveBackgroundStyle` layer resolver (gradient over image), CSS/legacy `background` attribute helpers and background audit checks. Used by validation, renderer, canvas and export so every surface applies the same layering and safety rules.
- **Button icons (`button-icons.ts`)** — built-in `BUTTON_ICON_NAMES` presets, `buttonIconDataUrl` sanitized SVG data-URL renderer, `resolveButtonIcon` (custom safe URL over preset, clamped size/gap/position/color), `isValidButtonIcon` / `validateButtonIcon` schema checks and `isButtonIconName`. Used by validation, audit, HTML renderer and Vue canvas/inspector so icons stay email-safe and consistent.
- **Mobile layout (`mobile-layout.ts`)** — `isValidMobileOrder`, `sanitizeMobileOrder` / `sanitizeMobileWidth`, stable `sortColumnsForMobile`, `hasCustomMobileOrder` and `mobileColumnOrderPosition` helpers for `Row.mobileStack` and `Column.mobileOrder`. Used by schema validation, generated mobile media-query CSS, audit checks and the Vue canvas (which reorders stacked columns only in mobile preview).
- **Image crop (`image-crop.ts`)** — `ImageCrop` bounds and `IMAGE_CROP_FITS` constants, guards and `validateImageCrop` for schema import, `sanitizeImageCrop` / `resolveImageCrop` (clamped cover/contain, aspect ratio, zoom and focal point) and `imageCropFrameCss` / `imageCropImageCss` helpers shared by renderer and canvas. Omitted crops preserve legacy image markup.
- **Advanced typography and direction (`typography.ts`)** — `TextDirection` (`ltr`/`rtl`/`auto`), `FontStyleValue` (`normal`/`italic`) and shared `TextTransform` constants and guards, validation helpers for finite positive line heights/weights, CSS-safe `sanitizeFontFamily` / `safeFontFamily` fallbacks, `effectiveTextDirection`, RTL/auto `resolveTextAlign` / `textAlignValue`, `directionAttribute` / `directionCss` (`auto` deliberately emits no CSS direction declaration), and CSS declaration helpers for weight, style, transform, letter spacing and legacy-preserving line height. Used by schema validation, renderer, sanitizer output, audit, canvas and inspectors so legacy output is unchanged when new fields are unset.
- **Pure operations (`src/design.ts`)** — `addRow`, `moveRow`, `updateRow`, `setColumnWidths`, `addBlock`, `updateBlock`, `moveBlock`, `duplicateBlock`, `removeBlock`, `setMergeTags`, etc. Every operation returns a new design and never mutates its input, which makes undo/redo snapshots cheap and safe.
- **Validation (`parseDesign`, `parseDesignJson`, `json-location.ts`)** — strict runtime validation with `DesignValidationError`, duplicate-ID detection and bounds checks. JSON syntax and schema errors carry line, column, JSON path and error code details; `validateDesignImport` wraps validation as a non-throwing preview result with design counts and byte size. JSON import is untrusted input.
- **Content audit (`audit.ts`)** — built-in checks for empty documents/blocks, missing image alt text, missing CTAs, incomplete video/social content, unsafe URLs, background layers (`background-image-missing-url`, `unsafe-background-image`, `invalid-background-gradient`), button icons (`button-icon-missing-source`, `unsafe-button-icon`, `invalid-button-icon`) mobile column layout (`invalid-mobile-order`, `duplicate-mobile-order`, `mobile-order-ignored`, `mobile-columns-side-by-side`) and typography/direction (`invalid-text-direction`, `invalid-font-style`, `invalid-text-transform`, `invalid-font-family`, `unsafe-font-family`, `invalid-line-height`, `invalid-letter-spacing`, `invalid-font-weight`) and image crop (`invalid-image-crop`, `invalid-image-crop-aspect-ratio`, `invalid-image-crop-fit`, `invalid-image-crop-zoom`, `invalid-image-crop-focal-point`), plus schema/validator checks for custom tools and host-supplied `AuditValidator` functions. `Editor.audit()` runs the pipeline and the Vue Audit tab surfaces issues as clickable navigation.
- **Custom tool schema (`custom-tools.ts`)** — pure helpers for property groups (sorted, collapsible), typed fields (text/textarea/number/boolean/select/color), option normalization, default application, registration validation, display-mode support and custom audit validation. Tool output is still sanitized and a custom tool never bypasses the domain model.
- **Configuration (`config.ts`)** — `resolveEditorConfiguration` normalizes theme, branding, custom fonts (prepended to defaults), color groups, defaults, brand kit and content restrictions. It ships typed English/Spanish `EditorMessages` catalogs and a generated expanded `en-XA` pseudo-locale; `resolveEditorMessages` layers built-in locale catalogs, host `dictionaries[locale]` and active-locale `messages` overrides over English, while `resolveEditorDirection` / `isRtlLocale` derive RTL shell direction (or honor an explicit override). `applyDesignDefaults` / `applyRowDefaults` / `applyBlockDefaults` seed new emails, rows, columns and blocks with the resolved brand kit before explicit defaults; `validateDesignRestrictions` enforces allowed block types, row/column limits, custom-tool and image-upload policies on commands and imported designs.
- **Brand kit (`brand.ts`)** — `DEFAULT_BRAND_KIT`, `validateBrandKitInput`, `resolveBrandKit` (frozen read-only resolved styles), `applyBrandToDesign` / `applyBrandToRow` / `applyBrandToBlock`, and `propagateBrandChange` (updates inherited values while preserving explicit overrides). `Editor` exposes `getDefaultBrandKit()`, `getBrandKit()`, `updateBrandKit(patch, { coalesceKey? })` and `resetBrandKit(field?)`; design-specific overrides persist in the optional `Design.brand` field and changes are undoable/coalesced.
- **Link helpers (`links.ts`)** — pure `applyLinkType`, `validateLinkUrl`, `appendUtmParams` and `buildLinkUrl` utilities for web/email/phone/SMS/file/special links, with `safeLinkUrl` still applied at render time.
- **Video helpers (`video.ts`)** — pure `parseVideoUrl`, `resolveVideoThumbnail` and `resolveVideoThumbnailForHref` for YouTube/Vimeo provider detection, embed URLs and automatic thumbnails.
- **Personalization (`personalization.ts`, `merge-tags.ts`)** — pure `evaluateCondition`, `applyDisplayConditions` and `collectConditionFields` for row/column/block visibility; template rendering supports modifiers, conditional blocks, loops and `@index`/`@first`/`@last` helpers, with HTML escaping for rich output and unescaped output for plain text.
- **Extended block helpers (`feature-blocks.ts`)** — social-network metadata and labels, pure factories for the `social` and `video` blocks, and the `applyLinkColorToHtml` helper used for body-level link colors.
- **Sanitization (`sanitize.ts`)** — allowlist-based HTML sanitizer shared by the canvas, HTML export and plain-text rendering. It keeps a curated set of email/rich-text tags and attributes (including `dir` only when `ltr`/`rtl`/`auto`), drops dangerous elements with their contents, strips event handlers/unknown attributes, neutralizes unsafe URL schemes (including entity/control-character obfuscation) and rejects unsafe CSS values. `entities.ts` centralizes escaping, entity decoding and `safeLinkUrl`.
- **Email renderer (`renderEmailHtml`)** — outputs a complete HTML document with nested tables, `role="presentation"`, inline CSS, `cellpadding/cellspacing="0"`, a mobile stacking media query (`.omb-col`) and color-scheme metadata. Body, rows, columns and all blocks render sanitized `background-image`/gradient layers (gradient above image, transparent body content table when layered, legacy `background` image attribute), while dark-mode preview translation rewrites gradient colors without touching image URLs. Advanced typography emits sanitized inline font families for every text/button/menu/table/social surface plus weight, style, transform, letter-spacing and positive line-height declarations (legacy defaults such as button `line-height:1` and menu `line-height:1.4` are preserved when unset). Email body and block directions emit validated `dir` attributes and CSS only when explicitly set; RTL mirrors stored left/right alignment and `auto` maps left/right to `start`/`end` without `direction:auto`. Button blocks render resolved icons as inline-block `img` elements before/after the escaped label with explicit size and gap margins; plain-text output ignores decorative icons. Image blocks with a crop render an `.omb-image-crop` frame using `object-fit`/`object-position`, optional aspect ratio and zoom transform, while uncropped images keep legacy markup and plain-text output only uses alt text and captions. Multi-column rows emit mobile CSS on demand: default stacked `.omb-col` rules stay unchanged, `mobileStack: false` adds scoped `.omb-row-no-stack-N` table-cell width rules, and custom `mobileOrder` adds scoped `.omb-row-mobile-order-N` flex/order rules after conditional filtering so hidden columns never shift the emitted rules. Plain-text output always follows desktop column order. Merge tags such as `{{first_name}}` are preserved verbatim unless `mergeData` is passed. Link URLs pass through `safeLinkUrl`, body `linkColor` is applied to rich-content anchors without overriding explicit colors, and custom blocks render through registered renderer functions, falling back to their stored HTML; custom blocks unsupported by the active `email`/`web` display mode are omitted from HTML and plain text.
- **Export helpers (`export.ts`)** — `resolveExportOptions` / `DEFAULT_EXPORT_OPTIONS` document backward-compatible export defaults (`minify: false`, `inlineStyles: true`, `includePlainText: false`). `minifyHtml` collapses inter-tag whitespace and CSS whitespace; `stripInlineStyles` removes inline style attributes; `wrapMultipartAlternative` builds a deterministic `multipart/alternative` MIME message with plain-text and HTML parts; `utf8ByteLength` measures output for the viewer. `export.ts` and `json-location.ts` stay browser-API-free.
- **Plain-text renderer (`renderEmailText`)** — produces a readable multipart text alternative from all block types (including custom renderers), with optional merge-data substitution and entity decoding.
- **Merge tags (`merge-tags.ts`)** — `applyMergeTags` (HTML-escaped substitution), `applyMergeDataPlain` and `collectMergeTags` (declared tags plus tags embedded in content/data).
- **Rich text helpers (`rich-text.ts`)** — `applyTextFormat` for bold/italic/underline/H1/H2/paragraph wrappers and `linkTextHtml` with safe-URL validation.
- **Media helpers (`media.ts`)** — pure `validateMediaFile` checks MIME type, byte size, min/max width and height limits; `Editor` exposes `hasMediaLibrary`, `listMedia`, `uploadMedia`, `deleteMedia` and `getMediaStatus` over the optional `MediaLibraryPort`.
- **Design library helpers (`design-library.ts`)** — pure name cleaning/validation (`cleanDesignName`, `validateDesignName`, 120-character limit) and row/block content counting used by library adapters. `Editor` exposes `hasDesignLibrary`, `listDesigns`, `createDesign`, `saveDesignAs`, `openDesign`, `renameDesign`, `duplicateDesign`, `deleteDesign`, `getActiveDesignId` and `detachDesign` over the optional `DesignLibraryPort`; opening/switching/creating drafts stays on the undo stack and restores the active design link.
- **Saved content helpers (`saved-content.ts`)** — pure template/row/block name validation and cleaning (`validateContentName`, `cleanContentName`, `CONTENT_NAME_MAX_LENGTH`). `Editor` adds `renameTemplate`, `duplicateTemplate`, `renameSavedRow`, `duplicateSavedRow`, `renameSavedBlock` and `duplicateSavedBlock` alongside the existing save/list/insert/delete methods, preserving all store ports and legacy methods.
- **Use cases (`Editor`)** — the single façade the UI depends on:
  - selection, preview mode and subscriptions
  - row/column/block commands
  - undo/redo stacks with keyed coalescing (rapid edits in the same field become one undo step)
  - JSON/HTML/plain-text serialization (`exportHtml`, `exportText`, `exportJson`) with optional export options (`minify`, `inlineStyles`, `includePlainText`; JSON `minify`) and preview/validation helpers (`validateDesignImport`)
  - persistence through ports (design store, design library, saved rows, saved blocks, templates, version history)
  - typed workflow events (`change`, `selectionChange`, `save`, `load`, `versionCreate`, `versionRename`, `versionRestore`, `versionDelete`, `designCreate`, `designOpen`, `designSave`, `designRename`, `designDuplicate`, `designDelete`) with `on(event, handler)` returning an unsubscribe function
  - named design versions (`saveVersion`, `listVersions({ search? })`, `renameVersion`, `restoreVersion`, `deleteVersion`); restoring auto-snapshots the current design first and stays undoable
  - custom tool registry (schema groups/fields, defaults, display modes and audit validators)
  - configuration, branding, defaults, localization and content restrictions
- **Ports** — `DesignStorePort`, `DesignLibraryPort` (`list`, `create`, `rename`, `duplicate`, `remove`, `load`, `save`), `SavedRowStorePort`, `SavedBlockStorePort`, `TemplateStorePort`, `VersionHistoryStorePort`, `ImageUploadPort`, `MediaLibraryPort` (`list`, `upload` with progress/cancel signal, `remove`, optional `status`). The core never imports a browser API or Vue.

### `@openmailbuilder/dom`

Concrete driven adapters:

- `LocalStorageDesignStore`, `LocalStorageDesignLibrary` (multi-draft records with validation, search/sort/pagination and quota errors), `LocalStorageSavedRowStore`, `LocalStorageSavedBlockStore`, `LocalStorageTemplateStore`, `LocalStorageVersionHistoryStore` (accept any `StorageLike`, including `MemoryStorage` for tests)
- `DataUrlImageUploader` (validates image type and 2 MB max size, uses `FileReader` or a `Blob` fallback)
- `LocalStorageMediaLibrary` (persisted data-URL media assets with search/pagination, max items, dimension/type/size validation via `validateMediaFile`, progress and abort signal handling, graceful `QuotaExceededError` messages and near-limit `status()` warnings) and `readImageDimensions`
- `downloadTextFile`, `copyToClipboard` helpers with fallbacks

### `@openmailbuilder/vue`

Driving adapter. Components only call `Editor` methods and read `EditorState` snapshots through `useEditorState`.

- `EmailEditor.vue` — shell, toolbar, ARIA tabs (Design drafts library, searchable/filterable Templates and Saved content managers with sandboxed preview thumbnails, inline rename/duplicate/confirmed delete and loading/empty/error states, and History with version preview/rename/search), keyboard shortcuts, responsive mobile preview switching on viewport resize, focus-trapped modals (preview with sample merge data/dark/mobile controls, saved-version preview, export HTML/plain text/JSON with viewer and export options, import JSON with schema guidance, validation summary, sandboxed preview and line-level errors), plain-text export, debounced autosave with status indicator, toast messages.
- `CodeViewer.vue` — exported read-only formatted viewer with line numbers, highlighted search matches with count and previous/next navigation, wrap toggle and UTF-8 byte size; keyboard and touch accessible and used by all export modals.
- `EmailCanvas.vue` — same-document canvas, rows/columns/blocks, selection, HTML5 drag/drop with visible drop indicators, pointer/touch drag support, row grip and toolbars, mobile width simulation that reorders stacked columns by `mobileOrder` and keeps `mobileStack: false` rows side by side, resolved background layers on the body, rows and columns, and email body direction (`dir` plus CSS direction) applied to the canvas.
- `BlockView.vue` — previews each block type with inline styles, sanitized typography/direction styles and `dir` attributes, RTL-aware alignment, resolved background layers, cropped image frames and button icons positioned around the editable label; single-click rich text editing plus select-then-double-click/Enter/F2 inline editing for button labels, image captions, menu items and table cells (Enter/blur commits, Escape cancels, commits are undoable editor commands); selected-image resize handles on canvas; sanitized `v-html`; localized labels and placeholders from the injected message catalog.
- `BackgroundEditor.vue` / `background.ts` — reusable inspector for `BackgroundStyle` images (URL, size, repeat, position, media-library picker) and gradients (linear/radial, angle, 2–8 stops, add/remove) with live preview, rendered for the body, rows, columns and every block; `background.ts` wraps the core resolver for Vue style bindings. Both are exported for host-owned chrome.
- `messages.ts` — provides the active `EditorMessages` through `EDITOR_MESSAGES_KEY`; `useEditorMessages` falls back to English outside `<EmailEditor>` and `formatMessage` fills `{name}` placeholders.
- `style.css` — theme tokens and logical CSS properties for RTL; the few physical mirroring rules cover mobile drawer transforms and side positioning, keeping the phone inspector as a bottom sheet.
- `PropertiesPanel.vue` — design, row and per-block inspectors grouped into collapsible native `<details>` sections with persisted open state, rich-text formatting toolbar, local typography controls (font family/weight/style/transform/letter spacing/line height/direction) on text, button, menu, table and social blocks plus body direction in Design settings, inline text direction in the floating toolbar, image crop mode/aspect ratio/zoom/focal point controls and reset, column resizing, row mobile stacking toggle plus keyboard-operable mobile column order list (move up/down, reset to desktop order, focus retention), button icon preset/custom URL and placement/size/spacing/color controls, image/video thumbnail upload and media-library replacement (respecting `allowImageUpload`), merge tags, custom font options, grouped color swatches, schema-driven custom tool property groups/fields, brand styles panel with inherited/overridden indicators and reset-to-default controls, and scoped `#custom-inspector` slot.
- `MediaLibraryDialog.vue` — teleported, focus-trapped accessible picker with search, thumbnail grid, drag-drop/upload progress with cancel and retry, validation/error announcements, inline delete confirmation, storage warning banner and alt-text prompt; exported for host-owned chrome.
- `InspectorSection.vue` — accessible disclosure section primitive (native `<details>`/`<summary>`, shared collapse state via provide/inject, optional hint and test id) exported for host-built inspectors.
- `BlocksPanel.vue` — built-in and display-mode/restriction-filtered custom tools palette plus restricted column layouts, with pointer/touch drag support.
- `LayersPanel.vue` — accessible ARIA tree outline of rows → columns → blocks with expand/collapse, roving arrow-key navigation, selection, row reordering and deletion.
- `drag.ts` / `dnd.ts` — shared drag payload, pointer drag controller, drop-target resolution and drop application.
- `resize.ts` — image width clamping and pointer-delta resize math.

## Data flow

1. UI event calls a command such as `editor.updateBlock(id, patch, { coalesceKey })`.
2. `Editor` applies the pure domain operation to a cloned design, pushes the previous design onto the undo stack (unless coalescing), resolves selection validity and emits a new immutable `EditorState`.
3. `useEditorState` updates a `shallowRef`; Vue re-renders the affected panels.
4. Export calls the pure `renderEmailHtml` with registered custom renderers.

## SOLID notes

- **Single responsibility** — domain rules, HTML rendering, validation, history, persistence adapters and UI components are separate modules.
- **Open/closed** — new blocks are added via `CustomToolDefinition`; new storage/upload providers are added as adapters without touching `Editor`.
- **Liskov substitution** — all stores satisfy the same async port contracts; `MemoryStorage` and `localStorage` are interchangeable.
- **Interface segregation** — small focused ports instead of one storage god-interface.
- **Dependency inversion** — `Editor` receives ports through `EditorOptions`; core depends only on abstractions.

## Parity scope

See [parity-matrix.md](parity-matrix.md) for the Unlayer/Stripo capability comparison and the locked scope of PAR-2 through PAR-7 and I18N-1.

## Testing strategy (TDD)

- **Core unit tests** (`packages/core/test`) cover every domain operation, validation rule, renderer output, allowlist sanitizer vectors, merge tags, rich-text/plain-text helpers, export compatibility snapshots and Editor use cases. Core coverage is gated in CI (≥90% statements/lines/functions, ≥85% branches).
- **Adapter tests** (`packages/dom/test`) verify storage, upload and error paths with in-memory fakes.
- **Component tests** (`packages/vue/test`, Vitest + Vue Test Utils + happy-dom) exercise real UI flows: palette, properties, rich-text toolbar, formatted export viewer/options, import validation preview/errors, export/import (including refreshed viewer content after edits), preview personalization/dark/mobile, background image/gradient editors on body/rows/columns/all blocks plus media-library picking, button icon preset/custom/position/size/color controls and audit states, mobile column stacking/order controls with canvas preview and audit states, advanced typography/RTL direction controls with canvas/export/audit/dark/locale states, image crop/focal point controls with canvas/export/JSON/audit and localized/RTL/dark states, template/saved-content managers (previews, filters, rename/duplicate/delete, validation and loading/error/retry), saved rows and blocks, brand kit panel/indicators/reset/propagation, schema-driven custom tools, custom inspector slot, configuration/branding/localization/restrictions, version history, drop indicators and pointer drag, image resize handles, merge tags, autosave, focus trap and keyboard shortcuts.
- **E2E tests** (`apps/demo/e2e`, Playwright) run against the built production demo: edit/undo, two-column layout + HTML export, background image/gradient editing across body/rows/columns/blocks + export, button icon preset/custom editing + export, mobile column stacking/order editing and side-by-side mobile layout + export, advanced typography/RTL editing with inline direction, image crop/focal-point/zoom editing with canvas/preview/export/JSON round trips and localized dark/RTL keyboard checks, preview/export, dark and localized shells, formatted viewer search/wrap/options, import validation preview and line-level errors, preview/mobile/dark/merge data/plain text, Spanish/pseudo-locale/RTL shell and RTL phone bottom sheet, brand kit inheritance/override/reset, custom tool + persistence across reload, drag/drop, image resize, autosave restore.
- **CI** runs build, typecheck, lint (including localization catalog/reference validation), unit tests, core coverage gate, size budgets, pack contents check and Playwright on every push and PR.

## Security considerations

- Imported JSON is validated before use; malformed or unknown schema versions are rejected with line/column/path diagnostics. The import preview renders the parsed design in a sandboxed iframe (`sandbox=""`) and only applies it after validation (and replacement confirmation when the current design has content).
- Rich text, raw HTML and custom block output are sanitized with an allowlist-based parser before insertion into the editor canvas, plain-text rendering or exported HTML: only curated tags/attributes survive, dangerous elements are dropped with their contents, event handlers and unknown attributes are removed, and unsafe URL schemes (`javascript:`, `vbscript:`, non-image `data:`, obfuscated variants) are neutralized. Unsafe CSS expressions/URLs are rejected.
- Merge data is HTML-escaped before substitution into email HTML; plain-text substitution does not include markup.
- The preview modal iframe is sandboxed (`sandbox=""`); modals trap keyboard focus and ignore background editor shortcuts while open.
- The default `localStorage` adapters never execute stored content; designs are parsed and validated on load.
