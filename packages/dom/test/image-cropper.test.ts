import { describe, expect, it, vi } from 'vitest';
import { BrowserImageCropper } from '../src/index.js';

const spec = { frameWidth: 300, crop: { aspectRatio: 1 } };

function setup(options: { load?: () => Promise<never>; blob?: Blob | null } = {}) {
  const drawImage = vi.fn();
  const toBlob = vi.fn((done: (blob: Blob | null) => void) =>
    done(options.blob === undefined ? new Blob(['x']) : options.blob),
  );
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob };
  const image = { naturalWidth: 2000, naturalHeight: 1000 } as HTMLImageElement;
  const cropper = new BrowserImageCropper({
    loadImage: options.load ?? (async () => image),
    createCanvas: () => canvas as unknown as HTMLCanvasElement,
  });
  return { cropper, canvas, drawImage, toBlob, image };
}

describe('BrowserImageCropper', () => {
  it('draws the planned part of the image', async () => {
    const { cropper, canvas, drawImage, image } = setup();
    const result = await cropper.crop('https://cdn.test/a.jpg', spec);
    expect(result).toMatchObject({ width: 600, height: 600 });
    expect(canvas).toMatchObject({ width: 600, height: 600 });
    expect(drawImage).toHaveBeenCalledWith(image, 500, 0, 1000, 1000, 0, 0, 600, 600);
  });

  it('keeps JPEG photos as JPEG and everything else as PNG', async () => {
    for (const [src, type] of [
      ['https://cdn.test/a.JPG?w=1', 'image/jpeg'],
      ['https://cdn.test/a.png', 'image/png'],
      ['data:image/jpeg;base64,AA', 'image/jpeg'],
    ]) {
      const { cropper, toBlob } = setup();
      await cropper.crop(src!, spec);
      expect(toBlob.mock.calls[0]).toContain(type);
    }
  });

  it('explains why an image from another site cannot be cut', async () => {
    const { cropper } = setup({
      load: async () => {
        throw new Error('blocked');
      },
    });
    await expect(cropper.crop('https://other.test/a.jpg', spec)).rejects.toThrow('does not allow copying');
    await expect(setup({ blob: null }).cropper.crop('a.jpg', spec)).rejects.toThrow();
  });
});
