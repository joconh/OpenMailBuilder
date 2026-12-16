import type { ConditionOperator, Design, DisplayCondition, Row } from './types.js';

export const CONDITION_OPERATORS: ReadonlyArray<{ id: ConditionOperator; label: string }> = [
  { id: 'equals', label: 'Equals' },
  { id: 'notEquals', label: 'Not equals' },
  { id: 'contains', label: 'Contains' },
  { id: 'notContains', label: 'Does not contain' },
  { id: 'startsWith', label: 'Starts with' },
  { id: 'endsWith', label: 'Ends with' },
  { id: 'gt', label: 'Greater than' },
  { id: 'lt', label: 'Less than' },
  { id: 'exists', label: 'Exists' },
  { id: 'notExists', label: 'Does not exist' },
];

export function isConditionOperator(value: unknown): value is ConditionOperator {
  return typeof value === 'string' && CONDITION_OPERATORS.some((operator) => operator.id === value);
}

export function lookupMergeValue(data: Record<string, unknown>, path: string): unknown {
  if (Object.prototype.hasOwnProperty.call(data, path)) return data[path];
  if (!path.includes('.')) return undefined;
  let current: unknown = data;
  for (const part of path.split('.')) {
    if (typeof current !== 'object' || current === null || Array.isArray(current)) return undefined;
    const record = current as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(record, part)) return undefined;
    current = record[part];
  }
  return current;
}

function conditionIsTruthy(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  const text = String(value);
  return text.trim().length > 0;
}

export function evaluateCondition(
  condition: DisplayCondition | undefined,
  data: Record<string, unknown> | undefined,
): boolean {
  if (!condition) return true;
  if (!data) return true;
  const raw = lookupMergeValue(data, condition.field);
  const actual = raw === undefined || raw === null ? '' : String(raw);
  const expected = condition.value ?? '';
  switch (condition.operator) {
    case 'equals':
      return actual === expected;
    case 'notEquals':
      return actual !== expected;
    case 'contains':
      return actual.includes(expected);
    case 'notContains':
      return !actual.includes(expected);
    case 'startsWith':
      return actual.startsWith(expected);
    case 'endsWith':
      return actual.endsWith(expected);
    case 'gt': {
      const a = Number(actual);
      const b = Number(expected);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case 'lt': {
      const a = Number(actual);
      const b = Number(expected);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    case 'exists':
      return conditionIsTruthy(raw);
    case 'notExists':
      return !conditionIsTruthy(raw);
  }
}

export function collectConditionFields(design: Design): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const add = (condition: DisplayCondition | undefined) => {
    if (!condition) return;
    const field = condition.field.trim();
    if (field && !seen.has(field)) {
      seen.add(field);
      ordered.push(field);
    }
  };
  for (const row of design.rows) {
    add(row.condition);
    for (const column of row.columns) {
      add(column.condition);
      for (const block of column.blocks) add(block.condition);
    }
  }
  return ordered;
}

export function applyDisplayConditions(
  design: Design,
  data: Record<string, unknown> | undefined,
): Design {
  if (!data) return design;
  const rows: Row[] = [];
  for (const row of design.rows) {
    if (!evaluateCondition(row.condition, data)) continue;
    const columns = [];
    for (const column of row.columns) {
      if (!evaluateCondition(column.condition, data)) continue;
      const blocks = column.blocks.filter((block) => evaluateCondition(block.condition, data));
      if (blocks.length === 0 && column.blocks.length > 0) continue;
      columns.push({ ...column, blocks });
    }
    if (columns.length === 0) continue;
    rows.push({ ...row, columns });
  }
  return { ...design, rows };
}
