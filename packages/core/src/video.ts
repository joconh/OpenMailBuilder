import { safeLinkUrl } from './entities.js';
import type { VideoBlock } from './types.js';

export type VideoProvider = 'youtube' | 'vimeo' | 'unknown';

export interface ParsedVideoUrl {
  provider: VideoProvider;
  id: string | null;
  thumbnailUrl: string | null;
  embedUrl: string | null;
}

const UNKNOWN_VIDEO: ParsedVideoUrl = {
  provider: 'unknown',
  id: null,
  thumbnailUrl: null,
  embedUrl: null,
};

const YOUTUBE_PATTERN =
  /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i;
const VIMEO_PATTERN = /(?:player\.)?vimeo\.com\/(?:.*?\/)?(\d+)(?:[/?#]|$)/i;

export function parseVideoUrl(url: string): ParsedVideoUrl {
  const trimmed = url.trim();
  if (!trimmed || safeLinkUrl(trimmed) === '#') return { ...UNKNOWN_VIDEO };

  const youtube = YOUTUBE_PATTERN.exec(trimmed);
  if (youtube?.[1]) {
    const id = youtube[1];
    return {
      provider: 'youtube',
      id,
      thumbnailUrl: `https://img.youtube.com/vi/${id}/mqdefault.jpg`,
      embedUrl: `https://www.youtube.com/embed/${id}`,
    };
  }

  const vimeo = VIMEO_PATTERN.exec(trimmed);
  if (vimeo?.[1]) {
    const id = vimeo[1];
    return {
      provider: 'vimeo',
      id,
      thumbnailUrl: `https://vumbnail.com/${id}.jpg`,
      embedUrl: `https://player.vimeo.com/video/${id}`,
    };
  }

  return { ...UNKNOWN_VIDEO };
}

export function resolveVideoThumbnail(
  block: Pick<VideoBlock, 'thumbnailSrc' | 'href'> & { provider?: VideoBlock['provider'] },
): string {
  const explicit = block.thumbnailSrc.trim();
  if (explicit) return explicit;
  if (block.provider === 'custom') return '';
  const parsed = parseVideoUrl(block.href);
  if (block.provider === 'youtube' && parsed.provider !== 'youtube') return '';
  if (block.provider === 'vimeo' && parsed.provider !== 'vimeo') return '';
  return parsed.thumbnailUrl ?? '';
}

export function resolveVideoThumbnailForHref(href: string): string {
  return parseVideoUrl(href).thumbnailUrl ?? '';
}
