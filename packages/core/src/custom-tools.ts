import {
  type AuditIssue,
  type AuditSeverity,
  type Block,
  type CustomBlock,
  type CustomFieldOption,
  type CustomToolDefinition,
  type CustomToolField,
  type CustomToolGroup,
  type CustomToolValidationIssue,
  type DisplayMode,
} from './types.js';

const DISPLAY_MODES: DisplayMode[] = ['email', 'web'];
const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'boolean', 'select', 'color']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function customFieldOptions(field: Partial<CustomToolField>): CustomFieldOption[] {
  if (!field.options) return [];
  return field.options.map((option) =>
    typeof option === 'string' ? { label: option, value: option } : { ...option },
  );
}

export function customToolGroups(tool: CustomToolDefinition): CustomToolGroup[] {
  const groups = tool.groups ?? [];
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => (a.group.position ?? 0) - (b.group.position ?? 0) || a.index - b.index)
    .map(({ group }) => ({
      ...group,
      fields: group.fields.map((field) => ({ ...field })),
    }));
}

export function customToolFields(tool: CustomToolDefinition): CustomToolField[] {
  return customToolGroups(tool).flatMap((group) => group.fields);
}

export function customToolSupportsDisplayMode(tool: CustomToolDefinition, mode: DisplayMode): boolean {
  if (!tool.supportedDisplayModes) return true;
  return tool.supportedDisplayModes.includes(mode);
}

export function validateCustomToolDefinition(tool: CustomToolDefinition): void {
  if (tool.supportedDisplayModes !== undefined) {
    if (
      !Array.isArray(tool.supportedDisplayModes) ||
      tool.supportedDisplayModes.length === 0 ||
      tool.supportedDisplayModes.some((mode) => !DISPLAY_MODES.includes(mode))
    ) {
      throw new Error('Custom tool supportedDisplayModes must be a non-empty array of valid display modes');
    }
  }
  if (tool.validator !== undefined && typeof tool.validator !== 'function') {
    throw new Error('Custom tool validator must be a function');
  }
  if (tool.groups !== undefined) {
    if (!Array.isArray(tool.groups)) {
      throw new Error('Custom tool groups must be an array');
    }
    const seen = new Set<string>();
    for (const group of tool.groups) {
      if (isRecord(group) && Array.isArray(group.fields)) {
        for (const field of group.fields) {
          if (isRecord(field) && typeof field.key === 'string' && field.key.trim()) {
            if (seen.has(field.key)) {
              throw new Error(`Custom tool field key is duplicated: ${field.key}`);
            }
            seen.add(field.key);
          }
        }
      }
    }
    for (const group of tool.groups) {
      if (!isRecord(group) || typeof group.title !== 'string' || !Array.isArray(group.fields)) {
        throw new Error('Custom tool groups must have a title and a fields array');
      }
      if (group.collapsed !== undefined && typeof group.collapsed !== 'boolean') {
        throw new Error('Custom tool group collapsed must be a boolean');
      }
      if (group.position !== undefined && (typeof group.position !== 'number' || !Number.isFinite(group.position))) {
        throw new Error('Custom tool group position must be a number');
      }
      for (const field of group.fields) {
        if (!isRecord(field) || typeof field.key !== 'string' || !field.key.trim()) {
          throw new Error('Custom tool field key must be a non-empty string');
        }
        if (typeof field.label !== 'string') {
          throw new Error(`Custom tool field label must be a string: ${field.key}`);
        }
        if (typeof field.type !== 'string' || !FIELD_TYPES.has(field.type)) {
          throw new Error(`Custom tool field type is not supported: ${String(field.type)}`);
        }
        if (field.required !== undefined && typeof field.required !== 'boolean') {
          throw new Error(`Custom tool field required must be a boolean: ${field.key}`);
        }
        if (field.min !== undefined && (typeof field.min !== 'number' || !Number.isFinite(field.min))) {
          throw new Error(`Custom tool field min must be a number: ${field.key}`);
        }
        if (field.max !== undefined && (typeof field.max !== 'number' || !Number.isFinite(field.max))) {
          throw new Error(`Custom tool field max must be a number: ${field.key}`);
        }
        if (field.options !== undefined) {
          if (!Array.isArray(field.options)) {
            throw new Error(`Custom tool field options must be an array: ${field.key}`);
          }
          for (const option of field.options) {
            const valid =
              typeof option === 'string' ||
              (isRecord(option) && typeof option.label === 'string' && typeof option.value === 'string');
            if (!valid) {
              throw new Error(`Custom tool field option is invalid: ${field.key}`);
            }
          }
        }
      }
    }
  }
}

export function applyCustomFieldDefaults(
  tool: CustomToolDefinition,
  data: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...data };
  for (const field of customToolFields(tool)) {
    if ((!(field.key in result) || result[field.key] === undefined) && field.defaultValue !== undefined) {
      result[field.key] = structuredClone(field.defaultValue);
    }
  }
  return result;
}

function fieldIssues(tool: CustomToolDefinition, block: CustomBlock): CustomToolValidationIssue[] {
  const issues: CustomToolValidationIssue[] = [];
  for (const field of customToolFields(tool)) {
    const value = block.data[field.key];
    const missing = value === undefined || value === null || value === '';
    if (missing) {
      if (field.required) {
        issues.push({
          code: 'custom-field-required',
          severity: 'error',
          message: `${field.label} is required`,
        });
      }
      continue;
    }
    const invalid = (message: string) =>
      issues.push({ code: 'custom-field-invalid', severity: 'error', message });
    switch (field.type) {
      case 'text':
      case 'textarea':
      case 'color':
        if (typeof value !== 'string') invalid(`${field.label} must be a string`);
        break;
      case 'select': {
        if (typeof value !== 'string') {
          invalid(`${field.label} must be a string`);
          break;
        }
        const options = customFieldOptions(field);
        if (options.length > 0 && !options.some((option) => option.value === value)) {
          invalid(`${field.label} must be one of the allowed options`);
        }
        break;
      }
      case 'number':
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          invalid(`${field.label} must be a number`);
        } else if (field.min !== undefined && value < field.min) {
          invalid(`${field.label} must be at least ${field.min}`);
        } else if (field.max !== undefined && value > field.max) {
          invalid(`${field.label} must be at most ${field.max}`);
        }
        break;
      case 'boolean':
        if (typeof value !== 'boolean') invalid(`${field.label} must be true or false`);
        break;
    }
  }
  return issues;
}

function normalizeIssue(
  issue: string | CustomToolValidationIssue,
  fallbackCode = 'custom-invalid',
): CustomToolValidationIssue | null {
  if (typeof issue === 'string') {
    const message = issue.trim();
    return message ? { code: fallbackCode, severity: 'error', message } : null;
  }
  if (!isRecord(issue) || typeof issue.message !== 'string' || !issue.message.trim()) return null;
  const severity: AuditSeverity =
    issue.severity === 'error' || issue.severity === 'warning' || issue.severity === 'info'
      ? issue.severity
      : 'error';
  return {
    code: typeof issue.code === 'string' && issue.code ? issue.code : fallbackCode,
    severity,
    message: issue.message,
  };
}

function runToolValidator(tool: CustomToolDefinition, block: CustomBlock): CustomToolValidationIssue[] {
  if (!tool.validator) return [];
  try {
    const result = tool.validator(block);
    if (result === null || result === undefined) return [];
    if (typeof result === 'string') {
      const issue = normalizeIssue(result);
      return issue ? [issue] : [];
    }
    if (Array.isArray(result)) {
      return result
        .map((item) => normalizeIssue(item as string | CustomToolValidationIssue))
        .filter((item): item is CustomToolValidationIssue => item !== null);
    }
    if (isRecord(result)) {
      const issue = normalizeIssue(result as unknown as CustomToolValidationIssue);
      return issue ? [issue] : [];
    }
  } catch (error) {
    return [
      {
        code: 'custom-validator-error',
        severity: 'error',
        message: error instanceof Error ? error.message : String(error),
      },
    ];
  }
  return [];
}

export function customBlockAuditIssues(
  block: CustomBlock,
  tool: CustomToolDefinition,
  mode: DisplayMode,
  location: Pick<AuditIssue, 'rowId' | 'columnId' | 'blockId'>,
): AuditIssue[] {
  const issues: CustomToolValidationIssue[] = [];
  if (!customToolSupportsDisplayMode(tool, mode)) {
    issues.push({
      code: 'custom-unsupported-display',
      severity: 'warning',
      message: `Custom block "${block.label}" does not support ${mode} display mode`,
    });
  }
  issues.push(...fieldIssues(tool, block), ...runToolValidator(tool, block));
  return issues.map((issue) => ({
    code: issue.code ?? 'custom-invalid',
    severity: issue.severity ?? 'error',
    message: issue.message,
    ...location,
  }));
}

export function isBlockAllowedInDisplayMode(
  block: Block,
  options: { customTools?: CustomToolDefinition[]; displayMode?: DisplayMode },
): boolean {
  if (block.type !== 'custom') return true;
  const tool = options.customTools?.find((item) => item.name === block.name);
  if (!tool) return true;
  return customToolSupportsDisplayMode(tool, options.displayMode ?? 'email');
}
