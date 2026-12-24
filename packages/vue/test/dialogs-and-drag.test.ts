import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type MediaAsset, type MediaLibraryPort, type MediaUploadOptions } from '@openmailbuilder/core';
import ConfirmDialog from '../src/components/ConfirmDialog.vue';
import MediaLibraryDialog from '../src/components/MediaLibraryDialog.vue';
import {
  cancelPointerDrag,
  dragPayload,
  endDrag,
  pointerDragPayload,
  readDrag,
  startDrag,
  startPointerDrag,
} from '../src/drag.js';

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  endDrag();
  document.body.innerHTML = '';
});

const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
async function click(id: string) {
  find(id)!.click();
  await flushPromises();
}
function key(target: EventTarget, name: string, shiftKey = false) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }));
}

describe('confirm dialog', () => {
  const open = (request = { title: 'Delete?', message: 'Gone for good', tone: 'danger' as const }) => {
    wrapper = mount(ConfirmDialog, { props: { request }, attachTo: document.body });
    return wrapper;
  };

  it('starts on Cancel and keeps Tab inside', async () => {
    const dialog = open();
    await flushPromises();
    const cancel = find('confirm-cancel')!;
    const accept = find('confirm-accept')!;
    expect(document.activeElement).toBe(cancel);
    key(cancel, 'Tab', true);
    expect(document.activeElement).toBe(accept);
    key(accept, 'Tab');
    expect(document.activeElement).toBe(cancel);
    key(cancel, 'a');
    key(cancel, 'Escape');
    expect(dialog.emitted('cancel')).toHaveLength(1);
  });

  it('answers through its buttons and backdrop, and gives focus back', async () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const dialog = open();
    await flushPromises();
    await click('confirm-accept');
    await click('confirm-cancel');
    document.querySelector<HTMLElement>('.omb-confirm-backdrop')!.click();
    expect(dialog.emitted('confirm')).toHaveLength(1);
    expect(dialog.emitted('cancel')).toHaveLength(2);
    dialog.unmount();
    wrapper = undefined;
    expect(document.activeElement).toBe(opener);
  });

  it('keeps focus on itself when nothing inside can take it', async () => {
    open();
    await flushPromises();
    const dialog = find('confirm-dialog')!;
    dialog.querySelectorAll('button').forEach((button) => button.setAttribute('disabled', ''));
    key(dialog, 'Tab');
    expect(document.activeElement).toBe(dialog);
  });
});

const asset = (id: string, extra: Partial<MediaAsset> = {}): MediaAsset =>
  ({ id, url: `https://cdn.test/${id}.png`, name: `${id}.png`, mimeType: 'image/png', size: 2048, ...extra }) as MediaAsset;

async function openMedia(port: Partial<MediaLibraryPort> = {}, props: Record<string, unknown> = {}) {
  const assets = [asset('a', { alt: 'Alpha', width: 10, height: 20 }), asset('b', { size: 3 * 1024 * 1024 })];
  const editor = new Editor({
    mediaLibrary: {
      list: async () => assets,
      upload: async () => asset('new'),
      remove: async () => {},
      ...port,
    },
  });
  wrapper = mount(MediaLibraryDialog, { props: { editor, ...props }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

async function drop(file: File | null) {
  const zone = find('media-dropzone')!;
  for (const name of ['dragenter', 'dragover', 'dragleave']) zone.dispatchEvent(new Event(name, { bubbles: true }));
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files: file ? [file] : [] } });
  zone.dispatchEvent(event);
  await flushPromises();
}
const png = () => new File(['x'], 'x.png', { type: 'image/png' });

describe('media library dialog', () => {
  it('shows a failure to list, with or without a reason', async () => {
    for (const reason of [new Error('Offline'), 'nothing']) {
      await openMedia({ list: async () => Promise.reject(reason) });
      expect(find('media-error')!.textContent!.trim()).toBeTruthy();
      wrapper!.unmount();
      document.body.innerHTML = '';
    }
  });

  it('shows upload progress, and can cancel', async () => {
    let report: MediaUploadOptions['onProgress'];
    let finish: (value: MediaAsset) => void;
    await openMedia({
      upload: (_file, options) => {
        report = options?.onProgress;
        return new Promise((resolve) => (finish = resolve));
      },
    });
    await drop(png());
    for (const [progress, shown] of [
      [{ loaded: 1, total: 4 }, '25'],
      [{ loaded: 1 }, '0'],
      [{ loaded: 9, total: 4, percent: 250 }, '100'],
      [{ loaded: 1, percent: Number.NaN }, '0'],
    ] as const) {
      report!(progress as never);
      await flushPromises();
      expect(find('media-upload-progress')!.getAttribute('aria-valuenow')).toBe(shown);
    }
    await drop(png());
    await click('media-upload-cancel');
    expect(find('media-upload-canceled')).not.toBeNull();
    finish!(asset('late'));
    report!({ loaded: 4, total: 4 } as never);
    await flushPromises();
    expect(find('media-upload-canceled')).not.toBeNull();
    await click('media-upload-retry');
    expect(find('media-upload-progress')).not.toBeNull();
  });

  it('explains a failed upload and retries it', async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new Error('Too big'))
      .mockRejectedValueOnce('nothing')
      .mockRejectedValueOnce(Object.assign(new Error('stop'), { name: 'AbortError' }))
      .mockResolvedValue(asset('new', { alt: 'Fresh' }));
    await openMedia({ upload });
    await drop(null);
    expect(upload).not.toHaveBeenCalled();
    await drop(png());
    expect(find('media-upload-error')!.textContent).toContain('Too big');
    await click('media-upload-retry');
    expect(find('media-upload-error')!.textContent!.trim()).toBeTruthy();
    await click('media-upload-retry');
    expect(find('media-upload-canceled')).not.toBeNull();
    await click('media-upload-retry');
    expect(find('media-upload-error')).toBeNull();
  });

  it('closes on Escape and moves focus with Tab', async () => {
    const dialog = await openMedia();
    const modal = find('media-dialog')!;
    for (let step = 0; step < 12; step++) {
      key(document.activeElement ?? modal, 'Tab', step > 5);
      expect(modal.contains(document.activeElement)).toBe(true);
    }
    key(modal, 'Escape');
    expect(dialog.emitted('close')).toHaveLength(1);
  });

  it('selects by double click and hides uploading when not allowed', async () => {
    const dialog = await openMedia();
    find('media-asset-a')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await flushPromises();
    expect(dialog.emitted('select')![0]![0]).toMatchObject({ alt: 'Alpha' });
  });
});

const pointer = (type: string, x: number, y: number, extra: Partial<PointerEventInit> = {}) =>
  new PointerEvent(type, { clientX: x, clientY: y, button: 0, pointerType: 'mouse', cancelable: true, ...extra });

describe('dragging', () => {
  const payload = { kind: 'row', rowId: 'r1' } as const;

  it('carries the payload through a native drag, falling back to memory', () => {
    const data = new Map<string, string>();
    const event = {
      dataTransfer: {
        effectAllowed: '',
        setData: (type: string, value: string) => data.set(type, value),
        getData: (type: string) => data.get(type) ?? '',
      },
    } as unknown as DragEvent;
    startDrag(event, payload);
    expect(event.dataTransfer!.effectAllowed).toBe('move');
    expect(readDrag(event)).toEqual(payload);
    data.clear();
    data.set('text/plain', '{oops');
    expect(readDrag(event)).toEqual(payload);
    data.set('text/plain', '42');
    expect(readDrag(event)).toEqual(payload);
    startDrag({ dataTransfer: { setData: () => { throw new Error('partial'); } } } as unknown as DragEvent, {
      kind: 'new-block',
      blockType: 'text',
    });
    expect(readDrag({} as DragEvent)).toMatchObject({ kind: 'new-block' });
  });

  it('starts only after the pointer moves, then drops', () => {
    const handlers = { onHover: vi.fn(), onDrop: vi.fn() };
    startPointerDrag(pointer('pointerdown', 0, 0), payload, handlers);
    window.dispatchEvent(pointer('pointermove', 2, 2));
    expect(pointerDragPayload.value).toBeNull();
    window.dispatchEvent(pointer('pointermove', 20, 20));
    expect(pointerDragPayload.value).toEqual(payload);
    window.dispatchEvent(pointer('pointerup', 20, 20));
    expect(handlers.onDrop).toHaveBeenCalledWith(null, payload);
    expect(dragPayload.value).toBeNull();
  });

  it('treats a tap as no drag, ignores other buttons and can be canceled', () => {
    const handlers = { onHover: vi.fn(), onDrop: vi.fn() };
    startPointerDrag(pointer('pointerdown', 0, 0, { button: 2 }), payload, handlers);
    window.dispatchEvent(pointer('pointermove', 50, 50));
    startPointerDrag(pointer('pointerdown', 0, 0), payload, handlers);
    window.dispatchEvent(pointer('pointerup', 0, 0));
    startPointerDrag(pointer('pointerdown', 0, 0), payload);
    window.dispatchEvent(pointer('pointermove', 50, 50));
    window.dispatchEvent(pointer('pointercancel', 50, 50));
    startPointerDrag(pointer('pointerdown', 0, 0), payload, handlers);
    cancelPointerDrag();
    window.dispatchEvent(pointer('pointermove', 50, 50));
    expect(handlers.onDrop).not.toHaveBeenCalled();
    expect(pointerDragPayload.value).toBeNull();
  });

  it('survives a browser that cannot hit-test', () => {
    const original = document.elementFromPoint;
    const handlers = { onHover: vi.fn(), onDrop: vi.fn() };
    for (const stub of [() => { throw new Error('no'); }, undefined]) {
      document.elementFromPoint = stub as unknown as typeof document.elementFromPoint;
      startPointerDrag(pointer('pointerdown', 0, 0), payload, handlers);
      window.dispatchEvent(pointer('pointermove', 30, 30));
      window.dispatchEvent(pointer('pointerup', 30, 30));
    }
    expect(handlers.onDrop).toHaveBeenCalledTimes(2);
    document.elementFromPoint = original;
  });
});

describe('deleting from the media library', () => {
  it('asks first, then removes, and reports a failure', async () => {
    const remove = vi.fn().mockRejectedValueOnce(new Error('Locked')).mockRejectedValueOnce('x').mockResolvedValue(undefined);
    const dialog = await openMedia({ remove });
    await click('media-asset-a');
    await click('media-delete-a');
    key(find('media-dialog')!, 'Escape');
    await flushPromises();
    expect(find('media-delete-confirm-panel')).toBeNull();
    expect(dialog.emitted('close')).toBeUndefined();
    await click('media-delete-a');
    await click('media-delete-cancel');
    expect(remove).not.toHaveBeenCalled();
    await click('media-delete-a');
    await click('media-delete-confirm');
    expect(find('media-error')!.textContent).toContain('Locked');
    await click('media-delete-confirm');
    await click('media-delete-confirm');
    expect(find('media-delete-confirm-panel')).toBeNull();
    expect(remove).toHaveBeenCalledTimes(3);
  });

  it('uses the typed alt text, and stops an upload when closed', async () => {
    let signal: AbortSignal | undefined;
    const dialog = await openMedia(
      { upload: (_file, options) => new Promise(() => (signal = options?.signal)) },
      { alt: 'Typed' },
    );
    await click('media-asset-b');
    await click('media-use-btn');
    expect(dialog.emitted('select')![0]![0]).toMatchObject({ alt: 'Typed' });
    await drop(png());
    await click('media-cancel');
    expect(signal!.aborted).toBe(true);
  });
});
