# Getting started

## Install

```bash
npm install @openmailbuilder/vue vue   # the editor
npm install @openmailbuilder/core      # or only the model and renderer
```

To work on the library itself, clone the repository (Node 22+ and pnpm 9):

```bash
git clone https://github.com/joconh/OpenMailBuilder.git
cd OpenMailBuilder
pnpm install
pnpm build
pnpm dev   # demo at http://127.0.0.1:5173
```

## Vue 3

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

See [EmailEditor](../components/email-editor) for its props, events and slots.

## Without Vue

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

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl + Y` | Redo |
| `Ctrl/Cmd + D` | Duplicate selected block |
| `Delete` / `Backspace` | Delete selected block or row |
| `Ctrl/Cmd + S` | Save design |
| `Esc` | Close modal / stop inline editing |
