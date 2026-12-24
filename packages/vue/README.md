# @openmailbuilder/vue

A drag-and-drop email editor for Vue 3: visual canvas, blocks, inline editing,
templates, and email-safe HTML and plain-text export.

```bash
npm install @openmailbuilder/vue vue
```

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

The default uploader stores images inside the email, which Gmail does not show.
To send real emails, pass an `imageUploader` that returns `https` addresses; see
[Adapters](https://joconh.github.io/OpenMailBuilder/guide/adapters).

## Documentation

- [Getting started](https://joconh.github.io/OpenMailBuilder/guide/getting-started)
- [API reference](https://joconh.github.io/OpenMailBuilder/api/)
- [Live demo](https://joconh.github.io/OpenMailBuilder/demo/)
- [Source and issues](https://github.com/joconh/OpenMailBuilder)

MIT licensed.
