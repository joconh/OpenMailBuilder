import { describe, expect, it } from 'vitest';
import {
  CONTENT_NAME_MAX_LENGTH,
  Editor,
  cleanContentName,
  validateContentName,
  type SavedBlock,
  type SavedBlockStorePort,
  type SavedRow,
  type SavedRowStorePort,
  type Template,
  type TemplateStorePort,
} from '../src/index.js';

function rowsStore(): SavedRowStorePort & { rows: SavedRow[] } {
  const rows: SavedRow[] = [];
  return {
    rows,
    async list() {
      return [...rows];
    },
    async save(row) {
      const index = rows.findIndex((item) => item.id === row.id);
      if (index >= 0) rows[index] = row;
      else rows.push(row);
    },
    async remove(id) {
      const index = rows.findIndex((item) => item.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

function blocksStore(): SavedBlockStorePort & { blocks: SavedBlock[] } {
  const blocks: SavedBlock[] = [];
  return {
    blocks,
    async list() {
      return [...blocks];
    },
    async save(block) {
      const index = blocks.findIndex((item) => item.id === block.id);
      if (index >= 0) blocks[index] = block;
      else blocks.push(block);
    },
    async remove(id) {
      const index = blocks.findIndex((item) => item.id === id);
      if (index >= 0) blocks.splice(index, 1);
    },
  };
}

function templatesStore(): TemplateStorePort & { templates: Template[] } {
  const templates: Template[] = [];
  return {
    templates,
    async list() {
      return [...templates];
    },
    async save(template) {
      const index = templates.findIndex((item) => item.id === template.id);
      if (index >= 0) templates[index] = template;
      else templates.push(template);
    },
    async remove(id) {
      const index = templates.findIndex((item) => item.id === id);
      if (index >= 0) templates.splice(index, 1);
    },
  };
}

function makeEditor(extra: Record<string, unknown> = {}) {
  let n = 0;
  return new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    now: () => 7000,
    ...extra,
  });
}

describe('saved content naming helpers', () => {
  it('validates required and bounded names per content kind', () => {
    expect(validateContentName('Hero', 'row')).toBeNull();
    expect(validateContentName('  ', 'row')).toBe('Row name is required');
    expect(validateContentName(' ', 'block')).toBe('Block name is required');
    expect(validateContentName('', 'template')).toBe('Template name is required');
    expect(validateContentName('x'.repeat(CONTENT_NAME_MAX_LENGTH), 'template')).toBeNull();
    expect(validateContentName('x'.repeat(CONTENT_NAME_MAX_LENGTH + 1), 'block')).toBe(
      'Block name must be 120 characters or fewer',
    );
    expect(validateContentName('x'.repeat(CONTENT_NAME_MAX_LENGTH + 1))).toBe(
      'Template name must be 120 characters or fewer',
    );
  });

  it('cleans names with trimming, fallback and length capping', () => {
    expect(cleanContentName('  Launch  ')).toBe('Launch');
    expect(cleanContentName('   ', 'Fallback')).toBe('Fallback');
    expect(cleanContentName('   ', '   ')).toBe('Untitled');
    expect(cleanContentName('x'.repeat(200))).toHaveLength(CONTENT_NAME_MAX_LENGTH);
  });
});

describe('saved rows and blocks manager APIs', () => {
  it('renames and duplicates saved rows with validation', async () => {
    const store = rowsStore();
    const editor = makeEditor({ savedRowStore: store });
    const row = editor.addRow(2);
    const saved = await editor.saveRow('Hero', row.id);
    expect(saved.name).toBe('Hero');

    const renamed = await editor.renameSavedRow(saved.id, '  Header  ');
    expect(renamed.name).toBe('Header');
    expect((await editor.listSavedRows())[0]!.name).toBe('Header');

    const copy = await editor.duplicateSavedRow(saved.id);
    expect(copy.name).toBe('Header (copy)');
    expect(copy.id).not.toBe(saved.id);
    expect(copy.row).toEqual(saved.row);
    expect(store.rows).toHaveLength(2);

    const explicit = await editor.duplicateSavedRow(saved.id, 'Custom copy');
    expect(explicit.name).toBe('Custom copy');

    await expect(editor.renameSavedRow(saved.id, '  ')).rejects.toThrow('Row name is required');
    await expect(editor.duplicateSavedRow(saved.id, '')).rejects.toThrow('Row name is required');
    await expect(editor.renameSavedRow('missing', 'Name')).rejects.toThrow(
      'Saved row not found: missing',
    );
    await expect(editor.duplicateSavedRow('missing')).rejects.toThrow(
      'Saved row not found: missing',
    );
    await expect(editor.saveRow('x'.repeat(121), row.id)).rejects.toThrow(
      'Row name must be 120 characters or fewer',
    );
  });

  it('renames and duplicates saved blocks with validation', async () => {
    const store = blocksStore();
    const editor = makeEditor({ savedBlockStore: store });
    const row = editor.addRow(1);
    const block = editor.addBlock('text', { rowId: row.id, columnId: row.columns[0]!.id });
    const saved = await editor.saveBlock('Intro', block.id);
    expect(saved.name).toBe('Intro');

    const renamed = await editor.renameSavedBlock(saved.id, 'Opening paragraph');
    expect(renamed.name).toBe('Opening paragraph');

    const copy = await editor.duplicateSavedBlock(saved.id);
    expect(copy.name).toBe('Opening paragraph (copy)');
    expect(copy.block).toEqual(saved.block);
    expect(copy.id).not.toBe(saved.id);
    expect(store.blocks).toHaveLength(2);

    const explicit = await editor.duplicateSavedBlock(saved.id, 'Alternate');
    expect(explicit.name).toBe('Alternate');

    await expect(editor.renameSavedBlock(saved.id, '')).rejects.toThrow('Block name is required');
    await expect(editor.duplicateSavedBlock(saved.id, ' ')).rejects.toThrow(
      'Block name is required',
    );
    await expect(editor.renameSavedBlock('missing', 'Name')).rejects.toThrow(
      'Saved block not found: missing',
    );
    await expect(editor.duplicateSavedBlock('missing')).rejects.toThrow(
      'Saved block not found: missing',
    );
    await expect(editor.saveBlock('x'.repeat(121), block.id)).rejects.toThrow(
      'Block name must be 120 characters or fewer',
    );
  });
});

describe('template manager APIs', () => {
  it('renames, duplicates and validates custom templates', async () => {
    const store = templatesStore();
    const editor = makeEditor({ templateStore: store });
    editor.addRow(1);
    const saved = await editor.saveTemplate('My layout');
    expect(saved.name).toBe('My layout');

    const renamed = await editor.renameTemplate(saved.id, '  Client launch  ');
    expect(renamed.name).toBe('Client launch');
    expect((await store.list())[0]!.name).toBe('Client launch');

    const copy = await editor.duplicateTemplate(saved.id);
    expect(copy.name).toBe('Client launch (copy)');
    expect(copy.design.name).toBe('Client launch (copy)');
    expect(copy.id).not.toBe(saved.id);
    expect(store.templates).toHaveLength(2);

    const explicit = await editor.duplicateTemplate(saved.id, 'Campaign copy');
    expect(explicit.name).toBe('Campaign copy');
    expect(explicit.design.name).toBe('Campaign copy');

    await expect(editor.renameTemplate(saved.id, '  ')).rejects.toThrow(
      'Template name is required',
    );
    await expect(editor.duplicateTemplate(saved.id, '')).rejects.toThrow(
      'Template name is required',
    );
    await expect(editor.renameTemplate('missing', 'Name')).rejects.toThrow(
      'Template not found: missing',
    );
    await expect(editor.duplicateTemplate('missing')).rejects.toThrow(
      'Template not found: missing',
    );
    await expect(editor.saveTemplate('x'.repeat(121))).rejects.toThrow(
      'Template name must be 120 characters or fewer',
    );
  });

  it('protects starters from rename but allows duplicating them', async () => {
    const store = templatesStore();
    const editor = makeEditor({ templateStore: store });
    await expect(editor.renameTemplate('starter-welcome', 'Changed')).rejects.toThrow(
      'Built-in templates cannot be modified',
    );
    const copy = await editor.duplicateTemplate('starter-welcome');
    expect(copy.name).toBe('Welcome email (copy)');
    expect(copy.design.name).toBe('Welcome email (copy)');
    expect(copy.builtIn).toBeUndefined();
    expect(copy.description).toContain('onboarding');
    expect(store.templates).toHaveLength(1);
    expect((await editor.listTemplates()).filter((item) => item.builtIn)).toHaveLength(3);
  });
});
