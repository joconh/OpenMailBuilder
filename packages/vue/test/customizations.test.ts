import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  EmailEditor,
  createBrowserEditor,
} from '../src/index.js';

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

function selectedBlock(editor: ReturnType<typeof createBrowserEditor>) {
  const state = editor.getState();
  if (state.selected?.kind === 'block') {
    const selectedId = state.selected.id;
    for (const row of state.design.rows) {
      for (const column of row.columns) {
        const block = column.blocks.find((item) => item.id === selectedId);
        if (block) return block;
      }
    }
  }
  return state.design.rows[0]!.columns[0]!.blocks[0]!;
}

describe('shared link editor and Unlayer link options', () => {
  it('applies link type, target, nofollow and all UTM fields to text links', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-link-type"]').setValue('web');
    await wrapper.find('[data-testid="format-link-input"]').setValue('https://example.com');
    await wrapper.find('[data-testid="prop-link-target"]').setValue('_self');
    await wrapper.find('[data-testid="prop-link-nofollow"]').setValue(true);
    await wrapper.find('[data-testid="prop-link-utm-term"]').setValue('running');
    await wrapper.find('[data-testid="prop-link-utm-content"]').setValue('cta');
    await wrapper.find('[data-testid="format-link-btn"]').trigger('click');
    await nextTick();
    const block = selectedBlock(editor);
    expect(block.type).toBe('text');
    if (block.type !== 'text') throw new Error('expected text');
    expect(block.content).toContain('href="https://example.com?utm_term=running&amp;utm_content=cta"');
    expect(block.content).toContain('target="_self"');
    expect(block.content).toContain('rel="nofollow"');
  });

  it('exposes the shared link editor on button, image, menu, social and video blocks', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-button-href"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="button-link-target"]').exists()).toBe(true);
    await wrapper.find('[data-testid="button-link-target"]').setValue('_self');
    await wrapper.find('[data-testid="button-link-nofollow"]').setValue(true);
    await wrapper.find('[data-testid="prop-button-href"]').setValue('https://example.com/cta');
    await wrapper.find('[data-testid="button-link-utm-source"]').setValue('email');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'button',
      href: 'https://example.com/cta?utm_source=email',
      target: '_self',
      noFollow: true,
    });

    await wrapper.find('[data-testid="palette-image"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-image-href"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="image-link-target"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-height"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-image-border-width"]').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-menu-href-0"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="menu-link-0-target"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-menu-letter-spacing"]').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-social-link-url-0"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="social-link-0-target"]').exists()).toBe(true);

    await wrapper.find('[data-testid="palette-video"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-video-href"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="video-link-target"]').exists()).toBe(true);
  });
});

describe('social logos and expanded networks', () => {
  it('renders built-in logos, expands networks and supports icon layout controls', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    const networkSelect = wrapper.find('[data-testid="prop-social-link-network-0"]');
    const values = networkSelect.findAll('option').map((option) => option.attributes('value'));
    expect(values).toEqual(
      expect.arrayContaining(['email', 'instagram', 'x', 'facebook', 'youtube', 'vimeo', 'pinterest', 'whatsapp', 'telegram', 'github']),
    );
    const preview = wrapper.find('[data-block-type="social"]');
    expect(preview.findAll('img').length).toBeGreaterThan(0);
    expect(preview.find('img').attributes('src')).toContain('data:image/svg+xml');
    expect(preview.text()).toContain('Website');

    await wrapper.find('[data-testid="prop-social-link-network-0"]').setValue('email');
    await wrapper.find('[data-testid="prop-social-link-url-0"]').setValue('mailto:hi@example.com');
    await wrapper.find('[data-testid="prop-social-icon-only"]').setValue(true);
    await wrapper.find('[data-testid="prop-social-icon-size"]').setValue('24');
    await wrapper.find('[data-testid="prop-social-icon-spacing"]').setValue('8');
    await wrapper.find('[data-testid="prop-social-icon-radius"]').setValue('12');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'social',
      iconOnly: true,
      iconSize: 24,
      iconSpacing: 8,
      iconRadius: 12,
      links: expect.arrayContaining([
        expect.objectContaining({ network: 'email', url: 'mailto:hi@example.com' }),
      ]),
    });
    expect(preview.find('a').text()).not.toContain('Website');
    expect(preview.find('img').attributes('src')).toContain('data:image/svg+xml;charset=utf-8');

    await wrapper.find('[data-testid="prop-social-link-icon-0"]').setValue('https://cdn.test/custom.svg');
    await nextTick();
    expect(preview.find('img').attributes('src')).toBe('https://cdn.test/custom.svg');
  });
});

describe('video provider and styling controls', () => {
  it('supports YouTube/Vimeo detection, provider badges and video layout controls', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-video"]').trigger('click');
    await wrapper.find('[data-testid="prop-video-href"]').setValue('https://vimeo.com/76979871');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'video',
      thumbnailSrc: 'https://vumbnail.com/76979871.jpg',
    });
    await wrapper.find('[data-testid="prop-video-provider"]').setValue('custom');
    await wrapper.find('[data-testid="prop-video-aspect-ratio"]').setValue('16:9');
    await wrapper.find('[data-testid="prop-video-height"]').setValue('220');
    await wrapper.find('[data-testid="prop-video-provider-badge"]').setValue(true);
    await wrapper.find('[data-testid="prop-video-play-size"]').setValue('64');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'video',
      provider: 'custom',
      aspectRatio: '16:9',
      height: 220,
      showProviderBadge: true,
      playIconSize: 64,
    });
    const preview = wrapper.find('[data-block-type="video"]');
    expect(preview.find('.omb-video-play').attributes('style')).toContain('width: 64px');
    expect(preview.find('img').attributes('style')).toContain('height: 220px');
  });
});

describe('sidebar layout and style parity', () => {
  it('exposes row/column/common block layout and visibility controls', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="add-row-2"]').trigger('click');
    for (const id of [
      'row-valign',
      'row-border-width',
      'row-border-style',
      'row-border-color',
      'row-border-radius',
      'row-hide-desktop',
      'row-hide-mobile',
    ]) {
      expect(wrapper.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
    await wrapper.find('[data-testid="row-border-width"]').setValue('2');
    await wrapper.find('[data-testid="row-hide-mobile"]').setValue(true);
    await wrapper.find('[data-testid="row-valign"]').setValue('middle');
    expect(editor.getState().design.rows[0]).toMatchObject({
      borderWidth: 2,
      hideOnMobile: true,
      verticalAlign: 'middle',
    });
    await wrapper.find('[data-testid="row-column-0"]').trigger('click');
    expect(wrapper.find('[data-testid="column-valign"]').exists()).toBe(true);
    await wrapper.find('[data-testid="column-valign"]').setValue('bottom');
    expect(editor.getState().design.rows[0]!.columns[0]).toMatchObject({ verticalAlign: 'bottom' });
    editor.select({ kind: 'block', id: 'missing' });
  });

  it('exposes component-specific layout fields and persists edits', async () => {
    const { editor, wrapper } = setup();
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    for (const id of ['prop-letter-spacing', 'prop-block-hide-desktop', 'prop-block-hide-mobile', 'prop-text-border-width', 'prop-text-border-radius']) {
      expect(wrapper.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
    await wrapper.find('[data-testid="prop-letter-spacing"]').setValue('1.5');
    await wrapper.find('[data-testid="prop-text-border-width"]').setValue('2');
    await wrapper.find('[data-testid="prop-block-hide-mobile"]').setValue(true);
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'text',
      letterSpacing: 1.5,
      borderWidth: 2,
      hideOnMobile: true,
    });

    await wrapper.find('[data-testid="palette-button"]').trigger('click');
    for (const id of ['prop-button-height', 'prop-button-letter-spacing', 'prop-button-text-transform', 'prop-button-full-width', 'prop-button-border-style']) {
      expect(wrapper.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
    await wrapper.find('[data-testid="prop-button-full-width"]').setValue(true);
    await wrapper.find('[data-testid="prop-button-height"]').setValue('48');
    await wrapper.find('[data-testid="prop-button-text-transform"]').setValue('uppercase');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'button',
      fullWidth: true,
      height: 48,
      textTransform: 'uppercase',
    });

    await wrapper.find('[data-testid="palette-divider"]').trigger('click');
    await wrapper.find('[data-testid="prop-divider-align"]').setValue('left');
    expect(selectedBlock(editor)).toMatchObject({ type: 'divider', align: 'left' });

    await wrapper.find('[data-testid="palette-spacer"]').trigger('click');
    await wrapper.find('[data-testid="prop-spacer-width"]').setValue('50');
    expect(selectedBlock(editor)).toMatchObject({ type: 'spacer', width: 50 });

    await wrapper.find('[data-testid="palette-menu"]').trigger('click');
    await wrapper.find('[data-testid="prop-menu-item-spacing"]').setValue('12');
    const menuFont = 'Georgia, "Times New Roman", serif';
    await wrapper.find('[data-testid="prop-menu-font"]').setValue(menuFont);
    expect(selectedBlock(editor)).toMatchObject({
      type: 'menu',
      itemSpacing: 12,
      fontFamily: menuFont,
    });

    await wrapper.find('[data-testid="palette-table"]').trigger('click');
    for (const id of ['prop-table-header-row', 'prop-table-cell-padding', 'prop-table-cell-align', 'prop-table-border-width', 'prop-table-border-style', 'prop-table-border-radius']) {
      expect(wrapper.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
    await wrapper.find('[data-testid="prop-table-header-row"]').setValue(false);
    await wrapper.find('[data-testid="prop-table-cell-padding"]').setValue('6');
    await wrapper.find('[data-testid="prop-table-cell-align"]').setValue('center');
    await nextTick();
    expect(selectedBlock(editor)).toMatchObject({
      type: 'table',
      headerRow: false,
      cellPadding: 6,
      cellAlign: 'center',
    });

    await wrapper.find('[data-testid="palette-html"]').trigger('click');
    expect(wrapper.find('[data-testid="prop-html-border-width"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="prop-html-border-radius"]').exists()).toBe(true);
  });
});
