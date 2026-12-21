import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { h, nextTick } from 'vue';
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
import { dragPayload, dropHint } from '../src/drag.js';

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
    props: { editor, customTools, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

function viewerText(wrapper: ReturnType<typeof mount>, testid: string): string {
  return wrapper
    .find(`[data-testid="${testid}"]`)
    .findAll('.omb-code-line-text')
    .map((line) => line.element.textContent ?? '')
    .join('\n');
}

describe('EmailEditor component', () => {
  it('renders the shell, toolbar and empty state', () => {
    const { wrapper } = setup();
    expect(wrapper.find('[data-testid="email-editor"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="palette-text"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="properties-panel"]').text()).toContain('Email settings');
    expect(wrapper.find('[data-testid="blocks-tab"]').attributes('aria-selected')).toBe('true');
    expect(wrapper.find('[data-testid="rows-tab"]').attributes('aria-selected')).toBe('false');
  });

  it('confirms destructive replacements and keeps the previous design in undo history', async () => {
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    expect(editor.getState().design.rows).toHaveLength(1);

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="confirm-dialog"]').exists()).toBe(true);
    expect(editor.getState().design.rows).toHaveLength(1);

    await wrapper.find('[data-testid="confirm-cancel"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="confirm-dialog"]').exists()).toBe(false);
    expect(editor.getState().design.rows).toHaveLength(1);

    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="confirm-accept"]').trigger('click');
    await flushPromises();
    expect(editor.getState().design.rows).toHaveLength(0);
    expect(wrapper.find('[data-testid="undo-btn"]').attributes('disabled')).toBeUndefined();

    await wrapper.find('[data-testid="undo-btn"]').trigger('click');
    await nextTick();
    expect(editor.getState().design.rows).toHaveLength(1);
    wrapper.unmount();
  });

  it('supports a host-provided confirmAction handler', async () => {
    const editor = makeEditor();
    const confirmAction = vi.fn(() => false);
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false, confirmAction },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="new-btn"]').trigger('click');
    await flushPromises();
    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: 'New email' }));
    expect(wrapper.find('[data-testid="confirm-dialog"]').exists()).toBe(false);
    expect(editor.getState().design.rows).toHaveLength(1);
    wrapper.unmount();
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

  it('formats text blocks with the rich-text toolbar and safe links', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('Hello');
    await nextTick();
    await wrapper.find('[data-block-type="text"] .omb-text-content').trigger('click');
    await nextTick();
    await nextTick();
    await wrapper.find('[data-testid="inline-format-bold"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: '<strong>Hello</strong>',
    });

    await wrapper.find('[data-testid="inline-block-type"]').setValue('h2');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: '<h2><strong>Hello</strong></h2>',
    });

    await wrapper.find('[data-testid="format-link-input"]').setValue('https://example.com/?a=1&b=2');
    await wrapper.find('[data-testid="format-link-btn"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content:
        '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"><h2><strong>Hello</strong></h2></a>',
    });

    await wrapper.find('[data-testid="format-link-input"]').setValue('javascript:alert(1)');
    await wrapper.find('[data-testid="format-link-btn"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content:
        '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"><h2><strong>Hello</strong></h2></a>',
    });
    expect(wrapper.find('[data-block-type="text"]').html()).toContain('href="https://example.com/?a=1&amp;b=2"');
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
    const code = viewerText(wrapper, 'export-html-code');
    expect(code).toContain('<!DOCTYPE html>');
    expect(code).toContain('role="presentation"');
    expect(code).toContain('Reserve my seat');
    expect(code).toContain('https://example.com/rsvp');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
  });

  it('switches preview to mobile automatically when the viewport narrows', async () => {
    const originalWidth = window.innerWidth;
    const setWidth = (width: number) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
      });
      window.dispatchEvent(new Event('resize'));
    };
    try {
      setWidth(390);
      const { wrapper, editor } = setup();
      await nextTick();
      expect(editor.getState().previewMode).toBe('mobile');
      expect(wrapper.find('[data-testid="canvas"]').classes()).toContain('is-mobile');
      expect(wrapper.find('.omb-stage-meta').text()).toContain('Mobile');

      await wrapper.find('[data-testid="desktop-btn"]').trigger('click');
      expect(editor.getState().previewMode).toBe('desktop');
      setWidth(420);
      await nextTick();
      expect(editor.getState().previewMode).toBe('desktop');

      setWidth(900);
      await nextTick();
      expect(editor.getState().previewMode).toBe('desktop');
      expect(wrapper.find('[data-testid="canvas"]').classes()).not.toContain('is-mobile');

      setWidth(600);
      await nextTick();
      expect(editor.getState().previewMode).toBe('mobile');
      expect(wrapper.find('[data-testid="canvas"]').classes()).toContain('is-mobile');
      wrapper.unmount();
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalWidth,
      });
      window.dispatchEvent(new Event('resize'));
    }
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

  it('substitutes merge-tag sample data in preview and toggles dark/mobile preview', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hi {{first_name}}</p>');
    await wrapper.find('[data-testid="preview-btn"]').trigger('click');

    expect(wrapper.find('[data-testid="preview-data-first_name"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc')).toContain('{{first_name}}');

    await wrapper.find('[data-testid="preview-data-first_name"]').setValue('Alex & Co');
    await nextTick();
    const srcdoc = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc');
    expect(srcdoc).toContain('Hi Alex &amp; Co');
    expect(srcdoc).not.toContain('{{first_name}}');

    const stage = () => wrapper.find('[data-testid="preview-stage"]');
    expect(stage().classes()).not.toContain('is-dark');
    const lightPreview = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc') ?? '';
    await wrapper.find('[data-testid="preview-dark-toggle"]').setValue(true);
    expect(stage().classes()).toContain('is-dark');
    const darkPreview = wrapper.find('[data-testid="preview-frame"]').attributes('srcdoc') ?? '';
    expect(darkPreview).not.toBe(lightPreview);
    expect(lightPreview).toContain('background-color:#f1f5f9');
    expect(lightPreview).not.toContain('background-color:#1b2937');
    expect(darkPreview).not.toContain('background-color:#f1f5f9');
    expect(darkPreview).toContain('background-color:#1b2937');

    await wrapper.find('[data-testid="preview-mobile-btn"]').trigger('click');
    expect(stage().classes()).toContain('is-mobile');
    expect(editor.getState().previewMode).toBe('mobile');
    await wrapper.find('[data-testid="preview-desktop-btn"]').trigger('click');
    expect(stage().classes()).not.toContain('is-mobile');
  });

  it('exports a plain-text version of the email', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello &amp; welcome</p><p>Second line</p>');
    await wrapper.find('[data-testid="export-text-btn"]').trigger('click');
    const code = viewerText(wrapper, 'export-text-code');
    expect(code).toContain('Hello & welcome');
    expect(code).toContain('Second line');
    expect(code).not.toContain('<p>');
    expect(wrapper.find('[data-testid="download-text"]').exists()).toBe(true);
  });

  it('exports and imports design JSON', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await wrapper.find('[data-testid="export-json-btn"]').trigger('click');
    const exported = viewerText(wrapper, 'export-json-code');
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

  it('traps focus in modals, ignores background shortcuts and restores focus on close', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    const openButton = wrapper.find('[data-testid="preview-btn"]');
    (openButton.element as HTMLButtonElement).focus();
    await openButton.trigger('click');
    await nextTick();
    await flushPromises();

    const modal = wrapper.find('[data-testid="modal"]');
    const modalEl = modal.element as HTMLElement;
    expect(modal.attributes('aria-modal')).toBe('true');
    expect(modal.attributes('aria-labelledby')).toBe('omb-modal-title');
    expect(modalEl.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(modal.find('[data-testid="modal-close"]').element);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(1);

    const focusables = Array.from(
      modalEl.querySelectorAll<HTMLElement>('button, input, textarea, select, [href]'),
    );
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    last.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    expect(document.activeElement).toBe(first);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(last);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await nextTick();
    await flushPromises();
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
    expect(document.activeElement).toBe(openButton.element);
  });

  it('supports a custom inspector slot with scoped block props', async () => {
    const tool: CustomToolDefinition = {
      name: 'promo',
      label: 'Promo code',
      create: (id) => ({
        id,
        type: 'custom',
        name: 'promo',
        label: 'Promo code',
        html: '<div>SAVE10</div>',
        data: { code: 'SAVE10' },
      }),
    };
    const editor = makeEditor();
    const wrapper = mount(EmailEditor, {
      props: { editor, customTools: [tool], autosave: false },
      slots: {
        'custom-inspector': (slotProps: {
          block?: { label?: string };
          updateData?: (key: string, value: string) => void;
        }) =>
          h(
            'button',
            {
              'data-testid': 'custom-inspector-action',
              onClick: () => slotProps.updateData?.('code', `FROM-${slotProps.block?.label}`),
            },
            'Apply custom value',
          ),
      },
      attachTo: document.body,
    });
    await wrapper.find('[data-testid="palette-custom-promo"]').trigger('click');
    expect(wrapper.find('[data-testid="custom-inspector-action"]').exists()).toBe(true);
    await wrapper.find('[data-testid="custom-inspector-action"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      data: { code: 'FROM-Promo code' },
    });
    wrapper.unmount();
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

  it('shows visible drop indicators while dragging over rows, columns and blocks', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    await nextTick();

    dragPayload.value = { kind: 'new-block', blockType: 'button' };
    const column = wrapper.findAll('.omb-col')[1]!;
    await column.trigger('dragover');
    expect(column.classes()).toContain('is-drop-column');
    expect(wrapper.find('.omb-row').classes()).toContain('is-drop-in');
    await column.trigger('drop');
    expect(dropHint.value).toBeNull();
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks[0]!.type).toBe('button');

    dragPayload.value = { kind: 'new-block', blockType: 'image' };
    const block = wrapper.find('[data-block-type="text"]');
    await block.trigger('dragover');
    expect(block.classes()).toContain('is-drop-before');
    await block.trigger('drop');
    expect(dropHint.value).toBeNull();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks.map((b) => b.type)).toEqual([
      'image',
      'text',
    ]);
  });

  it('supports touch/pointer drag and drop without HTML5 drag events', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    const row = editor.getState().design.rows[0]!;
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    await nextTick();

    const targetColumn = wrapper.findAll('.omb-col')[1]!.element;
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = vi.fn(() => targetColumn);

    const handle = wrapper.find('[data-block-type="text"] .omb-handle').element;
    handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, clientY: 0, bubbles: true }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 20, bubbles: true, cancelable: true }));
    await nextTick();
    expect(dropHint.value).toMatchObject({ kind: 'column', columnId: row.columns[1]!.id });
    expect(wrapper.findAll('.omb-col')[1]!.classes()).toContain('is-drop-column');

    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 40, clientY: 20, bubbles: true }));
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks).toHaveLength(0);
    expect(editor.getState().design.rows[0]!.columns[1]!.blocks.map((b) => b.id)).toEqual([block.id]);
    expect(dropHint.value).toBeNull();

    document.elementFromPoint = originalElementFromPoint;
  });

  it('shows image resize handles when selected and resizes from the canvas', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    const image = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.updateBlock(image.id, { width: 50 });
    await nextTick();

    const handle = wrapper.find('[data-testid="image-resize-handle"]');
    expect(handle.exists()).toBe(true);
    expect(wrapper.find('[data-testid="image-resize-handle-left"]').exists()).toBe(true);

    handle.element.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 100, clientY: 100, bubbles: true, button: 0 }),
    );
    window.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 140, clientY: 100, bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({ width: 60 });

    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 140, clientY: 100, bubbles: true }));
    window.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 320, clientY: 100, bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({ width: 60 });

    editor.select({ kind: 'design' });
    await nextTick();
    expect(wrapper.find('[data-testid="image-resize-handle"]').exists()).toBe(false);
  });

  it('autosaves design changes after the debounce and reports status', async () => {
    const editor = makeEditor();
    const saveSpy = vi.spyOn(editor, 'saveDesign');
    const wrapper = mount(EmailEditor, {
      props: { editor, autosaveDelay: 15 },
      attachTo: document.body,
    });
    expect(wrapper.find('[data-testid="autosave-status"]').text()).toContain('Autosave on');

    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="autosave-status"]').text()).toContain('Unsaved changes');

    await new Promise((resolve) => setTimeout(resolve, 40));
    await flushPromises();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="autosave-status"]').text()).toContain('Saved');

    saveSpy.mockRejectedValueOnce(new Error('Storage full'));
    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 40));
    await flushPromises();
    const status = wrapper.find('[data-testid="autosave-status"]');
    expect(status.text()).toContain('Autosave failed');
    expect(status.attributes('title')).toContain('Storage full');
    expect(wrapper.find('[data-testid="autosave-error"]').text()).toContain('Storage full');
    saveSpy.mockResolvedValueOnce();
    await wrapper.find('[data-testid="autosave-retry"]').trigger('click');
    await flushPromises();
    expect(saveSpy).toHaveBeenCalledTimes(3);
    expect(wrapper.find('[data-testid="autosave-error"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="autosave-status"]').text()).toContain('Saved');
    wrapper.unmount();
  });

  it('can disable autosave and manual save marks the design as saved', async () => {
    const editor = makeEditor();
    const saveSpy = vi.spyOn(editor, 'saveDesign');
    const wrapper = mount(EmailEditor, {
      props: { editor, autosave: false },
      attachTo: document.body,
    });
    expect(wrapper.find('[data-testid="autosave-off"]').text()).toContain('Manual save');
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="autosave-off"]').text()).toContain('Unsaved changes');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(saveSpy).not.toHaveBeenCalled();
    await wrapper.find('[data-testid="save-btn"]').trigger('click');
    await flushPromises();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="autosave-off"]').text()).toContain('Manual save');
    wrapper.unmount();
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
