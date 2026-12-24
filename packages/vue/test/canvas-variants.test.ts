import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { Editor, createBlock, createEmptyDesign, createRow, parseDesign, type Block, type BuiltInBlockType } from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
});

const IMAGE = 'https://cdn.test/a.png';
const box = { padding: { top: 1, right: 2, bottom: 3, left: 4 }, backgroundColor: '#eeeeee', borderWidth: 2, borderColor: '#111111', borderRadius: 8 };
const variants: Array<[string, BuiltInBlockType, object]> = [
  ['right-aligned text in RTL', 'text', { ...box, align: 'right', direction: 'rtl', lineHeight: 2 }],
  ['cropped, linked image with a height', 'image', { ...box, src: IMAGE, href: 'https://a.test', height: 90, align: 'left', caption: 'Look', crop: { aspectRatio: 2, fit: 'contain', focalX: 10, focalY: 90, zoom: 2 } }],
  ['empty image', 'image', { src: '', align: 'right' }],
  ['button with an icon after it', 'button', { ...box, href: 'https://a.test', icon: { name: 'cart', position: 'right', gap: 4, size: 20 }, fullWidth: true, align: 'right', hoverColor: '#ff0000' }],
  ['dashed divider on the left', 'divider', { align: 'left', width: 50, style: 'dashed' }],
  ['divider on the right', 'divider', { align: 'right', width: 40 }],
  ['spacer with an image', 'spacer', { imageSrc: IMAGE, height: 40, imageSize: 30 }],
  ['Vimeo video with a badge', 'video', { ...box, href: 'https://vimeo.com/1', thumbnailSrc: IMAGE, align: 'left', durationLabel: '1:00', height: 200 }],
  ['video without a thumbnail', 'video', { thumbnailSrc: '', href: '#' }],
  ['vertical menu', 'menu', { ...box, orientation: 'vertical', align: 'right', separator: '|' }],
  ['table with a header', 'table', { ...box, cellAlign: 'right', direction: 'rtl', striped: true }],
  ['finished countdown', 'countdown', { ...box, targetDate: '2000-01-01T00:00:00Z', align: 'left' }],
  ['countdown without a date', 'countdown', { targetDate: '', align: 'right', showLabels: false }],
  ['static countdown', 'countdown', { targetDate: '2035-01-01T00:00:00Z', emailMode: 'timer', align: 'center' }],
  ['unstyled social links', 'social', { variant: 'icon', align: 'left' }],
  ['cards without images', 'cards', { ...box }],
];

describe.each(variants)('%s', (_label, type, patch) => {
  it('draws on the canvas and in the preview, selected or not', async () => {
    const design = createEmptyDesign();
    design.rows = [createRow('r1', 1)];
    design.rows[0]!.columns[0]!.blocks = [{ ...createBlock(type, 'b1'), ...patch } as Block];
    const editor = new Editor({ initialDesign: parseDesign(design) });
    wrapper = mount(EmailEditor, { props: { editor, autosave: false }, attachTo: document.body });
    await flushPromises();
    const block = () => document.querySelector<HTMLElement>('.omb-el');
    expect(block()).not.toBeNull();
    editor.select({ kind: 'block', id: 'b1' });
    await flushPromises();
    // Keyboard and pointer use must not disturb the design.
    const before = editor.exportJson();
    for (const element of Array.from(block()!.querySelectorAll<HTMLElement>('[tabindex], [contenteditable], a, button'))) {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      for (const key of ['Enter', 'F2', 'Escape']) {
        element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      }
      element.dispatchEvent(new FocusEvent('blur'));
    }
    await flushPromises();
    expect(editor.exportJson()).toBe(before);
    editor.setPreviewMode('mobile');
    await flushPromises();
    expect(block()).not.toBeNull();
  });
});

const TYPES: BuiltInBlockType[] = [
  'text', 'image', 'button', 'divider', 'spacer', 'html', 'menu', 'table',
  'countdown', 'cards', 'social', 'video',
];

/** The block with every setting removed that a saved design is allowed to leave out. */
function bare(type: BuiltInBlockType) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  const column = design.rows[0]!.columns[0]!;
  column.blocks = [createBlock(type, 'b1')];
  for (const key of Object.keys(column.blocks[0]!)) {
    const trimmed = { ...column.blocks[0] } as Record<string, unknown>;
    delete trimmed[key];
    try {
      const candidate = structuredClone(design);
      candidate.rows[0]!.columns[0]!.blocks = [trimmed as unknown as Block];
      parseDesign(candidate);
      column.blocks = [trimmed as unknown as Block];
    } catch {
      // Required.
    }
  }
  return design;
}

describe.each(TYPES)('a %s block with only required settings', (type) => {
  it('opens on the canvas and in the inspector', async () => {
    const editor = new Editor({ initialDesign: bare(type) });
    wrapper = mount(EmailEditor, { props: { editor, autosave: false }, attachTo: document.body });
    editor.select({ kind: 'block', id: 'b1' });
    await flushPromises();
    expect(document.querySelector('.omb-el')).not.toBeNull();
    expect(document.querySelector('[data-testid="properties-panel"]')).not.toBeNull();
    expect(() => parseDesign(JSON.parse(editor.exportJson()))).not.toThrow();
  });
});
