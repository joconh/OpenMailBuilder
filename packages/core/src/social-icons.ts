import type { SocialNetwork } from './types.js';

const SOCIAL_COLORS: Record<SocialNetwork, string> = {
  website: '#0f766e',
  email: '#2563eb',
  facebook: '#1877f2',
  x: '#0f172a',
  instagram: '#e1306c',
  linkedin: '#0a66c2',
  youtube: '#ff0000',
  vimeo: '#1ab7ea',
  tiktok: '#111827',
  pinterest: '#e60023',
  whatsapp: '#25d366',
  telegram: '#26a5e4',
  github: '#181717',
};

const SOCIAL_GLYPHS: Record<SocialNetwork, string> = {
  website: '<circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-width="2"/><path d="M7 16h18M16 7c4 4 4 14 0 18M16 7c-4 4-4 14 0 18" fill="none" stroke="#fff" stroke-width="2"/>',
  email: '<rect x="5" y="8" width="22" height="16" rx="2" fill="none" stroke="#fff" stroke-width="2"/><path d="M6 10l10 8 10-8" fill="none" stroke="#fff" stroke-width="2"/>',
  facebook: '<path d="M18 26v-9h3l1-4h-4v-3c0-1 .3-2 2-2h2V4h-3c-4 0-6 2.4-6 6v3h-3v4h3v9z" fill="#fff"/>',
  x: '<path d="M7 6l14 20M21 6L7 26" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>',
  instagram: '<rect x="6" y="6" width="20" height="20" rx="6" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="16" cy="16" r="4.5" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="22" cy="10" r="1.5" fill="#fff"/>',
  linkedin: '<rect x="6" y="13" width="4" height="12" fill="#fff"/><circle cx="8" cy="9" r="2.2" fill="#fff"/><path d="M14 13h4v2c1-1.5 2.5-2.4 5-2.4 3.6 0 5 2.3 5 6.5V25h-4v-5c0-1.8-.6-3-2.3-3-1.6 0-2.7 1.1-2.7 3.2V25h-5z" fill="#fff"/>',
  youtube: '<path d="M27 10c-.4-1.8-1.6-2.7-3.4-2.9C21 6.8 18.6 6.7 16 6.7s-5 .1-7.6.4C6.6 7.3 5.4 8.2 5 10c-.4 2.4-.4 4.6-.4 6s0 3.6.4 6c.4 1.8 1.6 2.7 3.4 2.9 2.6.3 5 .4 7.6.4s5-.1 7.6-.4c1.8-.2 3-1.1 3.4-2.9.4-2.4.4-4.6.4-6s0-3.6-.4-6z"/><path d="M14 12.5l6.5 3.5L14 19.5z" fill="#fff"/>',
  vimeo: '<path d="M26 11c-.2 3.6-2.8 8.5-7.8 14.8C13 21 10.4 17.8 9.6 15c-.7-2.6 .5-4 3.6-4.2 2.4-.2 3.9-.6 4.4-2 .3-.8 .2-2-.2-3.5 1.3 .1 2.3 .5 3 .9 1.1 .6 1.6 1.4 1.5 2.2 2.3-1.7 4.2-2.5 5.7-2.5 1.6 0 2.7 1.5 2.4 4.1z" fill="#fff"/>',
  tiktok: '<path d="M19 5v14.5a4 4 0 11-3.5-4v3.1a1.5 1.5 0 101.5 1.5V5h3.2c.5 2.8 2.2 4.4 5.3 4.7v3c-2.1-.1-3.9-.8-5.4-2.1V5z" fill="#fff"/>',
  pinterest: '<path d="M17 5c-5 0-8 3.5-8 7.6 0 2.5 1.1 4.4 3.2 5.2.4.2.7 0 .8-.4l.4-1.6c.1-.4 0-.6-.3-.9-1-1.1-1.4-2.2-1.4-3.8 0-3.5 2.5-5.9 5.7-5.9 3.1 0 5.2 2 5.2 5 0 3.7-1.7 6.4-3.9 6.4-1.2 0-2.1-1-1.8-2.3.4-1.5 1.1-3.1 1.1-4.2 0-1-.5-1.8-1.6-1.8-1.3 0-2.3 1.3-2.3 3 0 1.1.4 1.8.4 1.8l-1.5 6.3c-.4 1.9 0 4.8 .1 5 .1.2.3 .2 .4 .1 .1-.1 1.5-2 2-4l.7-2.6c.4 .8 1.5 1.4 2.7 1.4 3.6 0 6.2-3.3 6.2-7.8C27 8.4 24 5 19 5z" fill="#fff"/>' ,
  whatsapp: '<path d="M16 5a10.8 10.8 0 00-9.3 16.3L5 27l6-1.6A10.8 10.8 0 1016 5zm0 19.2c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.5 .9 .9-3.4-.2-.4a8.4 8.4 0 118.2 4.5zm4.8-6.1c-.3-.1-1.6-.8-1.9-.9-.3-.1-.5-.1-.7 .1-.2 .3-.7 .9-.9 1.1-.2 .2-.4 .2-.7 .1-.3-.1-1.3-.5-2.5-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5 .1-.6l.4-.5c.1-.2 .2-.3 .3-.5 .1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.6c-.2 0-.5 .1-.8 .4-.3 .3-1.1 1.1-1.1 2.6s1.1 3 1.3 3.2c.1 .2 2.2 3.4 5.4 4.7 .8 .3 1.4 .5 1.8 .6 .8 .3 1.5 .2 2 .2 .6-.1 1.9-.8 2.2-1.5 .3-.8 .3-1.4 .2-1.5-.1-.2-.3-.2-.5-.3z" fill="#fff"/>',
  telegram: '<path d="M27 7L5.8 15.2c-1 .4-1 1.5 0 1.8l5.4 1.7 2 6.2c.2 .7 1.1 .9 1.6 .4l3-2.9 5.2 3.8c.7 .5 1.7 .1 1.9-.8l3-16.8c.2-1-.7-1.8-1.9-1.6zM12.7 18.2l10.6-6.5-8.5 7.8-.4 4z" fill="#fff"/>',
  github: '<path d="M16 5a11 11 0 00-3.5 21.4c.6 .1 .8-.3 .8-.6v-2.1c-3 .7-3.7-1.4-3.7-1.4-.5-1.3-1.2-1.7-1.2-1.7-1-.7 .1-.7 .1-.7 1.1 .1 1.7 1.1 1.7 1.1 1 1.7 2.6 1.2 3.2 .9 .1-.7 .4-1.2 .7-1.5-2.4-.3-5-1.2-5-5.4 0-1.2 .4-2.2 1.1-2.9-.1-.3-.5-1.4 .1-2.8 0 0 .9-.3 3 1.1a10.4 10.4 0 015.4 0c2.1-1.4 3-1.1 3-1.1 .6 1.4 .2 2.5 .1 2.8 .7 .7 1.1 1.7 1.1 2.9 0 4.2-2.6 5.1-5 5.4 .4 .3 .7 1 .7 2v3c0 .3 .2 .7 .8 .6A11 11 0 0016 5z" fill="#fff"/>',
};

const SOCIAL_ICON_CACHE = new Map<SocialNetwork, string>();

export function socialIconDataUrl(network: SocialNetwork): string {
  const cached = SOCIAL_ICON_CACHE.get(network);
  if (cached) return cached;
  const color = SOCIAL_COLORS[network] ?? SOCIAL_COLORS.website;
  const glyph = SOCIAL_GLYPHS[network] ?? SOCIAL_GLYPHS.website;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${color}"/>${glyph}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  SOCIAL_ICON_CACHE.set(network, url);
  return url;
}
