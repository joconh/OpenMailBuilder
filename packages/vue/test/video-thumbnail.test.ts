import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { Editor, createBlock, createEmptyDesign, createRow, findBlock } from '@openmailbuilder/core';
import { EmailEditor } from '../src/index.js';

const HREF = 'https://youtu.be/dQw4w9WgXcQ';
const FALLBACK = 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg';

async function setup(thumbnailSrc?: string) {
  const pending: ((url: string) => void)[] = [];
  const editor = new Editor({
    videoThumbnails: { resolve: () => new Promise<string>((done) => pending.push(done)) },
  });
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [
    { ...createBlock('video', 'v1'), ...(thumbnailSrc ? { thumbnailSrc } : {}) },
  ];
  editor.setDesign(design);
  const wrapper = mount(EmailEditor, { props: { editor } });
  editor.select({ kind: 'block', id: 'v1' });
  await flushPromises();
  const href = wrapper.find('[data-testid="prop-video-href"]');
  const current = () => {
    const found = findBlock(editor.getState().design, 'v1')!.block;
    return found.type === 'video' ? found.thumbnailSrc : '';
  };
  return { editor, pending, href, current };
}

describe('video thumbnail from the provider', () => {
  it('shows a fallback at once, then the provider thumbnail', async () => {
    const { href, current, pending } = await setup();
    await href.setValue(HREF);
    expect(current()).toBe(FALLBACK);
    pending[0]!('https://cdn.test/max.jpg');
    await flushPromises();
    expect(current()).toBe('https://cdn.test/max.jpg');
  });

  it('replaces the thumbnail of the previous video', async () => {
    const { href, current } = await setup('https://img.youtube.com/vi/aaaaaaaaaaa/maxresdefault.jpg');
    await href.setValue(HREF);
    expect(current()).toBe(FALLBACK);
  });

  it('keeps a thumbnail the user chose', async () => {
    const { href, current, pending } = await setup('https://cdn.test/mine.png');
    await href.setValue(HREF);
    expect(current()).toBe('https://cdn.test/mine.png');
    expect(pending).toHaveLength(0);
  });

  it('ignores a late result once the link changed', async () => {
    const { href, current, pending } = await setup();
    await href.setValue(HREF);
    await href.setValue('https://youtu.be/bbbbbbbbbbb');
    pending[0]!('https://cdn.test/old.jpg');
    await flushPromises();
    expect(current()).toBe('https://img.youtube.com/vi/bbbbbbbbbbb/mqdefault.jpg');
  });

  it('ignores a late result once the block is deleted', async () => {
    const { editor, href, pending } = await setup();
    await href.setValue(HREF);
    editor.removeBlock('v1');
    pending[0]!('https://cdn.test/max.jpg');
    await flushPromises();
    expect(findBlock(editor.getState().design, 'v1')).toBeNull();
  });
});
