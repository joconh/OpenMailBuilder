import { escapeAttr } from './entities.js';
import { COUNTDOWN_UNITS, DEFAULT_COUNTDOWN_COMPLETED_TEXT } from './countdown.js';
import type {
  CardItem,
  CardsBlock,
  CountdownBlock,
  MenuBlock,
  SocialBlock,
  SocialLink,
  SocialNetwork,
  TableBlock,
  VideoBlock,
} from './types.js';

export const SOCIAL_NETWORKS: ReadonlyArray<{ id: SocialNetwork; label: string }> = [
  { id: 'website', label: 'Website' },
  { id: 'email', label: 'Email' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'x', label: 'X' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'vimeo', label: 'Vimeo' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'pinterest', label: 'Pinterest' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'github', label: 'GitHub' },
];

export function isSocialNetwork(value: unknown): value is SocialNetwork {
  return typeof value === 'string' && SOCIAL_NETWORKS.some((network) => network.id === value);
}

export function socialNetworkLabel(network: SocialNetwork): string {
  const match = SOCIAL_NETWORKS.find((item) => item.id === network);
  return match?.label ?? 'Website';
}

/** The text a social link shows: the user's own, or the network name. */
export function socialLinkText(link: SocialLink): string {
  return link.label?.trim() || socialNetworkLabel(link.network);
}

export function createSocialBlock(id: string): SocialBlock {
  return {
    id,
    type: 'social',
    links: [
      { network: 'website', url: 'https://example.com' },
      { network: 'x', url: 'https://x.com' },
      { network: 'instagram', url: 'https://instagram.com' },
    ],
    align: 'center',
    color: '#ffffff',
    backgroundColor: '#0f766e',
    fontSize: 13,
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export function createVideoBlock(id: string): VideoBlock {
  return {
    id,
    type: 'video',
    thumbnailSrc: 'https://placehold.co/600x338/e2e8f0/475569?text=Video',
    thumbnailAlt: 'Video preview',
    href: 'https://example.com/watch',
    width: 100,
    align: 'center',
    borderRadius: 0,
    backgroundColor: 'transparent',
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export function createMenuBlock(id: string): MenuBlock {
  return {
    id,
    type: 'menu',
    items: [
      { label: 'Home', href: 'https://example.com' },
      { label: 'About', href: 'https://example.com/about' },
      { label: 'Contact', href: 'https://example.com/contact' },
    ],
    align: 'center',
    color: '#0f766e',
    fontSize: 14,
    fontWeight: 600,
    backgroundColor: 'transparent',
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export function createTableBlock(id: string): TableBlock {
  return {
    id,
    type: 'table',
    headers: ['Plan', 'Price'],
    rows: [
      ['Starter', '$0'],
      ['Pro', '$9'],
    ],
    headerBackgroundColor: '#0f766e',
    headerColor: '#ffffff',
    borderColor: '#cbd5e1',
    cellColor: '#1e293b',
    backgroundColor: 'transparent',
    fontSize: 14,
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export const DEFAULT_COUNTDOWN_TARGET_DATE = '2035-01-01T00:00:00Z';

export function createCountdownBlock(id: string): CountdownBlock {
  return {
    id,
    type: 'countdown',
    targetDate: DEFAULT_COUNTDOWN_TARGET_DATE,
    units: [...COUNTDOWN_UNITS],
    showLabels: true,
    completedText: DEFAULT_COUNTDOWN_COMPLETED_TEXT,
    align: 'center',
    color: '#0f766e',
    labelColor: '#475569',
    backgroundColor: 'transparent',
    cellBackgroundColor: '#f1f5f9',
    cellBorderColor: '#cbd5e1',
    cellBorderRadius: 8,
    cellPadding: 10,
    cellGap: 8,
    fontSize: 28,
    labelFontSize: 12,
    fontWeight: 700,
    labelFontWeight: 600,
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export function createCardsBlock(id: string): CardsBlock {
  const sample = (name: string, price: string): CardItem => ({
    title: name,
    href: 'https://example.com',
    imageSrc: 'https://placehold.co/600x400/e2e8f0/475569?text=Product',
    imageAlt: name,
    description: 'A short product description.',
    price,
    buttonText: 'Shop now',
  });
  return {
    id,
    type: 'cards',
    items: [sample('Product one', '$29'), sample('Product two', '$39')],
    columns: 2,
    gap: 16,
    mobileStack: true,
    align: 'center',
    backgroundColor: 'transparent',
    cardBackgroundColor: '#ffffff',
    cardBorderColor: '#cbd5e1',
    cardBorderRadius: 8,
    cardPadding: 12,
    titleColor: '#1e293b',
    titleFontSize: 18,
    titleFontWeight: 700,
    textColor: '#475569',
    textFontSize: 14,
    priceColor: '#0f766e',
    badgeColor: '#115e59',
    badgeBackgroundColor: '#ccfbf1',
    buttonColor: '#ffffff',
    buttonBackgroundColor: '#0f766e',
    buttonBorderRadius: 6,
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  };
}

export function applyLinkColorToHtml(html: string, color?: string): string {
  const trimmed = color?.trim();
  if (!trimmed) return html;
  const cssColor = escapeAttr(trimmed);
  return html.replace(/<a\b([^>]*)>/gi, (_match, attrs: string) => {
    if (/\bstyle\s*=/i.test(attrs)) {
      const updated = attrs.replace(
        /\bstyle\s*=\s*(["'])([\s\S]*?)\1/i,
        (_styleMatch, quote: string, style: string) => {
          if (/\bcolor\s*:/i.test(style)) return `style=${quote}${style}${quote}`;
          const suffix = style.trim() && !style.trim().endsWith(';') ? ';' : '';
          return `style=${quote}${style}${suffix}color:${cssColor};${quote}`;
        },
      );
      return `<a${updated}>`;
    }
    return `<a style="color:${cssColor};"${attrs}>`;
  });
}
