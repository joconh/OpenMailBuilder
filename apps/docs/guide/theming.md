# Theming and brand kit

Set these through `config`. Try them in the <a href="/OpenMailBuilder/demo/playground.html" target="_self">playground</a>.

## Theme and editor branding

```ts
const editor = createBrowserEditor({
  config: {
    theme: 'dark', // light | dark | auto
    branding: { name: 'Acme Mail', accentColor: '#ef4444' },
    fonts: [{ name: 'Brand Sans', family: '"Brand Sans", Arial, sans-serif' }],
    colorGroups: [{ name: 'Brand', colors: ['#111111', '#ef4444'] }],
  },
});
```

## Brand kit and design-level brand overrides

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
