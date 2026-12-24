# Parity matrix and scope sign-off (PAR-1)

This document compares OpenMailBuilder with Unlayer- and Stripo-class hosted
email builders, records what is intentionally different for a local-first
component library, and locks the scope of parity work items PAR-2 through PAR-7
and I18N-1.

## Scope principles

- **OpenMailBuilder is a library, not a hosted service.** It ships a
  batteries-included `<EmailEditor>` and a framework-agnostic core. Hosting,
  storage, media CDNs, sending, collaboration, and accounts are integrations
  behind ports or host-owned chrome, not built-in services.
- **Core remains dependency-free and framework-agnostic.** New capabilities
  enter through core types, pure helpers, and ports before Vue UI is added.
- **Adapter-backed capabilities stay optional.** A feature is only enabled in
  the UI when the host supplies its port (matching the existing `sendTestPort`
  and image upload port pattern).
- **Everything we ship meets the release gates:** mobile/touch editing,
  keyboard operation, WCAG 2.1 AA semantics, light/dark/auto themes, full
  localization including RTL, clean HTML/plain-text export, audit coverage, and
  documented public APIs.

Status legend: **Shipped** = available today; **Partial** = foundation exists
but the parity item remains; **Gap** = not implemented; **Host** = intentionally
owned by the host application through a port/slot; **Out of scope** = not
planned for the library.

## Capability comparison

| Area | Capability | OpenMailBuilder today | Unlayer/Stripo baseline | Status / decision |
| --- | --- | --- | --- | --- |
| Blocks | Rich text and headings | Text block with H1–H6, inline rich-text toolbar, safe links, lists, colors, fonts, line height, merge-tag insertion | Yes | **Shipped** |
| Blocks | Image, button, divider, spacer, menu, social, video, table, raw HTML | All present with styling, links, alt text, social logos, video providers/thumbnails, table editing | Yes | **Shipped** |
| Blocks | Custom blocks | Schema-driven custom tools with renderer, inspector, validation, display-mode support | Custom HTML / saved blocks | **Shipped** (documented custom-tool API) |
| Blocks | Button icons | Built-in icon presets and custom image URLs with before/after placement, size, spacing and color; email-safe SVG data URLs, custom URL sanitization, canvas/inspector editing, validation and audit checks | Yes | **Shipped** via PAR-6 slice 2 |
| Blocks | Mobile stacking controls | Per-row stack/keep side-by-side toggle and per-column mobile order with mobile canvas preview, email-safe media-query CSS, schema validation and audit checks | Yes | **Shipped** via PAR-6 slice 3 |
| Blocks | Advanced typography | Font family/weight/style/transform/letter spacing/line height on text, button, menu, table and social blocks, body/block `ltr`/`rtl`/`auto` direction, RTL-aware alignment, sanitized font CSS, schema/audit/sanitizer checks, canvas/inline toolbar/inspector editing and RTL-preserving HTML/plain-text/JSON export | Yes | **Shipped** via PAR-6 slice 4 |
| Blocks | Countdown block | ISO 8601 target date/time with selectable day/hour/minute/second units, per-unit labels, completed message, alignment/direction, typography, colors, cell styling and background layers; deterministic `{ now }` rendering, live canvas timer, deadline text, static timer or live timer image in email, HTML/plain-text/JSON exports, audit checks and brand overrides | Countdown | **Shipped** via PAR-6 slice 6 |
| Blocks | Product/content card block | Multi-card grid (1–12 cards, 1–4 per row) with image, badge, title, description, price, previous price, button and link per card; shared brand-aware styles and image ratio, mobile stacking, inline editing, audit checks and HTML/plain-text/JSON export | Product grid/card, coupon, etc. | **Shipped** via PAR-6 slice 7 (coupons and product feeds remain custom tools / host) |
| Blocks | Background images and gradients | Image layers (URL, size, repeat, position, media-library picker) and 2–8-stop linear/radial gradients on the email body, rows, columns and all built-in/custom blocks, layered gradient-over-image in canvas/HTML, legacy `background` fallback, dark-mode translation, JSON validation and audit checks | Yes | **Shipped** via PAR-6 slice 1 |
| Styling | Visual row/column/block styling | Padding, margins via spacing, borders, radius, backgrounds, alignment, dimensions, visibility | Yes | **Shipped** |
| Styling | Design-wide brand styles/global defaults | Resolved read-only brand kit from config/defaults, design-level overrides, new-block inheritance, propagation to inherited values with explicit overrides preserved, Brand styles panel, inherited/overridden indicators and reset-to-default across canvas/preview/inline export | Global fonts/colors/button styles | **Shipped** via PAR-5 |
| Styling | Saved rows, blocks, templates | Built-in starter templates plus a manager UX with sandboxed previews, search/filter, inline rename validation, duplicate, confirmed delete, dirty-safe use and loading/empty/error states for templates, rows and blocks | Large template library, saved rows | **Shipped** via PAR-4 (no hosted marketplace; hosts can swap store ports) |
| Styling | Theme tokens/dark editor | `--omb-*` tokens, light/dark/auto, contrast tests | Dark editor commonly supported | **Shipped** |
| Personalization | Merge tags and display conditions | Design-level merge tags, insertion at caret, field suggestions, condition on rows/columns/blocks, sample-data preview, conditional HTML/text export | Merge tags, dynamic content, conditional rows | **Shipped** |
| Personalization | Dynamic/AMP/live content | Static merge-tag rendering with preview data | Live dynamic content/AMP in hosted products | **Out of scope** (host/template pipeline) |
| Media | Image upload port | Data-URL uploader with type/size validation; host can plug in an uploader; replace image via URL | Hosted media library with search, folders, stock images, progress | **Partial** → PAR-2 |
| Media | Media library management | None in UI | Hosted asset library, folders, stock integrations | **Partial** → PAR-2 via `MediaLibraryPort`; stock providers are host adapters |
| Media | Crop, focal point, image effects | Cover/contain crop mode, preset or custom aspect ratio, 1–4× zoom, horizontal/vertical focal points and reset on image blocks, rendered in canvas and inline-style HTML with schema validation and audit checks (legacy markup preserved when crop is unset); real cropped copy for Outlook | Crop/focal point/effects | **Shipped** (crop, focal point and zoom) via PAR-6 slice 5; image filters remain optional |
| Templates & designs | Design library (multi-draft list/create/rename/duplicate/delete) | Multi-draft Designs tab with search, create/save-as, rename, duplicate, confirmed delete, dirty/autosave state and `LocalStorageDesignLibrary` via `DesignLibraryPort` | Multi-design dashboard, folders, search | **Shipped** via PAR-3 (host adapters can add folders/backends; no hosted marketplace) |
| Templates & designs | Version history | Named snapshots with preview, search, rename, delete, undo-safe restore and automatic pre-restore snapshots | Version preview/restore | **Shipped** via PAR-3 |
| Preview & testing | Preview and test sending | Sandboxed preview with desktop/mobile, dark preview translation, sample merge data, JSON/HTML/plain-text export; send-test action only with `sendTestPort` | Hosted preview links, test sends, share preview, notes | **Partial** → UX-7 delivered port/preview; share/notes remain **Host/Out of scope** unless requested |
| Export | Email HTML + plain text + JSON | Formatted read-only viewer with line numbers/search/wrap/byte size, export options (minify, inline styles, include plain text, JSON minify), sanitized table-based HTML with inline styles and mobile media query, plain text and multipart MIME output, JSON import preview/validation with schema guidance and line/path errors, versioned JSON import/export | HTML/AMP/PDF/plain text, integrations | **Shipped** via PAR-7 (viewer/options/import preview); HTML/AMP/PDF and service integrations **Host** |
| Accessibility | Keyboard, ARIA, touch, contrast | Keyboard layers tree, inline editing shortcuts, focus-visible, labels, live regions, contrast tokens, 44px coarse targets | Varies by product | **Shipped**; CI fails on serious or critical WCAG 2.1 AA findings (QLT-1) |
| Localization | UI strings and RTL | Typed complete English/Spanish `EditorMessages` catalogs (780 keys), generated expanded `en-XA` pseudo-locale, locale/direction resolution with RTL shell and mirrored drawers while phone inspect remains a bottom sheet, host dictionaries/per-key overrides, all editor copy localized, and `pnpm lint` catalog/reference gate | Multiple locales | **Shipped** via I18N-1 (hosts add more locales through dictionaries) |
| Extensibility | Host-owned chrome/actions, ports | Exported canvas/panels/chrome primitives, topbar/sidebar scoped slots, `confirmAction`, stores, uploader, send-test port, custom tools | Integrations/SDK | **Shipped** foundation; docs in DOC-1 |
| Collaboration | Comments/review/approval, realtime co-editing | None | Team workflows | **Out of scope** for v1 (explicit in README) |

## Locked decisions for PAR-2 through PAR-7

| Ticket | Scope decision | Ports / public API | Acceptance focus | Priority |
| --- | --- | --- | --- | --- |
| **PAR-2** | Media library picker plus upload workflow, replace image, and alt-text prompt. Crop/focal point and zoom are delivered in PAR-6 slice 5. | `MediaLibraryPort` (`list/search/upload/delete`) exported from core; optional `mediaLibrary` editor option; existing `ImageUploadPort` stays backward-compatible. Demo uses local/browser adapter. | Searchable thumbnail picker, upload progress/cancel/retry, type/dimension/size validation, replace selected image, alt-text prompt, graceful quota/storage errors, touch/keyboard accessible. | P1 |
| **PAR-3** | Multi-design draft library backed by a port, with per-design dirty/autosave state; version restore auto-snapshots the current design and adds preview, rename, and search. Diffing remains out of scope for this ticket. | `DesignLibraryPort` exported from core (`list/create/rename/duplicate/remove/load/save`); host adapter stays in `@openmailbuilder/dom` or host app. | List/create/rename/duplicate/delete/load/save, per-design dirty/autosave indicator, safe delete/restore confirmation, version preview/rename/search, undo-safe restore. | P1 |
| **PAR-4** | Saved-content and template manager UX: previews, search/filter, rename, duplicate, delete confirmation, dirty-safe use, naming validation, loading/empty/error states. No hosted template marketplace. | Uses existing template/saved-row/saved-block store ports; adds manager APIs/components as needed without breaking existing methods. | Visual preview thumbnails, search/filter, rename/duplicate, confirmation, disabled/empty/loading/error states, keyboard/touch accessible. | P1 |
| **PAR-5** | Design-level brand kit: global color, font, button, and spacing defaults inherited by new blocks, with override/reset indicators in inspectors. | Extend `EditorDefaults`/configuration with read-only resolved brand styles; new blocks receive defaults; export stays inline-style based. | Brand styles panel, inherited vs overridden indicators, reset-to-default, applied consistently in canvas/preview/export with tests. | P1 |
| **PAR-6** | Block/control parity delivered as independent vertical slices, in this order: (1) background images and gradients; (2) button icons; (3) mobile column stacking/order; (4) advanced typography and RTL text direction; (5) image crop/focal point; (6) countdown block; (7) product/content card block. Each slice must cover schema, sanitizer, canvas, HTML + plain text, audit validator, inspector, exports, and docs. | Core types/blocks and export payloads; custom-tool conventions preserved. | Each slice is independently shippable with unit/component/E2E tests and no regression to existing blocks. | P2 |
| **PAR-7** | Export/import UX: formatted read-only viewer with line numbers/search/wrap/byte-size, export options (minify, inline styles, include plain text), import preview/validation with schema guidance and line-level errors. | Extend pure export options in core with defaults preserving existing output; UI options only affect new export calls. | Read-only viewer, options reflected in output, import validation preview, accessible search/wrap controls, copy/download preserved. | P2 |
| **I18N-1** | Complete typed localization catalogs and RTL: all user-facing editor copy in catalogs, full Spanish, expanded pseudo-locale, locale/direction resolution, logical-property RTL styling and a catalog/reference lint gate. | Core exports typed `EditorMessages`, `EDITOR_MESSAGES(_EN/_ES/_PSEUDO)`, `PSEUDO_LOCALE`, `createPseudoMessages`, `isRtlLocale`, `resolveEditorMessages` and `resolveEditorDirection`; `localization` config keeps dictionaries/per-key overrides. | Complete en/es/pseudo catalogs, RTL shell/drawers/phone bottom sheet, localization component and E2E coverage, size-budget review. | P1 |

## Explicit non-goals and host-owned capabilities

- **Hosted accounts, billing, asset CDNs, stock photo catalogs, email sending,
  campaign delivery, analytics, and link tracking dashboards.** Hosts integrate
  these behind existing or new ports; the library never requires a backend.
- **Realtime collaboration, comments, and approval workflows.** Excluded from
  v1 scope.
- **AI copy/design generation.** Excluded per README.
- **Full AMP for email or live dynamic personalization.** OpenMailBuilder emits
  clean static HTML with merge tags and conditional markup for the host
  template/sending pipeline.

## Sequencing

1. **PAR-1** (this document) — signed scope.
2. **PAR-2**, **PAR-3**, **PAR-4**, **PAR-5**, **PAR-7**, **I18N-1** — library
   features and release usability (all shipped).
3. **PAR-6 slices** — block/control parity in the order above; slices 1 (background images and gradients), 2 (button icons), 3 (mobile column stacking/order), 4 (advanced typography/RTL text direction), 5 (image crop/focal point), 6 (countdown block) and 7 (product/content card block) shipped, completing PAR-6.
4. **DOC-1** — public documentation, API reference and playground (shipped).
5. **QLT-1** — quality gates: accessibility, Firefox and WebKit runs, and
   coverage minimums for every package (shipped).
6. **QLT-2** — budget review: packages declare `sideEffects` so apps ship only
   what they import, and budgets measure that (shipped).
