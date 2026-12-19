export interface MediaFileDescriptor {
  name?: string;
  type: string;
  size: number;
}

export interface MediaDimensionLimits {
  maxBytes?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}

export const DEFAULT_MEDIA_MAX_BYTES = 2 * 1024 * 1024;

export function validateMediaFile(
  file: MediaFileDescriptor,
  dimensions?: { width?: number; height?: number },
  limits: MediaDimensionLimits = {},
): string | null {
  if (!file.type.startsWith('image/')) return 'Only image files can be uploaded';
  const maxBytes = limits.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES;
  if (file.size > maxBytes) {
    return `Image is too large (max ${Math.round(maxBytes / 1024)} KB)`;
  }
  if (!dimensions) return null;
  const width = dimensions.width;
  const height = dimensions.height;
  if (typeof width === 'number' && width > 0) {
    if (limits.minWidth !== undefined && width < limits.minWidth) {
      return `Image is too narrow (min ${limits.minWidth}px)`;
    }
    if (limits.maxWidth !== undefined && width > limits.maxWidth) {
      return `Image is too wide (max ${limits.maxWidth}px)`;
    }
  }
  if (typeof height === 'number' && height > 0) {
    if (limits.minHeight !== undefined && height < limits.minHeight) {
      return `Image is too short (min ${limits.minHeight}px)`;
    }
    if (limits.maxHeight !== undefined && height > limits.maxHeight) {
      return `Image is too tall (max ${limits.maxHeight}px)`;
    }
  }
  return null;
}
