# Media library

Plug in `MediaLibraryPort` to give users a searchable, accessible media picker with upload progress, cancel/retry, validation errors, delete confirmation and an alt-text prompt. `createBrowserEditor()` wires `LocalStorageMediaLibrary` by default (data URLs in `localStorage`, quota-safe errors and a near-limit warning via `status()`); hosts can replace it with S3/Cloudinary/CDN adapters or omit/restrict uploading with `restrictions.allowImageUpload`.

```ts
const editor = new Editor({
  mediaLibrary: {
    async list({ search } = {}) { return myCdn.list(search); },
    async upload(file, { onProgress, signal }) { return myCdn.upload(file, { onProgress, signal }); },
    async remove(id) { await myCdn.delete(id); },
    async status() { return { usedBytes: 0, quotaBytes: 10_000_000 }; },
  },
});
await editor.uploadMedia(file, { onProgress: (p) => console.log(p.percent) });
const assets = await editor.listMedia({ search: 'hero' });
await editor.deleteMedia(assets[0]!.id);
```

`MediaLibraryDialog` (props `editor`, optional `title`, `alt`, `teleportTo`; emits `select` with `{ asset, alt }` and `close`) can also be mounted directly in host-owned chrome; validation helpers `validateMediaFile` and `readImageDimensions` are exported from core and dom.
