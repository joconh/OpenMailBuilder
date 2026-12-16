import { describe, expect, it } from 'vitest';
import {
  Editor,
  addBlock,
  addRow,
  auditDesign,
  createBlock,
  createEmptyDesign,
  createRow,
  renderEmailText,
  updateBlock,
  type AuditValidator,
  type Design,
} from '../src/index.js';

function designWithBlock(block: Parameters<typeof addBlock>[2]): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

function codes(design: Design, validators: AuditValidator[] = []): string[] {
  return auditDesign(design, { validators }).map((issue) => issue.code);
}

describe('auditDesign', () => {
  it('returns no issues for a clean, populated design', () => {
    let design = designWithBlock({ ...createBlock('text', 't1'), content: '<p>Hello there</p>' });
    design = addRow(design, createRow('r2', 1));
    design = addBlock(
      design,
      { rowId: 'r2', columnId: design.rows[1]!.columns[0]!.id },
      {
        ...createBlock('image', 'i1'),
        src: 'https://example.com/a.png',
        alt: 'A product photo',
        href: 'https://example.com',
      },
    );
    expect(auditDesign(design)).toEqual([]);
  });

  it('flags empty documents and empty content blocks', () => {
    expect(codes(createEmptyDesign())).toContain('empty-design');
    const emptyText = designWithBlock({ ...createBlock('text', 't1'), content: '<p>  </p>' });
    expect(codes(emptyText)).toContain('empty-text');
    const emptyHtml = designWithBlock({ ...createBlock('html', 'h1'), content: '   ' });
    expect(codes(emptyHtml)).toContain('empty-html');
  });

  it('flags missing image sources and alt text', () => {
    const design = designWithBlock({
      ...createBlock('image', 'i1'),
      src: '  ',
      alt: '',
    });
    const issues = auditDesign(design);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'image-missing-src', severity: 'error', blockId: 'i1' }),
        expect.objectContaining({ code: 'image-missing-alt', severity: 'warning', blockId: 'i1' }),
      ]),
    );
  });

  it('flags missing and unsafe calls to action', () => {
    let design = designWithBlock({ ...createBlock('button', 'b1'), href: 'https://' });
    expect(codes(design)).toContain('button-missing-link');
    design = updateBlock(design, 'b1', { href: 'javascript:alert(1)' });
    expect(codes(design)).toContain('unsafe-link');

    const imageDesign = designWithBlock({
      ...createBlock('image', 'i1'),
      src: 'https://example.com/a.png',
      alt: 'Photo',
      href: 'javascript:alert(1)',
    });
    expect(codes(imageDesign)).toContain('unsafe-link');

    const socialDesign = designWithBlock({
      ...createBlock('social', 's1'),
      links: [
        { network: 'website', url: 'https://example.com' },
        { network: 'x', url: '' },
        { network: 'facebook', url: 'javascript:alert(1)' },
      ],
    });
    const socialIssues = auditDesign(socialDesign);
    expect(socialIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'social-empty-link', severity: 'warning', blockId: 's1' }),
        expect.objectContaining({ code: 'unsafe-link', severity: 'error', blockId: 's1' }),
      ]),
    );
  });

  it('flags video and social blocks missing required content', () => {
    const video = designWithBlock({
      ...createBlock('video', 'v1'),
      thumbnailSrc: '',
      thumbnailAlt: '',
      href: '',
    });
    const videoIssues = auditDesign(video);
    expect(videoIssues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['video-missing-thumbnail', 'video-missing-alt', 'video-missing-link']),
    );

    const social = designWithBlock({ ...createBlock('social', 's1'), links: [] });
    expect(codes(social)).toContain('social-empty');
  });

  it('includes custom validator issues and honors severity overrides', () => {
    const design = designWithBlock(createBlock('text', 't1'));
    const validator: AuditValidator = () => [
      { code: 'brand-voice', severity: 'warning', message: 'Avoid exclamation marks', blockId: 't1' },
    ];
    const issues = auditDesign(design, { validators: [validator] });
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'brand-voice', severity: 'warning', message: 'Avoid exclamation marks' }),
      ]),
    );
  });

  it('reports issue paths for rows and blocks', () => {
    const design = designWithBlock({ ...createBlock('text', 't1'), content: '' });
    const issue = auditDesign(design).find((item) => item.code === 'empty-text');
    expect(issue).toMatchObject({ rowId: 'r1', columnId: 'r1-col-1', blockId: 't1' });
    expect(issue?.message).toContain('Text block');
  });

  it('keeps plain-text rendering and validation independent of audit', () => {
    const design = designWithBlock({ ...createBlock('text', 't1'), content: '<p>Safe</p>' });
    expect(renderEmailText(design)).toContain('Safe');
    expect(auditDesign(design)).toEqual([]);
  });
});

describe('Editor.audit', () => {
  it('runs built-in and configured validators', () => {
    const editor = new Editor({
      auditValidators: [
        () => [{ code: 'custom-rule', severity: 'info', message: 'Custom note' }],
      ],
    });
    expect(editor.audit().map((issue) => issue.code)).toContain('empty-design');
    expect(editor.audit().map((issue) => issue.code)).toContain('custom-rule');
    editor.addBlock('text');
    expect(editor.audit().map((issue) => issue.code)).not.toContain('empty-design');
  });
});
