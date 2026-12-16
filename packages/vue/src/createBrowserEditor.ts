import { Editor, type EditorOptions } from '@openmailbuilder/core';
import {
  DataUrlImageUploader,
  LocalStorageDesignStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
} from '@openmailbuilder/dom';

export function createBrowserEditor(options: EditorOptions = {}): Editor {
  return new Editor({
    designStore: new LocalStorageDesignStore(),
    savedRowStore: new LocalStorageSavedRowStore(),
    templateStore: new LocalStorageTemplateStore(),
    imageUploader: new DataUrlImageUploader(),
    ...options,
  });
}
