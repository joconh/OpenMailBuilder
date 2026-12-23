import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { Editor } from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

describe('social link text', () => {
  it('is editable in the inspector and shown on the canvas', async () => {
    const editor = new Editor();
    const wrapper = mount(EmailEditor, { props: { editor } });
    await wrapper.find('[data-testid="palette-social"]').trigger('click');
    const input = wrapper.find('[data-testid="prop-social-link-label-0"]');
    const link = () => wrapper.find('[data-block-type="social"] a');
    expect(input.attributes('placeholder')).toBe('Website');

    await input.setValue('Our shop');
    await nextTick();
    expect(link().text()).toBe('Our shop');

    await input.setValue('');
    await nextTick();
    expect(link().text()).toBe('Website');
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    expect(block.type === 'social' && block.links[0]!.label).toBeUndefined();
    wrapper.unmount();
  });
});
