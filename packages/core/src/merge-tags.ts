import { escapeHtml } from './entities.js';
import type { Design } from './types.js';

const TAG_SCAN_PATTERN =
  /\{\{\s*(?:(?:#each|#if|#unless)\s+)?([a-zA-Z0-9_.-]+)(?:\s*\|[^}]*)?\s*\}\}/g;

type Context = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lookup(data: Context, path: string): unknown {
  if (Object.prototype.hasOwnProperty.call(data, path)) return data[path];
  if (!path.includes('.')) return undefined;
  let current: unknown = data;
  for (const part of path.split('.')) {
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

function isTruthy(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return value !== 0 && Number.isFinite(value);
  if (typeof value === 'boolean') return value;
  if (isRecord(value)) return Object.keys(value).length > 0;
  return true;
}

function splitModifiers(token: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let i = 0; i < token.length; i++) {
    const char = token[i]!;
    if (quote) {
      current += char;
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
      current += char;
    } else if (char === '|') {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map((part) => part.trim());
}

function parseModifier(part: string): { name: string; arg?: string } {
  const colon = part.indexOf(':');
  if (colon === -1) return { name: part.trim().toLowerCase() };
  const name = part.slice(0, colon).trim().toLowerCase();
  let arg = part.slice(colon + 1).trim();
  if (
    (arg.startsWith('"') && arg.endsWith('"')) ||
    (arg.startsWith("'") && arg.endsWith("'"))
  ) {
    arg = arg.slice(1, -1);
  }
  return { name, arg };
}

function renderTag(token: string, data: Context, escape: boolean): string {
  const original = `{{${token}}}`;
  const parts = splitModifiers(token);
  const name = parts[0]?.trim() ?? '';
  if (!/^[a-zA-Z0-9_.@-]+$/.test(name)) return original;

  const modifiers = parts.slice(1).filter(Boolean).map(parseModifier);
  const defaultModifier = modifiers.find((modifier) => modifier.name === 'default');
  let raw = lookup(data, name);
  if (raw === undefined || raw === null || raw === '') {
    if (defaultModifier?.arg !== undefined) {
      raw = defaultModifier.arg;
    } else {
      return original;
    }
  }

  let value = String(raw);
  for (const modifier of modifiers) {
    switch (modifier.name) {
      case 'uppercase':
      case 'upper':
        value = value.toUpperCase();
        break;
      case 'lowercase':
      case 'lower':
        value = value.toLowerCase();
        break;
      case 'capitalize':
        value = value.charAt(0).toUpperCase() + value.slice(1);
        break;
      case 'trim':
        value = value.trim();
        break;
      case 'default':
        if (!value.trim() && modifier.arg !== undefined) value = modifier.arg;
        break;
      case 'before':
        value = `${modifier.arg ?? ''}${value}`;
        break;
      case 'after':
        value = `${value}${modifier.arg ?? ''}`;
        break;
      default:
        break;
    }
  }
  return escape ? escapeHtml(value) : value;
}

interface BlockEnd {
  body: string;
  elseBody: string;
  endIndex: number;
}

function findBlockEnd(input: string, start: number, kind: string): BlockEnd {
  let depth = 1;
  let elseTokenIndex = -1;
  let elseBodyStart = -1;
  let i = start;
  while (i < input.length) {
    const open = input.indexOf('{{', i);
    if (open === -1) break;
    const close = input.indexOf('}}', open + 2);
    if (close === -1) break;
    const token = input.slice(open + 2, close).trim();
    if (token === `#${kind}` || token.startsWith(`#${kind} `)) {
      depth++;
    } else if (token === `/${kind}`) {
      depth--;
      if (depth === 0) {
        if (elseTokenIndex === -1) {
          return { body: input.slice(start, open), elseBody: '', endIndex: close + 2 };
        }
        return {
          body: input.slice(start, elseTokenIndex),
          elseBody: input.slice(elseBodyStart, open),
          endIndex: close + 2,
        };
      }
    } else if (token === 'else' && depth === 1 && elseTokenIndex === -1) {
      elseTokenIndex = open;
      elseBodyStart = close + 2;
    }
    i = close + 2;
  }
  return { body: input.slice(start), elseBody: '', endIndex: input.length };
}

function renderTemplate(input: string, data: Context, escape: boolean): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    const open = input.indexOf('{{', i);
    if (open === -1) {
      out += input.slice(i);
      break;
    }
    out += input.slice(i, open);
    const close = input.indexOf('}}', open + 2);
    if (close === -1) {
      out += input.slice(open);
      break;
    }
    const token = input.slice(open + 2, close).trim();
    const directive = /^#(each|if|unless)\s+([a-zA-Z0-9_.@-]+)$/.exec(token);
    if (directive) {
      const kind = directive[1]!;
      const path = directive[2]!;
      const block = findBlockEnd(input, close + 2, kind);
      const value = lookup(data, path);
      if (kind === 'each') {
        if (Array.isArray(value)) {
          value.forEach((item, index) => {
            const scope: Context = isRecord(item)
              ? {
                  ...data,
                  ...item,
                  this: item,
                  '@index': index,
                  '@first': index === 0,
                  '@last': index === value.length - 1,
                }
              : {
                  ...data,
                  this: item,
                  '@index': index,
                  '@first': index === 0,
                  '@last': index === value.length - 1,
                };
            out += renderTemplate(block.body, scope, escape);
          });
        }
      } else {
        const show = kind === 'if' ? isTruthy(value) : !isTruthy(value);
        out += renderTemplate(show ? block.body : block.elseBody, data, escape);
      }
      i = block.endIndex;
      continue;
    }
    out += renderTag(token, data, escape);
    i = close + 2;
  }
  return out;
}

export function applyMergeTags(input: string, data?: Record<string, unknown>): string {
  if (!data) return input;
  return renderTemplate(input, data, true);
}

export function applyMergeDataPlain(input: string, data?: Record<string, unknown>): string {
  if (!data) return input;
  return renderTemplate(input, data, false);
}

export function collectMergeTags(design: Design): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const add = (tag: string) => {
    const trimmed = tag.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      ordered.push(trimmed);
    }
  };
  for (const tag of design.mergeTags) add(tag);

  const scan = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(TAG_SCAN_PATTERN)) {
        const tag = match[1] ?? '';
        if (tag && !tag.startsWith('@')) add(tag);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) scan(item);
      return;
    }
    if (value && typeof value === 'object') {
      for (const item of Object.values(value as Record<string, unknown>)) scan(item);
    }
  };
  scan(design.rows);
  return ordered;
}
