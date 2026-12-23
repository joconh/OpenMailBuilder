<script setup lang="ts">
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 18 });

const paths: Record<string, string> = {
  text: 'M5 6h14M12 6v12M9 18h6',
  image: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01',
  button: 'M4 8h16v8H4zM8 12h8',
  divider: 'M4 12h16M4 7h6M14 17h6',
  spacer: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4',
  html: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  countdown: 'M7 3h10v4H7zM5 7h14v14H5zM9 12h6M9 16h4',
  cards: 'M3 4h8v16H3zM13 4h8v16h-8zM3 12h8M13 12h8',
  social: 'M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3z',
  custom: 'M12 3l2.2 5.3L20 9l-4 3.8 1.1 5.7L12 15.7 6.9 18.5 8 12.8 4 9l5.8-.7z',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-1',
  redo: 'M15 7l5 5-5 5M20 12H10a5 5 0 000 10h1',
  desktop: 'M3 5h18v11H3zM8 20h8M12 16v4',
  mobile: 'M8 3h8v18H8zM11 18h2',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
  download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  save: 'M5 4h12l3 3v13H5zM8 4v6h8V4M8 20v-6h8v6',
  folder: 'M3 6h7l2 2h9v11H3z',
  trash: 'M4 6h16M9 6V4h6v2M6 6l1 14h10l1-14M10 10v6M14 10v6',
  copy: 'M8 8h11v11H8zM5 16V5h11',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  chevronUp: 'M6 15l6-6 6 6',
  chevronDown: 'M6 9l6 6 6-6',
  drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  rows: 'M4 5h16v5H4zM4 14h16v5H4z',
  columns: 'M4 5h16v14H4zM10 5v14M15 5v14',
  blocks: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  templates: 'M4 5h16v4H4zM4 12h7v7H4zM13 12h7v7h-7z',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  sparkles: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM19 15l.8 1.8L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  check: 'M5 12l5 5 9-10',
  history: 'M4 12a8 8 0 108-8H7m0 0V1m0 3h3M12 7v5l3 2',
  alignLeft: 'M4 6h16M4 12h10M4 18h14',
  alignCenter: 'M4 6h16M7 12h10M5 18h14',
  alignRight: 'M4 6h16M10 12h10M6 18h14',
  listUl: 'M4 6h.01M9 6h11M4 12h.01M9 12h11M4 18h.01M9 18h11',
  listOl: 'M4 6h2v4M4 14h2l-2 4h2M10 6h10M10 12h10M10 18h10',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.5 1.5M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.5-1.5',
  clearFormat: 'M4 7V5h16v2M9 5l4 14M7 19h10M4 15l16-6',
  sliders: 'M4 7h10M18 7h2M4 12h2M10 12h10M4 17h7M15 17h5M14 5v4M8 10v4M13 15v4',
  send: 'M21 3L10 14M21 3l-6 18-5-7-7-5z',
  search: 'M10.5 4a6.5 6.5 0 103.9 11.7L20 21M10.5 4a6.5 6.5 0 013.9 11.7',
  chevronLeft: 'M15 6l-6 6 6 6',
  chevronRight: 'M9 6l6 6-6 6',
  wrap: 'M4 6h16M4 12h13a3 3 0 010 6h-4M4 18h5M16 15l-3 3 3 3',
};

const d = (name: string) => paths[name] ?? paths.blocks;
void props;
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="omb-icon"
  >
    <path :d="d(name)" />
  </svg>
</template>
