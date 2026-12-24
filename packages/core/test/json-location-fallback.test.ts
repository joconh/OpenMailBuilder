import { describe, expect, it } from 'vitest';
import { jsonErrorLocation } from '../src/json-location.js';

// Safari's messages carry no position, so it is found by reading the source.
const locate = (source: string) => jsonErrorLocation(source, "JSON Parse error: Expected '}'");

describe('JSON error location without a position in the message', () => {
  it('finds the first syntax error', () => {
    expect(locate('{\n  "schemaVersion": 1,\n  "body": {,}\n}')).toEqual({ line: 3, column: 12 });
    expect(locate('[1, 2,\n]')).toEqual({ line: 2, column: 1 });
    expect(locate('{"a" 1}')).toEqual({ line: 1, column: 6 });
    expect(locate('{"a": "x\ny"}')).toEqual({ line: 1, column: 7 });
    expect(locate('{"a": tru}')).toEqual({ line: 1, column: 7 });
    expect(locate('{} x')).toEqual({ line: 1, column: 4 });
    expect(locate('{"a": [true, false, null, -1.5e3, "\\u00e9"]')).toEqual({ line: 1, column: 44 });
  });

  it('reports nothing for valid or absurdly deep input', () => {
    expect(locate('{"a": {}, "b": []}')).toEqual({});
    expect(locate('['.repeat(100_000))).toEqual({});
  });
});
