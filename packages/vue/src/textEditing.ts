import { computed, nextTick, reactive, ref, shallowRef } from 'vue';
import {
  applyTextFormat,
  linkTextHtml,
  safeLinkUrl,
  sanitizeRichHtml,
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
  fontSize: 16,
  color: '#1e293b',
  backgroundColor: 'transparent',
});
export const inlineToolbarVisible = ref(false);
export const inlineToolbarPosition = reactive({ top: 8, left: 0, below: true });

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

function updateToolbarPosition(range?: Range) {
  const current = session.value;
  if (!current) return;
  const rootRect = current.element.getBoundingClientRect();
  const rangeRect = range?.getBoundingClientRect();
  const usable =
    rangeRect && (rangeRect.width > 0 || rangeRect.height > 0 || rangeRect.top !== 0 || rangeRect.left !== 0)
      ? rangeRect
      : rootRect;
  const above = usable.top - rootRect.top - 8;
  const below = above < 44;
  const maxLeft = Math.max(0, rootRect.width - 240);
  inlineToolbarPosition.left = Math.max(0, Math.min(usable.left - rootRect.left, maxLeft));
  inlineToolbarPosition.top = below ? usable.bottom - rootRect.top + 8 : above;
  inlineToolbarPosition.below = below;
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
  if (range) {
    saveSelectionFromRange(current.element, range);
    updateToolbarPosition(range);
  } else if (savedOffsets.value) {
    updateToolbarPosition(
      rangeFromOffsets(current.element, savedOffsets.value.start, savedOffsets.value.end),
    );
  } else {
    updateToolbarPosition();
  }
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
  updateToolbarPosition(range);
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
  updateToolbarPosition();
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
  if (editing) updateToolbarPosition();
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
    updateToolbarPosition();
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

function unwrapElement(element: HTMLElement) {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  parent.removeChild(element);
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

function toggleInlineTag(root: HTMLElement, range: Range, tag: string, aliases: string[]): void {
  const startElement = rangeStartElement(root, range);
  const existing = startElement
    ? closestElement(startElement, root, (element) => aliases.includes(element.tagName))
    : null;
  if (existing) {
    const selectedText = range.toString();
    const existingText = existing.textContent ?? '';
    if (!selectedText || selectedText === existingText) {
      unwrapElement(existing);
      return;
    }
    const parent = existing.parentNode;
    if (!parent) return;
    const beforeRange = root.ownerDocument.createRange();
    beforeRange.selectNodeContents(existing);
    beforeRange.setEnd(range.startContainer, range.startOffset);
    const afterRange = root.ownerDocument.createRange();
    afterRange.selectNodeContents(existing);
    afterRange.setStart(range.endContainer, range.endOffset);
    const left = existing.cloneNode(false) as HTMLElement;
    left.appendChild(beforeRange.cloneContents());
    const right = existing.cloneNode(false) as HTMLElement;
    right.appendChild(afterRange.cloneContents());
    const selected = range.extractContents();
    const fragment = root.ownerDocument.createDocumentFragment();
    if ((left.textContent ?? '').length > 0) fragment.appendChild(left);
    fragment.appendChild(selected);
    if ((right.textContent ?? '').length > 0) fragment.appendChild(right);
    parent.replaceChild(fragment, existing);
    return;
  }
  extractAndInsert(root, range, (fragment) => {
    const wrapper = root.ownerDocument.createElement(tag);
    wrapper.appendChild(fragment);
    return wrapper;
  });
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
  const reset = !value || value === 'transparent';
  if (range) {
    const startElement = rangeStartElement(root, range);
    const existing = startElement
      ? closestElement(startElement, root, (element) => !!element.style[property])
      : null;
    if (existing) {
      if (reset) {
        unwrapElement(existing);
        return;
      }
      if (property === 'fontSize') existing.style.fontSize = value;
      else if (property === 'color') existing.style.color = value;
      else existing.style.backgroundColor = value;
      return;
    }
  }
  const apply = (fragment: DocumentFragment) => {
    const span = root.ownerDocument.createElement('span');
    if (!reset) {
      if (property === 'fontSize') span.style.fontSize = value;
      else if (property === 'color') span.style.color = value;
      else span.style.backgroundColor = value;
    }
    span.appendChild(fragment);
    return span;
  };
  if (range) {
    extractAndInsert(root, range, apply);
    return;
  }
  const fragment = root.ownerDocument.createDocumentFragment();
  while (root.firstChild) fragment.appendChild(root.firstChild);
  root.appendChild(apply(fragment));
}

function applyLinkInRange(root: HTMLElement, range: Range, href: string) {
  const startElement = rangeStartElement(root, range);
  const existing = startElement
    ? closestElement(startElement, root, (element) => element.tagName === 'A')
    : null;
  if (existing) {
    existing.setAttribute('href', href);
    existing.setAttribute('target', '_blank');
    existing.setAttribute('rel', 'noopener noreferrer');
    return;
  }
  extractAndInsert(root, range, (fragment) => {
    const anchor = root.ownerDocument.createElement('a');
    anchor.setAttribute('href', href);
    anchor.setAttribute('target', '_blank');
    anchor.setAttribute('rel', 'noopener noreferrer');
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
    if (!range) {
      const html = sanitizeRichHtml(applyTextFormat(root.innerHTML, format));
      const host = root.ownerDocument.createElement('div');
      host.innerHTML = html;
      root.replaceChildren(...Array.from(host.childNodes));
      return;
    }
    switch (format) {
      case 'bold':
        toggleInlineTag(root, range, 'strong', ['STRONG', 'B']);
        return;
      case 'italic':
        toggleInlineTag(root, range, 'em', ['EM', 'I']);
        return;
      case 'underline':
        toggleInlineTag(root, range, 'u', ['U']);
        return;
      case 'strikethrough':
        toggleInlineTag(root, range, 's', ['S', 'STRIKE']);
        return;
      case 'superscript':
        toggleInlineTag(root, range, 'sup', ['SUP']);
        return;
      case 'subscript':
        toggleInlineTag(root, range, 'sub', ['SUB']);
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

export function applyTextLinkCommand(href: string): boolean {
  const current = session.value;
  if (!current) return false;
  const safe = safeLinkUrl(href);
  if (!safe || safe === '#') return false;
  if (!hasSelection()) {
    const html = sanitizeRichHtml(linkTextHtml(current.element.innerHTML, safe));
    const host = current.element.ownerDocument.createElement('div');
    host.innerHTML = html;
    current.element.replaceChildren(...Array.from(host.childNodes));
    const htmlOut = sanitizeRichHtml(current.element.innerHTML);
    current.updateContent(htmlOut);
    finishContentUpdate(current, savedOffsets.value);
    return true;
  }
  return mutateDom((root, range) => {
    if (range) applyLinkInRange(root, range, safe);
  });
}

function removeEmptyInlineElements(root: HTMLElement) {
  const selector = Array.from(INLINE_TAGS, (tag) => tag.toLowerCase()).join(',');
  for (const element of Array.from(root.querySelectorAll<HTMLElement>(selector)).reverse()) {
    if (!(element.textContent ?? '').trim() && !element.querySelector('img,br')) element.remove();
  }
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
