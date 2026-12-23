# Export, import and sending

`exportHtml` accepts `minify`, `inlineStyles` (default `true`), `includePlainText` (default `false`) and `now` (reference time for countdown blocks, defaulting to the current clock). `exportText` also accepts `now`. `exportJson` accepts `minify` (default `false`). Existing calls without options keep the same HTML, plain-text and pretty JSON output. `validateDesignImport(json)` returns either a parsed design with row/column/block counts and byte size or an error with line, column and JSON path; `parseDesignJson` errors now include those details on `DesignValidationError`.

## Editor dialogs

The built-in HTML, plain-text and JSON modals use the exported read-only `CodeViewer` component: numbered lines, case-insensitive search with match count and previous/next navigation (Enter / Shift+Enter from the search field), a wrap-lines toggle and UTF-8 byte size. The HTML modal exposes minify, inline-styles and include-plain-text options; toggling them affects subsequent copy/download calls and the previewed output without mutating the design. Plain-text and JSON modals also support minify for JSON. The import modal validates pasted or uploaded JSON live, shows the schema guide, a summary and sandboxed HTML preview for valid designs, and reports syntax or schema errors with line, column, JSON path and the source line.

## Send test email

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
