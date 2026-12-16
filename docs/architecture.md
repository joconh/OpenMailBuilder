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
│                renderer.ts (table-based email HTML, sanitization)        │
│                templates.ts (starter designs)                            │
│                                                                          │
│  Ports:        DesignStorePort  SavedRowStorePort                        │
│                TemplateStorePort  ImageUploadPort                        │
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

- **Domain model (`src/types.ts`)** — `Design` → `Row[]` → `Column[]` → `Block[]`. `Block` is a discriminated union: `text`, `image`, `button`, `divider`, `spacer`, `html`, `custom`. All documents carry `schemaVersion: 1`.
- **Pure operations (`src/design.ts`)** — `addRow`, `moveRow`, `updateRow`, `setColumnWidths`, `addBlock`, `updateBlock`, `moveBlock`, `duplicateBlock`, `removeBlock`, `setMergeTags`, etc. Every operation returns a new design and never mutates its input, which makes undo/redo snapshots cheap and safe.
- **Validation (`parseDesign`, `parseDesignJson`)** — strict runtime validation with `DesignValidationError`, duplicate-ID detection and bounds checks. JSON import is untrusted input.
- **Email renderer (`renderEmailHtml`)** — outputs a complete HTML document with nested tables, `role="presentation"`, inline CSS, `cellpadding/cellspacing="0"`, a mobile stacking media query (`.omb-col`) and best-effort sanitization of scripts, event handlers and `javascript:` URLs. Merge tags such as `{{first_name}}` are preserved verbatim. Custom blocks render through registered renderer functions, falling back to their stored HTML.
- **Use cases (`Editor`)** — the single façade the UI depends on:
  - selection, preview mode and subscriptions
  - row/column/block commands
  - undo/redo stacks with keyed coalescing (rapid edits in the same field become one undo step)
  - JSON/HTML serialization
  - persistence through ports (design store, saved rows, templates)
  - custom tool registry
- **Ports** — `DesignStorePort`, `SavedRowStorePort`, `TemplateStorePort`, `ImageUploadPort`. The core never imports a browser API or Vue.

### `@openmailbuilder/dom`

Concrete driven adapters:

- `LocalStorageDesignStore`, `LocalStorageSavedRowStore`, `LocalStorageTemplateStore` (accept any `StorageLike`, including `MemoryStorage` for tests)
- `DataUrlImageUploader` (validates image type and 2 MB max size, uses `FileReader` or a `Blob` fallback)
- `downloadTextFile`, `copyToClipboard` helpers with fallbacks

### `@openmailbuilder/vue`

Driving adapter. Components only call `Editor` methods and read `EditorState` snapshots through `useEditorState`.

- `EmailEditor.vue` — shell, toolbar, sidebar tabs (Blocks, Rows, Saved, Templates), keyboard shortcuts, modals (preview, export HTML/JSON, import JSON), toast messages.
- `EmailCanvas.vue` — same-document canvas, rows/columns/blocks, selection, drag/drop, row/block toolbars, mobile width simulation.
- `BlockView.vue` — previews each block type with inline styles; double-click inline text editing; sanitized `v-html`.
- `PropertiesPanel.vue` — design, row and per-block inspectors, column resizing, image upload, merge tags.
- `BlocksPanel.vue` — built-in and custom tools palette plus column layouts.
- `drag.ts` — shared drag payload between palette and canvas.

## Data flow

1. UI event calls a command such as `editor.updateBlock(id, patch, { coalesceKey })`.
2. `Editor` applies the pure domain operation to a cloned design, pushes the previous design onto the undo stack (unless coalescing), resolves selection validity and emits a new immutable `EditorState`.
3. `useEditorState` updates a `shallowRef`; Vue re-renders the affected panels.
4. Export calls the pure `renderEmailHtml` with registered custom renderers.

## SOLID notes

- **Single responsibility** — domain rules, HTML rendering, validation, history, persistence adapters and UI components are separate modules.
- **Open/closed** — new blocks are added via `CustomToolDefinition`; new storage/upload providers are added as adapters without touching `Editor`.
- **Liskov substitution** — all stores satisfy the same async port contracts; `MemoryStorage` and `localStorage` are interchangeable.
- **Interface segregation** — four small ports instead of one storage god-interface.
- **Dependency inversion** — `Editor` receives ports through `EditorOptions`; core depends only on abstractions.

## Testing strategy (TDD)

- **Core unit tests** (`packages/core/test`) cover every domain operation, validation rule, renderer output/sanitization and Editor use case. Tests were written first, then implementation.
- **Adapter tests** (`packages/dom/test`) verify storage, upload and error paths with in-memory fakes.
- **Component tests** (`packages/vue/test`, Vitest + Vue Test Utils + happy-dom) exercise real UI flows: palette, properties, export/import, preview, templates, saved rows, custom tools, drag payload drops, merge tags, keyboard shortcuts.
- **E2E tests** (`apps/demo/e2e`, Playwright) run against the built production demo: edit/undo, two-column layout + HTML export, preview/mobile toggle, custom tool + persistence across reload, drag/drop.
- **CI** runs build, typecheck, lint, unit tests, size budgets and Playwright on every push and PR.

## Security considerations

- Imported JSON is validated before use; malformed or unknown schema versions are rejected.
- Rich text, raw HTML and custom block output are sanitized before insertion into the editor canvas or exported HTML (scripts/iframes/objects/forms/meta/link elements, `on*` attributes, `javascript:` URLs).
- The preview modal iframe is sandboxed (`sandbox=""`).
- The default `localStorage` adapters never execute stored content; designs are parsed and validated on load.
