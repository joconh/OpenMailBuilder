import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { CodeViewer, EmailEditor, createBrowserEditor } from '../src/index.js';

function setup(config: Record<string, unknown> = {}) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    config,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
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

function viewerLineCount(wrapper: ReturnType<typeof mount>, testid: string): number {
  return wrapper.find(`[data-testid="${testid}"]`).findAll('.omb-code-line').length;
}

describe('read-only code viewer', () => {
  it('formats with line numbers, byte size, search navigation and wrap toggle', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello viewer</p>');
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');

    expect(viewerLineCount(wrapper, 'export-html-code')).toBeGreaterThan(5);
    expect(
      wrapper.find('[data-testid="export-html-code"]').findAll('.omb-code-line-number')[0]!.text(),
    ).toBe('1');
    expect(wrapper.find('[data-testid="export-html-code-bytes"]').text()).toMatch(/\d+ bytes/);
    expect(wrapper.find('[data-testid="export-html-code"]').attributes('aria-label')).toBe(
      'Exported HTML',
    );

    const wrap = wrapper.find('[data-testid="export-html-code-wrap-toggle"]');
    expect(wrap.attributes('aria-pressed')).toBe('false');
    await wrap.trigger('click');
    expect(wrap.attributes('aria-pressed')).toBe('true');
    expect(
      wrapper.find('[data-testid="export-html-code"]').find('.omb-code-viewer-scroll').classes(),
    ).toContain('is-wrap');

    const search = wrapper.find('[data-testid="export-html-code-search"]');
    await search.setValue('role="presentation"');
    expect(wrapper.find('[data-testid="export-html-code-search-count"]').text()).toMatch(
      /1 of \d+/,
    );
    expect(wrapper.findAll('.omb-code-match.is-active')).toHaveLength(1);
    const totalText = wrapper.find('[data-testid="export-html-code-search-count"]').text();
    const total = Number(totalText.split('of ')[1]);
    expect(total).toBeGreaterThan(1);
    await wrapper.find('[data-testid="export-html-code-search-next"]').trigger('click');
    expect(wrapper.find('[data-testid="export-html-code-search-count"]').text()).toBe(
      `2 of ${total}`,
    );
    await wrapper.find('[data-testid="export-html-code-search-prev"]').trigger('click');
    expect(wrapper.find('[data-testid="export-html-code-search-count"]').text()).toBe(
      `1 of ${total}`,
    );
    await search.setValue('not-in-the-output');
    expect(wrapper.find('[data-testid="export-html-code-search-count"]').text()).toBe('0 matches');
    expect(wrapper.find('[data-testid="export-html-code-search-next"]').attributes('disabled')).toBeDefined();
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });

  it('renders an empty state and exposes a search label for direct component use', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        content: '',
        label: 'Empty code',
        testid: 'direct-viewer',
        searchLabel: 'Find in code',
      },
    });
    expect(wrapper.find('.omb-code-empty').text()).toBe('Nothing to preview yet.');
    expect(wrapper.find('[data-testid="direct-viewer-search"]').attributes('aria-label')).toBe(
      'Find in code',
    );
    expect(wrapper.find('[data-testid="direct-viewer-bytes"]').text()).toContain('0 bytes');
    await wrapper.setProps({ content: 'alpha\nbeta alpha' });
    const input = wrapper.find('[data-testid="direct-viewer-search"]');
    await input.setValue('alpha');
    expect(wrapper.find('[data-testid="direct-viewer-search-count"]').text()).toBe('1 of 2');
    await input.trigger('keydown', { key: 'Enter' });
    expect(wrapper.find('[data-testid="direct-viewer-search-count"]').text()).toBe('2 of 2');
    await input.trigger('keydown', { key: 'Enter', shiftKey: true });
    expect(wrapper.find('[data-testid="direct-viewer-search-count"]').text()).toBe('1 of 2');
    wrapper.unmount();
  });
});

describe('export options UI', () => {
  it('reflects minify, inline style and plain-text options in the HTML viewer', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Option test</p>');
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');

    const defaultHtml = viewerText(wrapper, 'export-html-code');
    expect(defaultHtml).toContain('<!DOCTYPE html>');
    expect(defaultHtml).toContain('\n');
    expect(defaultHtml).toContain(' style="');
    expect(wrapper.find('[data-testid="export-option-inline-styles"]').element).toHaveProperty(
      'checked',
      true,
    );

    await wrapper.find('[data-testid="export-option-minify"]').setValue(true);
    await nextTick();
    const minified = viewerText(wrapper, 'export-html-code');
    expect(minified).toContain('<!DOCTYPE html><html');
    expect(minified).not.toContain('\n');
    expect(viewerLineCount(wrapper, 'export-html-code')).toBe(1);

    await wrapper.find('[data-testid="export-option-inline-styles"]').setValue(false);
    await nextTick();
    const noInline = viewerText(wrapper, 'export-html-code');
    expect(noInline).not.toContain(' style="');
    expect(noInline).toContain('<style>');

    await wrapper.find('[data-testid="export-option-plain-text"]').setValue(true);
    await nextTick();
    const mime = viewerText(wrapper, 'export-html-code');
    expect(mime).toContain('MIME-Version: 1.0');
    expect(mime).toContain('Content-Type: multipart/alternative; boundary=');
    expect(mime).toContain('Content-Type: text/plain; charset=utf-8');
    expect(mime).toContain('Content-Type: text/html; charset=utf-8');
    expect(mime).toContain('Option test');
    expect(mime).toContain('<!DOCTYPE html><html');
    expect(wrapper.find('[data-testid="export-plain-text-hint"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="download-html"]').text()).toContain('.eml');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });

  it('supports compact JSON export and readable plain-text viewer metadata', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="export-json-btn"]').trigger('click');
    expect(viewerLineCount(wrapper, 'export-json-code')).toBeGreaterThan(2);
    await wrapper.find('[data-testid="export-json-minify"]').setValue(true);
    await nextTick();
    expect(viewerLineCount(wrapper, 'export-json-code')).toBe(1);
    expect(() => JSON.parse(viewerText(wrapper, 'export-json-code'))).not.toThrow();
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    await wrapper.find('[data-testid="export-text-btn"]').trigger('click');
    expect(viewerText(wrapper, 'export-text-code')).toContain('Write something');
    expect(wrapper.find('[data-testid="export-text-code-bytes"]').text()).toMatch(/\d+ bytes/);
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });
});

describe('export options UI', () => {
  it('refreshes the export viewer when reopening after design edits', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>First export version</p>');
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');
    expect(viewerText(wrapper, 'export-html-code')).toContain('First export version');
    await wrapper.find('[data-testid="modal-close"]').trigger('click');

    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Second export version</p>');
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');
    const refreshed = viewerText(wrapper, 'export-html-code');
    expect(refreshed).toContain('Second export version');
    expect(refreshed).not.toContain('First export version');
    wrapper.unmount();
  });
});

describe('import validation preview', () => {
  it('shows schema guidance, live preview metadata and a sandboxed render for valid designs', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Imported hello</p>');
    const json = editor.exportJson();

    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="import-schema-guide"]').text()).toContain('schemaVersion 1');
    expect(wrapper.find('[data-testid="import-preview"]').exists()).toBe(false);

    await wrapper.find('[data-testid="import-json-input"]').setValue(json);
    await nextTick();
    expect(wrapper.find('[data-testid="import-preview-status"]').text()).toContain('Valid design');
    expect(wrapper.find('[data-testid="import-preview-rows"]').text()).toBe('1');
    expect(wrapper.find('[data-testid="import-preview-blocks"]').text()).toBe('1');
    const preview = wrapper.find('[data-testid="import-preview-frame"]');
    expect(preview.attributes('sandbox')).toBe('');
    expect(preview.attributes('srcdoc')).toContain('Imported hello');
    expect(wrapper.find('[data-testid="import-error"]').exists()).toBe(false);
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });

  it('reports syntax and schema errors with line, column and source line details', async () => {
    const { wrapper } = setup();
    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    const input = wrapper.find('[data-testid="import-json-input"]');

    await input.setValue('{\n  "schemaVersion": 1,\n  "body": {,}\n}');
    await nextTick();
    expect(wrapper.find('[data-testid="import-error"]').text()).toContain('Invalid JSON');
    expect(wrapper.find('[data-testid="import-error-location"]').text()).toContain('Line 3');
    expect(wrapper.find('[data-testid="import-error-line"]').text()).toContain('"body"');
    expect(wrapper.find('[data-testid="import-preview-invalid"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="import-preview-frame"]').exists()).toBe(false);

    await input.setValue('{\n  "schemaVersion": 9\n}');
    await nextTick();
    expect(wrapper.find('[data-testid="import-error"]').text()).toContain('schemaVersion');
    expect(wrapper.find('[data-testid="import-error-location"]').text()).toContain('Line 2');
    expect(wrapper.find('[data-testid="import-error-line"]').text()).toContain('"schemaVersion": 9');

    // Editing clears a previous apply error while keeping live validation up to date.
    await wrapper.find('[data-testid="import-apply"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(true);
    await input.setValue('');
    await nextTick();
    expect(wrapper.find('[data-testid="import-error"]').exists()).toBe(false);
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });

  it('localizes PAR-7 export and import labels through editor configuration', async () => {
    const { wrapper } = setup({ localization: { locale: 'es' } });
    await wrapper.find('[data-testid="export-html-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="export-html-code"]').attributes('aria-label')).toBe(
      'HTML exportado',
    );
    expect(wrapper.find('[data-testid="export-option-minify"]').element.parentElement?.textContent).toContain(
      'Minificar',
    );
    expect(wrapper.find('[data-testid="export-html-code-search"]').attributes('aria-label')).toContain(
      'Buscar en la salida',
    );
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    await wrapper.find('[data-testid="import-json-btn"]').trigger('click');
    expect(wrapper.find('#omb-modal-title').text()).toBe('Importar JSON de diseño');
    expect(wrapper.find('[data-testid="import-schema-guide"]').text()).toContain(
      'Guía del esquema',
    );
    await wrapper.find('[data-testid="modal-close"]').trigger('click');
    wrapper.unmount();
  });
});
