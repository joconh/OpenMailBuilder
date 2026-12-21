export interface DesignValidationDetails {
  /** 1-based line number in the JSON source, when available. */
  line?: number;
  /** 1-based column number in the JSON source, when available. */
  column?: number;
  /** JSON path to the invalid value, such as `rows[0].columns[0]`. */
  path?: string;
  /** Machine-readable validation code, such as `invalid-json` or `schema`. */
  code?: string;
}

export class DesignValidationError extends Error {
  readonly line?: number;
  readonly column?: number;
  readonly path?: string;
  readonly code?: string;

  constructor(message: string, details: DesignValidationDetails = {}) {
    super(message);
    this.name = 'DesignValidationError';
    if (details.line !== undefined) this.line = details.line;
    if (details.column !== undefined) this.column = details.column;
    if (details.path !== undefined) this.path = details.path;
    if (details.code !== undefined) this.code = details.code;
  }
}
