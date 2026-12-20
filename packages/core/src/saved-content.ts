export const CONTENT_NAME_MAX_LENGTH = 120;

export type SavedContentKind = 'template' | 'row' | 'block';

const CONTENT_NAME_LABELS: Record<SavedContentKind, string> = {
  template: 'Template name',
  row: 'Row name',
  block: 'Block name',
};

/** Validates a saved template/row/block name. Returns an error message or null. */
export function validateContentName(name: string, kind: SavedContentKind = 'template'): string | null {
  const label = CONTENT_NAME_LABELS[kind];
  const trimmed = name.trim();
  if (!trimmed) return `${label} is required`;
  if (trimmed.length > CONTENT_NAME_MAX_LENGTH) {
    return `${label} must be ${CONTENT_NAME_MAX_LENGTH} characters or fewer`;
  }
  return null;
}

/** Normalizes a name for storage, trimming whitespace and capping its length. */
export function cleanContentName(name: string, fallback = 'Untitled'): string {
  const trimmed = name.trim();
  const chosen = trimmed || fallback.trim() || 'Untitled';
  return chosen.slice(0, CONTENT_NAME_MAX_LENGTH);
}
