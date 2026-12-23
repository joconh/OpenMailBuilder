import { Editor, type EditorConfiguration, type EditorOptions } from '@openmailbuilder/core';
import {
  BrowserImageCropper,
  BrowserVideoThumbnailResolver,
  DataUrlImageUploader,
  LocalStorageDesignLibrary,
  LocalStorageDesignStore,
  LocalStorageMediaLibrary,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
} from '@openmailbuilder/dom';

/** New countdowns start in the author's time zone; your own defaults still win. */
function withLocalTimeZone(config: EditorConfiguration = {}): EditorConfiguration {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const blocks = config.defaults?.blocks;
  return {
    ...config,
    defaults: {
      ...config.defaults,
      blocks: { ...blocks, countdown: { timeZone, ...blocks?.countdown } },
    },
  };
}

export function createBrowserEditor(options: EditorOptions = {}): Editor {
  return new Editor({
    designStore: new LocalStorageDesignStore(),
    designLibrary: new LocalStorageDesignLibrary(),
    savedRowStore: new LocalStorageSavedRowStore(),
    savedBlockStore: new LocalStorageSavedBlockStore(),
    templateStore: new LocalStorageTemplateStore(),
    versionStore: new LocalStorageVersionHistoryStore(),
    imageUploader: new DataUrlImageUploader(),
    mediaLibrary: new LocalStorageMediaLibrary(),
    videoThumbnails: new BrowserVideoThumbnailResolver(),
    imageCropper: new BrowserImageCropper(),
    ...options,
    config: withLocalTimeZone(options.config),
  });
}
