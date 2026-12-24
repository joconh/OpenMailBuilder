# @openmailbuilder/dom

Browser adapters for [`@openmailbuilder/core`](https://www.npmjs.com/package/@openmailbuilder/core):
`localStorage` stores, a data-URL image uploader, image cropping, video
thumbnails, file download and clipboard helpers.

```bash
npm install @openmailbuilder/core @openmailbuilder/dom
```

```ts
import { Editor } from '@openmailbuilder/core';
import { DataUrlImageUploader, LocalStorageDesignStore } from '@openmailbuilder/dom';

const editor = new Editor({
  designStore: new LocalStorageDesignStore(),
  imageUploader: new DataUrlImageUploader(),
});

await editor.saveDesign();
```

`DataUrlImageUploader` stores images inside the email, which Gmail does not
show. To send real emails, supply an uploader that returns `https` addresses.

## Documentation

- [Getting started](https://joconh.github.io/OpenMailBuilder/guide/getting-started)
- [API reference](https://joconh.github.io/OpenMailBuilder/api/)
- [Live demo](https://joconh.github.io/OpenMailBuilder/demo/)
- [Source and issues](https://github.com/joconh/OpenMailBuilder)

MIT licensed.
