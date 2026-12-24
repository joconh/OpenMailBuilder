# OpenMailBuilder

[![CI](https://github.com/joconh/OpenMailBuilder/actions/workflows/ci.yml/badge.svg)](https://github.com/joconh/OpenMailBuilder/actions/workflows/ci.yml)
[![Deploy demo](https://github.com/joconh/OpenMailBuilder/actions/workflows/pages.yml/badge.svg)](https://github.com/joconh/OpenMailBuilder/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e.svg)](LICENSE)

A fast, open-source, framework-agnostic email builder with a first-class **Vue 3** adapter. Built with **TDD**, **hexagonal architecture** and **SOLID** principles — no AI, no backend required, no vendor lock-in.

**Documentation:** <https://joconh.github.io/OpenMailBuilder/> · **Live demo:** <https://joconh.github.io/OpenMailBuilder/demo/>

![OpenMailBuilder demo screenshot](docs/screenshot.png)

## Features

- **Sections, rows and columns** — 1–4 column layouts with editable column count, presets and custom widths (always normalized to 100%), per-column padding, border, radius and desktop/mobile visibility, row reorder and delete. Multi-column rows can stack on mobile (default) with a keyboard-accessible mobile column order editor that reorders only the stacked mobile layout, or stay side by side with explicit mobile column widths; both are previewed on the mobile canvas and exported as email-safe media-query CSS without changing desktop or plain-text order. Transparent rows, columns and blocks show the configured email body background in both the canvas and exported HTML.
- **Background images and gradients** — reusable background layers on the email body, every row, every column and all built-in/custom blocks: image URL with size/repeat/position and media-library picking, plus linear/radial gradients with 2–8 sanitized color stops and angle control. Gradients layer over images in both the canvas and inline-style HTML (including legacy `background` fallbacks and dark-mode gradient translation), validated by JSON schema and audit checks, without affecting plain text.
- **Button icons** — built-in button icon presets (arrows, check, calendar, cart, download, email, link, lock, phone, play, search, send, star, user and more) plus custom image URLs, with before/after label placement, size, spacing and color controls. Presets render as sanitized SVG data URLs for email clients, custom URLs pass image safety checks, icons are decorative alongside the localized button label, and validation, audit checks and plain-text exports stay consistent.
- **Advanced typography & text direction** — font family (sanitized and escaped for CSS), font weight, font style, text transform, letter spacing and line height across text, button, menu, table and social blocks, with per-block and email-body `ltr` / `rtl` / `auto` direction. `auto` emits `dir="auto"` with logical start/end alignment while explicit `rtl` mirrors physical alignment and button/menu/table internals, all reflected in the canvas, inline text toolbar, email-safe exported HTML (legacy output unchanged when fields are unset) and preserved in plain-text/JSON round trips.
- **Image crop & focal point** — image blocks support cover/contain crop modes, preset or custom aspect ratios, 1–4× zoom, horizontal/vertical focal points and one-click reset. Cropping renders live on the canvas and as email-safe inline CSS in exported HTML, with crop values validated by the JSON schema, checked by the audit pipeline and ignored by plain-text output; legacy image markup is preserved when crop is unset. Outlook ignores that CSS, so **Save cropped image** uploads a real cropped copy for the email.
- **Countdown block** — a calendar with hour, minute and time zone pickers; target date/time in ISO 8601 (date-only values and zone-less datetimes are treated as UTC), selectable days/hours/minutes/seconds units, per-unit label overrides, optional labels, completed message, alignment and direction, typography, colors, cell background/border/radius/gap/padding and background layers. The canvas ticks live every second and clears its timer on unmount; emails show the deadline as text or a static timer (your choice), or a live timer image in the block's style when `countdownImageUrl` is set ([guide and example server](apps/docs/guide/countdown.md)). Audit checks cover target dates, units, duplicate labels, styles and colors, and brand overrides inherit/reset like other blocks.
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

## Monorepo layout

```
packages/
  core/   Framework-agnostic domain, use cases, ports, HTML renderer (zero runtime deps)
  dom/    Browser adapters: localStorage stores, data-URL image upload, clipboard/download
  vue/    Vue 3 editor UI, canvas, properties panel, composables, CSS
apps/
  demo/   Vite + Vue demo and playground, with Playwright E2E tests
  docs/   VitePress documentation site
```

## Quick start

Requires Node 22+ and pnpm 9 (`corepack enable` or `npm i -g pnpm@9`).

```bash
pnpm install
pnpm dev            # start the demo at http://127.0.0.1:5173
pnpm build          # build all packages and the demo
pnpm test           # unit and component tests (Vitest)
pnpm test:e2e       # build + E2E and accessibility tests in Chromium, Firefox and WebKit
pnpm coverage       # unit tests with coverage minimums
pnpm typecheck
pnpm lint           # ESLint + localization catalog/reference check
pnpm i18n:check     # localization catalogs and messages.* references only
pnpm size           # enforce gzip bundle budgets
pnpm benchmark      # core render/edit micro-benchmarks
pnpm site           # assemble the GitHub Pages site into site/ (after pnpm build)
```

## Usage (Vue 3)

The packages are **not published to npm yet**; work from a clone for now.

```vue
<script setup lang="ts">
import { EmailEditor, createBrowserEditor } from '@openmailbuilder/vue';
import '@openmailbuilder/vue/style.css';

const editor = createBrowserEditor(); // localStorage stores + data-URL uploader
</script>

<template>
  <EmailEditor :editor="editor" />
</template>
```

## Documentation

- [Guides](https://joconh.github.io/OpenMailBuilder/guide/getting-started): theming, custom tools, adapters, media, export, localization and more
- [API reference](https://joconh.github.io/OpenMailBuilder/api/)
- [Playground](https://joconh.github.io/OpenMailBuilder/demo/playground.html): change settings and copy the code

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full write-up. In short:

- **Domain (`packages/core/src/design.ts`, `feature-blocks.ts`, `renderer.ts`, `plain-text.ts`, `sanitize.ts`, `merge-tags.ts`, `rich-text.ts`, `templates.ts`, `saved-content.ts`)** — pure functions and types. No DOM, no storage, no framework. This is where immutable design operations, schema validation, allowlist sanitization, formatting/link helpers, merge tags and HTML/plain-text rendering live.
- **Application (`packages/core/src/editor.ts`)** — the `Editor` use-case facade. Orchestrates history, selection, preview mode, serialization and ports.
- **Ports (`packages/core/src/types.ts`, `ports.ts`)** — `DesignStorePort`, `SavedRowStorePort`, `SavedBlockStorePort`, `TemplateStorePort`, `VersionHistoryStorePort`, `ImageUploadPort`, `MediaLibraryPort`.
- **Adapters (`packages/dom`, `packages/vue`)** — localStorage/DataURL implementations and the Vue UI. The core has zero dependencies on Vue or the browser.

SOLID in practice: each use case module has one reason to change, new block renderers/tools are additive, tool and adapter registries depend on interfaces, and the UI talks to the `Editor` facade rather than mutating design state directly.

## Performance

Budgets are enforced in CI by `pnpm size`; benchmarks run with `pnpm benchmark`. The core budget rose to 84 KB with the complete localization catalogs, background layers, button icons, mobile layout, advanced typography/direction, image crop/focal-point, countdown (including its static and live email output) and product card helpers; Vue JS rises to 91 KB with the matching inspector and canvas controls, including the date and time picker.

| Target | Budget | Current |
| --- | --- | --- |
| `@openmailbuilder/core` (ESM, all files, gzip) | ≤ 84 KB | 83.09 KB |
| `@openmailbuilder/vue` JS (gzip) | ≤ 91 KB | 89.71 KB |
| `@openmailbuilder/vue` CSS (gzip) | ≤ 12 KB | 11.41 KB |
| Render 120-block email (`renderEmailHtml`) | < 5 ms | ~0.077 ms mean |
| Coalesced block update | < 2 ms | ~0.008 ms mean |

The editor renders in the same document for instant drag/drop and editing; only the preview modal uses a sandboxed iframe.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Dependabot keeps npm and GitHub Actions dependencies up to date, and CI must pass before merge.

## License

[MIT](LICENSE) © OpenMailBuilder contributors.
