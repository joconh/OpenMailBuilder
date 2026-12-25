<script setup lang="ts">
import { computed } from 'vue';
import { sortColumnsForMobile, type Column, type Editor, type EditorState, type Row } from '@openmailbuilder/core';
import BlockView from './BlockView.vue';
import { withBackground } from '../background.js';
import AppIcon from './AppIcon.vue';
import { inlineToolbarVisible } from '../textEditing.js';
import { applyDrop, resolveDropTarget, type DropTarget } from '../dnd.js';
import {
  formatMessage,
  localizedConditionOperatorLabel,
  useEditorMessages,
} from '../messages.js';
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
const emit = defineEmits<{ (e: 'open-templates'): void; (e: 'deleted', kind: 'row' | 'block'): void }>();

const messages = useEditorMessages();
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

const bodyBackgroundStyle = computed(() =>
  withBackground(design.value.body.backgroundColor, design.value.body),
);
const emailStyle = computed(() => ({
  width: isMobile.value ? '375px' : `${design.value.body.contentWidth}px`,
  direction: design.value.body.direction === 'ltr' || design.value.body.direction === 'rtl' ? design.value.body.direction : undefined,
  ...bodyBackgroundStyle.value,
}));
const isEditingText = computed(() => inlineToolbarVisible.value);

function paddingCss(padding: Row['padding'] | Column['padding'] | undefined): string {
  if (!padding) return '0px';
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

function rowStyle(row: Row) {
  return {
    padding: paddingCss(row.padding),
    ...withBackground(row.backgroundColor, row),
    ...(row.borderWidth && row.borderWidth > 0
      ? {
          borderWidth: `${row.borderWidth}px`,
          borderStyle: row.borderStyle ?? 'solid',
          borderColor: row.borderColor || '#cbd5e1',
        }
      : {}),
    ...(row.borderRadius && row.borderRadius > 0
      ? { borderRadius: `${row.borderRadius}px` }
      : {}),
  };
}

function displayedColumns(row: Row): Column[] {
  if (isMobile.value && row.mobileStack !== false) {
    return sortColumnsForMobile(row.columns);
  }
  return row.columns;
}

function columnStyle(column: Column, row: Row) {
  const border =
    column.borderWidth && column.borderWidth > 0
      ? `${column.borderWidth}px ${column.borderStyle ?? 'solid'} ${column.borderColor || '#cbd5e1'}`
      : undefined;
  const keepSideBySide = isMobile.value && row.mobileStack === false && row.columns.length > 1;
  return {
    width: `${column.width}%`,
    ...(keepSideBySide ? { flex: `0 0 ${column.width}%` } : {}),
    padding: paddingCss(column.padding),
    ...withBackground(column.backgroundColor, column),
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

function addTextTo(row: Row, column: Column, index?: number) {
  props.editor.addBlock('text', { rowId: row.id, columnId: column.id, index });
}

function addRow(index?: number) {
  if (props.editor.getConfig().restrictions.maxRows !== undefined) {
    const max = props.editor.getConfig().restrictions.maxRows;
    if (max !== undefined && props.state.design.rows.length >= max) return;
  }
  props.editor.addRow(1, index);
}

function removeRow(rowId: string) {
  props.editor.removeRow(rowId);
  emit('deleted', 'row');
}

function removeBlock(blockId: string) {
  props.editor.removeBlock(blockId);
  emit('deleted', 'block');
}
</script>

<template>
  <div
    class="omb-canvas"
    :class="{ 'is-mobile': isMobile, 'is-editing-text': isEditingText }"
    data-testid="canvas"
    :style="bodyBackgroundStyle"
    @click="selectDesign"
    @dragleave="onCanvasDragLeave"
  >
    <div class="omb-email" :style="emailStyle" :dir="design.body.direction" data-testid="email-canvas" @click.self="selectDesign">
      <div v-if="rows.length === 0" class="omb-empty" data-testid="empty-state">
        <div class="omb-empty-art">
          <AppIcon name="sparkles" :size="28" />
        </div>
        <h2>{{ messages.emptyTitle }}</h2>
        <p>{{ messages.emptyHint }}</p>
        <div class="omb-empty-actions">
          <button type="button" class="omb-btn omb-btn-primary" data-testid="empty-add-row" @click.stop="addRow()">
            <AppIcon name="plus" :size="16" /> {{ messages.addRow }}
          </button>
          <button type="button" class="omb-btn" data-testid="empty-templates" @click.stop="emit('open-templates')">
            <AppIcon name="templates" :size="16" /> {{ messages.browseTemplates }}
          </button>
        </div>
      </div>

      <div
        v-for="(row, rowIndex) in rows"
        :key="row.id"
        class="omb-row"
        :class="{
          'is-selected': selectedRowId === row.id,
          'is-hide-desktop': row.hideOnDesktop,
          'is-hide-mobile': row.hideOnMobile,
          'is-mobile-no-stack': isMobile && row.mobileStack === false,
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
          :title="messages.dragReorderRow"
          :aria-label="messages.dragRow"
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
            :title="messages.dragRow"
            :aria-label="messages.dragRow"
            draggable="true"
            @click.stop
            @dragstart.stop="startRowDrag($event, row.id)"
            @dragend="endDrag"
            @pointerdown.stop="onRowPointerDown($event, row.id)"
          >
            <AppIcon name="drag" :size="15" />
          </button>
          <span class="omb-row-label">{{ formatMessage(messages.rowLabel, { index: rowIndex + 1 }) }}</span>
          <span
            v-if="row.condition"
            class="omb-condition-badge"
            data-testid="row-condition-badge"
            :title="
              formatMessage(messages.conditionTitle, {
                field: row.condition.field,
                operator: localizedConditionOperatorLabel(messages, row.condition.operator),
              })
            "
          >
            {{ messages.conditional }}
          </span>
          <button
            type="button"
            class="omb-icon-btn"
            :title="messages.insertRowBelow"
            :aria-label="messages.insertRowBelow"
            :data-testid="`insert-row-after-${rowIndex}`"
            @mousedown.prevent
            @click.stop="addRow(rowIndex + 1)"
          >
            <AppIcon name="plus" :size="15" />
          </button>
          <button
            type="button"
            class="omb-icon-btn omb-danger"
            :title="messages.deleteRow"
            :aria-label="messages.deleteRow"
            :data-testid="`delete-row-${rowIndex}`"
            @mousedown.prevent
            @click.stop="removeRow(row.id)"
          >
            <AppIcon name="trash" :size="15" />
          </button>
        </div>

        <div class="omb-row-columns">
          <div
            v-for="column in displayedColumns(row)"
            :key="column.id"
            class="omb-col"
            :class="{
              'is-selected': selectedColumnId === column.id,
              'is-hide-desktop': column.hideOnDesktop,
              'is-hide-mobile': column.hideOnMobile,
              'is-drop-column': dropHint?.kind === 'column' && dropHint.columnId === column.id,
              'is-drop-blocks': dropHint?.kind === 'block' && dropHint.columnId === column.id,
            }"
            :style="columnStyle(column, row)"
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
                'is-hide-desktop': block.hideOnDesktop,
                'is-hide-mobile': block.hideOnMobile,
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
                  :title="
                    formatMessage(messages.conditionTitle, {
                      field: block.condition.field,
                      operator: localizedConditionOperatorLabel(messages, block.condition.operator),
                    })
                  "
                >
                  {{ messages.conditional }}
                </span>
                <button
                  type="button"
                  class="omb-handle"
                  :title="messages.dragBlock"
                  :aria-label="messages.dragBlock"
                  draggable="true"
                  @click.stop
                  @dragstart.stop="startBlockDrag($event, block.id)"
                  @dragend="endDrag"
                  @pointerdown.stop="onBlockPointerDown($event, block.id)"
                >
                  <AppIcon name="drag" :size="15" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn"
                  :title="messages.insertTextBlockBelow"
                  :aria-label="messages.insertTextBlockBelow"
                  :data-testid="`insert-block-after-${block.id}`"
                  @mousedown.prevent
                  @click.stop="addTextTo(row, column, blockIndex + 1)"
                >
                  <AppIcon name="plus" :size="15" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn"
                  :title="messages.duplicateBlock"
                  :aria-label="messages.duplicateBlock"
                  @mousedown.prevent
                  @click.stop="editor.duplicateBlock(block.id)"
                >
                  <AppIcon name="copy" :size="15" />
                </button>
                <button
                  type="button"
                  class="omb-icon-btn omb-danger"
                  :title="messages.deleteBlock"
                  :aria-label="messages.deleteBlock"
                  :data-testid="`delete-block-${block.id}`"
                  @mousedown.prevent
                  @click.stop="removeBlock(block.id)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </div>
              <BlockView :block="block" :design="design" :editor="editor" :state="state" />
            </div>

            <button
              type="button"
              class="omb-col-add"
              :title="messages.addTextBlock"
              :aria-label="messages.addTextBlock"
              :data-testid="`col-add-${column.id}`"
              @mousedown.prevent
              @click.stop="addTextTo(row, column)"
            >
              <AppIcon name="plus" :size="14" /> {{ messages.text }}
            </button>
          </div>
        </div>
      </div>
      <button
        v-if="rows.length > 0"
        type="button"
        class="omb-canvas-add-row"
        data-testid="canvas-add-row"
        :title="messages.addRow"
        @mousedown.prevent
        @click.stop="addRow()"
      >
        <AppIcon name="plus" :size="14" /> {{ messages.addRow }}
      </button>
    </div>
  </div>
</template>
