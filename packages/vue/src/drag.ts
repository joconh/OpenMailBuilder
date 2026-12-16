import { ref } from 'vue';
import type { DropTarget } from './dnd.js';

export type DragPayload =
  | { kind: 'new-block'; blockType: string }
  | { kind: 'block'; blockId: string }
  | { kind: 'row'; rowId: string };

export const dragPayload = ref<DragPayload | null>(null);
export const pointerDragPayload = ref<DragPayload | null>(null);
export const dropHint = ref<DropTarget | null>(null);

const MIME = 'application/x-openmailbuilder';

export function startDrag(event: DragEvent, payload: DragPayload): void {
  dragPayload.value = payload;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = payload.kind === 'new-block' ? 'copy' : 'move';
    try {
      event.dataTransfer.setData(MIME, JSON.stringify(payload));
      event.dataTransfer.setData('text/plain', JSON.stringify(payload));
    } catch {
      // Some test environments expose a partial DataTransfer.
    }
  }
}

export function readDrag(event: DragEvent): DragPayload | null {
  if (event.dataTransfer) {
    const raw = event.dataTransfer.getData(MIME) || event.dataTransfer.getData('text/plain');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as DragPayload;
        if (parsed && typeof parsed === 'object' && 'kind' in parsed) return parsed;
      } catch {
        // ignore malformed payload and use in-memory state
      }
    }
  }
  return dragPayload.value;
}

export function endDrag(): void {
  dragPayload.value = null;
  pointerDragPayload.value = null;
  dropHint.value = null;
  cancelPointerDrag();
}

export interface PointerDragHandlers {
  onHover?: (element: Element | null) => void;
  onDrop?: (element: Element | null, payload: DragPayload) => void;
}

let cancelActivePointer: (() => void) | null = null;

export function cancelPointerDrag(): void {
  cancelActivePointer?.();
}

function elementAtPoint(x: number, y: number): Element | null {
  if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') return null;
  try {
    return document.elementFromPoint(x, y);
  } catch {
    return null;
  }
}

/**
 * Pointer/touch friendly drag alternative to HTML5 drag-and-drop. A drag only
 * starts after the pointer moves a few pixels so taps still trigger clicks.
 */
export function startPointerDrag(
  event: PointerEvent,
  payload: DragPayload,
  handlers: PointerDragHandlers = {},
): void {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  cancelPointerDrag();

  const startX = event.clientX;
  const startY = event.clientY;
  let moved = false;
  let active = true;

  const onMove = (moveEvent: PointerEvent) => {
    if (!active) return;
    if (!moved) {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 6) return;
      moved = true;
      dragPayload.value = payload;
      pointerDragPayload.value = payload;
    }
    if (moveEvent.cancelable) moveEvent.preventDefault();
    handlers.onHover?.(elementAtPoint(moveEvent.clientX, moveEvent.clientY));
  };

  const onUp = (upEvent: PointerEvent) => {
    if (!active) return;
    cleanup();
    if (!moved) return;
    dragPayload.value = null;
    pointerDragPayload.value = null;
    handlers.onHover?.(null);
    handlers.onDrop?.(elementAtPoint(upEvent.clientX, upEvent.clientY), payload);
  };

  const onCancel = () => {
    if (!active) return;
    cleanup();
    dragPayload.value = null;
    pointerDragPayload.value = null;
    dropHint.value = null;
    handlers.onHover?.(null);
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    if (cancelActivePointer === cleanup) cancelActivePointer = null;
  };

  cancelActivePointer = cleanup;
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
}
