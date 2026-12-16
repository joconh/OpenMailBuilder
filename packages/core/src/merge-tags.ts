import { escapeHtml } from './entities.js';
import type { Design } from './types.js';

const MERGE_TAG_PATTERN = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function applyMergeTags(input: string, data?: Record<string, unknown>): string {
  if (!data) return input;
  return input.replace(MERGE_TAG_PATTERN, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(data, key)) return match;
    const value = data[key];
    if (value === undefined || value === null) return match;
    return escapeHtml(String(value));
  });
}

export function applyMergeDataPlain(input: string, data?: Record<string, unknown>): string {
  if (!data) return input;
  return input.replace(MERGE_TAG_PATTERN, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(data, key)) return match;
    const value = data[key];
    if (value === undefined || value === null) return match;
    return String(value);
  });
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
      for (const match of value.matchAll(MERGE_TAG_PATTERN)) add(match[1] ?? '');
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
