import { safeImageUrl } from './entities.js';
import type { SocialNetwork } from './types.js';

/** Where the logo PNGs are served from unless `assetBaseUrl` says otherwise. */
export const DEFAULT_ASSET_BASE_URL = 'https://joconh.github.io/OpenMailBuilder/brand/';

const NETWORKS: readonly SocialNetwork[] = [
  'website',
  'email',
  'facebook',
  'x',
  'instagram',
  'linkedin',
  'youtube',
  'vimeo',
  'tiktok',
  'pinterest',
  'whatsapp',
  'telegram',
  'github',
];

export function resolveAssetBaseUrl(base?: string): string {
  const safe = safeImageUrl(base);
  if (!safe || safe === '#' || safe.startsWith('data:') || safe.startsWith('blob:')) {
    return DEFAULT_ASSET_BASE_URL;
  }
  return safe.endsWith('/') ? safe : `${safe}/`;
}

export function socialIconUrl(network: SocialNetwork, assetBaseUrl?: string): string {
  const name = NETWORKS.includes(network) ? network : 'website';
  return `${resolveAssetBaseUrl(assetBaseUrl)}${name}.png`;
}

export function videoPlayButtonUrl(provider: 'youtube' | 'vimeo', assetBaseUrl?: string): string {
  return `${resolveAssetBaseUrl(assetBaseUrl)}play-${provider}.png`;
}
