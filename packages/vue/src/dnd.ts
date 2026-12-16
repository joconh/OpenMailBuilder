import type { Editor } from '@openmailbuilder/core';
import type { DragPayload } from './drag.js';

export type DropTarget =
  | { kind: 'row'; rowId: string; rowIndex: number }
  | { kind: 'column'; rowId: string; rowIndex: number; columnId: string }
  | {
      kind: 'block';
      rowId: string;
      rowIndex: number;
      columnId: string;
      index: number;
    };

function numeric(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function resolveDropTarget(element: Element | null): DropTarget | null {
  if (!element) return null;

  const blockEl = element.closest<HTMLElement>('[data-drop-block-index]');
  if (blockEl) {
    const rowId = blockEl.dataset.dropRowId;
    const columnId = blockEl.dataset.dropColumnId;
    const rowIndex = numeric(blockEl.dataset.dropRowIndex);
    const index = numeric(blockEl.dataset.dropBlockIndex);
    if (rowId && columnId && rowIndex !== null && index !== null) {
      return { kind: 'block', rowId, rowIndex, columnId, index };
    }
  }

  const columnEl = element.closest<HTMLElement>('[data-drop-column-id]');
  if (columnEl) {
    const rowId = columnEl.dataset.dropRowId;
    const columnId = columnEl.dataset.dropColumnId;
    const rowIndex = numeric(columnEl.dataset.dropRowIndex);
    if (rowId && columnId && rowIndex !== null) {
      return { kind: 'column', rowId, rowIndex, columnId };
    }
  }

  const rowEl = element.closest<HTMLElement>('[data-drop-row-index]');
  if (rowEl) {
    const rowId = rowEl.dataset.dropRowId;
    const rowIndex = numeric(rowEl.dataset.dropRowIndex);
    if (rowId && rowIndex !== null) return { kind: 'row', rowId, rowIndex };
  }

  return null;
}

export function applyDrop(editor: Editor, payload: DragPayload | null, target: DropTarget | null): boolean {
  if (!payload || !target) return false;

  if (payload.kind === 'row') {
    if (payload.rowId === target.rowId) return false;
    editor.moveRow(payload.rowId, target.rowIndex);
    return true;
  }

  if (target.kind === 'row') return false;

  if (target.kind === 'column') {
    if (payload.kind === 'new-block') {
      editor.addBlock(payload.blockType, { rowId: target.rowId, columnId: target.columnId });
      return true;
    }
    editor.moveBlock(payload.blockId, { rowId: target.rowId, columnId: target.columnId });
    return true;
  }

  const row = editor.getState().design.rows.find((candidate) => candidate.id === target.rowId);
  const column = row?.columns.find((candidate) => candidate.id === target.columnId);
  if (!column) return false;

  if (payload.kind === 'new-block') {
    editor.addBlock(payload.blockType, { rowId: target.rowId, columnId: target.columnId }, target.index);
    return true;
  }

  if (column.blocks[target.index]?.id === payload.blockId) return false;
  editor.moveBlock(payload.blockId, {
    rowId: target.rowId,
    columnId: target.columnId,
    index: target.index,
  });
  return true;
}
