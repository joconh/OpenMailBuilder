import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_CROP_FIT,
  DEFAULT_IMAGE_CROP_ZOOM,
  DEFAULT_IMAGE_FOCAL_X,
  DEFAULT_IMAGE_FOCAL_Y,
  DesignValidationError,
  IMAGE_CROP_FITS,
  MAX_IMAGE_CROP_ASPECT_RATIO,
  MAX_IMAGE_CROP_ZOOM,
  MIN_IMAGE_CROP_ASPECT_RATIO,
  MIN_IMAGE_CROP_ZOOM,
  addBlock,
  addRow,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  imageCropFrameCss,
  imageCropImageCss,
  isImageCropAspectRatio,
  isImageCropFit,
  isImageCropFocalPoint,
  isImageCropZoom,
  parseDesign,
  parseDesignJson,
  renderEmailHtml,
  renderEmailText,
  resolveImageCrop,
  sanitizeImageCrop,
  updateBlock,
  validateImageCrop,
  type Design,
  type ImageBlock,
} from '../src/index.js';

function designWithImage(patch: Partial<ImageBlock> = {}): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  design = addBlock(design, { rowId: 'r1', columnId }, createBlock('image', 'i1'));
  return updateBlock(design, 'i1', patch) as Design;
}

describe('image crop helpers', () => {
  it('exposes supported crop constants and guards', () => {
    expect(IMAGE_CROP_FITS).toEqual(['cover', 'contain']);
    expect(DEFAULT_IMAGE_CROP_FIT).toBe('cover');
    expect(DEFAULT_IMAGE_CROP_ZOOM).toBe(1);
    expect(DEFAULT_IMAGE_FOCAL_X).toBe(50);
    expect(DEFAULT_IMAGE_FOCAL_Y).toBe(50);
    expect([MIN_IMAGE_CROP_ASPECT_RATIO, MAX_IMAGE_CROP_ASPECT_RATIO]).toEqual([0.1, 10]);
    expect([MIN_IMAGE_CROP_ZOOM, MAX_IMAGE_CROP_ZOOM]).toEqual([1, 4]);
    expect(isImageCropFit('cover')).toBe(true);
    expect(isImageCropFit('contain')).toBe(true);
    expect(isImageCropFit('fill')).toBe(false);
    expect(isImageCropAspectRatio(1.5)).toBe(true);
    expect(isImageCropAspectRatio(0.05)).toBe(false);
    expect(isImageCropAspectRatio(Number.NaN)).toBe(false);
    expect(isImageCropZoom(2)).toBe(true);
    expect(isImageCropZoom(0.5)).toBe(false);
    expect(isImageCropFocalPoint(0)).toBe(true);
    expect(isImageCropFocalPoint(100)).toBe(true);
    expect(isImageCropFocalPoint(101)).toBe(false);
  });

  it('validates crop objects with path-aware errors', () => {
    expect(() => validateImageCrop(undefined)).not.toThrow();
    expect(() =>
      validateImageCrop({ aspectRatio: 16 / 9, fit: 'cover', zoom: 2, focalX: 25, focalY: 75 }),
    ).not.toThrow();
    expect(() => validateImageCrop('bad')).toThrow(DesignValidationError);
    expect(() => validateImageCrop([])).toThrow('image.crop must be an object');
    expect(() => validateImageCrop({ aspectRatio: 0 })).toThrow(
      'image.crop.aspectRatio must be a finite number between 0.1 and 10',
    );
    expect(() => validateImageCrop({ fit: 'stretch' })).toThrow(
      'image.crop.fit must be cover or contain',
    );
    expect(() => validateImageCrop({ zoom: 5 })).toThrow(
      'image.crop.zoom must be a finite number between 1 and 4',
    );
    expect(() => validateImageCrop({ focalX: -1 })).toThrow(
      'image.crop.focalX must be a finite number between 0 and 100',
    );
    expect(() => validateImageCrop({ focalY: 101 })).toThrow(
      'image.crop.focalY must be a finite number between 0 and 100',
    );
  });

  it('sanitizes and resolves crop values for rendering', () => {
    expect(sanitizeImageCrop(undefined)).toBeUndefined();
    expect(sanitizeImageCrop('bad')).toBeUndefined();
    expect(sanitizeImageCrop({})).toBeUndefined();
    expect(
      sanitizeImageCrop({
        aspectRatio: 99,
        fit: 'stretch',
        zoom: 0.5,
        focalX: -20,
        focalY: 120,
      }),
    ).toEqual({ aspectRatio: 10, zoom: 1, focalX: 0, focalY: 100 });
    expect(
      sanitizeImageCrop({ aspectRatio: 1.333333, fit: 'contain', zoom: 2.55555, focalX: 33.33333 }),
    ).toEqual({ aspectRatio: 1.3333, fit: 'contain', zoom: 2.5556, focalX: 33.3333 });

    expect(resolveImageCrop(undefined)).toBeUndefined();
    expect(resolveImageCrop({ aspectRatio: 2 })).toEqual({
      aspectRatio: 2,
      fit: 'cover',
      focalX: 50,
      focalY: 50,
      zoom: 1,
    });

    expect(imageCropFrameCss(undefined)).toBe('');
    expect(imageCropFrameCss({ aspectRatio: 1.5 })).toBe(
      'overflow:hidden;aspect-ratio:1.5;',
    );
    expect(imageCropFrameCss({ aspectRatio: 1.5 }, { explicitHeight: true })).toBe(
      'overflow:hidden;',
    );
    expect(imageCropImageCss(undefined)).toBe('');
    expect(imageCropImageCss({ fit: 'contain', focalX: 20, focalY: 80, zoom: 2 })).toBe(
      'object-fit:contain;object-position:20% 80%;transform:scale(2);transform-origin:20% 80%;',
    );
  });

  it('validates crop values in design import and preserves them in JSON round trips', () => {
    const design = designWithImage({
      crop: { aspectRatio: 4 / 3, fit: 'contain', zoom: 1.5, focalX: 30, focalY: 70 },
    });
    const parsed = parseDesign(design);
    expect((parsed.rows[0]!.columns[0]!.blocks[0] as ImageBlock).crop).toEqual({
      aspectRatio: 4 / 3,
      fit: 'contain',
      zoom: 1.5,
      focalX: 30,
      focalY: 70,
    });
    const roundTrip = parseDesignJson(JSON.stringify(design));
    expect((roundTrip.rows[0]!.columns[0]!.blocks[0] as ImageBlock).crop).toEqual(
      (parsed.rows[0]!.columns[0]!.blocks[0] as ImageBlock).crop,
    );

    const invalid = (crop: unknown) =>
      parseDesign({
        ...design,
        rows: [
          {
            ...design.rows[0]!,
            columns: [
              {
                ...design.rows[0]!.columns[0]!,
                blocks: [
                  {
                    ...design.rows[0]!.columns[0]!.blocks[0]!,
                    crop,
                  },
                ],
              },
            ],
          },
        ],
      });
    expect(() => invalid('bad')).toThrow('rows[0].columns[0].blocks[0].crop must be an object');
    expect(() => invalid({ aspectRatio: 20 })).toThrow(
      'rows[0].columns[0].blocks[0].crop.aspectRatio must be a finite number between 0.1 and 10',
    );
    expect(() => invalid({ zoom: 4.5 })).toThrow(
      'rows[0].columns[0].blocks[0].crop.zoom must be a finite number between 1 and 4',
    );
    expect(() => invalid({ focalY: -1 })).toThrow(
      'rows[0].columns[0].blocks[0].crop.focalY must be a finite number between 0 and 100',
    );
  });
});

describe('image crop rendering', () => {
  it('renders cropped images with aspect ratio, focal point, zoom and legacy defaults', () => {
    const design = designWithImage({
      width: 80,
      borderRadius: 12,
      height: undefined,
      crop: { aspectRatio: 16 / 9, fit: 'cover', focalX: 20, focalY: 80, zoom: 2 },
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('class="omb-image-crop"');
    expect(html).toContain(
      'style="display:inline-block;vertical-align:top;max-width:100%;width:80%;overflow:hidden;aspect-ratio:1.7778;border-radius:12px;"',
    );
    // A pixel width for Outlook, not the 80 percent.
    expect(html).toMatch(/<img [^>]*width="[3-5]\d\d"/);
    expect(html).toContain('height:100%;');
    expect(html).toContain('object-fit:cover;object-position:20% 80%;');
    expect(html).toContain('transform:scale(2);transform-origin:20% 80%;');
    expect(html).toContain('width:100%;height:100%;');
    expect(html).not.toContain('object-fit:contain');

    const legacy = renderEmailHtml(designWithImage({ width: 75, borderRadius: 8 }));
    expect(legacy).not.toContain('omb-image-crop');
    expect(legacy).not.toContain('object-position');
    expect(legacy).toContain(
      'style="display:inline-block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;width:75%;border-radius:8px;"',
    );
  });

  it('supports contain mode, explicit heights and linked cropped images', () => {
    const design = designWithImage({
      href: 'https://example.com/?a=1&b=2',
      height: 140,
      crop: { aspectRatio: 3, fit: 'contain', focalX: 75, focalY: 25 },
    });
    const html = renderEmailHtml(design);
    expect(html).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(html).toContain('height:140px;');
    expect(html).toContain('object-fit:contain;object-position:75% 25%;');
    expect(html).not.toContain('aspect-ratio:');
    expect(html).not.toContain('transform:scale');
    expect(html).toContain(
      'style="display:inline-block;vertical-align:top;max-width:100%;width:100%;overflow:hidden;"',
    );
  });

  it('keeps plain text independent of crop settings', () => {
    const design = designWithImage({
      alt: 'Team photo',
      caption: 'Our team',
      crop: { aspectRatio: 1, focalX: 10, focalY: 90, zoom: 3 },
    });
    const text = renderEmailText(design);
    expect(text).toContain('Team photo');
    expect(text).toContain('Our team');
    expect(text).not.toContain('scale');
  });
});

describe('image crop audit', () => {
  it('reports invalid crop fields and accepts valid crop settings', () => {
    const valid = designWithImage({
      crop: { aspectRatio: 1.5, fit: 'contain', zoom: 2, focalX: 40, focalY: 60 },
    });
    expect(
      auditDesign(valid)
        .map((issue) => issue.code)
        .filter((code) => code.includes('image-crop')),
    ).toEqual(['image-crop-not-saved']);

    const invalid = designWithImage({
      crop: {
        aspectRatio: 0,
        fit: 'stretch' as ImageBlock['crop'] extends { fit?: infer T } ? T : never,
        zoom: 9,
        focalX: -1,
        focalY: 200,
      },
    });
    const issues = auditDesign(invalid);
    expect(issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        'invalid-image-crop-aspect-ratio',
        'invalid-image-crop-fit',
        'invalid-image-crop-zoom',
        'invalid-image-crop-focal-point',
      ]),
    );
    expect(issues.filter((issue) => issue.code === 'invalid-image-crop-focal-point')).toHaveLength(2);
    expect(issues.every((issue) => issue.blockId === 'i1' && issue.severity === 'error')).toBe(true);

    const notObject = designWithImage({ crop: 'bad' as unknown as ImageBlock['crop'] });
    expect(auditDesign(notObject).map((issue) => issue.code)).toContain('invalid-image-crop');
  });
});
