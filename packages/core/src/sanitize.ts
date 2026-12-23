import { decodeHtmlEntities, escapeAttr } from './entities.js';

const ALLOWED_TAGS = new Set([
  'a',
  'article',
  'b',
  'blockquote',
  'br',
  'caption',
  'center',
  'code',
  'col',
  'colgroup',
  'div',
  'em',
  'font',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'i',
  'img',
  'li',
  'main',
  'ol',
  'p',
  'pre',
  's',
  'section',
  'small',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
]);

const VOID_TAGS = new Set(['br', 'col', 'hr', 'img', 'wbr']);

const DROP_CONTENT_TAGS = new Set([
  'applet',
  'base',
  'embed',
  'form',
  'frame',
  'frameset',
  'head',
  'iframe',
  'link',
  'math',
  'meta',
  'noscript',
  'object',
  'script',
  'style',
  'svg',
  'template',
  'textarea',
  'title',
]);

const DROP_VOID_TAGS = new Set(['base', 'embed', 'frame', 'link', 'meta']);

const GLOBAL_ATTRS = new Set([
  'align',
  'bgcolor',
  'border',
  'cellpadding',
  'cellspacing',
  'class',
  'color',
  'dir',
  'face',
  'height',
  'id',
  'lang',
  'nowrap',
  'role',
  'size',
  'style',
  'title',
  'valign',
  'width',
]);

const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'name', 'rel', 'target']),
  img: new Set(['alt', 'src']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
  table: new Set(['summary']),
};

const SAFE_REL_TOKENS = new Set(['noopener', 'noreferrer', 'nofollow']);

function findTagEnd(html: string, from: number): number {
  let quote: string | null = null;
  for (let i = from; i < html.length; i++) {
    const char = html[i]!;
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return i;
    }
  }
  return -1;
}

function parseAttributes(source: string): [string, string][] {
  const attrs: [string, string][] = [];
  let i = 0;
  while (i < source.length) {
    while (i < source.length && /[\s/]/.test(source[i]!)) i++;
    if (i >= source.length) break;
    const nameStart = i;
    while (i < source.length && !/[\s=/>]/.test(source[i]!)) i++;
    const name = source.slice(nameStart, i).toLowerCase();
    while (i < source.length && /\s/.test(source[i]!)) i++;
    let value = '';
    if (source[i] === '=') {
      i++;
      while (i < source.length && /\s/.test(source[i]!)) i++;
      if (source[i] === '"' || source[i] === "'") {
        const quote = source[i]!;
        i++;
        const valueStart = i;
        while (i < source.length && source[i] !== quote) i++;
        value = source.slice(valueStart, i);
        if (source[i] === quote) i++;
      } else {
        const valueStart = i;
        while (i < source.length && !/[\s>]/.test(source[i]!)) i++;
        value = source.slice(valueStart, i);
      }
    }
    if (name && !attrs.some(([existing]) => existing === name)) {
      attrs.push([name, value]);
    }
  }
  return attrs;
}

function sanitizeStyle(raw: string): string | null {
  const value = decodeHtmlEntities(raw).replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (
    /expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding|@import|url\s*\(\s*['"]?\s*(?:javascript|vbscript|data\s*:\s*text\/html)/i.test(
      value,
    )
  ) {
    return null;
  }
  return value;
}

function sanitizeUrl(raw: string, tag: string): string {
  const decoded = decodeHtmlEntities(raw).trim();
  // eslint-disable-next-line no-control-regex -- strip control characters from obfuscated URLs
  const compact = decoded.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (!compact || compact.startsWith('//')) return '#';
  const scheme = compact.match(/^([a-z][a-z0-9+.-]*):/)?.[1];
  if (scheme) {
    if (scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel' || scheme === 'cid') {
      return decoded;
    }
    if (tag === 'img') {
      if (scheme === 'blob') return decoded;
      if (scheme === 'data' && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(compact)) return decoded;
    }
    return '#';
  }
  return decoded;
}

function sanitizeAttributes(tag: string, source: string): [string, string][] {
  const attrs = parseAttributes(source);
  const safe: [string, string][] = [];
  let target = '';
  let relPresent = false;
  for (const [name, rawValue] of attrs) {
    if (name.startsWith('on')) continue;
    const allowed = GLOBAL_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name);
    if (!allowed) continue;
    if (name === 'href' || name === 'src') {
      if (name === 'href' && tag !== 'a') continue;
      if (name === 'src' && tag !== 'img') continue;
      const safeUrl = sanitizeUrl(rawValue, tag);
      safe.push([name, safeUrl]);
      continue;
    }
    if (name === 'style') {
      const style = sanitizeStyle(rawValue);
      if (style) safe.push([name, style]);
      continue;
    }
    if (name === 'dir') {
      const direction = rawValue.trim().toLowerCase();
      if (direction !== 'ltr' && direction !== 'rtl' && direction !== 'auto') continue;
      safe.push([name, direction]);
      continue;
    }
    if (name === 'target') {
      if (tag !== 'a' || (rawValue !== '_blank' && rawValue !== '_self')) continue;
      target = rawValue;
      safe.push([name, rawValue]);
      continue;
    }
    if (name === 'rel') {
      if (tag !== 'a') continue;
      const tokens = rawValue
        .split(/\s+/)
        .map((token) => token.toLowerCase())
        .filter((token) => SAFE_REL_TOKENS.has(token));
      if (tokens.length) {
        relPresent = true;
        safe.push(['rel', [...new Set(tokens)].join(' ')]);
      }
      continue;
    }
    safe.push([name, decodeHtmlEntities(rawValue)]);
  }
  if (tag === 'a' && target === '_blank' && !relPresent) {
    safe.push(['rel', 'noopener noreferrer']);
  }
  return safe;
}

export function sanitizeRichHtml(input: string): string {
  let out = '';
  const stack: string[] = [];
  let i = 0;

  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      out += input.slice(i);
      break;
    }
    if (lt > i) out += input.slice(i, lt);
    i = lt;

    if (input.startsWith('<!--', i)) {
      const end = input.indexOf('-->', i + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    if (input.startsWith('<!', i) || input.startsWith('<?', i)) {
      const end = input.indexOf('>', i);
      if (end === -1) break;
      i = end + 1;
      continue;
    }

    const closing = /^<\s*\/\s*([a-zA-Z][\w:-]*)/.exec(input.slice(i));
    if (closing) {
      const end = findTagEnd(input, i + 1);
      if (end === -1) {
        out += '&lt;';
        i++;
        continue;
      }
      const tag = closing[1]!.toLowerCase();
      i = end + 1;
      if (ALLOWED_TAGS.has(tag) && !VOID_TAGS.has(tag)) {
        const index = stack.lastIndexOf(tag);
        if (index !== -1) {
          while (stack.length > index) out += `</${stack.pop()!}>`;
        }
      }
      continue;
    }

    const opening = /^<\s*([a-zA-Z][\w:-]*)/.exec(input.slice(i));
    if (!opening) {
      out += '&lt;';
      i++;
      continue;
    }
    const end = findTagEnd(input, i + 1);
    if (end === -1) {
      out += '&lt;';
      i++;
      continue;
    }
    const rawTag = input.slice(i + 1, end);
    const tag = opening[1]!.toLowerCase();
    const afterName = rawTag.slice(opening[0].length - 1);
    const selfClosing = /\/\s*$/.test(afterName);
    i = end + 1;

    if (DROP_CONTENT_TAGS.has(tag)) {
      if (selfClosing || DROP_VOID_TAGS.has(tag)) continue;
      let depth = 1;
      let pos = i;
      while (pos < input.length && depth > 0) {
        const next = input.indexOf('<', pos);
        if (next === -1) {
          pos = input.length;
          break;
        }
        const match = /^<\s*(\/?)\s*([a-zA-Z][\w:-]*)/.exec(input.slice(next));
        if (!match) {
          pos = next + 1;
          continue;
        }
        const tagEnd = findTagEnd(input, next + 1);
        if (tagEnd === -1) {
          pos = input.length;
          break;
        }
        const name = match[2]!.toLowerCase();
        if (name === tag) {
          if (match[1] === '/') depth--;
          else if (!/\/\s*$/.test(input.slice(next, tagEnd))) depth++;
        }
        pos = tagEnd + 1;
        if (depth === 0) {
          i = pos;
          break;
        }
      }
      if (depth > 0) i = input.length;
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) continue;

    const attrs = sanitizeAttributes(tag, afterName.replace(/\/\s*$/, ''));
    const renderedAttrs = attrs.map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join('');
    out += `<${tag}${renderedAttrs}>`;
    if (!VOID_TAGS.has(tag)) stack.push(tag);
  }

  while (stack.length) out += `</${stack.pop()!}>`;
  return out;
}
