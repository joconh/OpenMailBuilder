import { describe, expect, it } from 'vitest';
import {
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  renderEmailHtml,
  renderEmailText,
  type SocialLink,
} from '../src/index.js';

function designWith(link: Partial<SocialLink>, iconOnly = false) {
  const design = createEmptyDesign();
  design.rows = [createRow('r1', 1)];
  design.rows[0]!.columns[0]!.blocks = [
    {
      ...createBlock('social', 's1'),
      iconOnly,
      links: [{ network: 'email', url: 'mailto:hi@acme.test', ...link }],
    },
  ];
  return design;
}

describe('social link text', () => {
  it('uses the custom text in HTML and plain text, escaped', () => {
    const design = designWith({ label: 'Write <us> "now"' });
    const html = renderEmailHtml(design);
    expect(html).toContain('Write &lt;us&gt; &quot;now&quot;</a>');
    expect(html).toContain('title="Write &lt;us&gt; &quot;now&quot;"');
    expect(renderEmailText(design)).toContain('Write <us> "now": mailto:hi@acme.test');
  });

  it('uses it as the image text when only icons show', () => {
    expect(renderEmailHtml(designWith({ label: 'Write to us' }, true))).toContain('alt="Write to us"');
  });

  it('falls back to the network name when blank', () => {
    expect(renderEmailHtml(designWith({ label: '  ' }))).toContain('Email</a>');
  });

  it('keeps the text through parsing and rejects non-strings', () => {
    const parsed = parseDesign(designWith({ label: 'Hola' }));
    expect(parsed.rows[0]!.columns[0]!.blocks[0]).toMatchObject({ links: [{ label: 'Hola' }] });
    expect(() => parseDesign(designWith({ label: 4 as never }))).toThrow('links[0].label must be a string');
  });
});
