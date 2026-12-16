import { safeLinkUrl } from './entities.js';

export type LinkType = 'web' | 'email' | 'tel' | 'sms' | 'file' | 'special';

export const LINK_TYPES: ReadonlyArray<{ id: LinkType; label: string; placeholder: string }> = [
  { id: 'web', label: 'Web', placeholder: 'https://example.com' },
  { id: 'email', label: 'Email', placeholder: 'name@example.com' },
  { id: 'tel', label: 'Phone', placeholder: '+1 555 123 4567' },
  { id: 'sms', label: 'SMS', placeholder: '+1 555 123 4567' },
  { id: 'file', label: 'File', placeholder: 'https://example.com/file.pdf' },
  { id: 'special', label: 'Special', placeholder: '#section or {{link}}' },
];

export interface UtmParams {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
}

export interface LinkValidationResult {
  valid: boolean;
  normalized: string;
  reason?: string;
}

const MERGE_TAG_ONLY = /^\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}$/;

function isMergeTag(value: string): boolean {
  return MERGE_TAG_ONLY.test(value) || (value.includes('{{') && value.includes('}}'));
}

function stripPrefix(value: string, prefix: string): string {
  return value.toLowerCase().startsWith(prefix) ? value.slice(prefix.length) : value;
}

export function applyLinkType(value: string, type: LinkType = 'web'): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isMergeTag(trimmed)) return trimmed;
  switch (type) {
    case 'email': {
      const address = stripPrefix(trimmed, 'mailto:').trim();
      return address ? `mailto:${address}` : '';
    }
    case 'tel': {
      const number = stripPrefix(trimmed, 'tel:').trim();
      return number ? `tel:${number}` : '';
    }
    case 'sms': {
      const number = stripPrefix(trimmed, 'sms:').trim();
      return number ? `sms:${number}` : '';
    }
    case 'file':
    case 'web': {
      if (
        trimmed.startsWith('/') ||
        trimmed.startsWith('#') ||
        /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
      ) {
        return trimmed;
      }
      return `https://${trimmed}`;
    }
    case 'special':
      return trimmed;
  }
}

export function validateLinkUrl(value: string): LinkValidationResult {
  const trimmed = value.trim();
  if (!trimmed) return { valid: true, normalized: '' };
  const normalized = safeLinkUrl(trimmed);
  if (normalized === '#') {
    return { valid: false, normalized: '#', reason: 'Unsafe or unsupported URL scheme' };
  }
  return { valid: true, normalized };
}

export function appendUtmParams(url: string, params: UtmParams): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;
  const hashIndex = trimmed.indexOf('#');
  const hash = hashIndex >= 0 ? trimmed.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed;
  const queryIndex = withoutHash.indexOf('?');
  const base = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const existing = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : '';
  const pairs: string[] = existing ? [existing] : [];
  const entries: Array<[string, string | undefined]> = [
    ['utm_source', params.source],
    ['utm_medium', params.medium],
    ['utm_campaign', params.campaign],
    ['utm_term', params.term],
    ['utm_content', params.content],
  ];
  for (const [key, raw] of entries) {
    const value = raw?.trim();
    if (!value) continue;
    pairs.push(`${key}=${encodeURIComponent(value)}`);
  }
  if (pairs.length === 0) return `${base}${hash}`;
  return `${base}?${pairs.join('&')}${hash}`;
}

export interface BuildLinkOptions {
  type?: LinkType;
  utm?: UtmParams;
}

export function buildLinkUrl(value: string, options: BuildLinkOptions = {}): string {
  const typed = applyLinkType(value, options.type ?? 'web');
  const validation = validateLinkUrl(typed);
  if (!validation.valid) return validation.normalized;
  if (!options.utm) return validation.normalized;
  return appendUtmParams(validation.normalized, options.utm);
}
