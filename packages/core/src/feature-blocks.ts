import { escapeAttr } from './entities.js';
import type { SocialBlock, SocialNetwork, VideoBlock } from './types.js';

export const SOCIAL_NETWORKS: ReadonlyArray<{ id: SocialNetwork; label: string }> = [
  { id: 'website', label: 'Website' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'x', label: 'X' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'tiktok', label: 'TikTok' },
];

export function isSocialNetwork(value: unknown): value is SocialNetwork {
  return typeof value === 'string' && SOCIAL_NETWORKS.some((network) => network.id === value);
}

export function socialNetworkLabel(network: SocialNetwork): string {
  const match = SOCIAL_NETWORKS.find((item) => item.id === network);
  return match?.label ?? 'Website';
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
