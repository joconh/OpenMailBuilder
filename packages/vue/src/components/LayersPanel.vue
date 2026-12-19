<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import type { Block, Editor, EditorState } from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';

const props = defineProps<{ editor: Editor; state: EditorState }>();
const emit = defineEmits<{ (e: 'delete-row', id: string): void }>();

interface LayerItem {
  key: string;
  type: 'row' | 'column' | 'block';
  id: string;
  index: number;
  level: 1 | 2 | 3;
  label: string;
  meta: string;
  icon: string;
  parentKey?: string;
  hasChildren: boolean;
  selected: boolean;
  ariaLabel: string;
}

const collapsed = ref<Record<string, boolean>>({});
const activeKey = ref<string | null>(null);
const treeEl = ref<HTMLElement | null>(null);

function isExpanded(key: string): boolean {
  return !collapsed.value[key];
}

function toggle(key: string) {
  collapsed.value = { ...collapsed.value, [key]: !collapsed.value[key] };
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function blockLabel(block: Block): string {
  switch (block.type) {
    case 'text':
      return stripTags(block.content).slice(0, 36) || 'Empty text';
    case 'image':
      return block.alt || 'Image';
    case 'button':
      return block.text || 'Button';
    case 'divider':
      return 'Divider';
    case 'spacer':
      return `Spacer ${block.height}px`;
    case 'html':
      return 'HTML';
    case 'menu':
      return `Menu (${block.items.length})`;
    case 'table':
      return `Table ${block.headers.length}×${block.rows.length}`;
    case 'social':
      return `Social (${block.links.length})`;
    case 'video':
      return block.thumbnailAlt || 'Video';
    case 'custom':
      return block.label || block.name;
  }
}

const items = computed(() => {
  const out: LayerItem[] = [];
  const selected = props.state.selected;
  for (const row of props.state.design.rows) {
    const rowIndex = out.filter((item) => item.type === 'row').length;
    const rowKey = `row:${row.id}`;
    const rowBlocks = row.columns.reduce((sum, column) => sum + column.blocks.length, 0);
    const rowLabel = `Row ${rowIndex + 1}`;
    const rowMeta = `${row.columns.length} col · ${rowBlocks} blocks`;
    out.push({
      key: rowKey,
      type: 'row',
      id: row.id,
      index: rowIndex,
      level: 1,
      label: rowLabel,
      meta: rowMeta,
      icon: 'rows',
      hasChildren: row.columns.length > 0,
      selected: selected?.kind === 'row' && selected.id === row.id,
      ariaLabel: `${rowLabel}, ${row.columns.length} columns, ${rowBlocks} blocks`,
    });
    if (!isExpanded(rowKey)) continue;

    row.columns.forEach((column, columnIndex) => {
      const columnKey = `col:${column.id}`;
      const columnLabel = `Column ${columnIndex + 1}`;
      const columnMeta = `${column.width}% · ${column.blocks.length} blocks`;
      out.push({
        key: columnKey,
        type: 'column',
        id: column.id,
        index: columnIndex,
        level: 2,
        label: columnLabel,
        meta: columnMeta,
        icon: 'columns',
        parentKey: rowKey,
        hasChildren: column.blocks.length > 0,
        selected: selected?.kind === 'column' && selected.id === column.id,
        ariaLabel: `${columnLabel}, ${column.width}% width, ${column.blocks.length} blocks`,
      });
      if (!isExpanded(columnKey)) return;

      column.blocks.forEach((block, blockIndex) => {
        const label = blockLabel(block);
        out.push({
          key: `block:${block.id}`,
          type: 'block',
          id: block.id,
          index: blockIndex,
          level: 3,
          label,
          meta: `#${blockIndex + 1}`,
          icon: block.type,
          parentKey: columnKey,
          hasChildren: false,
          selected: selected?.kind === 'block' && selected.id === block.id,
          ariaLabel: `${block.type} block ${blockIndex + 1}: ${label}`,
        });
      });
    });
  }
  return out;
});

const tabbableKey = computed(() => {
  const list = items.value;
  if (!list.length) return null;
  if (activeKey.value && list.some((item) => item.key === activeKey.value)) return activeKey.value;
  return list.find((item) => item.selected)?.key ?? list[0]!.key;
});

function selectItem(item: LayerItem) {
  activeKey.value = item.key;
  props.editor.select({ kind: item.type, id: item.id });
}

function focusItem(key: string) {
  activeKey.value = key;
  void nextTick(() => {
    const nodes = treeEl.value?.querySelectorAll<HTMLElement>('[role="treeitem"]');
    nodes?.forEach((node) => {
      if (node.dataset.outlineKey === key) node.focus();
    });
  });
}

function onTreeKeydown(event: KeyboardEvent, item: LayerItem) {
  const target = event.target as HTMLElement;
  if (target.dataset.outlineKey !== item.key) return;
  const list = items.value;
  const index = list.findIndex((entry) => entry.key === item.key);
  if (index === -1) return;
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      focusItem(list[Math.min(index + 1, list.length - 1)]!.key);
      break;
    case 'ArrowUp':
      event.preventDefault();
      focusItem(list[Math.max(index - 1, 0)]!.key);
      break;
    case 'Home':
      event.preventDefault();
      focusItem(list[0]!.key);
      break;
    case 'End':
      event.preventDefault();
      focusItem(list[list.length - 1]!.key);
      break;
    case 'ArrowRight': {
      if (!item.hasChildren) break;
      event.preventDefault();
      if (!isExpanded(item.key)) {
        toggle(item.key);
      } else {
        const child = list[index + 1];
        if (child?.parentKey === item.key) focusItem(child.key);
      }
      break;
    }
    case 'ArrowLeft':
      event.preventDefault();
      if (item.hasChildren && isExpanded(item.key)) {
        toggle(item.key);
      } else if (item.parentKey) {
        focusItem(item.parentKey);
      }
      break;
    case 'Enter':
    case ' ':
      event.preventDefault();
      selectItem(item);
      break;
  }
}
</script>

<template>
  <div class="omb-layers" data-testid="layers-panel">
    <div class="omb-panel-header-row">
      <h3 class="omb-panel-title">Layers</h3>
      <span class="omb-panel-hint">{{ items.length }} items</span>
    </div>
    <p v-if="items.length === 0" class="omb-panel-hint">No rows yet.</p>
    <div
      v-else
      ref="treeEl"
      class="omb-tree"
      role="tree"
      aria-label="Email layers"
      data-testid="layers-tree"
    >
      <div
        v-for="item in items"
        :key="item.key"
        role="treeitem"
        class="omb-tree-item"
        :class="[`is-${item.type}`, { 'is-selected': item.selected }]"
        :style="{ '--omb-tree-level': item.level - 1 }"
        :aria-level="item.level"
        :aria-selected="item.selected"
        :aria-expanded="item.hasChildren ? isExpanded(item.key) : undefined"
        :aria-label="item.ariaLabel"
        :data-outline-key="item.key"
        :data-testid="`layer-${item.type}-${item.id}`"
        :tabindex="tabbableKey === item.key ? 0 : -1"
        @click="selectItem(item)"
        @focus="activeKey = item.key"
        @keydown="onTreeKeydown($event, item)"
      >
        <button
          v-if="item.hasChildren"
          type="button"
          class="omb-tree-toggle"
          tabindex="-1"
          :aria-label="`${isExpanded(item.key) ? 'Collapse' : 'Expand'} ${item.label}`"
          :data-testid="`layer-toggle-${item.id}`"
          @click.stop="toggle(item.key)"
        >
          <AppIcon name="chevronDown" :size="12" />
        </button>
        <span v-else class="omb-tree-spacer" aria-hidden="true" />
        <AppIcon :name="item.icon" :size="14" />
        <span class="omb-tree-label">{{ item.label }}</span>
        <span class="omb-tree-meta">{{ item.meta }}</span>
        <span v-if="item.type === 'row'" class="omb-tree-actions">
          <button
            v-if="item.index > 0"
            type="button"
            class="omb-tree-action"
            title="Move row up"
            aria-label="Move row up"
            :data-testid="`layer-row-up-${item.id}`"
            @click.stop="editor.moveRow(item.id, item.index - 1)"
          >
            <AppIcon name="chevronUp" :size="13" />
          </button>
          <button
            v-if="item.index < state.design.rows.length - 1"
            type="button"
            class="omb-tree-action"
            title="Move row down"
            aria-label="Move row down"
            :data-testid="`layer-row-down-${item.id}`"
            @click.stop="editor.moveRow(item.id, item.index + 1)"
          >
            <AppIcon name="chevronDown" :size="13" />
          </button>
          <button
            type="button"
            class="omb-tree-action omb-danger"
            title="Delete row"
            aria-label="Delete row"
            :data-testid="`layer-row-delete-${item.id}`"
            @click.stop="emit('delete-row', item.id)"
          >
            <AppIcon name="trash" :size="13" />
          </button>
        </span>
      </div>
    </div>
  </div>
</template>
