<script setup lang="ts">
import { computed } from 'vue';
import {
  customToolSupportsDisplayMode,
  type BuiltInBlockType,
  type Editor,
  type EditorState,
} from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import { applyDrop, resolveDropTarget } from '../dnd.js';
import { dropHint, endDrag, startDrag, startPointerDrag } from '../drag.js';

const props = defineProps<{ editor: Editor; state: EditorState }>();

const builtInBlocks: { type: BuiltInBlockType; label: string; icon: string }[] = [
  { type: 'text', label: 'Text', icon: 'text' },
  { type: 'image', label: 'Image', icon: 'image' },
  { type: 'button', label: 'Button', icon: 'button' },
  { type: 'divider', label: 'Divider', icon: 'divider' },
  { type: 'spacer', label: 'Spacer', icon: 'spacer' },
  { type: 'html', label: 'HTML', icon: 'html' },
  { type: 'menu', label: 'Menu', icon: 'menu' },
  { type: 'table', label: 'Table', icon: 'table' },
  { type: 'social', label: 'Social', icon: 'social' },
  { type: 'video', label: 'Video', icon: 'video' },
];

const layouts = [
  { columns: 1, label: '1 column' },
  { columns: 2, label: '2 columns' },
  { columns: 3, label: '3 columns' },
];

const tools = computed(() => {
  void props.state;
  const mode = props.editor.getDisplayMode();
  return props.editor
    .listTools()
    .filter((tool) => customToolSupportsDisplayMode(tool, mode));
});

function addBlock(type: string) {
  props.editor.addBlock(type);
}

function dragBlock(event: DragEvent, blockType: string) {
  startDrag(event, { kind: 'new-block', blockType });
}

function pointerDragBlock(event: PointerEvent, blockType: string) {
  const payload = { kind: 'new-block' as const, blockType };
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
</script>

<template>
  <div class="omb-panel-section">
    <h3 class="omb-panel-title">Blocks</h3>
    <p class="omb-panel-hint">Click to insert or drag onto the canvas.</p>
    <div class="omb-block-grid">
      <button
        v-for="item in builtInBlocks"
        :key="item.type"
        type="button"
        class="omb-palette-item"
        :data-testid="`palette-${item.type}`"
        draggable="true"
        @click="addBlock(item.type)"
        @dragstart="dragBlock($event, item.type)"
        @dragend="endDrag"
        @pointerdown="pointerDragBlock($event, item.type)"
      >
        <AppIcon :name="item.icon" />
        <span>{{ item.label }}</span>
      </button>
      <button
        v-for="tool in tools"
        :key="tool.name"
        type="button"
        class="omb-palette-item omb-palette-custom"
        :data-testid="`palette-custom-${tool.name}`"
        draggable="true"
        @click="addBlock(`custom:${tool.name}`)"
        @dragstart="dragBlock($event, `custom:${tool.name}`)"
        @dragend="endDrag"
        @pointerdown="pointerDragBlock($event, `custom:${tool.name}`)"
      >
        <AppIcon :name="tool.icon ?? 'sparkles'" />
        <span>{{ tool.label }}</span>
      </button>
    </div>

    <h3 class="omb-panel-title omb-mt">Layouts</h3>
    <div class="omb-layout-list">
      <button
        v-for="layout in layouts"
        :key="layout.columns"
        type="button"
        class="omb-layout-btn"
        :data-testid="`add-row-${layout.columns}`"
        :aria-label="`Add ${layout.label} row`"
        @click="editor.addRow(layout.columns)"
      >
        <span class="omb-layout-preview">
          <span v-for="i in layout.columns" :key="i" class="omb-layout-cell" />
        </span>
        <span>{{ layout.label }}</span>
      </button>
    </div>
  </div>
</template>
