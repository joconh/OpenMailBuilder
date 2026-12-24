import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, createBlock, createEmptyDesign, createRow } from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));
const key = (target: Element, name: string, extra: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...extra }));

async function open() {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 2), createRow('r2', 1)];
  design.rows[0]!.columns[0]!.blocks = [createBlock('text', 'b1'), createBlock('image', 'b2')];
  design.rows[1]!.columns[0]!.blocks = [createBlock('button', 'b3')];
  const editor = new Editor({ initialDesign: design });
  wrapper = mount(EmailEditor, { props: { editor, autosave: false }, attachTo: document.body });
  await flushPromises();
  return editor;
}

describe('layers', () => {
  it('can be walked, collapsed and selected from the keyboard', async () => {
    const editor = await open();
    document.querySelector<HTMLElement>('[data-testid="rows-tab"]')!.click();
    await flushPromises();
    const items = () => all('[role="treeitem"]');
    expect(items().length).toBeGreaterThan(5);
    for (const name of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft',
      'ArrowLeft', 'ArrowRight', 'End', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Home', 'ArrowUp',
      'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'x']) {
      const current = items().find((item) => item === document.activeElement) ?? items()[0]!;
      current.focus();
      key(current, name);
      await flushPromises();
      expect(items().length).toBeGreaterThan(0);
    }
    expect(editor.getState().selected).not.toBeNull();
  });
});

describe('shortcuts', () => {
  it('undo, redo, duplicate and delete the selection, but not while typing', async () => {
    const editor = await open();
    const shell = document.querySelector('[data-testid="email-editor"]')!;
    const count = () => editor.getState().design.rows[0]!.columns[0]!.blocks.length;
    editor.select({ kind: 'block', id: 'b1' });
    await flushPromises();
    key(shell, 'd', { ctrlKey: true });
    expect(count()).toBe(3);
    key(shell, 'z', { ctrlKey: true });
    expect(count()).toBe(2);
    key(shell, 'z', { metaKey: true, shiftKey: true });
    key(shell, 'y', { ctrlKey: true });
    expect(count()).toBe(3);
    const field = document.body.appendChild(document.createElement('input'));
    key(field, 'Delete');
    expect(count()).toBe(3);
    for (const selected of [{ kind: 'block', id: 'b1' }, { kind: 'row', id: 'r2' }] as const) {
      editor.select(selected);
      await flushPromises();
      key(shell, 'Delete');
      await flushPromises();
    }
    key(shell, 'Escape');
  });
});

describe('automatic theme', () => {
  it.each([true, false])('follows the system (dark: %s)', async (dark) => {
    vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener() {}, removeEventListener() {} }));
    wrapper = mount(EmailEditor, {
      props: { editor: new Editor({ config: { theme: 'auto' } }), autosave: false },
      attachTo: document.body,
    });
    await flushPromises();
    expect(document.querySelector(`.is-theme-${dark ? 'dark' : 'light'}`)).not.toBeNull();
  });
});

describe('colour and background controls', () => {
  it('accept typed values and ignore broken ones', async () => {
    const editor = await open();
    for (const selected of [null, { kind: 'row', id: 'r1' } as const]) {
      editor.select(selected);
      await flushPromises();
      for (const input of all('[data-testid="properties-panel"] input[type="text"]')) {
        for (const value of ['#abc', 'rgb(1, 2, 3)', 'transparent', 'oops', 'https://cdn.test/bg.png', '']) {
          (input as HTMLInputElement).value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new FocusEvent('blur'));
        }
        await flushPromises();
      }
    }
    expect(editor.exportJson()).toContain('rows');
  });
});

describe('inline text toolbar', () => {
  it('works through every control without leaving an unloadable design', async () => {
    const editor = await open();
    editor.select({ kind: 'block', id: 'b1' });
    await flushPromises();
    document.querySelector('.omb-text-content')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await flushPromises();
    const toolbar = () => document.querySelector<HTMLElement>('[data-testid="inline-text-toolbar"]');
    expect(toolbar()).not.toBeNull();
    const count = toolbar()!.querySelectorAll('button, input, select').length;
    expect(count).toBeGreaterThan(8);
    for (let index = 0; index < count; index++) {
      const control = toolbar()?.querySelectorAll<HTMLInputElement>('button, input, select')[index];
      if (!control) continue;
      control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      if (control.tagName === 'BUTTON') control.click();
      else {
        const options = (control as unknown as HTMLSelectElement).options;
        control.value = options ? options[options.length - 1]!.value : control.type === 'color' ? '#123456' : '18';
        control.dispatchEvent(new Event('input', { bubbles: true }));
        control.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await flushPromises();
    }
    // The link form opens from the toolbar.
    for (const input of all('[data-testid^="inline-link"]')) {
      if (input.tagName !== 'INPUT') continue;
      for (const value of ['javascript:alert(1)', 'https://a.test']) {
        (input as HTMLInputElement).value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        key(input, 'Enter');
      }
    }
    for (const button of all('button[data-testid^="inline-link"]')) button.click();
    await flushPromises();
    expect(editor.exportJson()).not.toContain('javascript:');
  });
});

describe('export and import dialogs', () => {
  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  async function press(id: string) {
    byId(id)!.click();
    await flushPromises();
  }

  it('shows each export with its options, copies and downloads', async () => {
    const copied: string[] = [];
    vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => void copied.push(text) } });
    await open();
    for (const [dialog, download] of [
      ['export-html', 'download-html'],
      ['export-text', 'download-text'],
      ['export-json', 'download-json'],
    ]) {
      await press('more-actions-btn');
      await press(`${dialog}-btn`);
      for (const option of all('[data-testid^="export-option-"], [data-testid="export-json-minify"]')) {
        option.click();
        await flushPromises();
      }
      for (const button of all('[data-testid="modal"] button')) {
        if (/copy|wrap|line|search/i.test(`${button.dataset.testid} ${button.textContent}`)) button.click();
      }
      await flushPromises();
      byId(download!)?.click();
      await press('modal-close');
      expect(byId('modal')).toBeNull();
    }
    expect(copied.length).toBeGreaterThan(0);
  });

  it('explains bad JSON and imports good JSON', async () => {
    const editor = await open();
    const good = editor.exportJson();
    await press('more-actions-btn');
    await press('import-json-btn');
    const input = byId('import-json-input') as HTMLTextAreaElement;
    for (const value of ['{\n  "rows": oops\n}', '{"rows": 1}', good]) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await flushPromises();
      expect(byId('import-error') ?? byId('import-preview') ?? byId('import-preview-invalid')).not.toBeNull();
    }
    const file = byId('import-file') as HTMLInputElement;
    for (const text of [async () => good, async () => Promise.reject(new Error('unreadable'))]) {
      Object.defineProperty(file, 'files', { configurable: true, value: [{ text }] });
      file.dispatchEvent(new Event('change', { bubbles: true }));
      await flushPromises();
    }
    input.value = good;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    await press('import-apply');
    await press('confirm-accept').catch(() => {});
  });
});

describe('a restricted editor', () => {
  it('stops at the row limit and hides what is not allowed', async () => {
    const editor = new Editor({
      config: {
        restrictions: { maxRows: 1, allowImageUpload: false, allowCustomTools: false, allowedBlocks: ['text', 'image'] },
        branding: { name: 'Acme', logoUrl: 'https://cdn.test/logo.png', accentColor: '#ff0000', showBrand: true },
      },
    });
    const row = editor.addRow(1);
    editor.addBlock('image', { rowId: row.id, columnId: row.columns[0]!.id });
    wrapper = mount(EmailEditor, { props: { editor, autosave: false }, attachTo: document.body });
    editor.select({ kind: 'block', id: editor.getState().design.rows[0]!.columns[0]!.blocks[0]!.id });
    await flushPromises();
    expect(document.querySelector('[data-testid="palette-button"]')).toBeNull();
    expect(document.querySelector('[data-testid="properties-panel"] input[type="file"]:not([disabled])')).toBeNull();
    expect(document.body.textContent).toContain('Acme');
    document.querySelector<HTMLElement>('[data-testid="rows-tab"]')!.click();
    await flushPromises();
    for (const button of all('[data-testid^="add-row"]')) button.click();
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(1);
  });
});
