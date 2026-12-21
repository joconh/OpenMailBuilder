import { DesignValidationError } from './errors.js';
import { parseDesignJson } from './design.js';
import type { Design, ExportOptions, ImportValidationResult } from './types.js';

export const DEFAULT_EXPORT_OPTIONS: Required<ExportOptions> = {
  minify: false,
  inlineStyles: true,
  includePlainText: false,
};

export function resolveExportOptions(options: ExportOptions = {}): Required<ExportOptions> {
  return {
    minify: options.minify ?? DEFAULT_EXPORT_OPTIONS.minify,
    inlineStyles: options.inlineStyles ?? DEFAULT_EXPORT_OPTIONS.inlineStyles,
    includePlainText: options.includePlainText ?? DEFAULT_EXPORT_OPTIONS.includePlainText,
  };
}

/** Collapse whitespace between tags without touching text content. */
export function minifyHtml(html: string): string {
  const compact = html.replace(/>\s+</g, '><').trim();
  return compact.replace(/<style>([\s\S]*?)<\/style>/gi, (_match, css: string) => {
    return `<style>${css.replace(/\s+/g, ' ').trim()}</style>`;
  });
}

/** Remove inline `style` attributes while keeping head styles and markup structure. */
export function stripInlineStyles(html: string): string {
  return html.replace(/\sstyle="[^"]*"/g, '');
}

/** Wrap HTML and a plain-text alternative in a deterministic multipart/alternative message. */
export function wrapMultipartAlternative(html: string, text: string): string {
  let boundary = 'openmailbuilder-alt';
  let suffix = 1;
  while (html.includes(boundary) || text.includes(boundary)) {
    suffix += 1;
    boundary = `openmailbuilder-alt-${suffix}`;
  }
  return [
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    'This is a multi-part message in MIME format.',
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    text,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export function utf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).length;
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

function countDesign(design: Design): { rows: number; columns: number; blocks: number } {
  let columns = 0;
  let blocks = 0;
  for (const row of design.rows) {
    columns += row.columns.length;
    for (const column of row.columns) blocks += column.blocks.length;
  }
  return { rows: design.rows.length, columns, blocks };
}

/** Validate pasted JSON and return preview metadata without throwing. */
export function validateDesignImport(json: string): ImportValidationResult {
  const bytes = utf8ByteLength(json);
  try {
    const design = parseDesignJson(json);
    const counts = countDesign(design);
    return {
      valid: true,
      design,
      bytes,
      name: design.name,
      ...counts,
    };
  } catch (error) {
    if (error instanceof DesignValidationError) {
      return {
        valid: false,
        error: error.message,
        line: error.line,
        column: error.column,
        path: error.path,
        bytes,
      };
    }
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Invalid design JSON',
      bytes,
    };
  }
}
