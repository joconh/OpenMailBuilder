export function positionToLineColumn(
  source: string,
  position: number,
): { line: number; column: number } {
  const end = Math.max(0, Math.min(position, source.length));
  let line = 1;
  let column = 1;
  for (let i = 0; i < end; i++) {
    if (source[i] === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column };
}

export function jsonErrorLocation(
  source: string,
  message: string,
): { line?: number; column?: number } {
  const explicit = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
  if (explicit) {
    return { line: Number(explicit[1]), column: Number(explicit[2]) };
  }
  const positionMatch = /position\s+(\d+)/i.exec(message);
  const position = positionMatch ? Number(positionMatch[1]) : syntaxErrorPosition(source);
  return position === null ? {} : positionToLineColumn(source, position);
}

// JSON strings may not hold raw control characters.
/* eslint-disable no-control-regex */
const JSON_SCALAR =
  /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
const JSON_KEY = /"(?:[^"\\\u0000-\u001f]|\\.)*"/y;
/* eslint-enable no-control-regex */

/** Where the source stops being JSON. Safari's error messages do not say. */
function syntaxErrorPosition(source: string): number | null {
  let pos = 0;
  const peek = () => {
    while (' \t\n\r'.includes(source[pos] || '~')) pos += 1;
    return source[pos];
  };
  const eat = (pattern: RegExp) => {
    peek();
    pattern.lastIndex = pos;
    if (!pattern.test(source)) throw pos;
    pos = pattern.lastIndex;
  };
  const value = (depth: number) => {
    const open = peek();
    if (open !== '{' && open !== '[') return eat(JSON_SCALAR);
    if (depth > 200) throw null;
    const close = open === '{' ? '}' : ']';
    pos += 1;
    if (peek() === close) {
      pos += 1;
      return;
    }
    for (;;) {
      if (open === '{') {
        eat(JSON_KEY);
        eat(/:/y);
      }
      value(depth + 1);
      if (peek() !== ',') break;
      pos += 1;
    }
    eat(open === '{' ? /\}/y : /\]/y);
  };
  try {
    value(0);
    return peek() === undefined ? null : pos;
  } catch (error) {
    return typeof error === 'number' ? error : null;
  }
}

interface JsonCursor {
  source: string;
  pos: number;
}

function skipWhitespace(cursor: JsonCursor): void {
  while (cursor.pos < cursor.source.length && /\s/.test(cursor.source[cursor.pos]!)) {
    cursor.pos += 1;
  }
}

function readJsonString(cursor: JsonCursor): { value: string; start: number; end: number } {
  const start = cursor.pos;
  let i = start + 1;
  while (i < cursor.source.length) {
    const char = cursor.source[i]!;
    if (char === '\\') {
      i += 2;
      continue;
    }
    i += 1;
    if (char === '"') break;
  }
  const end = i;
  cursor.pos = end;
  let value = '';
  try {
    value = JSON.parse(cursor.source.slice(start, end)) as string;
  } catch {
    value = cursor.source.slice(start + 1, Math.max(start + 1, end - 1));
  }
  return { value, start, end };
}

function skipJsonValue(cursor: JsonCursor): void {
  skipWhitespace(cursor);
  const char = cursor.source[cursor.pos];
  if (char === '"') {
    readJsonString(cursor);
    return;
  }
  if (char === '{' || char === '[') {
    const open = char;
    const close = open === '{' ? '}' : ']';
    cursor.pos += 1;
    skipWhitespace(cursor);
    if (cursor.source[cursor.pos] === close) {
      cursor.pos += 1;
      return;
    }
    while (cursor.pos < cursor.source.length) {
      if (open === '{') {
        skipWhitespace(cursor);
        if (cursor.source[cursor.pos] === '"') readJsonString(cursor);
        skipWhitespace(cursor);
        if (cursor.source[cursor.pos] === ':') cursor.pos += 1;
        skipJsonValue(cursor);
      } else {
        skipJsonValue(cursor);
      }
      skipWhitespace(cursor);
      const next = cursor.source[cursor.pos];
      if (next === ',') {
        cursor.pos += 1;
        continue;
      }
      if (next === close) {
        cursor.pos += 1;
        break;
      }
      cursor.pos += 1;
    }
    return;
  }
  while (cursor.pos < cursor.source.length && !/[\s,\]}]/.test(cursor.source[cursor.pos]!)) {
    cursor.pos += 1;
  }
}

function pathSegments(path: string): Array<string | number> {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
    .map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
}

function descendToPath(
  cursor: JsonCursor,
  segments: Array<string | number>,
  index: number,
): number | null {
  skipWhitespace(cursor);
  if (index >= segments.length) return cursor.pos;
  const segment = segments[index]!;
  const char = cursor.source[cursor.pos];
  if (typeof segment === 'number') {
    if (char !== '[') return null;
    cursor.pos += 1;
    let arrayIndex = 0;
    while (cursor.pos < cursor.source.length) {
      skipWhitespace(cursor);
      if (cursor.source[cursor.pos] === ']') return null;
      if (arrayIndex === segment) {
        return descendToPath(cursor, segments, index + 1);
      }
      skipJsonValue(cursor);
      skipWhitespace(cursor);
      if (cursor.source[cursor.pos] === ',') {
        cursor.pos += 1;
        arrayIndex += 1;
        continue;
      }
      return null;
    }
    return null;
  }
  if (char !== '{') return null;
  cursor.pos += 1;
  while (cursor.pos < cursor.source.length) {
    skipWhitespace(cursor);
    if (cursor.source[cursor.pos] === '}') return null;
    if (cursor.source[cursor.pos] !== '"') return null;
    const key = readJsonString(cursor);
    skipWhitespace(cursor);
    if (cursor.source[cursor.pos] === ':') cursor.pos += 1;
    if (key.value === segment) {
      return descendToPath(cursor, segments, index + 1);
    }
    skipJsonValue(cursor);
    skipWhitespace(cursor);
    if (cursor.source[cursor.pos] === ',') {
      cursor.pos += 1;
      continue;
    }
    return null;
  }
  return null;
}

export function locateJsonPath(
  source: string,
  path: string,
): { line: number; column: number } | null {
  const segments = pathSegments(path);
  if (!segments.length) return null;
  const cursor: JsonCursor = { source, pos: 0 };
  const position = descendToPath(cursor, segments, 0);
  if (position === null) return null;
  return positionToLineColumn(source, position);
}

export function schemaErrorPath(message: string): string | null {
  const duplicate = /^Duplicate id at ([^:]+):/.exec(message);
  if (duplicate) return duplicate[1]!.trim();
  if (message.startsWith('Unsupported schemaVersion')) return 'schemaVersion';
  if (message.startsWith('Design must be an object')) return '$';
  const leadingPath =
    /^([A-Za-z_$][\w$]*(?:\[\d+\])?(?:\.[A-Za-z_$][\w$]*(?:\[\d+\])?)*)/.exec(message);
  return leadingPath ? leadingPath[1]! : null;
}
