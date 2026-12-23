import { computed, nextTick, reactive, ref, shallowRef } from 'vue';
import {
  applyTextFormat,
  linkTextHtml,
  safeLinkUrl,
  sanitizeRichHtml,
  type LinkTarget,
  type TextDirection,
  type TextFormat,
} from '@openmailbuilder/core';

export type TextBlockFormat = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
export type TextListFormat = 'ul' | 'ol' | null;

export interface TextFormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  superscript: boolean;
  subscript: boolean;
  blockType: TextBlockFormat;
  list: TextListFormat;
  align: 'left' | 'center' | 'right';
  direction: TextDirection | undefined;
  fontSize: number;
  color: string;
  backgroundColor: string;
}

export interface TextEditingSession {
  blockId: string;
  element: HTMLElement;
  editing: () => boolean;
  updateContent: (html: string) => void;
  updateBlock: (patch: Record<string, unknown>) => void;
  getDefaults: () => {
    fontSize: number;
    color: string;
    align: 'left' | 'center' | 'right';
    direction?: TextDirection;
  };
}

const session = shallowRef<TextEditingSession | null>(null);
const savedOffsets = shallowRef<{ start: number; end: number } | null>(null);

export const activeTextBlockId = computed(() => session.value?.blockId ?? null);
export const textFormatState = reactive<TextFormatState>({
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  superscript: false,
  subscript: false,
  blockType: 'p',
  list: null,
  align: 'left',
  direction: undefined,
  fontSize: 16,
  color: '#1e293b',
  backgroundColor: 'transparent',
});
export const inlineToolbarVisible = ref(false);

const INLINE_TAGS = new Set([
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'STRIKE',
  'SUB',
  'SUP',
  'SPAN',
  'FONT',
  'A',
]);

function normalizeAlign(value: string | null | undefined): 'left' | 'center' | 'right' {
  if (value === 'center' || value === 'right') return value;
  return 'left';
}

function resetFormatState(defaults?: {
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  direction?: TextDirection;
}) {
  textFormatState.bold = false;
  textFormatState.italic = false;
  textFormatState.underline = false;
  textFormatState.strikethrough = false;
  textFormatState.superscript = false;
  textFormatState.subscript = false;
  textFormatState.blockType = 'p';
  textFormatState.list = null;
  textFormatState.align = defaults?.align ?? 'left';
  textFormatState.direction = defaults?.direction;
  textFormatState.fontSize = defaults?.fontSize ?? 16;
  textFormatState.color = defaults?.color ?? '#1e293b';
  textFormatState.backgroundColor = 'transparent';
}

function offsetAtPoint(root: HTMLElement, container: Node, offset: number): number {
  try {
    const probe = root.ownerDocument.createRange();
    probe.selectNodeContents(root);
    probe.setEnd(container, offset);
    return probe.toString().length;
  } catch {
    return 0;
  }
}

function pointAtOffset(root: HTMLElement, target: number): { container: Node; offset: number } {
  const limit = root.textContent?.length ?? 0;
  let remaining = Math.max(0, Math.min(target, limit));
  const walker = root.ownerDocument.createTreeWalker(root, 4);
  let node = walker.nextNode();
  if (!node) return { container: root, offset: root.childNodes.length };
  let last = node;
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (remaining < length) return { container: node, offset: remaining };
    if (remaining === length) {
      const nextNode = walker.nextNode();
      if (!nextNode) return { container: node, offset: length };
      if ((nextNode.textContent?.length ?? 0) > 0) return { container: nextNode, offset: 0 };
      node = nextNode;
      last = node;
      continue;
    }
    remaining -= length;
    last = node;
    node = walker.nextNode();
  }
  return { container: last, offset: last.textContent?.length ?? 0 };
}

function rangeFromOffsets(root: HTMLElement, start: number, end: number): Range {
  const range = root.ownerDocument.createRange();
  const from = pointAtOffset(root, start);
  const to = pointAtOffset(root, end);
  try {
    range.setStart(from.container, from.offset);
    range.setEnd(to.container, to.offset);
  } catch {
    range.selectNodeContents(root);
  }
  return range;
}

function clampOffsets(root: HTMLElement, offsets: { start: number; end: number }) {
  const length = root.textContent?.length ?? 0;
  const start = Math.max(0, Math.min(offsets.start, length));
  const end = Math.max(start, Math.min(offsets.end, length));
  return { start, end };
}

function hasSelection(): boolean {
  const current = session.value;
  const offsets = savedOffsets.value;
  return !!current && !!offsets && offsets.end > offsets.start;
}

function isWholeSelection(): boolean {
  const current = session.value;
  const offsets = savedOffsets.value;
  if (!current || !offsets || offsets.end <= offsets.start) return false;
  const length = current.element.textContent?.length ?? 0;
  return length > 0 && offsets.start === 0 && offsets.end >= length;
}

function saveSelectionFromRange(root: HTMLElement, range: Range) {
  const start = offsetAtPoint(root, range.startContainer, range.startOffset);
  const end = offsetAtPoint(root, range.endContainer, range.endOffset);
  savedOffsets.value = {
    start: Math.min(start, end),
    end: Math.max(start, end),
  };
}

function closestElement(
  node: Node | null,
  root: HTMLElement,
  predicate: (element: HTMLElement) => boolean,
): HTMLElement | null {
  let current: Node | null = node;
  while (current && current !== root) {
    if (current.nodeType === 1) {
      const element = current as HTMLElement;
      if (predicate(element)) return element;
    }
    current = current.parentNode;
  }
  return null;
}

function rangeStartElement(root: HTMLElement, range: Range): HTMLElement | null {
  const container = range.startContainer;
  if (container.nodeType === 1) return container as HTMLElement;
  return container.parentElement && root.contains(container.parentElement)
    ? container.parentElement
    : null;
}

function refreshFormatState() {
  const current = session.value;
  if (!current) {
    resetFormatState();
    return;
  }
  const defaults = current.getDefaults();
  resetFormatState(defaults);
  const offsets = savedOffsets.value;
  if (!offsets) return;
  const root = current.element;
  const clamped = clampOffsets(root, offsets);
  const range = rangeFromOffsets(root, clamped.start, clamped.end);
  const startElement = rangeStartElement(root, range);
  if (!startElement) return;

  const heading = closestElement(startElement, root, (element) => /^H[1-6]$/.test(element.tagName));
  if (heading) {
    textFormatState.blockType = heading.tagName.toLowerCase() as TextBlockFormat;
  }
  const list = closestElement(startElement, root, (element) =>
    element.tagName === 'UL' || element.tagName === 'OL',
  );
  if (list) textFormatState.list = list.tagName.toLowerCase() as 'ul' | 'ol';

  textFormatState.bold = !!closestElement(
    startElement,
    root,
    (element) =>
      element.tagName === 'STRONG' ||
      element.tagName === 'B' ||
      /^(bold|[6-9]00)$/i.test(element.style.fontWeight),
  );
  textFormatState.italic = !!closestElement(
    startElement,
    root,
    (element) =>
      element.tagName === 'EM' ||
      element.tagName === 'I' ||
      element.style.fontStyle === 'italic',
  );
  textFormatState.underline = !!closestElement(
    startElement,
    root,
    (element) =>
      element.tagName === 'U' || /underline/i.test(element.style.textDecoration),
  );
  textFormatState.strikethrough = !!closestElement(
    startElement,
    root,
    (element) =>
      element.tagName === 'S' ||
      element.tagName === 'STRIKE' ||
      /line-through/i.test(element.style.textDecoration),
  );
  textFormatState.superscript = !!closestElement(
    startElement,
    root,
    (element) => element.tagName === 'SUP',
  );
  textFormatState.subscript = !!closestElement(
    startElement,
    root,
    (element) => element.tagName === 'SUB',
  );

  const aligned = closestElement(startElement, root, (element) => !!element.style.textAlign);
  if (aligned) textFormatState.align = normalizeAlign(aligned.style.textAlign);

  const sized = closestElement(startElement, root, (element) => !!element.style.fontSize);
  if (sized) {
    const parsedSize = Number.parseFloat(sized.style.fontSize);
    if (Number.isFinite(parsedSize) && parsedSize > 0) textFormatState.fontSize = parsedSize;
  }

  const colored = closestElement(startElement, root, (element) => !!element.style.color);
  if (colored) textFormatState.color = colored.style.color;

  const highlighted = closestElement(startElement, root, (element) => {
    const value = element.style.backgroundColor;
    return !!value && value !== 'transparent' && value !== 'rgba(0, 0, 0, 0)';
  });
  if (highlighted) textFormatState.backgroundColor = highlighted.style.backgroundColor;
}

function selectionRangeInElement(element: HTMLElement): Range | null {
  if (typeof window === 'undefined') return null;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return element.contains(range.commonAncestorContainer) ? range : null;
}

export function syncTextSelectionFromDom() {
  const current = session.value;
  if (!current) return;
  const range = selectionRangeInElement(current.element);
  if (range) saveSelectionFromRange(current.element, range);
  refreshFormatState();
}

function onDocumentSelectionChange() {
  const current = session.value;
  if (!current) return;
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (!current.element.contains(range.commonAncestorContainer)) return;
  saveSelectionFromRange(current.element, range);
  refreshFormatState();
}

function bindSelectionListener() {
  if (typeof document === 'undefined') return;
  document.removeEventListener('selectionchange', onDocumentSelectionChange);
  document.addEventListener('selectionchange', onDocumentSelectionChange);
}

function unbindSelectionListener() {
  if (typeof document === 'undefined') return;
  document.removeEventListener('selectionchange', onDocumentSelectionChange);
}

export function registerTextSession(next: TextEditingSession) {
  if (session.value && session.value.blockId !== next.blockId) {
    savedOffsets.value = null;
  }
  session.value = next;
  inlineToolbarVisible.value = next.editing();
  bindSelectionListener();
  refreshFormatState();
}

export function unregisterTextSession(blockId: string) {
  if (session.value?.blockId !== blockId) return;
  session.value = null;
  savedOffsets.value = null;
  inlineToolbarVisible.value = false;
  unbindSelectionListener();
  resetFormatState();
}

export function setTextSessionEditing(blockId: string, editing: boolean) {
  if (session.value?.blockId !== blockId) return;
  inlineToolbarVisible.value = editing;
}

export function clearTextSelection(blockId?: string) {
  if (blockId && session.value?.blockId !== blockId) return;
  savedOffsets.value = null;
  refreshFormatState();
}

export function refreshTextFormatState() {
  refreshFormatState();
}

function finishContentUpdate(current: TextEditingSession, offsets: { start: number; end: number } | null) {
  savedOffsets.value = offsets;
  void nextTick().then(() => {
    if (session.value !== current) return;
    if (current.editing() && offsets) {
      const clamped = clampOffsets(current.element, offsets);
      const range = rangeFromOffsets(current.element, clamped.start, clamped.end);
      const selection = typeof window === 'undefined' ? null : window.getSelection();
      if (selection) {
        try {
          selection.removeAllRanges();
          selection.addRange(range);
        } catch {
          // Selection can be unavailable in lightweight test environments.
        }
      }
    }
    refreshFormatState();
  });
}

function mutateDom(mutator: (root: HTMLElement, range: Range | null) => void): boolean {
  const current = session.value;
  if (!current) return false;
  const root = current.element;
  const offsets = savedOffsets.value ? clampOffsets(root, savedOffsets.value) : null;
  const range = offsets && offsets.end > offsets.start
    ? rangeFromOffsets(root, offsets.start, offsets.end)
    : null;
  mutator(root, range);
  const html = sanitizeRichHtml(root.innerHTML);
  const length = root.textContent?.length ?? 0;
  const nextOffsets = offsets
    ? { start: Math.min(offsets.start, length), end: Math.min(offsets.end, length) }
    : null;
  current.updateContent(html);
  finishContentUpdate(current, nextOffsets);
  return true;
}

function extractAndInsert(
  root: HTMLElement,
  range: Range,
  build: (fragment: DocumentFragment) => Node,
) {
  const fragment = range.extractContents();
  const replacement = build(fragment);
  range.insertNode(replacement);
  void root;
}

type BooleanFormatKey =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'superscript'
  | 'subscript';

interface InlineFormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  superscript: boolean;
  subscript: boolean;
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
}

interface InlineWrapper {
  tag: string;
  attrs: Array<[string, string]>;
}

interface TextToken {
  kind: 'text';
  text: string;
  selected: boolean;
  format: InlineFormatState;
  wrappers: InlineWrapper[];
}

interface AtomToken {
  kind: 'atom';
  node: Node;
  format: InlineFormatState;
  wrappers: InlineWrapper[];
}

type InlineToken = TextToken | AtomToken;

const BOOLEAN_FORMAT_KEYS: BooleanFormatKey[] = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'superscript',
  'subscript',
];
const BLOCK_CONTAINER_TAGS = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'DIV',
  'LI',
  'UL',
  'OL',
  'TD',
  'TH',
  'TR',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'BLOCKQUOTE',
  'PRE',
  'CENTER',
  'ARTICLE',
  'SECTION',
  'HEADER',
  'FOOTER',
  'MAIN',
  'CAPTION',
]);
const VOID_ELEMENTS = new Set(['BR', 'HR', 'IMG', 'WBR', 'COL']);
const MERGEABLE_INLINE = new Set(['STRONG', 'EM', 'U', 'S', 'SUP', 'SUB', 'SPAN', 'A']);
const BOOLEAN_TAG_MAP: Record<string, BooleanFormatKey> = {
  STRONG: 'bold',
  B: 'bold',
  EM: 'italic',
  I: 'italic',
  U: 'underline',
  S: 'strikethrough',
  STRIKE: 'strikethrough',
  SUP: 'superscript',
  SUB: 'subscript',
};

function emptyFormat(): InlineFormatState {
  return {
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    superscript: false,
    subscript: false,
  };
}

function cloneFormat(format: InlineFormatState): InlineFormatState {
  return { ...format };
}

function sameFormat(left: InlineFormatState, right: InlineFormatState): boolean {
  return (
    BOOLEAN_FORMAT_KEYS.every((key) => left[key] === right[key]) &&
    (left.color ?? '') === (right.color ?? '') &&
    (left.backgroundColor ?? '') === (right.backgroundColor ?? '') &&
    (left.fontSize ?? '') === (right.fontSize ?? '')
  );
}

function sameAttributes(
  left: Array<[string, string]>,
  right: Array<[string, string]>,
): boolean {
  if (left.length !== right.length) return false;
  return left.every(([name, value]) => right.some(([other, otherValue]) => other === name && otherValue === value));
}

function sameWrappers(left: InlineWrapper[], right: InlineWrapper[]): boolean {
  return (
    left.length === right.length &&
    left.every(
      (wrapper, index) =>
        wrapper.tag === right[index]!.tag && sameAttributes(wrapper.attrs, right[index]!.attrs),
    )
  );
}

function normalizeStyleValue(property: 'color' | 'backgroundColor' | 'fontSize', value: string): string {
  if (typeof document === 'undefined') return value;
  const probe = document.createElement('span');
  if (property === 'fontSize') {
    probe.style.fontSize = value;
    return probe.style.fontSize || value;
  }
  if (property === 'color') {
    probe.style.color = value;
    return probe.style.color || value;
  }
  probe.style.backgroundColor = value;
  return probe.style.backgroundColor || value;
}

function parseInlineElement(element: HTMLElement): {
  overrides: Partial<InlineFormatState>;
  wrapper: InlineWrapper | null;
} {
  const overrides: Partial<InlineFormatState> = {};
  const tag = element.tagName;
  const tagFormat = BOOLEAN_TAG_MAP[tag];
  if (tagFormat) overrides[tagFormat] = true;

  let remainingStyle = '';
  const style = element.style;
  for (let index = 0; index < style.length; index++) {
    const property = style.item(index);
    if (!property) continue;
    const value = style.getPropertyValue(property).trim();
    if (!value) continue;
    const priority =
      typeof style.getPropertyPriority === 'function' ? style.getPropertyPriority(property) : '';
    if (property === 'color') {
      overrides.color = normalizeStyleValue('color', value);
      continue;
    }
    if (property === 'background-color') {
      const normalized = normalizeStyleValue('backgroundColor', value);
      if (normalized === 'transparent' || normalized === 'rgba(0, 0, 0, 0)') {
        overrides.backgroundColor = undefined;
      } else {
        overrides.backgroundColor = normalized;
      }
      continue;
    }
    if (property === 'font-size') {
      overrides.fontSize = normalizeStyleValue('fontSize', value);
      continue;
    }
    if (property === 'font-weight') {
      if (/^(bold|bolder|[6-9]00)$/i.test(value)) overrides.bold = true;
      else if (/^(normal|lighter|[1-5]00)$/i.test(value)) overrides.bold = false;
      else remainingStyle += `${property}:${value}${priority ? ' !important' : ''};`;
      continue;
    }
    if (property === 'font-style') {
      if (/italic|oblique/i.test(value)) overrides.italic = true;
      else if (/^normal$/i.test(value)) overrides.italic = false;
      else remainingStyle += `${property}:${value}${priority ? ' !important' : ''};`;
      continue;
    }
    if (property === 'text-decoration' || property === 'text-decoration-line') {
      const tokens = value.toLowerCase().split(/\s+/);
      if (tokens.includes('underline')) overrides.underline = true;
      if (tokens.includes('line-through')) overrides.strikethrough = true;
      if (tokens.includes('none')) {
        overrides.underline = false;
        overrides.strikethrough = false;
      }
      const rest = tokens.filter(
        (token) => token !== 'underline' && token !== 'line-through' && token !== 'none',
      );
      if (rest.length > 0) remainingStyle += `text-decoration:${rest.join(' ')};`;
      continue;
    }
    remainingStyle += `${property}:${value}${priority ? ' !important' : ''};`;
  }

  const attrs: Array<[string, string]> = [];
  for (const attr of Array.from(element.attributes)) {
    if (attr.name.toLowerCase() === 'style') continue;
    if (tag === 'FONT' && attr.name.toLowerCase() === 'color') {
      if (overrides.color === undefined) {
        overrides.color = normalizeStyleValue('color', attr.value);
      }
      continue;
    }
    attrs.push([attr.name, attr.value]);
  }
  if (remainingStyle) attrs.push(['style', remainingStyle]);

  if (tag === 'SPAN') {
    return { overrides, wrapper: attrs.length ? { tag: 'span', attrs } : null };
  }
  if (tag === 'FONT') {
    return { overrides, wrapper: attrs.length ? { tag: 'font', attrs } : null };
  }
  if (tagFormat) {
    return { overrides, wrapper: attrs.length ? { tag: 'span', attrs } : null };
  }
  return { overrides, wrapper: { tag: tag.toLowerCase(), attrs } };
}

function applyFormatOverrides(
  base: InlineFormatState,
  overrides: Partial<InlineFormatState>,
): InlineFormatState {
  const next = cloneFormat(base);
  for (const key of BOOLEAN_FORMAT_KEYS) {
    const value = overrides[key];
    if (value !== undefined) next[key] = value;
  }
  if ('color' in overrides) {
    if (overrides.color === undefined) delete next.color;
    else next.color = overrides.color;
  }
  if ('backgroundColor' in overrides) {
    if (overrides.backgroundColor === undefined) delete next.backgroundColor;
    else next.backgroundColor = overrides.backgroundColor;
  }
  if ('fontSize' in overrides) {
    if (overrides.fontSize === undefined) delete next.fontSize;
    else next.fontSize = overrides.fontSize;
  }
  return next;
}

function nearestBlockContainer(node: Node, root: HTMLElement): HTMLElement {
  let current = node.parentElement;
  while (current && current !== root) {
    if (BLOCK_CONTAINER_TAGS.has(current.tagName)) return current;
    current = current.parentElement;
  }
  return root;
}

function formatsForTextNode(node: Node, root: HTMLElement): InlineFormatState {
  const container = nearestBlockContainer(node, root);
  const chain: HTMLElement[] = [];
  let current = node.parentElement;
  while (current && current !== container) {
    chain.push(current);
    current = current.parentElement;
  }
  chain.reverse();
  let format = emptyFormat();
  for (const element of chain) {
    format = applyFormatOverrides(format, parseInlineElement(element).overrides);
  }
  return format;
}

function selectedTextFormats(root: HTMLElement, start: number, end: number): InlineFormatState[] {
  const formats: InlineFormatState[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, 4);
  let node = walker.nextNode() as Text | null;
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (length > 0) {
      const nodeStart = offsetAtPoint(root, node, 0);
      if (nodeStart < end && nodeStart + length > start) {
        formats.push(formatsForTextNode(node, root));
      }
    }
    node = walker.nextNode() as Text | null;
  }
  return formats;
}

function selectionOffsets(root: HTMLElement, range: Range | null): {
  start: number;
  end: number;
} {
  if (!range) return { start: 0, end: root.textContent?.length ?? 0 };
  const start = offsetAtPoint(root, range.startContainer, range.startOffset);
  const end = offsetAtPoint(root, range.endContainer, range.endOffset);
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function selectedContainers(root: HTMLElement, start: number, end: number): HTMLElement[] {
  const containers = new Set<HTMLElement>();
  const walker = root.ownerDocument.createTreeWalker(root, 4);
  let node = walker.nextNode() as Text | null;
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (length > 0) {
      const nodeStart = offsetAtPoint(root, node, 0);
      if (nodeStart < end && nodeStart + length > start) {
        containers.add(nearestBlockContainer(node, root));
      }
    }
    node = walker.nextNode() as Text | null;
  }
  const depth = (element: HTMLElement): number => {
    let current: HTMLElement | null = element;
    let level = 0;
    while (current && current !== root) {
      level++;
      current = current.parentElement;
    }
    return level;
  };
  return Array.from(containers).sort((left, right) => depth(right) - depth(left));
}

function tokenizeContainer(
  container: HTMLElement,
  root: HTMLElement,
  start: number,
  end: number,
): InlineToken[] {
  const tokens: InlineToken[] = [];
  const walk = (
    node: Node,
    wrappers: InlineWrapper[],
    format: InlineFormatState,
  ) => {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      if (!text) return;
      const nodeStart = offsetAtPoint(root, node, 0);
      const nodeEnd = nodeStart + text.length;
      if (nodeEnd <= start || nodeStart >= end) {
        tokens.push({ kind: 'text', text, selected: false, format: cloneFormat(format), wrappers });
        return;
      }
      const localStart = Math.max(0, start - nodeStart);
      const localEnd = Math.min(text.length, end - nodeStart);
      if (localStart > 0) {
        tokens.push({
          kind: 'text',
          text: text.slice(0, localStart),
          selected: false,
          format: cloneFormat(format),
          wrappers,
        });
      }
      if (localEnd > localStart) {
        tokens.push({
          kind: 'text',
          text: text.slice(localStart, localEnd),
          selected: true,
          format: cloneFormat(format),
          wrappers,
        });
      }
      if (localEnd < text.length) {
        tokens.push({
          kind: 'text',
          text: text.slice(localEnd),
          selected: false,
          format: cloneFormat(format),
          wrappers,
        });
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as HTMLElement;
    if (element !== container && BLOCK_CONTAINER_TAGS.has(element.tagName)) {
      tokens.push({
        kind: 'atom',
        node: element.cloneNode(true),
        format: cloneFormat(format),
        wrappers,
      });
      return;
    }
    if (VOID_ELEMENTS.has(element.tagName) || element.childNodes.length === 0) {
      tokens.push({
        kind: 'atom',
        node: element.cloneNode(true),
        format: cloneFormat(format),
        wrappers,
      });
      return;
    }
    const parsed = parseInlineElement(element);
    const nextFormat = applyFormatOverrides(format, parsed.overrides);
    const nextWrappers = parsed.wrapper ? [...wrappers, parsed.wrapper] : wrappers;
    for (const child of Array.from(element.childNodes)) {
      walk(child, nextWrappers, nextFormat);
    }
  };
  for (const child of Array.from(container.childNodes)) {
    walk(child, [], emptyFormat());
  }
  return tokens;
}

function wrapInlineNode(
  node: Node,
  format: InlineFormatState,
  wrappers: InlineWrapper[],
  documentRef: Document,
): Node {
  let current = node;
  const styleProperties: Array<[string, string]> = [];
  if (format.fontSize) styleProperties.push(['font-size', format.fontSize]);
  if (format.color) styleProperties.push(['color', format.color]);
  if (format.backgroundColor) styleProperties.push(['background-color', format.backgroundColor]);
  if (styleProperties.length > 0) {
    const span = documentRef.createElement('span');
    for (const [property, value] of styleProperties) span.style.setProperty(property, value);
    span.appendChild(current);
    current = span;
  }
  const tags: Array<[BooleanFormatKey, string]> = [
    ['subscript', 'sub'],
    ['superscript', 'sup'],
    ['strikethrough', 's'],
    ['underline', 'u'],
    ['italic', 'em'],
    ['bold', 'strong'],
  ];
  for (const [flag, tag] of tags) {
    if (!format[flag]) continue;
    const wrapper = documentRef.createElement(tag);
    wrapper.appendChild(current);
    current = wrapper;
  }
  for (let index = wrappers.length - 1; index >= 0; index--) {
    const wrapper = wrappers[index]!;
    const element = documentRef.createElement(wrapper.tag);
    for (const [name, value] of wrapper.attrs) {
      element.setAttribute(name, value);
    }
    element.appendChild(current);
    current = element;
  }
  return current;
}

function normalizeAdjacentInline(container: Node) {
  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === 1) normalizeAdjacentInline(child);
  }
  let child = container.firstChild;
  while (child) {
    const next = child.nextSibling;
    if (child.nodeType === 1 && next?.nodeType === 1) {
      const left = child as HTMLElement;
      const right = next as HTMLElement;
      if (
        MERGEABLE_INLINE.has(left.tagName) &&
        left.tagName === right.tagName &&
        sameAttributes(
          Array.from(left.attributes, (attr) => [attr.name, attr.value] as [string, string]),
          Array.from(right.attributes, (attr) => [attr.name, attr.value] as [string, string]),
        )
      ) {
        while (right.firstChild) left.appendChild(right.firstChild);
        right.remove();
        normalizeAdjacentInline(left);
        continue;
      }
    }
    child = next;
  }
}

function serializeTokens(tokens: InlineToken[], documentRef: Document): DocumentFragment {
  const fragment = documentRef.createDocumentFragment();
  let pending: { text: string; format: InlineFormatState; wrappers: InlineWrapper[] } | null = null;
  const flush = () => {
    if (!pending) return;
    const node = wrapInlineNode(
      documentRef.createTextNode(pending.text),
      pending.format,
      pending.wrappers,
      documentRef,
    );
    fragment.appendChild(node);
    pending = null;
  };
  for (const token of tokens) {
    if (token.kind === 'text') {
      if (!token.text) continue;
      if (
        pending &&
        sameFormat(pending.format, token.format) &&
        sameWrappers(pending.wrappers, token.wrappers)
      ) {
        pending.text += token.text;
        continue;
      }
      flush();
      pending = {
        text: token.text,
        format: cloneFormat(token.format),
        wrappers: token.wrappers,
      };
    } else {
      flush();
      fragment.appendChild(
        wrapInlineNode(token.node.cloneNode(true), token.format, token.wrappers, documentRef),
      );
    }
  }
  flush();
  normalizeAdjacentInline(fragment);
  return fragment;
}

function applyBooleanFormat(root: HTMLElement, range: Range | null, flag: BooleanFormatKey) {
  const { start, end } = selectionOffsets(root, range);
  if (end <= start) return;
  const selectedFormats = selectedTextFormats(root, start, end);
  if (selectedFormats.length === 0) return;
  const apply = !selectedFormats.every((format) => format[flag]);
  for (const container of selectedContainers(root, start, end)) {
    const tokens = tokenizeContainer(container, root, start, end);
    for (const token of tokens) {
      if (token.kind === 'text' && token.selected) token.format[flag] = apply;
    }
    container.replaceChildren(serializeTokens(tokens, root.ownerDocument));
  }
}

function applyStylePropertyToRange(
  root: HTMLElement,
  range: Range | null,
  property: 'color' | 'backgroundColor' | 'fontSize',
  value: string,
) {
  const { start, end } = selectionOffsets(root, range);
  if (end <= start) return;
  const reset =
    !value ||
    (property === 'backgroundColor' && (value === 'transparent' || value === 'rgba(0, 0, 0, 0)'));
  const normalized = reset ? undefined : normalizeStyleValue(property, value);
  for (const container of selectedContainers(root, start, end)) {
    const tokens = tokenizeContainer(container, root, start, end);
    for (const token of tokens) {
      if (token.kind !== 'text' || !token.selected) continue;
      if (normalized === undefined) delete token.format[property];
      else token.format[property] = normalized;
    }
    container.replaceChildren(serializeTokens(tokens, root.ownerDocument));
  }
}

function convertBlockElements(root: HTMLElement, range: Range | null, tag: string): boolean {
  const elements = range
    ? Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,div,li')).filter((element) =>
        range.intersectsNode(element),
      )
    : [];
  const blocks = elements.filter(
    (element) => !elements.some((other) => other !== element && other.contains(element)),
  );
  if (blocks.length === 0) return false;
  for (const block of blocks) {
    if (block.tagName.toLowerCase() === tag) continue;
    const replacement = root.ownerDocument.createElement(tag);
    if (block.getAttribute('style')) replacement.setAttribute('style', block.getAttribute('style')!);
    while (block.firstChild) replacement.appendChild(block.firstChild);
    block.replaceWith(replacement);
  }
  return true;
}

function applyInlineStyle(
  root: HTMLElement,
  range: Range | null,
  property: 'color' | 'backgroundColor' | 'fontSize',
  value: string,
) {
  applyStylePropertyToRange(root, range, property, value);
}

function setAnchorBehavior(anchor: HTMLElement, target: LinkTarget = '_blank', noFollow = false) {
  anchor.setAttribute('target', target);
  const rel = target === '_blank' ? ['noopener', 'noreferrer'] : [];
  if (noFollow) rel.push('nofollow');
  if (rel.length) anchor.setAttribute('rel', rel.join(' '));
  else anchor.removeAttribute('rel');
}

function applyLinkInRange(
  root: HTMLElement,
  range: Range,
  href: string,
  target: LinkTarget = '_blank',
  noFollow = false,
) {
  const startElement = rangeStartElement(root, range);
  const existing = startElement
    ? closestElement(startElement, root, (element) => element.tagName === 'A')
    : null;
  if (existing) {
    existing.setAttribute('href', href);
    setAnchorBehavior(existing, target, noFollow);
    return;
  }
  extractAndInsert(root, range, (fragment) => {
    const anchor = root.ownerDocument.createElement('a');
    anchor.setAttribute('href', href);
    setAnchorBehavior(anchor, target, noFollow);
    anchor.appendChild(fragment);
    return anchor;
  });
}

function toggleList(root: HTMLElement, range: Range | null, tag: 'ul' | 'ol') {
  const startElement = range ? rangeStartElement(root, range) : root.firstElementChild;
  const existing = startElement
    ? closestElement(startElement, root, (element) =>
        element.tagName === 'UL' || element.tagName === 'OL',
      )
    : null;
  if (existing) {
    if (existing.tagName.toLowerCase() === tag) {
      const parent = existing.parentNode;
      if (!parent) return;
      for (const child of Array.from(existing.children)) {
        const paragraph = root.ownerDocument.createElement('p');
        paragraph.innerHTML = child.innerHTML;
        parent.insertBefore(paragraph, existing);
      }
      parent.removeChild(existing);
    } else {
      const replacement = root.ownerDocument.createElement(tag);
      replacement.innerHTML = existing.innerHTML;
      existing.replaceWith(replacement);
    }
    return;
  }
  const blocks = range
    ? Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,div')).filter((element) =>
        range.intersectsNode(element),
      )
    : Array.from(root.children).filter(
        (element): element is HTMLElement =>
          element instanceof HTMLElement &&
          /^(P|H[1-6]|DIV)$/.test(element.tagName),
      );
  const list = root.ownerDocument.createElement(tag);
  if (blocks.length === 0) {
    const item = root.ownerDocument.createElement('li');
    item.innerHTML = root.innerHTML;
    list.appendChild(item);
    root.replaceChildren(list);
    return;
  }
  const parent = blocks[0]!.parentNode ?? root;
  parent.insertBefore(list, blocks[0]!);
  for (const block of blocks) {
    const item = root.ownerDocument.createElement('li');
    item.innerHTML = block.innerHTML;
    list.appendChild(item);
    block.remove();
  }
}

function cleanFormattingNodes(nodes: ChildNode[], documentRef: Document): Node[] {
  const result: Node[] = [];
  for (const node of nodes) {
    if (node.nodeType === 3) {
      result.push(node.cloneNode(true));
      continue;
    }
    if (node.nodeType !== 1) continue;
    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();
    const children = cleanFormattingNodes(Array.from(element.childNodes), documentRef);
    if (INLINE_TAGS.has(element.tagName)) {
      result.push(...children);
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      for (const child of children) {
        if (child.nodeType === 1 && (child as HTMLElement).tagName === 'P') result.push(child);
      }
      continue;
    }
    if (tag === 'li' || /^h[1-6]$/.test(tag)) {
      const paragraph = documentRef.createElement('p');
      for (const child of children) paragraph.appendChild(child);
      result.push(paragraph);
      continue;
    }
    const clone = element.cloneNode(false) as HTMLElement;
    clone.removeAttribute('style');
    for (const child of children) clone.appendChild(child);
    result.push(clone);
  }
  return result;
}

export function clearTextFormattingHtml(html: string): string {
  if (typeof document === 'undefined') return sanitizeRichHtml(html);
  const host = document.createElement('div');
  host.innerHTML = html;
  const cleaned = cleanFormattingNodes(Array.from(host.childNodes), document);
  host.replaceChildren(...cleaned);
  return sanitizeRichHtml(host.innerHTML);
}

export function applyTextFormatCommand(format: TextFormat): boolean {
  const current = session.value;
  if (!current) return false;
  return mutateDom((root, range) => {
    if (!range && !['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'].includes(format)) {
      const html = sanitizeRichHtml(applyTextFormat(root.innerHTML, format));
      const host = root.ownerDocument.createElement('div');
      host.innerHTML = html;
      root.replaceChildren(...Array.from(host.childNodes));
      return;
    }
    switch (format) {
      case 'bold':
      case 'italic':
      case 'underline':
      case 'strikethrough':
      case 'superscript':
      case 'subscript':
        applyBooleanFormat(root, range, format === 'strikethrough' ? 'strikethrough' : format);
        return;
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
      case 'paragraph': {
        const tag = format === 'paragraph' ? 'p' : format;
        if (!convertBlockElements(root, range, tag)) {
          const html = sanitizeRichHtml(applyTextFormat(root.innerHTML, format));
          const host = root.ownerDocument.createElement('div');
          host.innerHTML = html;
          root.replaceChildren(...Array.from(host.childNodes));
        }
        return;
      }
    }
  });
}

export function applyTextColorCommand(value: string): boolean {
  const current = session.value;
  if (!current) return false;
  if (!hasSelection() || isWholeSelection()) {
    current.updateBlock({ color: value });
    void nextTick().then(refreshFormatState);
    return true;
  }
  return mutateDom((root, range) => applyInlineStyle(root, range, 'color', value));
}

export function applyTextBackgroundColorCommand(value: string): boolean {
  const current = session.value;
  if (!current) return false;
  return mutateDom((root, range) => applyInlineStyle(root, range, 'backgroundColor', value));
}

export function applyTextFontSizeCommand(size: number): boolean {
  const current = session.value;
  if (!current || !Number.isFinite(size) || size <= 0) return false;
  if (!hasSelection() || isWholeSelection()) {
    current.updateBlock({ fontSize: size });
    void nextTick().then(refreshFormatState);
    return true;
  }
  return mutateDom((root, range) =>
    applyInlineStyle(root, range, 'fontSize', `${Math.round(size)}px`),
  );
}

export function applyTextDirectionCommand(direction: TextDirection | undefined): boolean {
  const current = session.value;
  if (!current) return false;
  current.updateBlock({ direction });
  void nextTick().then(refreshFormatState);
  return true;
}

export function applyTextAlignCommand(align: 'left' | 'center' | 'right'): boolean {
  const current = session.value;
  if (!current) return false;
  if (!hasSelection() || isWholeSelection()) {
    current.updateBlock({ align });
    void nextTick().then(refreshFormatState);
    return true;
  }
  return mutateDom((root, range) => {
    if (!range || !convertAlignment(root, range, align)) {
      current.updateBlock({ align });
      refreshFormatState();
    }
  });
}

function convertAlignment(root: HTMLElement, range: Range, align: 'left' | 'center' | 'right'): boolean {
  const elements = Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,div,li')).filter(
    (element) => range.intersectsNode(element),
  );
  if (elements.length === 0) return false;
  for (const element of elements) element.style.textAlign = align;
  return true;
}

export function applyTextListCommand(tag: 'ul' | 'ol'): boolean {
  const current = session.value;
  if (!current) return false;
  return mutateDom((root, range) => toggleList(root, range, tag));
}

export function applyTextLinkCommand(
  href: string,
  target: LinkTarget = '_blank',
  noFollow = false,
): boolean {
  const current = session.value;
  if (!current) return false;
  const safe = safeLinkUrl(href);
  if (!safe || safe === '#') return false;
  if (!hasSelection()) {
    const html = sanitizeRichHtml(
      linkTextHtml(current.element.innerHTML, safe, { target, noFollow }),
    );
    const host = current.element.ownerDocument.createElement('div');
    host.innerHTML = html;
    current.element.replaceChildren(...Array.from(host.childNodes));
    const htmlOut = sanitizeRichHtml(current.element.innerHTML);
    current.updateContent(htmlOut);
    finishContentUpdate(current, savedOffsets.value);
    return true;
  }
  return mutateDom((root, range) => {
    if (range) applyLinkInRange(root, range, safe, target, noFollow);
  });
}

export interface ActiveTextLink {
  href: string;
  target: LinkTarget;
  noFollow: boolean;
}

function anchorFromRange(root: HTMLElement, range: Range): HTMLElement | null {
  const isAnchor = (element: HTMLElement) => element.tagName === 'A';
  const direct = closestElement(range.startContainer, root, isAnchor);
  if (direct) return direct;
  if (range.commonAncestorContainer.nodeType === 1) {
    const common = closestElement(range.commonAncestorContainer, root, isAnchor);
    if (common) return common;
  }
  for (const anchor of Array.from(root.querySelectorAll<HTMLElement>('a'))) {
    try {
      if (range.intersectsNode(anchor)) return anchor;
    } catch {
      // Ignore ranges that cannot intersect detached nodes.
    }
  }
  return null;
}

function activeRangeInSession(current: TextEditingSession): Range | null {
  const live = selectionRangeInElement(current.element);
  if (live) return live;
  const offsets = savedOffsets.value;
  if (!offsets) return null;
  const clamped = clampOffsets(current.element, offsets);
  return rangeFromOffsets(current.element, clamped.start, clamped.end);
}

export function currentTextLink(): ActiveTextLink | null {
  const current = session.value;
  if (!current) return null;
  const range = activeRangeInSession(current);
  const anchor = range ? anchorFromRange(current.element, range) : null;
  if (!range || !anchor) return null;
  const rel = (anchor.getAttribute('rel') ?? '').split(/\s+/);
  return {
    href: anchor.getAttribute('href') ?? '',
    target: anchor.getAttribute('target') === '_self' ? '_self' : '_blank',
    noFollow: rel.includes('nofollow'),
  };
}

export function removeTextLinkCommand(): boolean {
  const current = session.value;
  if (!current) return false;
  const range = activeRangeInSession(current);
  const anchor = range ? anchorFromRange(current.element, range) : null;
  if (!range || !anchor) return false;
  return mutateDom((root) => {
    const anchors = new Set<HTMLElement>([anchor]);
    for (const candidate of Array.from(root.querySelectorAll<HTMLElement>('a'))) {
      try {
        if (range.intersectsNode(candidate)) anchors.add(candidate);
      } catch {
        // Ignore ranges that cannot intersect detached nodes.
      }
    }
    for (const element of anchors) {
      if (!element.isConnected) continue;
      element.replaceWith(...Array.from(element.childNodes));
    }
  });
}

function removeEmptyInlineElements(root: HTMLElement) {
  const selector = Array.from(INLINE_TAGS, (tag) => tag.toLowerCase()).join(',');
  for (const element of Array.from(root.querySelectorAll<HTMLElement>(selector)).reverse()) {
    if (!(element.textContent ?? '').trim() && !element.querySelector('img,br')) element.remove();
  }
}

export function insertTextSnippetCommand(snippet: string): boolean {
  const current = session.value;
  if (!current) return false;
  if (!snippet) return false;
  const root = current.element;
  const length = root.textContent?.length ?? 0;
  let start = 0;
  let end = 0;
  if (savedOffsets.value) {
    const clamped = clampOffsets(root, savedOffsets.value);
    start = clamped.start;
    end = clamped.end;
  } else {
    const live = selectionRangeInElement(root);
    if (live) {
      const from = offsetAtPoint(root, live.startContainer, live.startOffset);
      const to = offsetAtPoint(root, live.endContainer, live.endOffset);
      start = Math.min(from, to);
      end = Math.max(from, to);
    } else {
      start = length;
      end = length;
    }
  }
  const range = rangeFromOffsets(root, start, end);
  range.deleteContents();
  const node = root.ownerDocument.createTextNode(snippet);
  range.insertNode(node);
  const html = sanitizeRichHtml(root.innerHTML);
  const caret = start + snippet.length;
  current.updateContent(html);
  finishContentUpdate(current, { start: caret, end: caret });
  return true;
}

export function applyClearFormattingCommand(): boolean {
  const current = session.value;
  if (!current) return false;
  if (!hasSelection() || isWholeSelection()) {
    return mutateDom((root) => {
      const cleaned = cleanFormattingNodes(Array.from(root.childNodes), root.ownerDocument);
      root.replaceChildren(...cleaned);
    });
  }
  return mutateDom((root, range) => {
    if (range) {
      const fragment = range.extractContents();
      const cleaned = cleanFormattingNodes(Array.from(fragment.childNodes), root.ownerDocument);
      const host = root.ownerDocument.createElement('div');
      host.replaceChildren(...cleaned);
      range.insertNode(host);
      const replacementFragment = root.ownerDocument.createDocumentFragment();
      while (host.firstChild) replacementFragment.appendChild(host.firstChild);
      host.replaceWith(replacementFragment);
    }
    removeEmptyInlineElements(root);
  });
}
