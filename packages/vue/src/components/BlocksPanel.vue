<script setup lang="ts">
import { computed } from 'vue';
import {
  customToolSupportsDisplayMode,
  isBlockTypeAllowed,
  type BuiltInBlockType,
  type Editor,
  type EditorState,
} from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import { applyDrop, resolveDropTarget } from '../dnd.js';
import { dropHint, endDrag, startDrag, startPointerDrag } from '../drag.js';
import { formatMessage, useEditorMessages } from '../messages.js';

const props = defineProps<{ editor: Editor; state: EditorState }>();

const builtInBlocks: { type: BuiltInBlockType; labelKey: keyof ReturnType<typeof useEditorMessages>['value']; icon: string }[] = [
  { type: 'text', labelKey: 'blockText', icon: 'text' },
  { type: 'image', labelKey: 'blockImage', icon: 'image' },
  { type: 'button', labelKey: 'blockButton', icon: 'button' },
  { type: 'divider', labelKey: 'blockDivider', icon: 'divider' },
  { type: 'spacer', labelKey: 'blockSpacer', icon: 'spacer' },
  { type: 'html', labelKey: 'blockHtml', icon: 'html' },
  { type: 'menu', labelKey: 'blockMenu', icon: 'menu' },
  { type: 'table', labelKey: 'blockTable', icon: 'table' },
  { type: 'countdown', labelKey: 'blockCountdown', icon: 'countdown' },
  { type: 'cards', labelKey: 'blockCards', icon: 'cards' },
  { type: 'social', labelKey: 'blockSocial', icon: 'social' },
  { type: 'video', labelKey: 'blockVideo', icon: 'video' },
];

const layoutCounts = [1, 2, 3, 4] as const;
const layoutLabelKeys = {
  1: 'oneColumn',
  2: 'twoColumns',
  3: 'threeColumns',
  4: 'fourColumns',
} as const;

const config = props.editor.getConfig();
const messages = useEditorMessages();
const layouts = computed(() =>
  layoutCounts.map((columns) => ({
    columns,
    label: messages.value[layoutLabelKeys[columns]],
  })),
);
const availableBuiltInBlocks = computed(() => {
  void props.state;
  return builtInBlocks
    .filter((item) => isBlockTypeAllowed(config.restrictions, item.type))
    .map((item) => ({ ...item, label: messages.value[item.labelKey] }));
});
function addRowAria(label: string): string {
  return formatMessage(messages.value.addRowAria, { label });
}
const tools = computed(() => {
  void props.state;
  const mode = props.editor.getDisplayMode();
  return props.editor
    .listTools()
    .filter(
      (tool) =>
        customToolSupportsDisplayMode(tool, mode) &&
        isBlockTypeAllowed(config.restrictions, `custom:${tool.name}`),
    );
});
const canAddRow = computed(() => {
  const max = config.restrictions.maxRows;
  return max === undefined || props.state.design.rows.length < max;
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
    <h3 class="omb-panel-title">{{ messages.blocksTitle }}</h3>
    <p class="omb-panel-hint">{{ messages.blocksHint }}</p>
    <div class="omb-block-grid">
      <button
        v-for="item in availableBuiltInBlocks"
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

    <h3 class="omb-panel-title omb-mt">{{ messages.layouts }}</h3>
    <div class="omb-layout-list">
      <button
        v-for="layout in layouts"
        :key="layout.columns"
        type="button"
        class="omb-layout-btn"
        :data-testid="`add-row-${layout.columns}`"
        :aria-label="addRowAria(layout.label)"
        :disabled="!canAddRow"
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
