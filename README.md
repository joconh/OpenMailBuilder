# OpenMailBuilder

[![CI](https://github.com/joconh/OpenMailBuilder/actions/workflows/ci.yml/badge.svg)](https://github.com/joconh/OpenMailBuilder/actions/workflows/ci.yml)
[![Deploy demo](https://github.com/joconh/OpenMailBuilder/actions/workflows/pages.yml/badge.svg)](https://github.com/joconh/OpenMailBuilder/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e.svg)](LICENSE)

A fast, open-source, framework-agnostic email builder with a first-class **Vue 3** adapter. Built with **TDD**, **hexagonal architecture** and **SOLID** principles — no AI, no backend required, no vendor lock-in.

**Live demo:** <https://joconh.github.io/OpenMailBuilder/>

![OpenMailBuilder demo screenshot](docs/screenshot.png)

## Features

- **Sections, rows and columns** — 1–4 column layouts with editable column count, presets and custom widths (always normalized to 100%), per-column padding, border, radius and desktop/mobile visibility, row reorder and delete. Multi-column rows can stack on mobile (default) with a keyboard-accessible mobile column order editor that reorders only the stacked mobile layout, or stay side by side with explicit mobile column widths; both are previewed on the mobile canvas and exported as email-safe media-query CSS without changing desktop or plain-text order. Transparent rows, columns and blocks show the configured email body background in both the canvas and exported HTML.
- **Background images and gradients** — reusable background layers on the email body, every row, every column and all built-in/custom blocks: image URL with size/repeat/position and media-library picking, plus linear/radial gradients with 2–8 sanitized color stops and angle control. Gradients layer over images in both the canvas and inline-style HTML (including legacy `background` fallbacks and dark-mode gradient translation), validated by JSON schema and audit checks, without affecting plain text.
- **Button icons** — built-in button icon presets (arrows, check, calendar, cart, download, email, link, lock, phone, play, search, send, star, user and more) plus custom image URLs, with before/after label placement, size, spacing and color controls. Presets render as sanitized SVG data URLs for email clients, custom URLs pass image safety checks, icons are decorative alongside the localized button label, and validation, audit checks and plain-text exports stay consistent.
- **Advanced typography & text direction** — font family (sanitized and escaped for CSS), font weight, font style, text transform, letter spacing and line height across text, button, menu, table and social blocks, with per-block and email-body `ltr` / `rtl` / `auto` direction. `auto` emits `dir="auto"` with logical start/end alignment while explicit `rtl` mirrors physical alignment and button/menu/table internals, all reflected in the canvas, inline text toolbar, email-safe exported HTML (legacy output unchanged when fields are unset) and preserved in plain-text/JSON round trips.
- **Image crop & focal point** — image blocks support cover/contain crop modes, preset or custom aspect ratios, 1–4× zoom, horizontal/vertical focal points and one-click reset. Cropping renders live on the canvas and as email-safe inline CSS in exported HTML, with crop values validated by the JSON schema, checked by the audit pipeline and ignored by plain-text output; legacy image markup is preserved when crop is unset.
- **Countdown block** — target date/time in ISO 8601 (date-only values and zone-less datetimes are treated as UTC), selectable days/hours/minutes/seconds units, per-unit label overrides, optional labels, completed message, alignment and direction, typography, colors, cell background/border/radius/gap/padding and background layers. The canvas ticks live every second and clears its timer on unmount; exports accept a deterministic `{ now }` render option, emit accessible `role="timer"`/`role="status"` markup, and round-trip through HTML, plain text and JSON. Audit checks cover target dates, units, duplicate labels, styles and colors, and brand overrides inherit/reset like other blocks.
- **Product cards block** — 1–12 product or content cards, 1–4 per row, each with optional image, badge, title, description, price, previous price, button and link. Shared card, type and button styles inherit the brand kit, images can share one aspect ratio, and cards stack on mobile unless disabled. Add, duplicate, reorder and remove cards in the inspector, edit text inline on the canvas, and export email-safe table HTML, plain text and JSON. Audit checks cover titles, image alt text, links, URLs, colors and layout values.
- **Content blocks** — Text (H1–H6, rich text, font family, weight, style, transform, line height and direction), Image (width/height, borders, captions, crop/focal point/zoom), Button (width/height, font family, weight, line height, font style, text transform, direction, borders, letter spacing), Divider (alignment, solid/dashed/dotted), Spacer (width/height), Menu (font family/spacing, line height, font style, text transform, direction and link options), Table (header row, cell padding/alignment, font family/weight/header weight, line height, letter spacing, text transform, direction, borders), Social links (built-in brand logos, custom link text, icon-only mode, font family/weight/line height, letter spacing, text transform, direction, size/spacing/radius, expanded networks), Video (YouTube/Vimeo auto thumbnails, provider badges, aspect ratio/height, play icon styling), Countdown (target date/units/labels/completed message, typography, colors, cell styling, alignment/direction), Product cards (grid of image, badge, title, description, price and button) and raw HTML, all rendered in the same-document canvas.
- **Drag and drop** — drag from the palette into any column, move blocks within or across columns, reorder rows with a visible row grip, drop indicators and pointer/touch support. Touch-friendly insertion controls in the canvas and selected element toolbars add a row below, append a row, insert a text block below or add a text block to any column without dragging.
- **Inline editing & rich text** — single-click a text block to edit in place with the caret focused (new text blocks autofocus and select their placeholder). Button labels, image captions, menu items and table headers/cells also edit inline: click selects, double-click (or focus and press Enter/F2) edits, Enter or click-away commits, Escape cancels the edit, and committed changes are undoable. A floating Unlayer-style toolbar formats the current selection, with bold, italic, underline, strikethrough, superscript, subscript, headings/paragraph, font size, alignment, lists, text color, text background color, safe links and clear formatting; the text sidebar keeps unique block settings such as content HTML, link/UTM tools, color palette, line height, font family and merge tags. Inline formatting follows MS Word-style mixed-selection toggling and normalizes duplicate/nested tags and styles when applied.
- **Properties panel** — Unlayer-style layout and styling controls organized into collapsible, keyboard-operable inspector sections (Content, Link & tracking, Typography, Appearance, Spacing, Visibility, Display condition, and equivalent groups for rows, columns, email settings and each block type) whose open state persists across selections. Covers padding, alignment, advanced typography (font family, weight, style, transform, letter spacing, line height and direction), backgrounds, borders, radius, width/height, image crop/focal point/zoom and desktop/mobile visibility, shared link editor with link type, live URL validation, target, no-follow, all five UTM parameters (existing values are parsed for editing and updated without duplication), and edit/remove affordances for existing links, built-in color popover with transparency slider, image upload, merge tags and condition controls; selected images also show resize handles directly on the canvas.
- **Content audit** — pure `auditDesign()` checks missing image alt text, empty content, missing CTAs, broken video/social content and unsafe URLs; custom validators can be registered via `auditValidators`, and the editor's Audit tab summarizes error/warning/info counts, filters by severity and selects the offending block.
- **Merge tags** — manage design-level tags, insert `{{tag}}` tokens into text/HTML blocks (at the active text caret/selection when editing), suggest merge fields in display-condition pickers, and preview personalization with sample values.
- **Undo / redo** — command history with coalescing for rapid typing; shortcuts for undo, redo, duplicate, delete and save.
- **Responsive preview** — desktop/mobile canvas widths with automatic mobile switching on narrow windows, plus a sandboxed iframe preview with manual desktop/mobile switching, merge-tag sample data and a dark-mode preview toggle backed by preview-only color translation (`exportHtml({ colorScheme: 'dark' })`; regular exports stay light unless requested).
- **Email settings & link tools** — preheader text, configurable HTML language, page title priority (export option → body setting → email name); pure link helpers for web/email/phone/SMS/file/special links, validation and UTM parameter building.
- **Video & social polish** — automatic YouTube/Vimeo URL parsing, 16:9 provider thumbnails with the provider's play button (shown where the email client supports positioning), link-only video fallback and optional per-network social icon URLs with safe URL handling.
- **Personalization** — display conditions on rows, columns and blocks (equals, contains, prefixes, numeric comparisons, exists checks), merge-tag modifiers (`uppercase`, `lowercase`, `capitalize`, `trim`, `default`, `before`, `after`), `{{#if}}`/`{{#unless}}`/`{{#each}}` rules in HTML and plain text, and preview sample data for conditions, nested values and JSON arrays/objects.
- **Clean email export** — table-based HTML with inline styles, a fluid `max-width` container, long-word wrapping, advanced typography and `dir`/alignment attributes when a direction is set, and mobile stacking/side-by-side/order media queries, sanitized with an allowlist-based HTML sanitizer. Optional export options minify output, omit inline `style` attributes, and wrap HTML plus the plain-text alternative in a `multipart/alternative` MIME message; defaults preserve existing output. Merge tags are preserved.
- **Formatted export viewer** — read-only code viewer with line numbers, highlighted search with previous/next navigation, wrap toggle and exact UTF-8 byte size for HTML, plain text and JSON. Copy and download actions reflect the active export options, including `.eml` download for multipart output.
- **JSON import/export** — versioned schema (`schemaVersion: 1`) with strict validation and helpful errors. The import modal shows schema guidance, live validation, an import summary and sandboxed preview for valid designs, plus line/column/path details and the offending source line for JSON syntax or schema errors.
- **Persistence ports** — save/load designs, a multi-draft design library, saved rows, saved blocks, custom templates and version history via adapters (browser `localStorage` included), plus debounced autosave with a toolbar status indicator. An optional `sendTestPort` enables a validated "Send test" action from the toolbar.
- **Templates** — three built-in starter templates plus a searchable, filterable template manager with sandboxed visual previews, inline rename validation, duplicate (including starters), confirmed delete, loading/empty/error states and dirty-safe use with undo.
- **Saved rows & blocks** — save any row or block with visual previews, search/type filters, inline rename validation, duplicate, confirmed delete, loading/empty/error states and insert into another email with fresh IDs.
- **Design drafts library** — optional `DesignLibraryPort` (`list`/`create`/`rename`/`duplicate`/`remove`/`load`/`save`) with a searchable Designs tab: create blank or save-current-as drafts, inline rename validation, duplicate, confirmed delete, safe switching when a draft has unsaved changes, per-draft dirty/autosave status, loading/empty/error states, and undo-safe switches. `LocalStorageDesignLibrary` is wired into `createBrowserEditor()` by default; hosts can replace it with their own backend adapter.
- **Workflow hooks & version history** — typed editor events (`change`, `selectionChange`, `save`, `load`, `versionCreate`, `versionRename`, `versionRestore`, `versionDelete`, `designCreate`, `designOpen`, `designSave`, `designRename`, `designDuplicate`, `designDelete`) with unsubscribe, plus named design snapshots you can preview, search, rename, restore (with an automatic safety snapshot of the current design) and delete from the History tab.
- **Custom tools** — register your own blocks with schema-driven property groups/fields (text, textarea, number, boolean, select, color), field defaults and validation, custom audit validators, display-mode support (`email`/`web`), a palette entry, HTML renderer and a scoped `#custom-inspector` slot.
- **Brand kit** — design-wide color, font, button, spacing and content-width defaults configured through `config.brandKit` / `config.defaults.brandKit` and optionally overridden per design. New rows, columns and blocks inherit brand defaults; changing the brand propagates to inherited values while preserving explicit element overrides. The Design inspector includes a Brand styles panel, inherited/overridden indicators and reset-to-default controls for body, spacing, typography, buttons, dividers, social, menu, table, countdown and product card styles, applied consistently in the canvas, preview and inline-style HTML export. Resolved brand styles are read-only via `getDefaultBrandKit()` / `getBrandKit()`.
- **Configuration & branding** — `EditorConfiguration` supports light/dark/auto editor themes, brand name/logo/accent/show-brand controls, custom fonts, grouped color palettes, content restrictions (`allowedBlocks`, `maxRows`, `maxBlocksPerColumn`, custom-tool and image-upload toggles), brand defaults and default body/row/block settings.
- **Localization & RTL** — typed English and Spanish message catalogs, a generated expanded pseudo-locale (`en-XA`) for layout checks, locale/direction resolution, RTL shell/layout logical CSS plus mirrored mobile drawers, separately editable email-content direction and alignment, host message overrides and locale dictionaries, and a lint gate verifying catalog completeness, pseudo markers and `messages.*` references.
- **Media library & upload workflow** — optional `MediaLibraryPort` (`list`/`upload`/`remove` + status) backed by the exported accessible `MediaLibraryDialog` picker: searchable thumbnails, upload/drag-drop with progress, cancel and retry, type/size/dimension validation, delete confirmation, alt-text prompt, replacing the selected image or video thumbnail, and graceful storage-quota errors with near-limit warnings. `LocalStorageMediaLibrary` is the built-in browser adapter; existing `ImageUploadPort` / direct upload stay supported, and upload controls respect `allowImageUpload`.
- **Responsive editor shell** — sidebars become overlay drawers on tablet widths, the inspector becomes a bottom sheet on phones, and secondary toolbar actions collapse into a More menu.
- **Accessible, dependency-light UI** — no UI framework, scoped CSS classes, keyboard shortcuts, ARIA labels/tabs, modal focus trap and focus restore, and 44px touch targets on coarse pointers across toolbars, panels, layers, popovers and inline editing. The Rows panel includes a keyboard-operable Layers tree (rows → columns → blocks) with expand/collapse, selection, reordering and deletion.

See [docs/parity-matrix.md](docs/parity-matrix.md) for the Unlayer/Stripo capability comparison, intentional host-owned boundaries, and the signed scope for parity work.

### Out of scope for v1

AI features, realtime multi-user collaboration, and hosted accounts/backends. All three can be added later behind ports without changing the core.

### Logos and video thumbnails

Social icons and the YouTube/Vimeo play buttons are PNG files, because Gmail and Outlook do not display SVG data URLs. They live in [`apps/demo/public/brand`](apps/demo/public/brand) and load from this project's GitHub Pages site by default. To serve them yourself, copy the folder and set `config.assetBaseUrl` (or `assetBaseUrl` in `renderEmailHtml` options). Recipients load these images from that URL.

`createBrowserEditor` looks up each video's thumbnail through `BrowserVideoThumbnailResolver` (YouTube image host and Vimeo oEmbed). Pass your own `videoThumbnails` port to change that. Without one, `new Editor()` makes no network request.

## Monorepo layout

```
packages/
  core/   Framework-agnostic domain, use cases, ports, HTML renderer (zero runtime deps)
  dom/    Browser adapters: localStorage stores, data-URL image upload, clipboard/download
  vue/    Vue 3 editor UI, canvas, properties panel, composables, CSS
apps/
  demo/   Vite + Vue demo deployed to GitHub Pages, with Playwright E2E tests
```

## Quick start

Requires Node 22+ and pnpm 9 (`corepack enable` or `npm i -g pnpm@9`).

```bash
pnpm install
pnpm dev            # start the demo at http://127.0.0.1:5173
pnpm build          # build all packages and the demo
pnpm test           # unit and component tests (Vitest)
pnpm test:e2e       # build + Playwright E2E tests
pnpm typecheck
pnpm lint           # ESLint + localization catalog/reference check
pnpm i18n:check     # localization catalogs and messages.* references only
pnpm size           # enforce gzip bundle budgets
pnpm benchmark      # core render/edit micro-benchmarks
```

## Usage (Vue 3)

```vue
<script setup lang="ts">
import { EmailEditor, createBrowserEditor } from '@openmailbuilder/vue';
import '@openmailbuilder/vue/style.css';

const editor = createBrowserEditor(); // localStorage stores + data-URL uploader
// editor.loadDesign() / editor.exportHtml() / editor.importJson() ...
</script>

<template>
  <EmailEditor :editor="editor" :autosave="true" :autosave-delay="800">
    <template #custom-inspector="{ block, updateData }">
      <label>
        Promo code
        <input
          :value="block.data.code"
          @input="updateData('code', ($event.target as HTMLInputElement).value)"
        />
      </label>
    </template>
  </EmailEditor>
</template>
```

The component emits `ready` with the `Editor` instance and accepts `customTools` for custom blocks, `autosave` (default `true`), `autosaveDelay` (ms, default `800`), `confirmAction` (a host-provided `(request) => boolean | Promise<boolean>` used for destructive replacements; defaults to an accessible built-in dialog), `closeOnBackdrop` (default `true`), an `autosave-change` event (`{ state, error }`), and a scoped `custom-inspector` slot (`{ block, editor, updateData }`) that renders inside the selected custom block's inspector.

User-initiated replacements (New, template Use, version Restore, JSON Import) ask for confirmation when the design contains content and use `editor.replaceDesign()`, which keeps the previous design and selection on the undo stack. Programmatic `editor.setDesign()` still resets history.

### Composable chrome

`<EmailEditor>` is the batteries-included shell. Hosts that own their toolbar or panels can replace `topbar`, `sidebar-left`, and `sidebar-right` with scoped slots while keeping editor state, persistence, dialogs, and modal flows:

```vue
<EmailEditor :editor="editor" autosave>
  <template #topbar="{ actions, messages, design }">
    <header>
      <strong>{{ design.name }}</strong>
      <button @click="actions.openModal('preview')">{{ messages.preview }}</button>
      <button @click="actions.save()">{{ messages.save }}</button>
    </header>
  </template>
  <template #sidebar-right="{ editor, state }">
    <PropertiesPanel :editor="editor" :state="state" />
  </template>
</EmailEditor>
```

The topbar slot receives `{ editor, state, config, messages, actions, design, autosaveState, autosaveError, dirty }`. Sidebar slots receive `{ editor, state, messages }` plus `drawerOpen`, `toggleDrawer`, and `closeDrawer`. `EmailCanvas`, `BlocksPanel`, `PropertiesPanel`, `ColorField`, `LinkEditor`, `InlineTextToolbar`, `ConfirmDialog`, `CodeViewer`, `InspectorSection`, `MediaLibraryDialog`, `useEditorState`, and `createBrowserEditor` are exported for fully custom layouts.

### Custom tools

```ts
import type { CustomToolDefinition } from '@openmailbuilder/vue';

const promoCode: CustomToolDefinition = {
  name: 'promo', // block type becomes `custom:promo`
  label: 'Promo code',
  icon: 'sparkles',
  supportedDisplayModes: ['email', 'web'], // omit to support every mode
  groups: [
    {
      title: 'Content',
      fields: [
        { key: 'code', label: 'Promo code', type: 'text', defaultValue: 'SAVE10', required: true },
        { key: 'highlight', label: 'Highlight', type: 'boolean', defaultValue: true },
      ],
    },
  ],
  create: (id) => ({
    id,
    type: 'custom',
    name: 'promo',
    label: 'Promo code',
    html: '<div class="promo">SAVE10</div>',
    data: {},
  }),
  render: (block) => `<div class="promo">${String(block.data.code)}</div>`,
  validator: (block) =>
    String(block.data.code).length > 12
      ? [{ code: 'promo-too-long', severity: 'warning', message: 'Promo code is long' }]
      : null,
};
```

The properties panel renders groups sorted by `position` (with collapsible groups), applies field `defaultValue`s when a block is inserted, validates types/required/min/max/options in the audit pipeline and runs the tool `validator`. Pass `displayMode: 'email' | 'web'` to `Editor` (or `exportHtml`/`exportText`/`audit`) to hide and audit unsupported custom blocks. The palette only lists tools that support the editor's display mode.

### Custom adapters

Core only knows ports; provide your own implementations via `EditorOptions`:

```ts
import { Editor } from '@openmailbuilder/core';
import type {
  DesignLibraryPort,
  DesignStorePort,
  ImageUploadPort,
  MediaLibraryPort,
  SendTestPort,
} from '@openmailbuilder/core';

const editor = new Editor({
  designStore: myDesignStore,     // save(design) / load() / clear()
  designLibrary: myDesignLibrary, // list(query?) / create(name, design) / rename(id, name) / duplicate(id, name?) / remove(id) / load(id) / save(id, design)
  savedRowStore: mySavedRowStore, // list() / save(row) / remove(id)
  savedBlockStore: mySavedBlockStore, // list() / save(block) / remove(id)
  templateStore: myTemplateStore, // list() / save(template) / remove(id)
  versionStore: myVersionStore,   // list() / save(version) / remove(id)
  imageUploader: myUploader,      // upload(file) -> { url }
  mediaLibrary: myMediaLibrary,   // list({ search? }) / upload(file, { onProgress, signal }) / remove(id) / status?()
  sendTestPort: mySendTest,       // send({ to, subject, html, text, design }) -> Promise<void>
  config: {
    theme: 'dark',
    branding: { name: 'Acme Mail', accentColor: '#ef4444' },
    fonts: [{ name: 'Brand Sans', family: '"Brand Sans", Arial, sans-serif' }],
    colorGroups: [{ name: 'Brand', colors: ['#111111', '#ef4444'] }],
    localization: { locale: 'es', messages: { preview: 'Vista previa' } },
    restrictions: { allowedBlocks: ['text', 'image', 'button'], maxRows: 20 },
    brandKit: {
      primaryColor: '#0f766e',
      fontFamily: 'Georgia, "Times New Roman", serif',
      buttonBorderRadius: 8,
      rowPadding: 16,
      blockPadding: 10,
    },
    defaults: { body: { backgroundColor: '#0b1220' }, blocks: { button: { text: 'Act now' } } },
  },
});
```

### Brand kit and design-level brand overrides

Brand styles are resolved read-only from defaults and configuration; the design document only stores fields that differ from the configured brand defaults. Brand updates flow through inherited body, row, column and block styles while explicit element overrides remain untouched, and per-element `Reset` restores the current brand value. Resetting a design brand field drops the design override; resetting all clears design-level brand overrides. Export remains inline-style based.

```ts
const editor = new Editor({
  config: {
    brandKit: {
      primaryColor: '#dc2626',
      secondaryColor: '#94a3b8',
      backgroundColor: '#fef2f2',
      textColor: '#111827',
      linkColor: '#b91c1c',
      fontFamily: 'Georgia, "Times New Roman", serif',
      buttonTextColor: '#fefce8',
      buttonBorderRadius: 10,
      buttonFontSize: 18,
      buttonFontWeight: 600,
      contentWidth: 600,
      rowPadding: 20,
      columnPadding: 6,
      blockPadding: 10,
    },
  },
});

const defaults = editor.getDefaultBrandKit(); // frozen ResolvedBrandKit from config
const resolved = editor.getBrandKit(); // frozen ResolvedBrandKit: config + design.brand overrides
editor.updateBrandKit({ primaryColor: '#b91c1c' }, { coalesceKey: 'brand:primary' });
editor.resetBrandKit('primaryColor'); // drop one design-level override
editor.resetBrandKit(); // clear all design-level brand overrides
```

### Workflow hooks & version history

```ts
const off = editor.on('change', ({ design, previousDesign }) => {
  console.log('Design changed', previousDesign.rows.length, '->', design.rows.length);
});
editor.on('save', ({ design }) => console.log('Saved', design.name));

await editor.saveVersion('Launch draft');
const versions = await editor.listVersions({ search: 'launch' });
await editor.renameVersion(versions[0]!.id, 'Launch candidate');
await editor.restoreVersion(versions[0]!.id); // auto-snapshots the current design first
await editor.deleteVersion(versions[0]!.id);
off(); // unsubscribe
```

### Design library

Plug in `DesignLibraryPort` to let users manage multiple drafts. `createBrowserEditor()` wires `LocalStorageDesignLibrary` by default (persisted under `openmailbuilder:designs`, with name validation, search/sort/pagination and quota-safe errors). The Designs tab lists drafts with row/block counts, search, inline rename, duplicate, confirmed delete, and per-draft dirty/autosave state; switching flushes the active draft first and is undoable.

```ts
const draft = await editor.saveDesignAs('Spring launch'); // creates a draft from the current canvas and links it
editor.addRow(1);
await editor.saveDesign(); // updates the legacy design store (if configured) and the active draft
await editor.createDesign('Blank draft', editor.createDefaultDesign());
await editor.openDesign(draft.id);
await editor.renameDesign(draft.id, 'Spring launch v2');
const copy = await editor.duplicateDesign(draft.id);
await editor.deleteDesign(copy.id);
const drafts = await editor.listDesigns({ search: 'spring', sort: 'updated' });
```

### Templates and saved content

Manage reusable templates, rows and blocks through existing store ports without changing the persistence contract. Names are trimmed and validated (required, 120-character limit via `validateContentName` / `cleanContentName`), and the Templates and Saved tabs render sandboxed previews, search and filter controls, inline rename forms, duplicate actions, confirmed deletion and loading/empty/error states with retry. Using a template confirms before replacing a design that has work and stays undoable.

```ts
const template = await editor.saveTemplate('Spring launch');
await editor.renameTemplate(template.id, 'Spring campaign');
const templateCopy = await editor.duplicateTemplate(template.id); // also works for starter templates
await editor.deleteTemplate(templateCopy.id);

const rows = await editor.listSavedRows();
await editor.renameSavedRow(rows[0]!.id, 'Hero row');
await editor.duplicateSavedRow(rows[0]!.id, 'Hero row alt');

const blocks = await editor.listSavedBlocks();
await editor.renameSavedBlock(blocks[0]!.id, 'Primary CTA');
const blockCopy = await editor.duplicateSavedBlock(blocks[0]!.id);
await editor.deleteSavedBlock(blockCopy.id);
```

### Media library

Plug in `MediaLibraryPort` to give users a searchable, accessible media picker with upload progress, cancel/retry, validation errors, delete confirmation and an alt-text prompt. `createBrowserEditor()` wires `LocalStorageMediaLibrary` by default (data URLs in `localStorage`, quota-safe errors and a near-limit warning via `status()`); hosts can replace it with S3/Cloudinary/CDN adapters or omit/restrict uploading with `restrictions.allowImageUpload`.

```ts
const editor = new Editor({
  mediaLibrary: {
    async list({ search } = {}) { return myCdn.list(search); },
    async upload(file, { onProgress, signal }) { return myCdn.upload(file, { onProgress, signal }); },
    async remove(id) { await myCdn.delete(id); },
    async status() { return { usedBytes: 0, quotaBytes: 10_000_000 }; },
  },
});
await editor.uploadMedia(file, { onProgress: (p) => console.log(p.percent) });
const assets = await editor.listMedia({ search: 'hero' });
await editor.deleteMedia(assets[0]!.id);
```

`MediaLibraryDialog` (props `editor`, optional `title`, `alt`, `teleportTo`; emits `select` with `{ asset, alt }` and `close`) can also be mounted directly in host-owned chrome; validation helpers `validateMediaFile` and `readImageDimensions` are exported from core and dom.

### Send test email

Provide a `SendTestPort` to let users send the current design to a test recipient without wiring up an SMTP client in the UI. The port receives the rendered HTML and plain text (with preview sample data applied), subject and a cloned design snapshot. The toolbar shows a "Send test" action only when a port is configured, validates the recipient address and surfaces port errors in the modal.

```ts
const editor = new Editor({
  sendTestPort: {
    async send({ to, subject, html, text }) {
      await myMailer.send({ to, subject, html, text });
    },
  },
});
await editor.sendTestEmail('qa@example.com', { mergeData: { first_name: 'Ada' } });
```

`exportHtml({ colorScheme: 'dark' })` applies the dark email color translation used by the preview dark-mode toggle; it is opt-in so automated light/dark color-scheme meta tags and existing exports remain unchanged by default.

### Export and import UX

The built-in HTML, plain-text and JSON modals use the exported read-only `CodeViewer` component: numbered lines, case-insensitive search with match count and previous/next navigation (Enter / Shift+Enter from the search field), a wrap-lines toggle and UTF-8 byte size. The HTML modal exposes minify, inline-styles and include-plain-text options; toggling them affects subsequent copy/download calls and the previewed output without mutating the design. Plain-text and JSON modals also support minify for JSON. The import modal validates pasted or uploaded JSON live, shows the schema guide, a summary and sandboxed HTML preview for valid designs, and reports syntax or schema errors with line, column, JSON path and the source line.

### Localization and RTL

The editor ships complete, typed `EditorMessages` catalogs for English (`en`) and Spanish (`es`), plus a generated expanded pseudo-locale (`en-XA`) for catching truncation and layout issues. Set `config.localization.locale` to use a built-in catalog; `config.localization.dictionaries` supplies host-authored catalogs for other locales and `config.localization.messages` overrides individual keys for the active locale (English remains the fallback). `<EmailEditor>` mirrors the shell with `dir="rtl"` and `lang` from the locale, or force a direction with `config.localization.direction: 'rtl' | 'ltr'`.

```ts
import {
  EDITOR_MESSAGES,
  EDITOR_MESSAGES_EN,
  EDITOR_MESSAGES_ES,
  EDITOR_MESSAGES_PSEUDO,
  PSEUDO_LOCALE,
  createPseudoMessages,
  isRtlLocale,
  resolveEditorMessages,
  resolveEditorDirection,
} from '@openmailbuilder/core';

const editor = new Editor({
  config: {
    localization: {
      locale: 'fr',
      direction: 'ltr',
      dictionaries: { fr: { preview: 'Aperçu' } }, // partial: English fills the rest
      messages: { save: 'Enregistrer' },            // active-locale override
    },
  },
});

isRtlLocale('ar-EG'); // true
resolveEditorDirection({ locale: 'he' }); // 'rtl'
resolveEditorMessages({ locale: 'es' }); // { locale: 'es', messages: EDITOR_MESSAGES_ES }
```

`@openmailbuilder/vue` also exports catalog helpers `EDITOR_MESSAGES_KEY`, `useEditorMessages`, `formatMessage`, `localizedLinkTypeLabel`, `localizedConditionOperatorLabel` and `localizedSocialNetworkLabel` for custom chrome. `pnpm lint` runs `scripts/check-i18n.mjs`, which fails if any built-in catalog is missing/extra/empty on a key, a pseudo-locale entry lacks expansion markers, or a Vue/core source references an unknown `messages.<key>` / `messages.value.<key>`. The demo accepts `?locale=es`, `?locale=en-XA` or `?locale=ar` for manual and Playwright checks. Layout uses CSS logical properties so RTL mirrors spacing, borders, alignment and drawers, while phone inspect remains a bottom sheet.

Email content direction is independent of the editor shell: set `design.body.direction` (or the Design inspector's Text direction field) to `'ltr'`, `'rtl'` or `'auto'`, and optionally override it per text, button, menu, table or social block. Explicit `ltr`/`rtl` emits matching `dir` attributes and CSS and mirrors left/right alignment in RTL; `auto` emits `dir="auto"` and maps left/right alignment to CSS `start`/`end` without emitting `direction:auto`. Leaving direction unset preserves legacy output. Font families are sanitized before rendering so unsafe CSS falls back safely. All direction and typography labels are localized in the English/Spanish catalogs and can be overridden through host dictionaries.

Image blocks accept an optional `crop` object with `aspectRatio` (0.1–10), `fit` (`'cover' | 'contain'`), `zoom` (1–4×), `focalX` and `focalY` (0–100%). Leaving it unset preserves legacy markup; setting any crop field emits an `.omb-image-crop` frame with `object-fit`/`object-position` and optional zoom transforms. Crop values are clamped when resolved for rendering and validated on import, and audit findings flag invalid fields. In the inspector, choose a preset or custom ratio, fit mode, zoom and focal point sliders, then reset to remove the crop.

Countdown blocks render deterministic HTML and plain text against a reference time. Call `editor.exportHtml({ now: '2030-01-01T00:00:00Z' })` (or `renderEmailHtml(design, { now })` / `renderEmailText(design, { now })`) to pin the remaining days/hours/minutes/seconds for tests, previews or scheduled exports; `now` accepts a `Date`, epoch milliseconds or an ISO string and defaults to the current clock. Expired countdowns render the configured completed message with `role="status"`. Date-only values such as `2030-01-01` and zone-less datetimes are interpreted as UTC, and invalid targets are flagged by `auditDesign`.

### Framework-agnostic core

```ts
import { Editor } from '@openmailbuilder/core';

const editor = new Editor();
const row = editor.addRow(2);
editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
editor.updateBlock(/* block id */ '…', { content: '<h1>Hello {{first_name}}</h1>' });

const html = editor.exportHtml(); // table-based, inline styles, sanitized
const text = editor.exportText(); // plain-text alternative, tags preserved
const personalized = editor.exportHtml({ mergeData: { first_name: 'Alex' } });
const compact = editor.exportHtml({ minify: true, inlineStyles: false });
const mime = editor.exportHtml({ includePlainText: true }); // multipart/alternative
const json = editor.exportJson(); // versioned design document
const compactJson = editor.exportJson({ minify: true });
```

`exportHtml` accepts `minify`, `inlineStyles` (default `true`), `includePlainText` (default `false`) and `now` (reference time for countdown blocks, defaulting to the current clock). `exportText` also accepts `now`. `exportJson` accepts `minify` (default `false`). Existing calls without options keep the same HTML, plain-text and pretty JSON output. `validateDesignImport(json)` returns either a parsed design with row/column/block counts and byte size or an error with line, column and JSON path; `parseDesignJson` errors now include those details on `DesignValidationError`.

Core also exports pure helpers: `sanitizeRichHtml`, `applyMergeTags` / `collectMergeTags`, `applyTextFormat` / `linkTextHtml`, `customToolGroups` / `customFieldOptions` / `customToolSupportsDisplayMode`, `resolveEditorConfiguration` / `validateDesignRestrictions`, `resolveBrandKit` / `validateBrandKitInput` / `DEFAULT_BRAND_KIT`, `resolveEditorMessages` / `resolveEditorDirection` / `createPseudoMessages` / `EDITOR_MESSAGES` / `EDITOR_MESSAGES_EN` / `EDITOR_MESSAGES_ES` / `EDITOR_MESSAGES_PSEUDO` / `isRtlLocale`, `resolveExportOptions` / `DEFAULT_EXPORT_OPTIONS` / `minifyHtml` / `stripInlineStyles` / `wrapMultipartAlternative` / `utf8ByteLength` / `validateDesignImport` / `locateJsonPath`, `renderEmailHtml`, `renderEmailText` and `htmlToPlainText`, plus typography/direction helpers `TEXT_DIRECTIONS`, `FONT_STYLES`, `TEXT_TRANSFORMS`, `DEFAULT_EMAIL_FONT_FAMILY`, `isTextDirection` / `isFontStyleValue` / `isTextTransform`, `sanitizeFontFamily` / `safeFontFamily`, `effectiveTextDirection`, `resolveTextAlign` / `textAlignValue`, `directionAttribute` / `directionCss`, `fontWeightCss` / `fontStyleCss` / `textTransformCss` / `letterSpacingCss` / `lineHeightCss`, and image crop helpers `IMAGE_CROP_FITS`, `DEFAULT_IMAGE_CROP_FIT`, `isImageCropFit` / `isImageCropAspectRatio` / `isImageCropZoom` / `isImageCropFocalPoint`, `validateImageCrop` / `sanitizeImageCrop` / `resolveImageCrop`, and `imageCropFrameCss` / `imageCropImageCss`, plus countdown helpers `COUNTDOWN_UNITS`, `DEFAULT_COUNTDOWN_LABELS`, `DEFAULT_COUNTDOWN_COMPLETED_TEXT`, `DEFAULT_COUNTDOWN_TARGET_DATE`, `isCountdownUnit`, `parseCountdownTarget` / `isValidCountdownTarget`, `resolveCountdownNow`, `calculateCountdown`, `resolveCountdownUnits`, `countdownLabelField` / `countdownUnitLabel`, `formatCountdownValue`, `resolveCountdownCompletedText`, `countdownBlockState`, `validateCountdownUnits` and `createCountdownBlock`, plus product card helpers `MIN_CARD_ITEMS`, `MAX_CARD_ITEMS`, `MAX_CARD_COLUMNS`, `resolveCardColumns`, `chunkCards`, `resolveCard`, `cardText` and `validateCardItems`.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl + Y` | Redo |
| `Ctrl/Cmd + D` | Duplicate selected block |
| `Delete` / `Backspace` | Delete selected block or row |
| `Ctrl/Cmd + S` | Save design |
| `Esc` | Close modal / stop inline editing |

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full write-up. In short:

- **Domain (`packages/core/src/design.ts`, `feature-blocks.ts`, `renderer.ts`, `plain-text.ts`, `sanitize.ts`, `merge-tags.ts`, `rich-text.ts`, `templates.ts`, `saved-content.ts`)** — pure functions and types. No DOM, no storage, no framework. This is where immutable design operations, schema validation, allowlist sanitization, formatting/link helpers, merge tags and HTML/plain-text rendering live.
- **Application (`packages/core/src/editor.ts`)** — the `Editor` use-case facade. Orchestrates history, selection, preview mode, serialization and ports.
- **Ports (`packages/core/src/types.ts`, `ports.ts`)** — `DesignStorePort`, `SavedRowStorePort`, `SavedBlockStorePort`, `TemplateStorePort`, `VersionHistoryStorePort`, `ImageUploadPort`, `MediaLibraryPort`.
- **Adapters (`packages/dom`, `packages/vue`)** — localStorage/DataURL implementations and the Vue UI. The core has zero dependencies on Vue or the browser.

SOLID in practice: each use case module has one reason to change, new block renderers/tools are additive, tool and adapter registries depend on interfaces, and the UI talks to the `Editor` facade rather than mutating design state directly.

## Performance

Budgets are enforced in CI by `pnpm size`; benchmarks run with `pnpm benchmark`. The core budget rose to 81 KB with the complete localization catalogs, background layers, button icons, mobile layout, advanced typography/direction, image crop/focal-point, countdown and product card helpers; Vue JS rises to 87 KB with the matching inspector and canvas controls.

| Target | Budget | Current |
| --- | --- | --- |
| `@openmailbuilder/core` (ESM, all files, gzip) | ≤ 81 KB | 78.53 KB |
| `@openmailbuilder/vue` JS (gzip) | ≤ 87 KB | 85.12 KB |
| `@openmailbuilder/vue` CSS (gzip) | ≤ 12 KB | 11.10 KB |
| Render 120-block email (`renderEmailHtml`) | < 5 ms | ~0.077 ms mean |
| Coalesced block update | < 2 ms | ~0.008 ms mean |

The editor renders in the same document for instant drag/drop and editing; only the preview modal uses a sandboxed iframe.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Dependabot keeps npm and GitHub Actions dependencies up to date, and CI must pass before merge.

## License

[MIT](LICENSE) © OpenMailBuilder contributors.
