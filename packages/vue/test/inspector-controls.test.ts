import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Editor,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  type Block,
  type BuiltInBlockType,
} from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

let mounted: VueWrapper | undefined;
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
});

const IMAGE = 'https://cdn.test/a.png';
type BlockType = BuiltInBlockType;
const CUSTOMIZED: Partial<Record<BlockType, object>> = {
  image: { src: IMAGE, href: 'https://a.test', crop: { aspectRatio: 1.5 }, height: 120, caption: 'Hi' },
  button: { href: 'https://a.test', icon: { name: 'cart' }, hoverBackgroundColor: '#000000' },
  countdown: { targetDate: '2035-01-01T00:00:00Z' },
  video: { href: 'https://youtu.be/dQw4w9WgXcQ', thumbnailSrc: IMAGE },
  divider: {},
  spacer: {},
};
const TYPES: BlockType[] = [
  'text', 'image', 'button', 'divider', 'spacer', 'html', 'menu', 'table',
  'countdown', 'cards', 'social', 'video',
];

async function open(selection: 'body' | 'row' | 'column' | BlockType) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 2), createRow('r2', 1)];
  const type = TYPES.includes(selection as BlockType) ? (selection as BlockType) : 'text';
  design.rows[0]!.columns[0]!.blocks = [{ ...createBlock(type, 'b1'), ...CUSTOMIZED[type] } as Block];
  const editor = new Editor({
    initialDesign: design,
    imageUploader: { upload: async () => ({ url: IMAGE }) },
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  mounted = wrapper;
  if (selection === 'body') editor.select(null);
  else if (selection === 'row') editor.select({ kind: 'row', id: 'r1' });
  else if (selection === 'column') editor.select({ kind: 'column', id: design.rows[0]!.columns[0]!.id });
  else editor.select({ kind: 'block', id: 'b1' });
  await flushPromises();
  return { editor, wrapper };
}

type Field = HTMLInputElement & { options: HTMLSelectElement['options'] };
const panel = () => document.querySelector<HTMLElement>('[data-testid="properties-panel"]')!;
const fields = () =>
  Array.from(panel().querySelectorAll<Field>('input, select, textarea')).filter(
    (field) => field.type !== 'file' && !field.disabled && !field.readOnly,
  );
const nameOf = (field: Element, index: number) =>
  field.getAttribute('data-testid') ?? field.getAttribute('aria-label') ?? `${field.tagName}#${index}`;

/** A value the control accepts that differs from what it holds. */
function otherValue(field: Field): string | null {
  if (field.tagName === 'SELECT') {
    return Array.from(field.options).find((option) => !option.disabled && option.value !== field.value)?.value ?? null;
  }
  if (field.type === 'color') return field.value === '#123456' ? '#654321' : '#123456';
  if (field.type === 'number' || field.type === 'range') {
    const min = field.min === '' ? 1 : Number(field.min);
    const max = field.max === '' ? min + 1000 : Number(field.max);
    const step = Number(field.step) || 1;
    const current = field.value === '' ? min : Number(field.value);
    return String(current + step <= max ? current + step : current - step);
  }
  const hint = `${field.getAttribute('data-testid')} ${field.placeholder} ${field.value}`;
  if (/url|href|src|https?:|link|image|logo|thumbnail/i.test(hint)) return 'https://changed.test/x.png';
  if (/color|#[0-9a-f]{3}/i.test(hint)) return '#123456';
  if (/date|T\d\d:/.test(hint)) return '2036-02-02T02:02:00Z';
  return `${field.value}x`;
}

async function set(field: Field, value: string) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  await flushPromises();
}

const loadable = (editor: Editor) => () => parseDesign(JSON.parse(editor.exportJson()));

describe.each(['body', 'row', 'column', ...TYPES] as const)('%s inspector', (selection) => {
  it('changes the design through its controls', async () => {
    const { editor } = await open(selection);
    let changed = 0;
    const count = fields().length;
    for (let index = 0; index < count; index++) {
      const field = fields()[index];
      if (!field) break;
      const before = editor.exportJson();
      if (field.type === 'checkbox' || field.type === 'radio') {
        field.click();
        await flushPromises();
      } else {
        const value = otherValue(field);
        if (value !== null) await set(field, value);
      }
      if (editor.exportJson() !== before) changed++;
      expect(loadable(editor), nameOf(field, index)).not.toThrow();
    }
    // Most controls write to the design; a few only change what the panel shows.
    if (count > 3) expect(changed).toBeGreaterThan(count / 2);
  }, 60_000);

  it('stays loadable when fields are cleared or given nonsense', async () => {
    const { editor } = await open(selection);
    const broken: string[] = [];
    const good = editor.exportJson();
    // Selects can only hold their options, so this types into everything else.
    for (const value of ['', '-99999', '99999', 'nonsense']) {
      const count = fields().length;
      for (let index = 0; index < count; index++) {
        const field = fields()[index];
        if (!field || field.tagName === 'SELECT' || field.type === 'checkbox' || field.type === 'radio') continue;
        const name = nameOf(field, index);
        await set(field, value);
        try {
          loadable(editor)();
        } catch (error) {
          broken.push(`${name} = "${value}": ${(error as Error).message}`);
          const selected = editor.getState().selected;
          editor.setDesign(JSON.parse(good));
          editor.select(selected);
          await flushPromises();
        }
      }
    }
    expect(broken).toEqual([]);
  }, 60_000);

  it('stays loadable after using every button', async () => {
    const { editor } = await open(selection);
    const count = panel().querySelectorAll('button').length;
    // Deleting the selected item empties the panel, so those come last.
    const destructive = /delete|remove/i;
    const ordered = Array.from({ length: count }, (_, index) => index).sort((a, b) => {
      const names = panel().querySelectorAll('button');
      const risky = (i: number) => Number(destructive.test(nameOf(names[i]!, i) + names[i]!.textContent));
      return risky(a) - risky(b);
    });
    for (const index of ordered) {
      const button = panel().querySelectorAll<HTMLButtonElement>('button')[index];
      if (!button || button.disabled) continue;
      button.click();
      await flushPromises();
      expect(loadable(editor), nameOf(button, index)).not.toThrow();
    }
  }, 60_000);
});
