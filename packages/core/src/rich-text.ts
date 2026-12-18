import { decodeHtmlEntities, escapeAttr } from './entities.js';

export type TextFormat =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'superscript'
  | 'subscript'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'paragraph';

export function applyTextFormat(html: string, format: TextFormat): string {
  switch (format) {
    case 'bold':
      return `<strong>${html}</strong>`;
    case 'italic':
      return `<em>${html}</em>`;
    case 'underline':
      return `<u>${html}</u>`;
    case 'strikethrough':
      return `<s>${html}</s>`;
    case 'superscript':
      return `<sup>${html}</sup>`;
    case 'subscript':
      return `<sub>${html}</sub>`;
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return wrapBlock(html, format);
    case 'paragraph':
      return wrapBlock(html, 'p');
  }
}

function wrapBlock(html: string, tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p'): string {
  const trimmed = html.trim();
  const outer = trimmed.match(/^<(p|h[1-6])\b[^>]*>([\s\S]*)<\/\1>$/i);
  if (outer) {
    const inner = outer[2] ?? '';
    // Only unwrap a single outer block. Multiple paragraphs/headings stay intact
    // inside the new wrapper instead of producing unbalanced HTML.
    if (!/<\/?(?:p|h[1-6])\b/i.test(inner)) {
      return `<${tag}>${inner}</${tag}>`;
    }
  }
  return `<${tag}>${trimmed}</${tag}>`;
}

function isSafeHref(href: string): boolean {
  const decoded = decodeHtmlEntities(href)
    // eslint-disable-next-line no-control-regex -- strip control characters from obfuscated URLs
    .replace(/[\u0000-\u001f\u007f\s]+/g, '')
    .toLowerCase();
  if (!decoded) return false;
  if (/^[a-z][a-z0-9+.-]*:/.test(decoded)) {
    return /^(https?|mailto|tel):/.test(decoded);
  }
  return !decoded.startsWith('//');
}

export interface LinkHtmlOptions {
  target?: '_blank' | '_self';
  noFollow?: boolean;
}

export function linkHtmlAttributes(options: LinkHtmlOptions = {}): string {
  const target = options.target ?? '_blank';
  const rel = target === '_blank' ? ['noopener', 'noreferrer'] : [];
  if (options.noFollow) rel.push('nofollow');
  return `target="${target}"${rel.length ? ` rel="${rel.join(' ')}"` : ''}`;
}

export function linkTextHtml(html: string, href: string, options: LinkHtmlOptions = {}): string {
  const trimmed = href.trim();
  if (!trimmed || !isSafeHref(trimmed)) return html;
  return `<a href="${escapeAttr(trimmed)}" ${linkHtmlAttributes(options)}>${html}</a>`;
}
