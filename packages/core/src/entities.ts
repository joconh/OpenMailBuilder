const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  hellip: '\u2026',
  mdash: '\u2014',
  ndash: '\u2013',
  colon: ':',
  tab: '\t',
  newline: '\n',
};


export function safeImageUrl(value: string | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  const compact = decodeHtmlEntities(trimmed)
    // eslint-disable-next-line no-control-regex -- strip control characters from obfuscated URLs
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .toLowerCase();
  if (compact.startsWith('//')) return '#';
  if (compact.startsWith('data:image/svg+xml')) return trimmed;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,/.test(compact)) return trimmed;
  if (compact.startsWith('blob:')) return trimmed;
  return safeLinkUrl(trimmed);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/\n/g, '&#10;');
}

export function safeLinkUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const compact = decodeHtmlEntities(trimmed)
    // eslint-disable-next-line no-control-regex -- strip control characters from obfuscated URLs
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .toLowerCase();
  if (compact.startsWith('//')) return '#';
  const scheme = compact.match(/^([a-z][a-z0-9+.-]*):/)?.[1];
  if (scheme && scheme !== 'http' && scheme !== 'https' && scheme !== 'mailto' && scheme !== 'tel' && scheme !== 'sms') {
    return '#';
  }
  return trimmed;
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);?/gi, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? safeCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? safeCodePoint(code) : match;
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named ?? match;
  });
}

function safeCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}
