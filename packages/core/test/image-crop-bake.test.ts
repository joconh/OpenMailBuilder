import { describe, expect, it, vi } from 'vitest';
import {
  Editor,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  imageCropKey,
  imagePixelWidth,
  parseDesign,
  planImageCrop,
  renderEmailHtml,
  type ImageBlock,
} from '../src/index.js';

const image = (patch: Partial<ImageBlock> = {}) =>
  ({ ...createBlock('image', 'i1'), src: 'https://cdn.test/a.jpg', ...patch }) as ImageBlock;

function designWith(block: ImageBlock, columns = 1) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', columns)];
  design.rows[0]!.columns[0]!.blocks = [block];
  return design;
}
const crop = { aspectRatio: 1, fit: 'cover' as const, focalX: 50, focalY: 50, zoom: 1 };
const natural = { width: 2000, height: 1000 };

describe('planImageCrop', () => {
  it('cuts the middle of a wide image into a square at twice the display size', () => {
    expect(planImageCrop(natural, { frameWidth: 300, crop })).toEqual({
      width: 600,
      height: 600,
      source: { x: 500, y: 0, width: 1000, height: 1000 },
      target: { x: 0, y: 0, width: 600, height: 600 },
    });
  });

  it('follows the focal point and zoom like the CSS does', () => {
    const left = planImageCrop(natural, { frameWidth: 300, crop: { ...crop, focalX: 0 } });
    expect(left.source).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
    const zoomed = planImageCrop(natural, { frameWidth: 300, crop: { ...crop, zoom: 2 } });
    expect(zoomed.source).toEqual({ x: 750, y: 250, width: 500, height: 500 });
    expect(zoomed.width).toBe(500); // never upscaled
  });

  it('letterboxes a contained image', () => {
    const plan = planImageCrop(natural, { frameWidth: 300, crop: { ...crop, fit: 'contain' } });
    expect(plan.source).toEqual({ x: 0, y: 0, width: 2000, height: 1000 });
    expect(plan.target).toEqual({ x: 0, y: 150, width: 600, height: 300 });
  });

  it('keeps the natural ratio when none is set, and honours a fixed height', () => {
    const free = { fit: 'cover' as const, focalX: 50, focalY: 50, zoom: 1 };
    expect(planImageCrop(natural, { frameWidth: 300, crop: free })).toMatchObject({ width: 600, height: 300 });
    expect(planImageCrop(natural, { frameWidth: 300, frameHeight: 300, crop: free })).toMatchObject({ width: 600, height: 600 });
  });
});

describe('pixel widths', () => {
  it('uses the column width, not the percentage', () => {
    // 640 content, 2 columns, default paddings.
    const design = designWith(image({ width: 100, padding: { top: 0, right: 10, bottom: 0, left: 10 } }), 2);
    design.rows[0]!.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    design.rows[0]!.columns[0]!.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    expect(imagePixelWidth(design, design.rows[0]!.columns[0]!.blocks[0]!)).toBe(300);
    expect(renderEmailHtml(design)).toContain('width="300"');
  });

  it('gives videos a pixel width too', () => {
    const design = createEmptyDesign();
    design.rows = [createRow('r1', 1)];
    design.rows[0]!.columns[0]!.blocks = [{ ...createBlock('video', 'v1'), width: 50 } as never];
    const width = imagePixelWidth(design, design.rows[0]!.columns[0]!.blocks[0]!);
    expect(width).toBeGreaterThan(250);
    expect(renderEmailHtml(design)).toContain(`width="${width}"`);
  });
});

describe('saved crops', () => {
  const saved = (design: ReturnType<typeof designWith>) => {
    const block = design.rows[0]!.columns[0]!.blocks[0] as ImageBlock;
    block.croppedImage = { src: 'https://cdn.test/cut.jpg', key: imageCropKey(design, block)!, width: 600, height: 600 };
    return block;
  };

  it('exports a plain image while the saved crop matches', () => {
    const design = designWith(image({ crop }));
    saved(design);
    const html = renderEmailHtml(design);
    expect(html).toContain('src="https://cdn.test/cut.jpg"');
    expect(html).not.toContain('object-fit');
    expect(parseDesign(design)).toBeTruthy();
    expect(auditDesign(design).map((issue) => issue.code)).not.toContain('image-crop-not-saved');
  });

  it('falls back to CSS once the image or crop changes', () => {
    for (const patch of [{ src: 'https://cdn.test/b.jpg' }, { crop: { ...crop, zoom: 2 } }]) {
      const design = designWith(image({ crop }));
      Object.assign(saved(design), patch);
      const html = renderEmailHtml(design);
      expect(html).not.toContain('cut.jpg');
      expect(html).toContain('object-fit');
      expect(auditDesign(design).map((issue) => issue.code)).toContain('image-crop-not-saved');
    }
  });

  it('keeps the key short for large data URLs', () => {
    const block = image({ crop, src: `data:image/png;base64,${'A'.repeat(100_000)}` });
    expect(imageCropKey(designWith(block), block)!.length).toBeLessThan(80);
  });

  it('rejects malformed saved crops', () => {
    const design = designWith(image({ croppedImage: { src: 1 } as never }));
    expect(() => parseDesign(design)).toThrow('croppedImage');
  });

  function editorWith(options: { upload?: () => Promise<{ url: string }>; during?: (editor: Editor) => void } = {}) {
    const cut = vi.fn(async () => ({ blob: new Blob(['x']), width: 600, height: 600 }));
    const upload = vi.fn(options.upload ?? (async () => ({ url: 'https://cdn.test/cut.jpg' })));
    const editor: Editor = new Editor({
      initialDesign: designWith(image({ crop })),
      imageUploader: { upload },
      imageCropper: {
        crop: async (...args: unknown[]) => {
          options.during?.(editor);
          return (cut as (...a: unknown[]) => ReturnType<typeof cut>)(...args);
        },
      },
    });
    const block = () => editor.getState().design.rows[0]!.columns[0]!.blocks[0] as ImageBlock;
    return { editor, cut, upload, block };
  }

  it('cuts, uploads and stores the result', async () => {
    const { editor, cut, block } = editorWith();
    expect(await editor.bakeImageCrop('i1')).toBe(true);
    expect(block().croppedImage).toMatchObject({ src: 'https://cdn.test/cut.jpg', width: 600 });
    expect(cut).toHaveBeenCalledWith('https://cdn.test/a.jpg', expect.objectContaining({ crop }));
  });

  it('discards a result that is out of date by the time it arrives', async () => {
    const { editor, block } = editorWith({
      during: (current) => current.updateBlock('i1', { src: 'https://cdn.test/b.jpg' }),
    });
    expect(await editor.bakeImageCrop('i1')).toBe(false);
    expect(block().croppedImage).toBeUndefined();
  });

  it('reports upload failures and missing support', async () => {
    const failing = editorWith({ upload: async () => Promise.reject(new Error('quota')) });
    await expect(failing.editor.bakeImageCrop('i1')).rejects.toThrow('quota');
    expect(new Editor().hasImageCropper()).toBe(false);
    await expect(new Editor().bakeImageCrop('i1')).rejects.toThrow();
  });
});
