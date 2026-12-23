import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRAND_KIT,
  DesignValidationError,
  MAX_CARD_ITEMS,
  addBlock,
  addRow,
  applyBrandToBlock,
  auditDesign,
  chunkCards,
  collectMergeTags,
  createBlock,
  createEmptyDesign,
  createRow,
  parseDesign,
  parseDesignJson,
  propagateBrandChange,
  renderEmailHtml,
  renderEmailText,
  resolveCard,
  resolveCardColumns,
  type CardItem,
  type CardsBlock,
  type Design,
} from '../src/index.js';

function cards(patch: Partial<CardsBlock> & Record<string, unknown> = {}): CardsBlock {
  return { ...createBlock('cards', 'k1'), ...patch } as CardsBlock;
}

function item(patch: Partial<CardItem> = {}): CardItem {
  return { title: 'Mug', href: 'https://shop.test/mug', ...patch };
}

function designWith(block: CardsBlock): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  return addBlock(design, { rowId: 'r1', columnId }, block);
}

function html(patch: Partial<CardsBlock> = {}): string {
  return renderEmailHtml(designWith(cards(patch)));
}

function codes(patch: Partial<CardsBlock> & Record<string, unknown>): string[] {
  return auditDesign(designWith(cards(patch)))
    .filter((issue) => issue.blockId === 'k1')
    .map((issue) => issue.code);
}

function count(source: string, pattern: RegExp): number {
  return source.match(pattern)?.length ?? 0;
}

describe('cards helpers', () => {
  it('creates two sample cards in two columns', () => {
    const block = createBlock('cards', 'k1');
    expect(block.columns).toBe(2);
    expect(block.items).toHaveLength(2);
    expect(block.items[0]!.title).not.toBe('');
  });

  it('clamps columns and chunks items into rows', () => {
    expect(resolveCardColumns(0)).toBe(1);
    expect(resolveCardColumns(9)).toBe(4);
    expect(resolveCardColumns(2.6)).toBe(3);
    expect(resolveCardColumns('x')).toBe(2);
    expect(chunkCards([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('trims fields and drops unsafe URLs', () => {
    const card = resolveCard(
      item({ title: '  Mug ', href: 'javascript:alert(1)', imageSrc: '//evil.test/a.png' }),
    );
    expect(card).toMatchObject({ title: 'Mug', href: '', imageSrc: '', price: '' });
  });
});

describe('cards validation', () => {
  it('round-trips through JSON', () => {
    const design = designWith(cards({ items: [item({ price: '$9', badge: 'New' })] }));
    expect(parseDesignJson(JSON.stringify(design))).toEqual(design);
  });

  it.each([
    ['no items', { items: [] }],
    ['too many items', { items: Array.from({ length: MAX_CARD_ITEMS + 1 }, () => item()) }],
    ['missing title', { items: [{ href: '' }] }],
    ['numeric price', { items: [{ ...item(), price: 9 }] }],
    ['bad target', { items: [{ ...item(), target: 'x' }] }],
    ['fractional columns', { columns: 1.5 }],
    ['five columns', { columns: 5 }],
    ['negative gap', { gap: -1 }],
    ['zero title size', { titleFontSize: 0 }],
    ['bad ratio', { imageAspectRatio: 99 }],
    ['non-boolean stacking', { mobileStack: 'no' }],
  ])('rejects %s', (_name, patch) => {
    const design = designWith(cards(patch as Partial<CardsBlock>));
    expect(() => parseDesign(design)).toThrow(DesignValidationError);
  });
});

describe('cards HTML', () => {
  it('lays cards out in rows with gap and filler cells', () => {
    const out = html({ columns: 2, items: [item(), item(), item()] });
    expect(count(out, /class="omb-card-row"/g)).toBe(2);
    expect(count(out, /class="omb-card"/g)).toBe(3);
    expect(count(out, /class="omb-card-filler"/g)).toBe(1);
    expect(out).toContain('class="omb-card-row-gap"');
  });

  it('renders optional fields only when set', () => {
    const bare = html({ items: [item()] });
    for (const marker of ['<img', '<s>', 'omb-card-badge', 'omb-card-button']) {
      expect(bare).not.toContain(marker);
    }
    const full = html({
      items: [
        item({
          imageSrc: 'https://shop.test/mug.png',
          imageAlt: 'Blue mug',
          badge: 'New',
          description: 'Holds coffee',
          price: '$29',
          compareAtPrice: '$39',
          buttonText: 'Buy',
          noFollow: true,
        }),
      ],
    });
    expect(full).toContain('alt="Blue mug"');
    expect(full).toContain('<s>$39</s>');
    expect(full).toContain('omb-card-badge');
    expect(full).toContain('omb-card-button');
    expect(full).toContain('href="https://shop.test/mug"');
    expect(full).toContain('nofollow');
  });

  it('escapes text and refuses unsafe URLs and colors', () => {
    const out = html({
      titleColor: 'red;background:url(x)',
      items: [
        item({
          title: '<script>x</script>',
          href: 'javascript:alert(1)',
          imageSrc: 'javascript:alert(2)',
          buttonText: 'Go',
        }),
      ],
    });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('url(x)');
    expect(out).not.toContain('<img');
    expect(out).toContain('Go');
  });

  it('crops images to the shared aspect ratio', () => {
    const out = html({
      imageAspectRatio: 1.5,
      items: [item({ imageSrc: 'https://shop.test/a.png' })],
    });
    expect(out).toContain('aspect-ratio:1.5;');
    expect(out).toContain('object-fit:cover');
  });

  it('adds stacking CSS only when a multi-column block stacks', () => {
    expect(html()).toContain('.omb-cards-stack');
    expect(html({ mobileStack: false })).not.toContain('omb-cards-stack');
    expect(html({ columns: 1 })).not.toContain('omb-cards-stack');
    expect(renderEmailHtml(createEmptyDesign())).not.toContain('omb-card');
  });

  it('mirrors direction and translates colors for dark preview', () => {
    const rtl = html({ direction: 'rtl', align: 'left' });
    expect(rtl).toContain('dir="rtl"');
    expect(rtl).toContain('text-align:right');
    const dark = renderEmailHtml(designWith(cards()), { colorScheme: 'dark' });
    expect(dark).not.toContain('background-color:#ffffff');
  });
});

describe('cards text, audit and brand', () => {
  it('writes each card as plain text with merge data', () => {
    const design = designWith(
      cards({
        items: [
          item({ title: 'Mug for {{name}}', price: '$29', compareAtPrice: '$39', buttonText: 'Buy' }),
          item({ title: 'Cap', href: 'https://shop.test/cap' }),
        ],
      }),
    );
    expect(renderEmailText(design, { mergeData: { name: 'Ada' } })).toBe(
      'Mug for Ada\n$39 → $29\nBuy (https://shop.test/mug)\n\nCap\nhttps://shop.test/cap',
    );
    expect(collectMergeTags(design)).toContain('name');
  });

  it('reports content, URL, color and layout problems', () => {
    expect(codes({ items: [] })).toContain('cards-empty');
    expect(codes({ items: [item({ title: ' ' })] })).toContain('card-missing-title');
    expect(codes({ items: [item({ imageSrc: 'https://shop.test/a.png' })] })).toContain(
      'card-missing-image-alt',
    );
    expect(codes({ items: [item({ href: '', buttonText: 'Buy' })] })).toContain(
      'card-missing-link',
    );
    expect(codes({ items: [item({ href: 'javascript:x' })] })).toContain('unsafe-link');
    expect(codes({ items: [item({ imageSrc: 'javascript:x', imageAlt: 'a' })] })).toContain(
      'unsafe-card-image',
    );
    expect(codes({ priceColor: 'nope;' })).toContain('unsafe-cards-color');
    expect(codes({ columns: 7 })).toContain('invalid-cards-layout');
    expect(codes({ titleFontWeight: -1 })).toContain('invalid-font-weight');
    expect(codes({ items: [item()] })).toEqual([]);
  });

  it('inherits brand styles and keeps overrides when the brand changes', () => {
    const brand = { ...DEFAULT_BRAND_KIT, primaryColor: '#111111', textColor: '#222222' };
    const inherited = applyBrandToBlock(cards(), brand) as CardsBlock;
    expect(inherited).toMatchObject({
      titleColor: '#222222',
      textColor: '#222222',
      priceColor: '#111111',
      buttonBackgroundColor: '#111111',
      cardBorderColor: brand.secondaryColor,
      fontFamily: brand.fontFamily,
    });
    const next = {
      ...brand,
      primaryColor: '#333333',
      textColor: '#444444',
      secondaryColor: '#555555',
      buttonTextColor: '#eeeeee',
      buttonBorderRadius: 2,
      fontFamily: 'Georgia, serif',
    };
    const design = designWith({ ...inherited, priceColor: '#abcdef' });
    const updated = propagateBrandChange(design, brand, next).rows[0]!.columns[0]!.blocks[0]!;
    expect(updated).toMatchObject({
      titleColor: '#444444',
      textColor: '#444444',
      priceColor: '#abcdef',
      buttonBackgroundColor: '#333333',
      buttonColor: '#eeeeee',
      buttonBorderRadius: 2,
      cardBorderColor: '#555555',
      fontFamily: 'Georgia, serif',
    });
  });
});
