import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  MemoryStorage,
  LocalStorageDesignStore,
  LocalStorageSavedRowStore,
  LocalStorageTemplateStore,
  DataUrlImageUploader,
  createBrowserEditor,
  type CustomToolDefinition,
} from '../src/index.js';
import { dragPayload } from '../src/drag.js';

function makeEditor() {
  let n = 0;
  return createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    designStore: new LocalStorageDesignStore(new MemoryStorage()),
    savedRowStore: new LocalStorageSavedRowStore(new MemoryStorage()),
    templateStore: new LocalStorageTemplateStore(new MemoryStorage()),
    imageUploader: new DataUrlImageUploader(),
  });
}

function setup(customTools?: CustomToolDefinition[]) {
  const editor = makeEditor();
  const wrapper = mount(EmailEditor, {
    props: { editor, customTools },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('EmailEditor component', () => {
  it('renders the shell, toolbar and empty state', () => {
    const { wrapper } = setup();
    expect(wrapper.find('[data-testid="email-editor"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-text"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Email settings');
  });

  it('adds a text block from the palette and edits it from the properties panel', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(1);
    const block = wrapper.find('[data-block-type="text"]');
    expect(block.exists()).toBe(true);
    expect(block.text()).toContain('Write something');
    expect(wrapper.find('[data-testid="prop-content"]').exists()).toBe(true);

    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello world</p>');
    await nextTick();
    expect(wrapper.find('[data-block-type="text"]').text()).toContain('Hello world');

    await wrapper.find('[data-testid="undo-btn"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-block-type="text"]').text()).toContain('Write something');
    expect(wrapper.find('[data-testid="redo-btn"]').attributes('disabled')).toBeUndefined();
  });

  it('adds two-column layouts and resizes columns', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    const columns = wrapper.findAll('.omb-col');
    expect(columns).toHaveLength(2);
    expect(columns[0]!.attributes('style')).toContain('width: 50%');

    const slider = wrapper.find('[data-testid="column-width-0"]');
    await slider.setValue('70');
    await nextTick();
    const row = editor.getState().design.rows[0]!;
    expect(row.columns.map((c) => c.width)).toEqual([70, 30]);
  });

  it('adds a button, updates its label and exports table-based HTML', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    await wrapper.find('[data-testid="prop-button-text"]').setValue('Reserve my seat');
    await wrapper.find('[data-testid="prop-button-href"]').setValue('https://example.com/rsvp');
    await nextTick();

    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');
    const code = wrapper.find('[data-testid="export-html-code"]').element as HTMLTextAreaElement;
    expect(code.value).toContain('<!DOCTYPE html>');
    expect(code.value).toContain('role="presentation"');
    expect(code.value).toContain('Reserve my seat');
    expect(code.value).toContain('https://example.com/rsvp');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
  });

  it('previews the exported email in a sandboxed iframe', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="preview-btn"]').trigger('click');
    const frame = wrapper.find('[data-testid="preview-frame"]');
    expect(frame.exists()).toBe(true);
    expect(frame.attributes('sandbox')).toBe('');
    expect(frame.attributes('srcdoc')).toContain('<!DOCTYPE html>');
    expect(frame.attributes('srcdoc')).toContain('Write something');
  });

  it('exports and imports design JSON', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await wrapper.find('[data-testid="export-json-btn"]').trigger('click');
    const exported = (wrapper.find('[data-testid="export-json-code"]').element as HTMLTextAreaElement).value;
    const parsed = JSON.parse(exported) as { schemaVersion: number; rows: unknown[] };
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.rows).toHaveLength(1);
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(0);

    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    await wrapper.find('[data-testid="import-json-input"]').setValue(exported);
    await wrapper.find('[data-testid="import-apply"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(1);
    expect(wrapper.find('[data-block-type="divider"]').exists()).toBe(true);
  });

  it('shows validation errors for invalid imported JSON', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    await wrapper.find('[data-testid="import-json-input"]').setValue('{"schemaVersion": 9}');
    await wrapper.find('[data-testid="import-apply"]').trigger('click');
    expect(wrapper.find('[data-testid="import-error"]').text()).toContain('schemaVersion');
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(true);
  });

  it('supports custom tools in the palette and in exported HTML', async () => {
    const tool: CustomToolDefinition = {
      name: 'promo',
      label: 'Promo code',
      create: (id) => ({
        id,
        type: 'custom',
        name: 'promo',
        label: 'Promo code',
        html: '<div class="promo">SAVE10</div>',
        data: { code: 'SAVE10' },
      }),
      render: (block) => `<div class="promo">${String(block.data.code)}</div>`,
    };
    const { wrapper, editor } = setup([tool]);
    const button = wrapper.find('[data-testid="palette-custom-promo"]');
    expect(button.exists()).toBe(true);
    await button.trigger('click');
    expect(wrapper.find('[data-block-type="custom"]').text()).toContain('SAVE10');
    await wrapper.find('[data-testid="prop-custom-code"]').setValue('SAVE20');
    await nextTick();
    expect(editor.exportHtml()).toContain('SAVE20');
  });

  it('applies a starter template from the templates panel', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="templates-tab"]').trigger('click');
    await flushPromises();
    const panel = wrapper.find('[data-testid="templates-panel"]');
    expect(panel.text()).toContain('Welcome email');
    await wrapper.find('[data-testid="use-template-0"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.omb-row').length).toBeGreaterThan(0);
    expect(wrapper.find('[data-testid="email-canvas"]').text()).toContain('Welcome');
  });

  it('saves a row and inserts it into a blank email', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="rows-tab"]').trigger('click');
    await wrapper.find('[data-testid="save-row-name"]').setValue('Intro row');
    await wrapper.find('[data-testid="save-row-btn"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(1);

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await wrapper.find('[data-testid="saved-tab"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="saved-panel"]').text()).toContain('Intro row');
    await wrapper.find('[data-testid="insert-saved-row-0"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(1);
    expect(wrapper.find('[data-block-type="text"]').exists()).toBe(true);
  });

  it('saves and loads a design via localStorage adapters', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-spacer"]').trigger('click');
    await wrapper.find('[data-testid="save-btn"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(0);
    await wrapper.find('[data-testid="load-btn"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(1);
  });

  it('toggles mobile preview width', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    expect(wrapper.find('[data-testid="canvas"]').classes()).not.toContain('is-mobile');
    await wrapper.find('[data-testid="mobile-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="canvas"]').classes()).toContain('is-mobile');
    expect(wrapper.find('[data-testid="email-canvas"]').attributes('style')).toContain('width: 375px');
  });

  it('moves blocks between columns via drag payload drop', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    const a = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    await nextTick();
    const columns = wrapper.findAll('.omb-col');
    dragPayload.value = { kind: 'block', blockId: a.id };
    await columns[1]!.trigger('drop');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual([a.id]);

    dragPayload.value = { kind: 'new-block', blockType: 'image' };
    await columns[0]!.trigger('drop');
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!.type).toBe('image');
  });

  it('manages merge tags and inserts them into text content', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="canvas"]').trigger('click');
    expect(wrapper.find('[data-testid="merge-tag-input"]').exists()).toBe(true);
    await wrapper.find('[data-testid="merge-tag-input"]').setValue('first_name');
    await wrapper.find('[data-testid="merge-tag-add"]').trigger('click');
    expect(editor.getState().design.mergeTags).toEqual(['first_name']);

    await wrapper.find('[data-block-type="text"]').trigger('click');
    const tagButton = wrapper.find('.omb-tag-btn');
    await tagButton.trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: 'Write something…{{first_name}}',
    });
  });

  it('supports keyboard shortcuts for delete and undo outside inputs', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(1);
    wrapper.unmount();
  });
});
