<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { utf8ByteLength } from '@openmailbuilder/core';
import AppIcon from './AppIcon.vue';
import { useEditorMessages } from '../messages.js';

const props = withDefaults(
  defineProps<{
    content: string;
    label: string;
    testid: string;
    searchLabel?: string;
    wrapLabel?: string;
    emptyLabel?: string;
    matchesLabel?: string;
    previousLabel?: string;
    nextLabel?: string;
    noMatchesLabel?: string;
    matchOfLabel?: string;
  }>(),
  {
    searchLabel: undefined,
    wrapLabel: undefined,
    emptyLabel: undefined,
    matchesLabel: undefined,
    previousLabel: undefined,
    nextLabel: undefined,
    noMatchesLabel: undefined,
    matchOfLabel: undefined,
  },
);
const messages = useEditorMessages();
const resolved = computed(() => ({
  searchLabel: props.searchLabel ?? messages.value.searchOutput,
  wrapLabel: props.wrapLabel ?? messages.value.wrapLines,
  emptyLabel: props.emptyLabel ?? messages.value.nothingToPreview,
  matchesLabel: props.matchesLabel ?? messages.value.searchMatches,
  previousLabel: props.previousLabel ?? messages.value.previousMatch,
  nextLabel: props.nextLabel ?? messages.value.nextMatch,
  noMatchesLabel: props.noMatchesLabel ?? messages.value.noMatches,
  matchOfLabel: props.matchOfLabel ?? messages.value.matchOf,
}));

const viewerEl = ref<HTMLElement | null>(null);
const search = ref('');
const wrap = ref(false);
const activeMatch = ref(0);

interface MatchRange {
  line: number;
  start: number;
  end: number;
  index: number;
}

interface LinePart {
  text: string;
  match: boolean;
  active: boolean;
  index: number;
}

interface ViewerLine {
  number: number;
  parts: LinePart[];
}

const normalizedContent = computed(() => props.content.replace(/\r\n/g, '\n'));
const sourceLines = computed(() => {
  const content = normalizedContent.value;
  return content.length ? content.split('\n') : [''];
});

const query = computed(() => search.value);
const loweredQuery = computed(() => query.value.toLocaleLowerCase());

const matches = computed<MatchRange[]>(() => {
  const needle = loweredQuery.value;
  if (!needle) return [];
  const ranges: MatchRange[] = [];
  const lines = sourceLines.value;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!;
    const haystack = line.toLocaleLowerCase();
    if (haystack.length !== line.length) {
      // Case folding can change string length for some locales; fall back to direct search.
      const direct = line.toLowerCase();
      let cursor = 0;
      while (needle && cursor <= direct.length) {
        const found = direct.indexOf(needle, cursor);
        if (found === -1) break;
        ranges.push({ line: lineIndex, start: found, end: found + needle.length, index: ranges.length });
        cursor = found + Math.max(1, needle.length);
      }
      continue;
    }
    let cursor = 0;
    while (cursor <= haystack.length) {
      const found = haystack.indexOf(needle, cursor);
      if (found === -1) break;
      ranges.push({ line: lineIndex, start: found, end: found + needle.length, index: ranges.length });
      cursor = found + Math.max(1, needle.length);
    }
  }
  return ranges;
});

const renderedLines = computed<ViewerLine[]>(() => {
  const lines = sourceLines.value;
  const ranges = matches.value;
  if (!ranges.length) {
    return lines.map((line, index) => ({
      number: index + 1,
      parts: [{ text: line, match: false, active: false, index: -1 }],
    }));
  }
  const byLine = new Map<number, MatchRange[]>();
  for (const range of ranges) {
    const list = byLine.get(range.line) ?? [];
    list.push(range);
    byLine.set(range.line, list);
  }
  return lines.map((line, index) => {
    const lineRanges = byLine.get(index);
    if (!lineRanges?.length) {
      return {
        number: index + 1,
        parts: [{ text: line, match: false, active: false, index: -1 }],
      };
    }
    const parts: LinePart[] = [];
    let cursor = 0;
    for (const range of lineRanges) {
      if (range.start > cursor) {
        parts.push({ text: line.slice(cursor, range.start), match: false, active: false, index: -1 });
      }
      parts.push({
        text: line.slice(range.start, range.end),
        match: true,
        active: range.index === activeMatch.value,
        index: range.index,
      });
      cursor = range.end;
    }
    if (cursor < line.length) {
      parts.push({ text: line.slice(cursor), match: false, active: false, index: -1 });
    }
    if (!parts.length) parts.push({ text: '', match: false, active: false, index: -1 });
    return { number: index + 1, parts };
  });
});

const matchLabel = computed(() => {
  if (!query.value) return '';
  if (!matches.value.length) return resolved.value.noMatchesLabel;
  return `${activeMatch.value + 1} ${resolved.value.matchOfLabel} ${matches.value.length}`;
});

const humanSize = computed(() => {
  const bytes = utf8ByteLength(normalizedContent.value);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
});

const sizeLabel = computed(() => {
  const bytes = utf8ByteLength(normalizedContent.value);
  const exact = bytes.toLocaleString('en-US');
  return `${humanSize.value} · ${exact} bytes`;
});

function scrollActiveIntoView() {
  void nextTick(() => {
    const active = viewerEl.value?.querySelector<HTMLElement>('.omb-code-match.is-active');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
}

function stepMatch(delta: number) {
  const total = matches.value.length;
  if (!total) return;
  activeMatch.value = (activeMatch.value + delta + total) % total;
  scrollActiveIntoView();
}

function onSearchInput(event: Event) {
  search.value = (event.target as HTMLInputElement).value;
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    stepMatch(event.shiftKey ? -1 : 1);
  }
}

function toggleWrap() {
  wrap.value = !wrap.value;
}

watch(query, () => {
  activeMatch.value = 0;
  if (query.value) scrollActiveIntoView();
});

watch(
  () => matches.value.length,
  (total) => {
    if (!total) {
      activeMatch.value = 0;
    } else if (activeMatch.value >= total) {
      activeMatch.value = total - 1;
    }
  },
);

</script>

<template>
  <div
    ref="viewerEl"
    class="omb-code-viewer"
    role="region"
    :aria-label="label"
    :data-testid="testid"
    tabindex="0"
  >
    <div class="omb-code-viewer-bar">
      <label class="omb-code-search">
        <AppIcon name="search" :size="14" />
        <span class="omb-sr-only">{{ resolved.searchLabel }}</span>
        <input
          type="search"
          :value="search"
          :aria-label="resolved.searchLabel"
          :placeholder="resolved.searchLabel"
          :data-testid="`${testid}-search`"
          @input="onSearchInput"
          @keydown="onSearchKeydown"
        />
      </label>
      <div class="omb-code-search-nav" role="group" :aria-label="resolved.matchesLabel">
        <button
          type="button"
          class="omb-icon-btn omb-code-nav-btn"
          :aria-label="resolved.previousLabel"
          :disabled="!matches.length"
          :data-testid="`${testid}-search-prev`"
          @click="stepMatch(-1)"
        >
          <AppIcon name="chevronLeft" :size="15" />
        </button>
        <button
          type="button"
          class="omb-icon-btn omb-code-nav-btn"
          :aria-label="resolved.nextLabel"
          :disabled="!matches.length"
          :data-testid="`${testid}-search-next`"
          @click="stepMatch(1)"
        >
          <AppIcon name="chevronRight" :size="15" />
        </button>
        <span
          class="omb-code-match-count"
          role="status"
          aria-live="polite"
          :data-testid="`${testid}-search-count`"
        >
          {{ matchLabel }}
        </span>
      </div>
      <button
        type="button"
        class="omb-btn omb-btn-small omb-code-wrap-btn"
        :class="{ 'is-active': wrap }"
        :aria-pressed="wrap"
        :data-testid="`${testid}-wrap-toggle`"
        @click="toggleWrap"
      >
        <AppIcon name="wrap" :size="14" /> {{ resolved.wrapLabel }}
      </button>
      <span class="omb-code-size" :data-testid="`${testid}-bytes`">{{ sizeLabel }}</span>
    </div>

    <div class="omb-code-viewer-scroll" :class="{ 'is-wrap': wrap }" tabindex="0" role="region" :aria-label="label">
      <p v-if="!normalizedContent" class="omb-code-empty">{{ resolved.emptyLabel }}</p>
      <ol v-else class="omb-code-lines">
        <li
          v-for="line in renderedLines"
          :key="line.number"
          class="omb-code-line"
          :class="{ 'has-match': line.parts.some((part) => part.match) }"
        >
          <span class="omb-code-line-number" aria-hidden="true">{{ line.number }}</span>
          <code class="omb-code-line-text"><template v-for="(part, partIndex) in line.parts" :key="partIndex"><mark
                v-if="part.match"
                class="omb-code-match"
                :class="{ 'is-active': part.active }"
                :data-match-index="part.index"
              >{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></code>
        </li>
      </ol>
    </div>
  </div>
</template>
