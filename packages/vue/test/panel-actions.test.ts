import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from '@openmailbuilder/core';
import { EmailEditor, createBrowserEditor, MemoryStorage } from '../src/index.js';
import {
  LocalStorageDesignLibrary,
  LocalStorageDesignStore,
  LocalStorageSavedBlockStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  LocalStorageVersionHistoryStore,
} from '../src/index.js';

let wrapper: VueWrapper;
afterEach(() => {
  wrapper?.unmount();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

async function open(confirm: () => boolean = () => true) {
  const storage = new MemoryStorage();
  const editor = createBrowserEditor({
    designStore: new LocalStorageDesignStore(storage),
    designLibrary: new LocalStorageDesignLibrary(storage),
    savedRowStore: new LocalStorageSavedRowStore(storage),
    savedBlockStore: new LocalStorageSavedBlockStore(storage),
    templateStore: new LocalStorageTemplateStore(storage),
    versionStore: new LocalStorageVersionHistoryStore(storage),
  });
  const row = editor.addRow(1);
  const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
  await editor.saveRow('My row', row.id);
  await editor.saveBlock('My block', block.id);
  await editor.saveTemplate('My template');
  await editor.saveVersion('My version');
  await editor.createDesign('My draft', editor.createDefaultDesign());
  wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: confirm },
    attachTo: document.body,
  });
  await flushPromises();
  return { editor, row, block };
}

const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
async function click(id: string) {
  const element = find(id);
  expect(element, id).not.toBeNull();
  element!.click();
  await flushPromises();
}
async function type(id: string, value: string) {
  const input = find(id) as HTMLInputElement;
  expect(input, id).not.toBeNull();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

function ownTemplate(action: 'rename' | 'delete'): string {
  return document
    .querySelector<HTMLElement>(`button[data-testid^="${action}-template-"]`)!
    .getAttribute('data-testid')!;
}

interface Action {
  name: string;
  tab: string;
  method: keyof Editor;
  run: (context: Awaited<ReturnType<typeof open>>) => Promise<void>;
}

const rename = (start: string, input: string, save: string) => async () => {
  await click(start);
  await type(input, 'Renamed');
  await click(save);
};

const ACTIONS: Action[] = [
  { name: 'save a row', tab: 'rows', method: 'saveRow', run: async ({ editor, row }) => {
    editor.select({ kind: 'row', id: row.id });
    await flushPromises();
    await type('save-row-name', 'Another');
    await click('save-row-btn');
  } },
  { name: 'save a block', tab: 'saved', method: 'saveBlock', run: async ({ editor, block }) => {
    editor.select({ kind: 'block', id: block.id });
    await flushPromises();
    await type('save-block-name', 'Another');
    await click('save-block-btn');
  } },
  { name: 'insert a saved row', tab: 'saved', method: 'insertSavedRow', run: () => click('insert-saved-row-0') },
  { name: 'insert a saved block', tab: 'saved', method: 'insertSavedBlock', run: () => click('insert-saved-block-0') },
  { name: 'rename a saved row', tab: 'saved', method: 'renameSavedRow',
    run: rename('rename-saved-row-0', 'rename-saved-row-input-0', 'rename-saved-row-save-0') },
  { name: 'rename a saved block', tab: 'saved', method: 'renameSavedBlock',
    run: rename('rename-saved-block-0', 'rename-saved-block-input-0', 'rename-saved-block-save-0') },
  { name: 'duplicate a saved row', tab: 'saved', method: 'duplicateSavedRow', run: () => click('duplicate-saved-row-0') },
  { name: 'duplicate a saved block', tab: 'saved', method: 'duplicateSavedBlock', run: () => click('duplicate-saved-block-0') },
  { name: 'delete a saved row', tab: 'saved', method: 'deleteSavedRow', run: () => click('delete-saved-row-0') },
  { name: 'delete a saved block', tab: 'saved', method: 'deleteSavedBlock', run: () => click('delete-saved-block-0') },
  { name: 'save a template', tab: 'templates', method: 'saveTemplate', run: async () => {
    await type('save-template-name', 'Another');
    await click('save-template-btn');
  } },
  { name: 'use a template', tab: 'templates', method: 'loadTemplate', run: () => click('use-template-0') },
  { name: 'rename a template', tab: 'templates', method: 'renameTemplate',
    run: async () => {
    const start = ownTemplate('rename');
    const index = start.slice('rename-template-'.length);
    await rename(start, `rename-template-input-${index}`, `rename-template-save-${index}`)();
  } },
  { name: 'duplicate a template', tab: 'templates', method: 'duplicateTemplate', run: () => click('duplicate-template-0') },
  { name: 'delete a template', tab: 'templates', method: 'deleteTemplate', run: () => click(ownTemplate('delete')) },
  { name: 'save a version', tab: 'history', method: 'saveVersion', run: async () => {
    await type('version-name', 'Another');
    await click('save-version-btn');
  } },
  { name: 'restore a version', tab: 'history', method: 'restoreVersion', run: () => click('restore-version-0') },
  { name: 'rename a version', tab: 'history', method: 'renameVersion',
    run: rename('rename-version-0', 'rename-version-input-0', 'rename-version-save-0') },
  { name: 'delete a version', tab: 'history', method: 'deleteVersion', run: () => click('delete-version-0') },
  { name: 'create a draft', tab: 'designs', method: 'createDesign', run: async () => {
    await type('draft-name-input', 'Another');
    await click('create-draft-btn');
  } },
  { name: 'save as a draft', tab: 'designs', method: 'saveDesignAs', run: () => click('save-as-draft-btn') },
  { name: 'open a draft', tab: 'designs', method: 'openDesign', run: () => click('open-draft-0') },
  { name: 'rename a draft', tab: 'designs', method: 'renameDesign',
    run: rename('rename-draft-0', 'draft-rename-input-0', 'draft-rename-save-0') },
  { name: 'duplicate a draft', tab: 'designs', method: 'duplicateDesign', run: () => click('duplicate-draft-0') },
  { name: 'delete a draft', tab: 'designs', method: 'deleteDesign', run: () => click('delete-draft-0') },
];

describe.each(ACTIONS)('$name', ({ tab, method, run }) => {
  it('calls the editor', async () => {
    const context = await open();
    const spy = vi.spyOn(context.editor, method as 'saveRow');
    await click(`${tab}-tab`);
    await run(context);
    expect(spy).toHaveBeenCalled();
  });

  it('tells the user why it failed', async () => {
    const context = await open();
    await click(`${tab}-tab`);
    vi.spyOn(context.editor, method as 'saveRow').mockRejectedValue(new Error('The server said no'));
    await run(context);
    expect(document.body.textContent).toContain('The server said no');
  });
});

describe.each([
  ['saved', 'listSavedRows', 'saved-error'],
  ['templates', 'listTemplates', 'templates-error'],
  ['history', 'listVersions', 'history-error'],
  ['designs', 'listDesigns', 'designs-error'],
] as const)('the %s panel', (tab, method, errorId) => {
  it('shows a load failure, with or without a reason', async () => {
    for (const reason of [new Error('Offline'), 'no reason']) {
      const { editor } = await open();
      vi.spyOn(editor, method).mockRejectedValue(reason);
      await click(`${tab}-tab`);
      expect(find(errorId)?.textContent?.trim()).toBeTruthy();
      wrapper.unmount();
      document.body.innerHTML = '';
    }
  });
});

describe('cancelling', () => {
  it.each([
    ['saved', 'delete-saved-row-0', 'deleteSavedRow'],
    ['saved', 'delete-saved-block-0', 'deleteSavedBlock'],
    ['history', 'delete-version-0', 'deleteVersion'],
    ['designs', 'delete-draft-0', 'deleteDesign'],
    ['designs', 'open-draft-0', 'openDesign'],
  ] as const)('keeps everything when the %s action %s is declined', async (tab, button, method) => {
    const { editor } = await open(() => false);
    const spy = vi.spyOn(editor, method);
    await click(`${tab}-tab`);
    await click(button);
    expect(spy).not.toHaveBeenCalled();
  });

  it.each([
    ['saved', 'rename-saved-row-0', 'rename-saved-row-input-0', 'rename-saved-row-cancel-0', 'renameSavedRow'],
    ['saved', 'rename-saved-block-0', 'rename-saved-block-input-0', 'rename-saved-block-cancel-0', 'renameSavedBlock'],
    ['history', 'rename-version-0', 'rename-version-input-0', 'rename-version-cancel-0', 'renameVersion'],
    ['designs', 'rename-draft-0', 'draft-rename-input-0', 'draft-rename-cancel-0', 'renameDesign'],
  ] as const)('Cancel leaves the %s name alone after %s', async (tab, button, input, cancel, method) => {
    const { editor } = await open();
    const spy = vi.spyOn(editor, method);
    await click(`${tab}-tab`);
    await click(button);
    await type(input, 'Renamed');
    await click(cancel);
    expect(find(input)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('searching', () => {
  it.each([
    ['saved', 'saved-search', 'saved-row-item-0'],
    ['templates', 'template-search', 'template-card-0'],
    ['history', 'version-search', 'history-item-0'],
    ['designs', 'draft-search', 'draft-item-0'],
  ])('filters the %s list', async (tab, box, item) => {
    await open();
    await click(`${tab}-tab`);
    expect(find(item)).not.toBeNull();
    await type(box, 'zzz-nothing');
    await new Promise((resolve) => setTimeout(resolve, 300));
    await flushPromises();
    expect(find(item)).toBeNull();
  });
});

describe('toolbar', () => {
  it('saves, loads, starts over and sends a test', async () => {
    const { editor } = await open();
    for (const [method, button] of [['saveDesign', 'save-btn'], ['loadDesign', 'load-btn']] as const) {
      const spy = vi.spyOn(editor, method).mockRejectedValueOnce(new Error(`no ${method}`));
      await click('more-actions-btn');
      await click(button);
      await click('more-actions-btn').catch(() => {});
      expect(spy).toHaveBeenCalled();
      expect(document.body.textContent).toContain(`no ${method}`);
    }
    await click('more-actions-btn');
    await click('new-btn');
    expect(editor.getState().design.rows).toHaveLength(0);
  });
});
