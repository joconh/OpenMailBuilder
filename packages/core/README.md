# @openmailbuilder/core

The framework-agnostic core of OpenMailBuilder: the email design model, editor
use cases and a renderer that produces email-safe HTML and plain text. No
runtime dependencies, no DOM.

```bash
npm install @openmailbuilder/core
```

```ts
import { Editor } from '@openmailbuilder/core';

const editor = new Editor();
const row = editor.addRow(1);
const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
editor.updateBlock(block.id, { content: '<h1>Hello {{first_name}}</h1>' });

const html = editor.exportHtml({ mergeData: { first_name: 'Alex' } });
const text = editor.exportText();
const json = editor.exportJson(); // versioned design document
```

For a ready-made UI, see
[`@openmailbuilder/vue`](https://www.npmjs.com/package/@openmailbuilder/vue).

## Documentation

- [Getting started](https://joconh.github.io/OpenMailBuilder/guide/getting-started)
- [API reference](https://joconh.github.io/OpenMailBuilder/api/)
- [Live demo](https://joconh.github.io/OpenMailBuilder/demo/)
- [Source and issues](https://github.com/joconh/OpenMailBuilder)

MIT licensed.
