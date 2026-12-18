<script setup lang="ts">
import { computed } from 'vue';
import {
  findBlock,
  type Column,
  type Editor,
  type EditorState,
  type Row,
} from '@openmailbuilder/core';
import BlockView from './BlockView.vue';
import AppIcon from './AppIcon.vue';
import { inlineToolbarVisible } from '../textEditing.js';
import { applyDrop, resolveDropTarget, type DropTarget } from '../dnd.js';
import {
  dropHint,
  endDrag,
  pointerDragPayload,
  readDrag,
  startDrag,
  startPointerDrag,
  type DragPayload,
} from '../drag.js';

const props = defineProps<{ editor: Editor; state: EditorState }>();
const emit = defineEmits<{ (e: 'open-templates'): void }>();

const design = computed(() => props.state.design);
const rows = computed(() => props.state.design.rows);
const isMobile = computed(() => props.state.previewMode === 'mobile');

const selectedBlockId = computed(() =>
  props.state.selected?.kind === 'block' ? props.state.selected.id : null,
);
const selectedRowId = computed(() =>
  props.state.selected?.kind === 'row' ? props.state.selected.id : null,
);
const selectedColumnId = computed(() =>
  props.state.selected?.kind === 'column' ? props.state.selected.id : null,
);

const emailStyle = computed(() => ({
  width: isMobile.value ? '375px' : `${design.value.body.contentWidth}px`,
  backgroundColor: design.value.body.backgroundColor,
}));
const isEditingText = computed(() => inlineToolbarVisible.value);

function paddingCss(padding: Row['padding'] | Column['padding'] | undefined): string {
  if (!padding) return '0px';
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function rowStyle(row: Row) {
  return {
    backgroundColor: row.backgroundColor === 'transparent' ? 'transparent' : row.backgroundColor,
  };
}

function columnStyle(column: Column) {
  const border =
    column.borderWidth && column.borderWidth > 0
      ? `${column.borderWidth}px ${column.borderStyle ?? 'solid'} ${column.borderColor || '#cbd5e1'}`
      : undefined;
  return {
    width: `${column.width}%`,
    padding: paddingCss(column.padding),
    backgroundColor: column.backgroundColor === 'transparent' ? 'transparent' : column.backgroundColor,
    ...(border ? { border } : {}),
    ...(column.borderRadius ? { borderRadius: `${column.borderRadius}px` } : {}),
  };
}

function selectDesign() {
  props.editor.select({ kind: 'design' });
}

function selectRow(id: string, event: MouseEvent) {
  event.stopPropagation();
  props.editor.select({ kind: 'row', id });
}

function selectColumn(id: string, event: MouseEvent) {
  event.stopPropagation();
  props.editor.select({ kind: 'column', id });
}

function selectBlock(id: string, event: MouseEvent) {
  event.stopPropagation();
  props.editor.select({ kind: 'block', id });
}

function startRowDrag(event: DragEvent, rowId: string) {
  startDrag(event, { kind: 'row', rowId });
}

function startBlockDrag(event: DragEvent, blockId: string) {
  startDrag(event, { kind: 'block', blockId });
}

function onRowDragOver(row: Row, rowIndex: number, event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  dropHint.value = { kind: 'row', rowId: row.id, rowIndex };
}

function onColumnDragOver(row: Row, column: Column, rowIndex: number, event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  dropHint.value = { kind: 'column', rowId: row.id, rowIndex, columnId: column.id };
}

function onBlockDragOver(
  row: Row,
  column: Column,
  rowIndex: number,
  blockIndex: number,
  event: DragEvent,
) {
  event.preventDefault();
  event.stopPropagation();
  dropHint.value = {
    kind: 'block',
    rowId: row.id,
    rowIndex,
    columnId: column.id,
    index: blockIndex,
  };
}

function onRowDrop(row: Row, rowIndex: number, event: DragEvent) {
  const hint = dropHint.value;
  const target: DropTarget =
    hint && hint.rowId === row.id ? hint : { kind: 'row', rowId: row.id, rowIndex };
  applyDrop(props.editor, readDrag(event), target);
  endDrag();
}

function onColumnDrop(row: Row, column: Column, rowIndex: number, event: DragEvent) {
  const hint = dropHint.value;
  const target: DropTarget =
    hint && hint.kind !== 'row' && hint.rowId === row.id && hint.columnId === column.id
      ? hint
      : { kind: 'column', rowId: row.id, rowIndex, columnId: column.id };
  applyDrop(props.editor, readDrag(event), target);
  endDrag();
}

function onBlockDrop(row: Row, column: Column, rowIndex: number, blockIndex: number, event: DragEvent) {
  applyDrop(props.editor, readDrag(event), {
    kind: 'block',
    rowId: row.id,
    rowIndex,
    columnId: column.id,
    index: blockIndex,
  });
  endDrag();
}

function startCanvasPointerDrag(event: PointerEvent, payload: DragPayload) {
  startPointerDrag(event, payload, {
    onHover: (element) => {
      dropHint.value = resolveDropTarget(element);
    },
    onDrop: (element, dropped) => {
      applyDrop(props.editor, dropped, resolveDropTarget(element));
      endDrag();
    },
  });
}

function onRowPointerDown(event: PointerEvent, rowId: string) {
  startCanvasPointerDrag(event, { kind: 'row', rowId });
}

function onBlockPointerDown(event: PointerEvent, blockId: string) {
  startCanvasPointerDrag(event, { kind: 'block', blockId });
}

function onCanvasDragLeave(event: DragEvent) {
  if (!event.relatedTarget && !pointerDragPayload.value) dropHint.value = null;
}

function moveRowBy(rowId: string, rowIndex: number, delta: number) {
  const next = rowIndex + delta;
  if (next < 0 || next >= rows.value.length) return;
  props.editor.moveRow(rowId, next);
}

function moveBlockBy(blockId: string, delta: number) {
  const found = findBlock(design.value, blockId);
  if (!found) return;
  const length = found.column.blocks.length;
  const targetIndex =
    delta < 0 ? found.index - 1 : found.index + 2;
  if (delta < 0 && found.index === 0) return;
  if (delta > 0 && found.index >= length - 1) return;
  props.editor.moveBlock(blockId, {
    rowId: found.row.id,
    columnId: found.column.id,
    index: targetIndex,
  });
}

function addTextTo(row: Row, column: Column) {
  props.editor.addBlock('text', { rowId: row.id, columnId: column.id });
}

function addRow() {
  props.editor.addRow(1);
}
</script>

<template>
  <div
    class="omb-canvas"
    :class="{ 'is-mobile': isMobile, 'is-editing-text': isEditingText }"
    data-testid="canvas"
    :style="{ backgroundColor: design.body.backgroundColor }"
    @click="selectDesign"
    @dragleave="onCanvasDragLeave"
  >
    <div class="omb-email" :style="emailStyle" data-testid="email-canvas" @click.self="selectDesign">
      <div v-if="rows.length === 0" class="omb-empty" data-testid="empty-state">
        <div class="omb-empty-art">
          <AppIcon name="sparkles" :size="28" />
        </div>
        <h2>Start building your email</h2>
        <p>Add a row, drop in a block, or pick a template to get going.</p>
        <div class="omb-empty-actions">
          <button type="button" class="omb-btn omb-btn-primary" data-testid="empty-add-row" @click.stop="addRow">
            <AppIcon name="plus" :size="16" /> Add a row
          </button>
          <button type="button" class="omb-btn" data-testid="empty-templates" @click.stop="emit('open-templates')">
            <AppIcon name="templates" :size="16" /> Browse templates
          </button>
        </div>
      </div>

      <div
        v-for="(row, rowIndex) in rows"
        :key="row.id"
        class="omb-row"
        :class="{
          'is-selected': selectedRowId === row.id,
          'is-conditional': !!row.condition,
          'is-drop-row': dropHint?.kind === 'row' && dropHint.rowId === row.id,
          'is-drop-in': !!dropHint && dropHint.kind !== 'row' && dropHint.rowId === row.id,
        }"
        :style="rowStyle(row)"
        :data-row-id="row.id"
        :data-drop-row-id="row.id"
        :data-drop-row-index="rowIndex"
        :data-testid="`row-${rowIndex}`"
        @click="selectRow(row.id, $event)"
        @dragover="onRowDragOver(row, rowIndex, $event)"
        @drop.stop="onRowDrop(row, rowIndex, $event)"
      >
        <button
          type="button"
          class="omb-row-grip"
          title="Drag to reorder row"
          aria-label="Drag row"
          :data-testid="`row-drag-${rowIndex}`"
          draggable="true"
          @click.stop
          @dragstart.stop="startRowDrag($event, row.id)"
          @dragend="endDrag"
          @pointerdown.stop="onRowPointerDown($event, row.id)"
        >
          <AppIcon name="drag" :size="14" />
        </button>

        <div class="omb-row-toolbar" :class="{ 'is-visible': selectedRowId === row.id }">
          <button
            type="button"
            class="omb-handle"
            title="Drag row"
            aria-label="Drag row"
            draggable="true"
            @click.stop
            @dragstart.stop="startRowDrag($event, row.id)"
            @dragend="endDrag"
            @pointerdown.stop="onRowPointerDown($event, row.id)"
          >
            <AppIcon name="drag" :size="15" />
          </button>
          <span class="omb-row-label">Row {{ rowIndex + 1 }}</span>
          <span
            v-if="row.condition"
            class="omb-condition-badge"
            data-testid="row-condition-badge"
            :title="`Condition: ${row.condition.field} ${row.condition.operator}`"
          >
            Conditional
          </span>
          <button
            v-if="rowIndex > 0"
            type="button"
            class="omb-icon-btn"
            title="Move row up"
            aria-label="Move row up"
            @click.stop="moveRowBy(row.id, rowIndex, -1)"
          >
            <AppIcon name="chevronUp" :size="15" />
          </button>
          <button
            v-if="rowIndex < rows.length - 1"
            type="button"
            class="omb-icon-btn"
            title="Move row down"
            aria-label="Move row down"
            @click.stop="moveRowBy(row.id, rowIndex, 1)"
          >
            <AppIcon name="chevronDown" :size="15" />
          </button>
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            title="Delete row"
            aria-label="Delete row"
            :data-testid="`delete-row-${rowIndex}`"
            @click.stop="editor.removeRow(row.id)"
          >
            <AppIcon name="trash" :size="15" />
          </button>
        </div>

        <div class="omb-row-columns">
          <div
            v-for="column in row.columns"
            :key="column.id"
            class="omb-col"
            :class="{
              'is-selected': selectedColumnId === column.id,
              'is-hide-desktop': column.hideOnDesktop,
              'is-hide-mobile': column.hideOnMobile,
              'is-drop-column': dropHint?.kind === 'column' && dropHint.columnId === column.id,
              'is-drop-blocks': dropHint?.kind === 'block' && dropHint.columnId === column.id,
            }"
            :style="columnStyle(column)"
            :data-column-id="column.id"
            :data-drop-row-id="row.id"
            :data-drop-row-index="rowIndex"
            :data-drop-column-id="column.id"
            @click="selectColumn(column.id, $event)"
            @dragover="onColumnDragOver(row, column, rowIndex, $event)"
            @drop.stop="onColumnDrop(row, column, rowIndex, $event)"
          >
            <div
              v-for="(block, blockIndex) in column.blocks"
              :key="block.id"
              class="omb-block"
              :class="{
                'is-selected': selectedBlockId === block.id,
                'is-spacer': block.type === 'spacer',
                'is-conditional': !!block.condition,
                'is-drop-before':
                  dropHint?.kind === 'block' &&
                  dropHint.columnId === column.id &&
                  dropHint.index === blockIndex,
              }"
              :data-block-id="block.id"
              :data-block-type="block.type"
              :data-drop-row-id="row.id"
              :data-drop-row-index="rowIndex"
              :data-drop-column-id="column.id"
              :data-drop-block-index="blockIndex"
              @click="selectBlock(block.id, $event)"
              @dragover="onBlockDragOver(row, column, rowIndex, blockIndex, $event)"
              @drop.stop="onBlockDrop(row, column, rowIndex, blockIndex, $event)"
            >
              <div class="omb-block-toolbar" :class="{ 'is-visible': selectedBlockId === block.id }">
                <span
                  v-if="block.condition"
                  class="omb-condition-badge"
                  data-testid="block-condition-badge"
                  :title="`Condition: ${block.condition.field} ${block.condition.operator}`"
                >
                  Conditional
                </span>
                <button
                  type="button"
                  class="omb-handle"
                  title="Drag block"
                  aria-label="Drag block"
                  draggable="true"
                  @click.stop
                  @dragstart.stop="startBlockDrag($event, block.id)"
                  @dragend="endDrag"
                  @pointerdown.stop="onBlockPointerDown($event, block.id)"
                >
                  <AppIcon name="drag" :size="15" />
                </button>
                <button
                  v-if="blockIndex > 0"
                  type="button"
                  class="omb-icon-btn"
                  title="Move block up"
                  aria-label="Move block up"
                  @click.stop="moveBlockBy(block.id, -1)"
                >
                  <AppIcon name="chevronUp" :size="15" />
                </button>
                <button
                  v-if="blockIndex < column.blocks.length - 1"
                  type="button"
                  class="omb-icon-btn"
                  title="Move block down"
                  aria-label="Move block down"
                  @click.stop="moveBlockBy(block.id, 1)"
                >
                  <AppIcon name="chevronDown" :size="15" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn"
                  title="Duplicate block"
                  aria-label="Duplicate block"
                  @click.stop="editor.duplicateBlock(block.id)"
                >
                  <AppIcon name="copy" :size="15" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn omb-danger"
                  title="Delete block"
                  aria-label="Delete block"
                  :data-testid="`delete-block-${block.id}`"
                  @click.stop="editor.removeBlock(block.id)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </div>
              <BlockView :block="block" :design="design" :editor="editor" :state="state" />
            </div>

            <button
              type="button"
              class="omb-col-add"
              title="Add text block"
              :data-testid="`col-add-${column.id}`"
              @click.stop="addTextTo(row, column)"
            >
              <AppIcon name="plus" :size="14" /> Text
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
