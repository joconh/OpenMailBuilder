import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { EmailEditor, createBrowserEditor } from '../src/index.js';

function setup() {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('email settings and link management UI', () => {
  it('edits preheader, language and page title in the design panel', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="prop-body-preheader"]').setValue('Preview snippet');
    await wrapper.find('[data-testid="prop-body-lang"]').setValue('fr');
    await wrapper.find('[data-testid="prop-body-page-title"]').setValue('Campagne');
    await nextTick();
    expect(editor.getState().design.body).toMatchObject({
      preheader: 'Preview snippet',
      lang: 'fr',
      pageTitle: 'Campagne',
    });
    const html = editor.exportHtml();
    expect(html).toContain('<html lang="fr"');
    expect(html).toContain('<title>Campagne</title>');
    expect(html).toContain('Preview snippet');
    wrapper.unmount();
  });

  it('links text with selected link types and optional UTM parameters', async () => {
    const { wrapper, editor } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('Contact us');
    await wrapper.find('[data-testid="prop-link-type"]').setValue('email');
    await wrapper.find('[data-testid="format-link-input"]').setValue('sales@acme.test');
    await wrapper.find('[data-testid="format-link-btn"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content: '<a href="mailto:sales@acme.test" target="_blank" rel="noopener noreferrer">Contact us</a>',
    });

    await wrapper.find('[data-testid="prop-link-type"]').setValue('web');
    await wrapper.find('[data-testid="prop-content"]').setValue('Shop now');
    await wrapper.find('[data-testid="format-link-input"]').setValue('acme.test/sale');
    await wrapper.find('[data-testid="prop-link-utm-source"]').setValue('newsletter');
    await wrapper.find('[data-testid="prop-link-utm-medium"]').setValue('email');
    await wrapper.find('[data-testid="format-link-btn"]').trigger('click');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]).toMatchObject({
      content:
        '<a href="https://acme.test/sale?utm_source=newsletter&amp;utm_medium=email" target="_blank" rel="noopener noreferrer">Shop now</a>',
    });
    wrapper.unmount();
  });
});
