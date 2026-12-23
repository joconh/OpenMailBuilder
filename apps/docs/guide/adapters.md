# Adapters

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

## Cropped images

`createBrowserEditor` cuts cropped copies with `BrowserImageCropper` and stores them through `imageUploader`. Pass your own `imageCropper` port (`crop(src, spec) -> { blob, width, height }`) to do it elsewhere. See [Image crop](./blocks.md#image-crop).

## Logos and video thumbnails

Social icons and the YouTube/Vimeo play buttons are PNG files, because Gmail and Outlook do not display SVG data URLs. They live in [`apps/demo/public/brand`](https://github.com/joconh/OpenMailBuilder/tree/main/apps/demo/public/brand) and load from this project's GitHub Pages site by default. To serve them yourself, copy the folder and set `config.assetBaseUrl` (or `assetBaseUrl` in `renderEmailHtml` options). Recipients load these images from that URL.

`createBrowserEditor` looks up each video's thumbnail through `BrowserVideoThumbnailResolver` (YouTube image host and Vimeo oEmbed). Pass your own `videoThumbnails` port to change that. Without one, `new Editor()` makes no network request.
