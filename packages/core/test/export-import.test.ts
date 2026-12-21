import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT_OPTIONS,
  DesignValidationError,
  Editor,
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  minifyHtml,
  parseDesignJson,
  renderEmailText,
  resolveExportOptions,
  stripInlineStyles,
  utf8ByteLength,
  validateDesignImport,
  wrapMultipartAlternative,
} from '../src/index.js';

function sampleDesign() {
  let design = createEmptyDesign();
  design.name = 'Export test';
  design = addRow(design, createRow('r1', 1));
  const columnId = design.rows[0]!.columns[0]!.id;
  design = addBlock(design, { rowId: 'r1', columnId }, createBlock('text', 't1'));
  design = addBlock(design, { rowId: 'r1', columnId }, createBlock('button', 'b1'));
  return design;
}

describe('export options', () => {
  it('defaults preserve existing output', () => {
    expect(resolveExportOptions()).toEqual(DEFAULT_EXPORT_OPTIONS);
    expect(DEFAULT_EXPORT_OPTIONS).toEqual({
      minify: false,
      inlineStyles: true,
      includePlainText: false,
    });
    const editor = new Editor();
    expect(editor.exportHtml()).toContain('\n');
    expect(editor.exportHtml()).toContain('style="');
  });

  it('minifies inter-tag whitespace without touching text content', () => {
    expect(minifyHtml('<div>\n  <p>Hello   world</p>\n</div>')).toBe(
      '<div><p>Hello   world</p></div>',
    );
    const editor = new Editor({ initialDesign: sampleDesign() });
    const html = editor.exportHtml({ minify: true });
    expect(html).toContain('<!DOCTYPE html><html');
    expect(html).not.toContain('\n');
    expect(html).toContain('Write something');
  });

  it('can omit inline style attributes while keeping head styles', () => {
    expect(stripInlineStyles('<td style="color:red">x</td><style>.a{}</style>')).toBe(
      '<td>x</td><style>.a{}</style>',
    );
    const editor = new Editor({ initialDesign: sampleDesign() });
    const html = editor.exportHtml({ inlineStyles: false });
    expect(html).not.toContain(' style="');
    expect(html).toContain('<style>');
    expect(html).toContain('<table role="presentation"');
  });

  it('includes a plain-text alternative in a multipart message', () => {
    const wrapped = wrapMultipartAlternative('<p>Hi</p>', 'Hi\n\nopenmailbuilder-alt');
    expect(wrapped).toContain('multipart/alternative; boundary="openmailbuilder-alt-2"');
    expect(wrapped).toContain('Content-Type: text/plain; charset=utf-8');
    expect(wrapped).toContain('Content-Type: text/html; charset=utf-8');
    expect(wrapped).toContain('<p>Hi</p>');
    expect(wrapped.endsWith('--\r\n')).toBe(true);

    const design = sampleDesign();
    const editor = new Editor({ initialDesign: design });
    const html = editor.exportHtml({ includePlainText: true, minify: true });
    expect(html).toContain('MIME-Version: 1.0');
    expect(html).toContain(renderEmailText(design));
    expect(html).toContain('<!DOCTYPE html><html');
  });

  it('exports compact JSON on request and keeps pretty JSON by default', () => {
    const editor = new Editor();
    const pretty = editor.exportJson();
    const compact = editor.exportJson({ minify: true });
    expect(pretty).toContain('\n  "schemaVersion": 1');
    expect(compact).not.toContain('\n');
    expect(JSON.parse(compact)).toEqual(JSON.parse(pretty));
  });

  it('counts UTF-8 bytes', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('😀')).toBe(4);
  });
});

describe('import validation details', () => {
  it('returns preview metadata for valid designs', () => {
    const json = JSON.stringify(sampleDesign(), null, 2);
    const result = validateDesignImport(json);
    expect(result.valid).toBe(true);
    expect(result.design?.name).toBe('Export test');
    expect(result.rows).toBe(1);
    expect(result.columns).toBe(1);
    expect(result.blocks).toBe(2);
    expect(result.bytes).toBe(utf8ByteLength(json));
  });

  it('adds line and column details to JSON syntax errors', () => {
    const bad = '{\n  "schemaVersion": 1,\n  "body": {,}\n}';
    let thrown: unknown;
    try {
      parseDesignJson(bad);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(DesignValidationError);
    const error = thrown as DesignValidationError;
    expect(error.code).toBe('invalid-json');
    expect(error.line).toBe(3);
    expect(error.column).toBeGreaterThan(0);
    const result = validateDesignImport(bad);
    expect(result.valid).toBe(false);
    expect(result.line).toBe(3);
    expect(result.error).toContain('Invalid JSON');
  });

  it('adds path and line details to schema errors', () => {
    const bad = JSON.stringify(
      {
        ...sampleDesign(),
        rows: [
          {
            ...sampleDesign().rows[0]!,
            columns: [
              {
                ...sampleDesign().rows[0]!.columns[0]!,
                blocks: [{ ...sampleDesign().rows[0]!.columns[0]!.blocks[0]!, type: 'unknown' }],
              },
            ],
          },
        ],
      },
      null,
      2,
    );
    let thrown: unknown;
    try {
      parseDesignJson(bad);
    } catch (error) {
      thrown = error;
    }
    const error = thrown as DesignValidationError;
    expect(error.code).toBe('schema');
    expect(error.path).toBe('rows[0].columns[0].blocks[0].type');
    expect(error.line).toBeGreaterThan(1);
    expect(error.message).toContain('(line ');
    const result = validateDesignImport(bad);
    expect(result.valid).toBe(false);
    expect(result.path).toBe('rows[0].columns[0].blocks[0].type');
    expect(result.line).toBe(error.line);
  });

  it('locates top-level schema errors and duplicate ids', () => {
    const badSchema = `{\n  "schemaVersion": 9,\n  "body": {}\n}`;
    const schemaError = (() => {
      try {
        parseDesignJson(badSchema);
      } catch (error) {
        return error as DesignValidationError;
      }
      return null;
    })();
    expect(schemaError?.path).toBe('schemaVersion');
    expect(schemaError?.line).toBe(2);

    const design = sampleDesign();
    const duplicate = {
      ...design,
      rows: [design.rows[0]!, design.rows[0]!],
    };
    let dupError: DesignValidationError | null = null;
    try {
      parseDesignJson(JSON.stringify(duplicate, null, 2));
    } catch (error) {
      dupError = error as DesignValidationError;
    }
    expect(dupError?.message).toContain('Duplicate id');
    expect(dupError?.path).toContain('rows[1]');
    expect(dupError?.line).toBeGreaterThan(1);
  });
});
