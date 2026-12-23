import { Editor, type EditorOptions } from '@openmailbuilder/core';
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
  });
}
