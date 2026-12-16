import { ref } from 'vue';

export type DragPayload =
  | { kind: 'new-block'; blockType: string }
  | { kind: 'block'; blockId: string }
  | { kind: 'row'; rowId: string };

export const dragPayload = ref<DragPayload | null>(null);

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
}
