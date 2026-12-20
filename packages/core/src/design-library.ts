export const DESIGN_NAME_MAX_LENGTH = 120;

/** Normalize a draft/template name, falling back when blank. */
export function cleanDesignName(name: string, fallback = 'Untitled email'): string {
  const trimmed = name.trim();
  const value = trimmed || fallback.trim() || 'Untitled email';
  return value.slice(0, DESIGN_NAME_MAX_LENGTH);
}

/** Validate a user-entered draft name; returns an error message or null. */
export function validateDesignName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Design name is required';
  if (trimmed.length > DESIGN_NAME_MAX_LENGTH) {
    return `Design name must be ${DESIGN_NAME_MAX_LENGTH} characters or fewer`;
  }
  return null;
}

export function countDesignContent(design: {
  rows: Array<{ columns: Array<{ blocks: unknown[] }> }>;
}): { rowCount: number; blockCount: number } {
  let blockCount = 0;
  for (const row of design.rows) {
    for (const column of row.columns) blockCount += column.blocks.length;
  }
  return { rowCount: design.rows.length, blockCount };
}
