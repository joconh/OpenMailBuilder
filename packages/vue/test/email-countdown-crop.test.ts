import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import {
  Editor,
  createBlock,
  createEmptyDesign,
  createRow,
  type EditorOptions,
  type ImageBlock,
} from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

async function setup(block: unknown, options: EditorOptions = {}) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [block as never];
  const editor = new Editor({ initialDesign: design, ...options });
  const wrapper = mount(EmailEditor, { props: { editor } });
  editor.select({ kind: 'block', id: (block as { id: string }).id });
  await flushPromises();
  return { editor, wrapper };
}

const image = (patch: Partial<ImageBlock> = {}) => ({
  ...createBlock('image', 'i1'),
  src: 'https://cdn.test/a.gif',
  crop: { aspectRatio: 1 },
  ...patch,
});
const cropping = (url: string, fail = false): EditorOptions => ({
  imageUploader: { upload: async () => ({ url }) },
  imageCropper: {
    crop: async () => {
      if (fail) throw new Error('This image does not allow copying');
      return { blob: new Blob(['x']), width: 600, height: 600 };
    },
  },
});
const find = (wrapper: ReturnType<typeof mount>, id: string) => wrapper.find(`[data-testid="${id}"]`);

describe('saving a cropped image', () => {
  it('saves on request and shows the state', async () => {
    const { wrapper } = await setup(image(), cropping('https://cdn.test/cut.png'));
    expect(find(wrapper, 'crop-status').text()).toContain('Not saved');
    expect(wrapper.text()).toContain('does not animate');
    await find(wrapper, 'prop-image-crop-save').trigger('click');
    await flushPromises();
    expect(find(wrapper, 'crop-status').text()).toContain('Cropped image saved');
    expect(find(wrapper, 'crop-data-url').exists()).toBe(false);
  });

  it('warns that a data URL will not show in Gmail', async () => {
    const { wrapper } = await setup(image(), cropping('data:image/png;base64,AA'));
    await find(wrapper, 'prop-image-crop-save').trigger('click');
    await flushPromises();
    expect(find(wrapper, 'crop-data-url').text()).toContain('Gmail');
  });

  it('shows why saving failed', async () => {
    const { wrapper } = await setup(image(), cropping('https://cdn.test/cut.png', true));
    await find(wrapper, 'prop-image-crop-save').trigger('click');
    await flushPromises();
    expect(find(wrapper, 'crop-status').text()).toContain('does not allow copying');
  });

  it('is hidden without a cropper or a crop', async () => {
    expect(find((await setup(image())).wrapper, 'prop-image-crop-save').exists()).toBe(false);
    const uncropped = await setup(image({ crop: undefined }), cropping('x'));
    expect(find(uncropped.wrapper, 'prop-image-crop-save').exists()).toBe(false);
  });
});

describe('countdown settings', () => {
  const countdown = { ...createBlock('countdown', 'c1'), targetDate: '2099-12-31T23:59:00Z' };

  it('edits the deadline text and says what the email shows', async () => {
    const { editor, wrapper } = await setup(countdown);
    expect(find(wrapper, 'countdown-email-hint').text()).toContain('show the date');
    await find(wrapper, 'prop-countdown-deadline').setValue('Closes {date}');
    expect(editor.exportHtml()).toContain('Closes Dec 31, 2099');
  });

  it('lets the user choose a static timer or the text line', async () => {
    const { editor, wrapper } = await setup(countdown);
    expect(editor.exportHtml()).not.toContain('role="timer"');
    await find(wrapper, 'prop-countdown-email').setValue('timer');
    expect(editor.exportHtml()).toContain('role="timer"');
    expect(find(wrapper, 'countdown-email-hint').text()).toContain('fixed when you export');
    expect(find(wrapper, 'prop-countdown-deadline').exists()).toBe(false);
    await find(wrapper, 'prop-countdown-email').setValue('text');
    expect(editor.exportHtml()).toContain('Ends ');
  });

  it('mentions the live image when a timer is configured', async () => {
    const { wrapper } = await setup(countdown, {
      config: { countdownImageUrl: 'https://timer.test/c.gif?t={target}' },
    });
    expect(find(wrapper, 'countdown-email-hint').text()).toContain('live timer image');
    expect(find(wrapper, 'prop-countdown-email').exists()).toBe(false);
  });
});
