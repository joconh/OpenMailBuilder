import { applyBrandToBlock, applyBrandToDesign, applyBrandToRow, DEFAULT_BRAND_KIT, resolveBrandKit } from './brand.js';
import type {
  Block,
  BodySettings,
  BrandKit,
  BuiltInBlockType,
  Design,
  EditorConfiguration,
  EditorDefaults,
  EditorFont,
  EditorFontInput,
  EditorLocalization,
  EditorMessages,
  EditorRestrictions,
  EditorTheme,
  ResolvedEditorConfiguration,
  Row,
} from './types.js';

export const DEFAULT_EDITOR_FONTS: EditorFont[] = [
  { name: 'Arial, Helvetica, sans-serif', family: 'Arial, Helvetica, sans-serif' },
  { name: 'Georgia, "Times New Roman", serif', family: 'Georgia, "Times New Roman", serif' },
  { name: 'Tahoma, Verdana, Segoe UI, sans-serif', family: 'Tahoma, Verdana, Segoe UI, sans-serif' },
  { name: 'Verdana, Geneva, sans-serif', family: 'Verdana, Geneva, sans-serif' },
  { name: 'Trebuchet MS, Helvetica, sans-serif', family: 'Trebuchet MS, Helvetica, sans-serif' },
  { name: '"Courier New", Courier, monospace', family: '"Courier New", Courier, monospace' },
];

const MESSAGES_EN: EditorMessages = {
  blocks: 'Blocks',
  rows: 'Rows',
  history: 'History',
  saved: 'Saved',
  templates: 'Templates',
  audit: 'Audit',
  undo: 'Undo',
  redo: 'Redo',
  desktop: 'Desktop',
  mobile: 'Mobile',
  preview: 'Preview',
  sendTest: 'Send test',
  exportHtml: 'Export HTML',
  plainText: 'Plain text',
  json: 'JSON',
  import: 'Import',
  save: 'Save',
  load: 'Load',
  new: 'New',
  blocksTitle: 'Blocks',
  blocksHint: 'Click to insert or drag onto the canvas.',
  layouts: 'Layouts',
  emailSettings: 'Email settings',
  savedTitle: 'Saved rows & blocks',
  savedBlocksTitle: 'Saved blocks',
  savedRowsTitle: 'Saved rows',
  templatesTitle: 'Templates',
  auditTitle: 'Content audit',
  historyTitle: 'Version history',
  exportOptions: 'Export options',
  minifyOption: 'Minify',
  inlineStylesOption: 'Inline styles',
  includePlainTextOption: 'Include plain text',
  searchOutput: 'Search output',
  wrapLines: 'Wrap lines',
  searchMatches: 'Search matches',
  previousMatch: 'Previous match',
  nextMatch: 'Next match',
  noMatches: '0 matches',
  matchOf: 'of',
  copyHtml: 'Copy HTML',
  copyText: 'Copy text',
  copyJson: 'Copy JSON',
  downloadHtml: 'Download .html',
  downloadEml: 'Download .eml',
  downloadText: 'Download .txt',
  downloadJson: 'Download .json',
  close: 'Close',
  exportedHtml: 'Exported HTML',
  plainTextVersion: 'Plain-text version',
  designJson: 'Design JSON',
  exportHtmlHint: 'Table-based HTML ready for your email provider. Merge tags are preserved.',
  exportTextHint: 'Plain-text alternative for multipart emails. Merge tags are preserved.',
  includePlainTextHint: 'Multipart/alternative MIME message with text/plain and text/html parts.',
  importTitle: 'Import design JSON',
  importHint: 'Paste a design JSON document or choose a file.',
  importFileLabel: 'Choose design JSON file',
  importInputLabel: 'Design JSON to import',
  importSchemaGuide: 'Schema guide',
  importSchemaHint: 'Use schemaVersion 1 with body, rows and mergeTags. Supported blocks: text, image, button, divider, spacer, html, social, video, menu, table and custom tools.',
  importPreviewTitle: 'Import preview',
  importPreviewFrameTitle: 'Imported design preview',
  importValid: 'Valid design',
  importInvalid: 'Invalid design',
  importApply: 'Import design',
  cancel: 'Cancel',
  lineLabel: 'Line',
  columnLabel: 'Column',
  schemaVersionLabel: 'Schema version',
  rowsSummary: 'Rows',
  columnsSummary: 'Columns',
  blocksSummary: 'Blocks',
  bytesSummary: 'Bytes',
  unreadableFile: 'Could not read file',
  invalidDesignJson: 'Invalid design JSON',
};

const MESSAGES_ES: Partial<EditorMessages> = {
  blocks: 'Bloques',
  rows: 'Filas',
  history: 'Historial',
  saved: 'Guardados',
  templates: 'Plantillas',
  audit: 'Auditoría',
  undo: 'Deshacer',
  redo: 'Rehacer',
  desktop: 'Escritorio',
  mobile: 'Móvil',
  preview: 'Vista previa',
  sendTest: 'Enviar prueba',
  exportHtml: 'Exportar HTML',
  plainText: 'Texto plano',
  json: 'JSON',
  import: 'Importar',
  save: 'Guardar',
  load: 'Cargar',
  new: 'Nuevo',
  blocksTitle: 'Bloques',
  blocksHint: 'Haz clic para insertar o arrastra al lienzo.',
  layouts: 'Diseños',
  emailSettings: 'Ajustes del correo',
  savedTitle: 'Filas y bloques guardados',
  savedBlocksTitle: 'Bloques guardados',
  savedRowsTitle: 'Filas guardadas',
  templatesTitle: 'Plantillas',
  auditTitle: 'Auditoría de contenido',
  historyTitle: 'Historial de versiones',
  exportOptions: 'Opciones de exportación',
  minifyOption: 'Minificar',
  inlineStylesOption: 'Estilos en línea',
  includePlainTextOption: 'Incluir texto plano',
  searchOutput: 'Buscar en la salida',
  wrapLines: 'Ajustar líneas',
  searchMatches: 'Coincidencias de búsqueda',
  previousMatch: 'Coincidencia anterior',
  nextMatch: 'Coincidencia siguiente',
  noMatches: '0 coincidencias',
  matchOf: 'de',
  copyHtml: 'Copiar HTML',
  copyText: 'Copiar texto',
  copyJson: 'Copiar JSON',
  downloadHtml: 'Descargar .html',
  downloadEml: 'Descargar .eml',
  downloadText: 'Descargar .txt',
  downloadJson: 'Descargar .json',
  close: 'Cerrar',
  exportedHtml: 'HTML exportado',
  plainTextVersion: 'Versión en texto plano',
  designJson: 'JSON del diseño',
  exportHtmlHint: 'HTML basado en tablas listo para tu proveedor de correo. Las etiquetas de combinación se conservan.',
  exportTextHint: 'Alternativa en texto plano para correos multiparte. Las etiquetas de combinación se conservan.',
  includePlainTextHint: 'Mensaje MIME multipart/alternative con partes text/plain y text/html.',
  importTitle: 'Importar JSON de diseño',
  importHint: 'Pega un documento JSON de diseño o elige un archivo.',
  importFileLabel: 'Elegir archivo JSON de diseño',
  importInputLabel: 'JSON de diseño para importar',
  importSchemaGuide: 'Guía del esquema',
  importSchemaHint: 'Usa schemaVersion 1 con body, rows y mergeTags. Bloques compatibles: text, image, button, divider, spacer, html, social, video, menu, table y herramientas personalizadas.',
  importPreviewTitle: 'Vista previa de importación',
  importPreviewFrameTitle: 'Vista previa del diseño importado',
  importValid: 'Diseño válido',
  importInvalid: 'Diseño no válido',
  importApply: 'Importar diseño',
  cancel: 'Cancelar',
  lineLabel: 'Línea',
  columnLabel: 'Columna',
  schemaVersionLabel: 'Versión del esquema',
  rowsSummary: 'Filas',
  columnsSummary: 'Columnas',
  blocksSummary: 'Bloques',
  bytesSummary: 'Bytes',
  unreadableFile: 'No se pudo leer el archivo',
  invalidDesignJson: 'JSON de diseño no válido',
};

const BUILT_IN_MESSAGES: Record<string, Partial<EditorMessages>> = {
  en: MESSAGES_EN,
  es: MESSAGES_ES,
};

const THEMES: EditorTheme[] = ['light', 'dark', 'auto'];

function clone<T>(value: T): T {
  return structuredClone(value);
}

function normalizeFonts(input: EditorFontInput[] | undefined): EditorFont[] {
  const custom = (input ?? []).map((font) => {
    if (typeof font === 'string') return { name: font, family: font };
    return { name: font.name || font.family, family: font.family };
  });
  const seen = new Set<string>();
  const result: EditorFont[] = [];
  for (const font of [...custom, ...DEFAULT_EDITOR_FONTS]) {
    if (!font.family || seen.has(font.family)) continue;
    seen.add(font.family);
    result.push(font);
  }
  return result;
}

export function resolveEditorMessages(localization: EditorLocalization = {}): {
  locale: string;
  messages: EditorMessages;
} {
  const locale = localization.locale?.trim() || 'en';
  const dictionary = localization.dictionaries?.[locale] ?? BUILT_IN_MESSAGES[locale] ?? {};
  return {
    locale,
    messages: {
      ...MESSAGES_EN,
      ...(dictionary as Partial<EditorMessages>),
      ...(localization.messages ?? {}),
    },
  };
}

export function resolveEditorConfiguration(config: EditorConfiguration = {}): ResolvedEditorConfiguration {
  const { locale, messages } = resolveEditorMessages(config.localization);
  const theme = config.theme && THEMES.includes(config.theme) ? config.theme : 'light';
  return {
    theme,
    branding: clone(config.branding ?? {}),
    fonts: normalizeFonts(config.fonts),
    colorGroups: clone(config.colorGroups ?? []).map((group) => ({
      name: group.name,
      colors: [...group.colors],
    })),
    locale,
    messages,
    restrictions: clone(config.restrictions ?? {}),
    defaults: clone(config.defaults ?? {}),
    brandKit: resolveBrandKit(
      config.defaults?.brandKit as Partial<BrandKit> | undefined,
      config.brandKit as Partial<BrandKit> | undefined,
    ),
  };
}

export function applyDesignDefaults(
  design: Design,
  defaults: EditorDefaults = {},
  brand: BrandKit = DEFAULT_BRAND_KIT,
): Design {
  const next = applyBrandToDesign(design, brand);
  if (defaults.body) next.body = { ...next.body, ...clone(defaults.body) } as BodySettings;
  return next;
}

export function applyRowDefaults(
  row: Row,
  defaults: EditorDefaults = {},
  brand: BrandKit = DEFAULT_BRAND_KIT,
): Row {
  const next = applyBrandToRow(row, brand);
  if (!defaults.row) return next;
  return {
    ...next,
    ...clone(defaults.row),
    id: next.id,
    columns: next.columns,
  } as Row;
}

export function applyBlockDefaults(
  block: Block,
  defaults: EditorDefaults = {},
  brand: BrandKit = DEFAULT_BRAND_KIT,
): Block {
  const next = applyBrandToBlock(block, brand);
  const patch = defaults.blocks?.[block.type as BuiltInBlockType] as
    | Partial<Block>
    | undefined;
  if (!patch) return next;
  return {
    ...next,
    ...clone(patch),
    id: next.id,
    type: next.type,
  } as Block;
}

export function blockTypeKey(block: Block): string {
  return block.type === 'custom' ? `custom:${block.name}` : block.type;
}

export function isBlockTypeAllowed(
  restrictions: EditorRestrictions | undefined,
  type: string,
): boolean {
  if (!restrictions) return true;
  if (type.startsWith('custom:')) {
    if (restrictions.allowCustomTools === false) return false;
    const name = type.slice('custom:'.length);
    if (!restrictions.allowedBlocks) return true;
    return (
      restrictions.allowedBlocks.includes(type) ||
      restrictions.allowedBlocks.includes('custom') ||
      restrictions.allowedBlocks.includes(name)
    );
  }
  if (!restrictions.allowedBlocks) return true;
  return restrictions.allowedBlocks.includes(type);
}

export function validateDesignRestrictions(
  design: Design,
  restrictions: EditorRestrictions = {},
): string[] {
  const issues: string[] = [];
  if (restrictions.maxRows !== undefined && design.rows.length > restrictions.maxRows) {
    issues.push(`Row limit reached (max ${restrictions.maxRows})`);
  }
  for (const row of design.rows) {
    for (const column of row.columns) {
      if (
        restrictions.maxBlocksPerColumn !== undefined &&
        column.blocks.length > restrictions.maxBlocksPerColumn
      ) {
        issues.push(
          `Column block limit reached (max ${restrictions.maxBlocksPerColumn})`,
        );
      }
      for (const block of column.blocks) {
        if (block.type === 'custom' && restrictions.allowCustomTools === false) {
          issues.push('Custom tools are not allowed');
          continue;
        }
        const type = blockTypeKey(block);
        if (!isBlockTypeAllowed(restrictions, type)) {
          issues.push(`Block type not allowed: ${type}`);
        }
      }
    }
  }
  return issues;
}

