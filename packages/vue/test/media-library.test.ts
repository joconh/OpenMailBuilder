import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  LocalStorageDesignStore,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  MemoryStorage,
  createBrowserEditor,
  type MediaAsset,
  type MediaLibraryPort,
  type MediaUploadOptions,
} from '../src/index.js';

interface PortController {
  port: MediaLibraryPort;
  assets: MediaAsset[];
  uploads: { file: Blob; options?: MediaUploadOptions }[];
  removed: string[];
  queries: unknown[];
  warning?: string;
  listError?: string;
}

function makePort(options: { assets?: MediaAsset[]; warning?: string } = {}): PortController {
  const controller: PortController = {
    assets: [...(options.assets ?? [])],
    uploads: [],
    removed: [],
    queries: [],
    warning: options.warning,
    port: null as unknown as MediaLibraryPort,
  };
  controller.port = {
    async list(query) {
      controller.queries.push(query);
      if (controller.listError) throw new Error(controller.listError);
      const search = query?.search?.trim().toLowerCase();
      const items = search
        ? controller.assets.filter(
            (asset) =>
              asset.name.toLowerCase().includes(search) ||
              (asset.alt ?? '').toLowerCase().includes(search),
          )
        : controller.assets;
      return [...items];
    },
    async upload(file, uploadOptions) {
      controller.uploads.push({ file, options: uploadOptions });
      const asset: MediaAsset = {
        id: `uploaded-${controller.uploads.length}`,
        url: 'data:image/png;base64,NEW',
        name: (file as File).name || 'New image.png',
        size: file.size,
        mimeType: file.type,
        width: 400,
        height: 300,
      };
      controller.assets.unshift(asset);
      uploadOptions?.onProgress?.({ loaded: file.size, total: file.size, percent: 100 });
      return asset;
    },
    async remove(id) {
      controller.removed.push(id);
      controller.assets = controller.assets.filter((asset) => asset.id !== id);
    },
    async status() {
      return {
        count: controller.assets.length,
        usedBytes: 100,
        quotaBytes: 1000,
        warning: controller.warning,
      };
    },
  };
  return controller;
}

function setup(mediaLibrary?: MediaLibraryPort) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    designStore: new LocalStorageDesignStore(new MemoryStorage()),
    savedRowStore: new LocalStorageSavedRowStore(new MemoryStorage()),
    savedBlockStore: new LocalStorageSavedBlockStore(new MemoryStorage()),
    templateStore: new LocalStorageTemplateStore(new MemoryStorage()),
    mediaLibrary,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

async function openImagePicker(wrapper: ReturnType<typeof mount>) {
  await wrapper.find('[data-testid="palette-image"]').trigger('click');
  await nextTick();
  await wrapper.find('[data-testid="prop-image-library"]').trigger('click');
  await flushPromises();
  await nextTick();
}

function chooseFile(wrapper: ReturnType<typeof mount>, file: Blob) {
  const input = wrapper.find('[data-testid="media-upload-input"]');
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  return input.trigger('change');
}

describe('media library picker and upload workflow', () => {
  it('lists and searches media, prompts for alt text and replaces the image', async () => {
    const controller = makePort({
      assets: [
        {
          id: 'a1',
          url: 'data:image/png;base64,HERO',
          name: 'Hero.png',
          alt: 'Hero alt',
          width: 1200,
          height: 600,
          size: 2048,
        },
        { id: 'a2', url: 'data:image/png;base64,LOGO', name: 'Logo.png', size: 512 },
      ],
      warning: 'Browser storage is almost full.',
    });
    const { editor, wrapper } = setup(controller.port);
    await openImagePicker(wrapper);
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="media-storage-warning"]').text()).toContain('almost full');
    expect(wrapper.find('[data-testid="media-asset-a1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="media-asset-a2"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="media-asset-a1"]').text()).toContain('1200 × 600');
    expect(wrapper.find('[data-testid="media-use-btn"]').attributes('disabled')).toBeDefined();
    expect(document.activeElement).toBe(
      wrapper.find('[data-testid="media-search"]').element,
    );

    await wrapper.find('[data-testid="media-search"]').setValue('logo');
    await flushPromises();
    expect(controller.queries[controller.queries.length - 1]).toEqual({ search: 'logo' });
    expect(wrapper.find('[data-testid="media-asset-a1"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="media-asset-a2"]').exists()).toBe(true);

    await wrapper.find('[data-testid="media-search"]').setValue('missing');
    await flushPromises();
    expect(wrapper.find('[data-testid="media-empty"]').text()).toContain('No images match');

    await wrapper.find('[data-testid="media-search"]').setValue('');
    await flushPromises();
    await wrapper.find('[data-testid="media-alt-input"]').setValue('');
    await wrapper.find('[data-testid="media-asset-a1"]').trigger('click');
    expect(wrapper.find('[data-testid="media-asset-a1"]').attributes('aria-pressed')).toBe('true');
    expect(
      (wrapper.find('[data-testid="media-alt-input"]').element as HTMLInputElement).value,
    ).toBe('Hero alt');

    await wrapper.find('[data-testid="media-alt-input"]').setValue('Team photo');
    await wrapper.find('[data-testid="media-use-btn"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(false);
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'image',
      src: 'data:image/png;base64,HERO',
      alt: 'Team photo',
    });
    expect(
      (wrapper.find('[data-testid="prop-image-src"]').element as HTMLInputElement).value,
    ).toBe('data:image/png;base64,HERO');
    expect(
      (wrapper.find('[data-testid="prop-image-alt"]').element as HTMLInputElement).value,
    ).toBe('Team photo');

    editor.undo();
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'image',
      src: 'https://placehold.co/600x300/e2e8f0/475569?text=Image',
    });
    wrapper.unmount();
  });

  it('uploads with progress, cancellation, retry and error states', async () => {
    const controller = makePort();
    const pending: {
      resolve: (asset: MediaAsset) => void;
      reject: (error: Error) => void;
      onProgress?: MediaUploadOptions['onProgress'];
      signal?: AbortSignal;
    }[] = [];
    controller.port.upload = (file, options) => {
      controller.uploads.push({ file, options });
      return new Promise<MediaAsset>((resolve, reject) => {
        const entry = {
          resolve,
          reject,
          onProgress: options?.onProgress,
          signal: options?.signal,
        };
        pending.push(entry);
        options?.signal?.addEventListener('abort', () => {
          const error = new Error('Upload canceled');
          error.name = 'AbortError';
          reject(error);
        });
      });
    };
    const { editor, wrapper } = setup(controller.port);
    await openImagePicker(wrapper);
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'fresh.png', { type: 'image/png' });

    await chooseFile(wrapper, file);
    await nextTick();
    expect(pending).toHaveLength(1);
    expect(controller.uploads[0]!.options?.signal).toBeInstanceOf(AbortSignal);
    expect(wrapper.find('[data-testid="media-upload-progress"]').attributes('aria-valuenow')).toBe('0');
    pending[0]!.onProgress?.({ loaded: 2, total: 4 });
    await nextTick();
    expect(wrapper.find('[data-testid="media-upload-progress"]').attributes('aria-valuenow')).toBe('50');

    await wrapper.find('[data-testid="media-upload-cancel"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="media-upload-canceled"]').exists()).toBe(true);
    expect(controller.uploads[0]!.options?.signal?.aborted).toBe(true);

    await wrapper.find('[data-testid="media-upload-retry"]').trigger('click');
    await nextTick();
    expect(pending).toHaveLength(2);
    pending[1]!.onProgress?.({ loaded: 3, total: 4 });
    await nextTick();
    expect(wrapper.find('[data-testid="media-upload-progress"]').attributes('aria-valuenow')).toBe('75');
    pending[1]!.reject(new Error('Upload failed on server'));
    await flushPromises();
    expect(wrapper.find('[data-testid="media-upload-error"]').text()).toBe('Upload failed on server');
    expect(wrapper.find('[data-testid="media-upload-error"]').attributes('role')).toBe('alert');

    await wrapper.find('[data-testid="media-upload-retry"]').trigger('click');
    await nextTick();
    expect(pending).toHaveLength(3);
    const uploadedAsset: MediaAsset = {
      id: 'fresh-1',
      url: 'data:image/png;base64,FRESH',
      name: 'fresh.png',
      width: 400,
      height: 300,
      size: 4,
    };
    controller.assets.unshift(uploadedAsset);
    pending[2]!.resolve(uploadedAsset);
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="media-asset-fresh-1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="media-asset-fresh-1"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.find('[data-testid="media-asset-fresh-1"]').text()).toContain('400 × 300');
    expect(
      (wrapper.find('[data-testid="media-alt-input"]').element as HTMLInputElement).value,
    ).toBe('Image');
    await wrapper.find('[data-testid="media-alt-input"]').setValue('Fresh photo');

    await wrapper.find('[data-testid="media-use-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'image',
      src: 'data:image/png;base64,FRESH',
      alt: 'Fresh photo',
    });
    wrapper.unmount();
  });

  it('shows validation errors from the port and supports drag-and-drop upload', async () => {
    const controller = makePort();
    controller.port.upload = async (file) => {
      controller.uploads.push({ file });
      if (!file.type.startsWith('image/')) throw new Error('Only image files can be uploaded');
      const asset: MediaAsset = {
        id: 'dropped-1',
        url: 'data:image/png;base64,DROP',
        name: (file as File).name || 'dropped.png',
        size: file.size,
      };
      controller.assets.unshift(asset);
      return asset;
    };
    const { wrapper } = setup(controller.port);
    await openImagePicker(wrapper);

    await chooseFile(wrapper, new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    await flushPromises();
    expect(wrapper.find('[data-testid="media-upload-error"]').text()).toContain('Only image files');

    const dropzone = wrapper.find('[data-testid="media-dropzone"]');
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: { files: [new File(['png'], 'dropped.png', { type: 'image/png' })] },
    });
    dropzone.element.dispatchEvent(dropEvent);
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="media-asset-dropped-1"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('confirms media deletion, surfaces list errors and closes with Escape restoring focus', async () => {
    const controller = makePort({
      assets: [
        { id: 'a1', url: 'data:image/png;base64,ONE', name: 'One.png', size: 100 },
      ],
    });
    const { wrapper } = setup(controller.port);
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    await nextTick();
    const opener = wrapper.find('[data-testid="prop-image-library"]');
    (opener.element as HTMLElement).focus();
    await opener.trigger('click');
    await flushPromises();
    await nextTick();

    await wrapper.find('[data-testid="media-delete-a1"]').trigger('click');
    expect(wrapper.find('[data-testid="media-delete-confirm-panel"]').exists()).toBe(true);
    await wrapper.find('[data-testid="media-delete-cancel"]').trigger('click');
    expect(controller.removed).toEqual([]);
    expect(wrapper.find('[data-testid="media-asset-a1"]').exists()).toBe(true);

    await wrapper.find('[data-testid="media-delete-a1"]').trigger('click');
    await wrapper.find('[data-testid="media-delete-confirm"]').trigger('click');
    await flushPromises();
    expect(controller.removed).toEqual(['a1']);
    expect(wrapper.find('[data-testid="media-empty"]').exists()).toBe(true);

    await wrapper.find('[data-testid="media-dialog"]').trigger('keydown', { key: 'Escape' });
    await nextTick();
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(false);
    expect(document.activeElement).toBe(opener.element);
    wrapper.unmount();
  });

  it('closes the picker when there is no media library and hides library buttons', async () => {
    const controller = makePort();
    controller.listError = 'Media service offline';
    const { wrapper } = setup(controller.port);
    await openImagePicker(wrapper);
    expect(wrapper.find('[data-testid="media-error"]').text()).toBe('Media service offline');
    await wrapper.find('[data-testid="media-close"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="media-dialog"]').exists()).toBe(false);

    await wrapper.find('[data-testid="media-asset-a1"]').exists();
    const wrapperNoPort = setup(undefined).wrapper;
    await wrapperNoPort.find('[data-testid="palette-image"]').trigger('click');
    expect(wrapperNoPort.find('[data-testid="prop-image-library"]').exists()).toBe(false);
    wrapper.unmount();
    wrapperNoPort.unmount();
  });

  it('picks a video thumbnail from the library', async () => {
    const controller = makePort({
      assets: [
        { id: 'v1', url: 'data:image/png;base64,THUMB', name: 'Thumb.png', alt: 'Video still' },
      ],
    });
    const { editor, wrapper } = setup(controller.port);
    await wrapper.find('[data-testid="palette-video"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="prop-video-library"]').trigger('click');
    await flushPromises();
    await nextTick();
    await wrapper.find('[data-testid="media-asset-v1"]').trigger('click');
    expect(
      (wrapper.find('[data-testid="media-alt-input"]').element as HTMLInputElement).value,
    ).toBe('Video preview');
    await wrapper.find('[data-testid="media-alt-input"]').setValue('Video still');
    await wrapper.find('[data-testid="media-use-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      type: 'video',
      thumbnailSrc: 'data:image/png;base64,THUMB',
      thumbnailAlt: 'Video still',
    });
    wrapper.unmount();
  });
});
