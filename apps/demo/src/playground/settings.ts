import {
  validateDesignRestrictions,
  type BuiltInBlockType,
  type Design,
  type EditorConfiguration,
  type EditorRestrictions,
} from '@openmailbuilder/core';

export const BLOCK_TYPES: readonly BuiltInBlockType[] = [
  'text',
  'image',
  'button',
  'divider',
  'spacer',
  'html',
  'menu',
  'table',
  'countdown',
  'cards',
  'social',
  'video',
];
export const THEMES = ['light', 'dark', 'auto'] as const;
export const LOCALES = ['en', 'es', 'en-XA'] as const;
export const DIRECTIONS = ['auto', 'ltr', 'rtl'] as const;
export const FONTS = [
  'Arial, Helvetica, sans-serif',
  'Georgia, serif',
  'Verdana, sans-serif',
  '"Courier New", monospace',
] as const;

export interface PlaygroundSettings {
  theme: (typeof THEMES)[number];
  locale: (typeof LOCALES)[number];
  direction: (typeof DIRECTIONS)[number];
  /** Empty strings and `null` mean "leave the editor's default". */
  accentColor: string;
  brandName: string;
  primaryColor: string;
  fontFamily: '' | (typeof FONTS)[number];
  buttonRadius: number | null;
  contentWidth: number | null;
  blocks: BuiltInBlockType[] | null;
  maxRows: number | null;
  imageUpload: boolean;
}

export const DEFAULT_SETTINGS: PlaygroundSettings = {
  theme: 'light',
  locale: 'en',
  direction: 'auto',
  accentColor: '',
  brandName: '',
  primaryColor: '',
  fontFamily: '',
  buttonRadius: null,
  contentWidth: null,
  blocks: null,
  maxRows: null,
  imageUpload: true,
};

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function color(value: string | null): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : '';
}

function integer(value: string | null, min: number, max: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

/** Read settings from a URL hash. The hash is untrusted, so everything is allow-listed. */
export function parseSettings(hash: string): PlaygroundSettings {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const requested = (params.get('blocks') ?? '').split(',');
  const blocks = BLOCK_TYPES.filter((type) => requested.includes(type));
  return {
    theme: oneOf(params.get('theme'), THEMES, DEFAULT_SETTINGS.theme),
    locale: oneOf(params.get('locale'), LOCALES, DEFAULT_SETTINGS.locale),
    direction: oneOf(params.get('direction'), DIRECTIONS, DEFAULT_SETTINGS.direction),
    accentColor: color(params.get('accent')),
    brandName: (params.get('name') ?? '').slice(0, 40),
    primaryColor: color(params.get('primary')),
    fontFamily: oneOf<PlaygroundSettings['fontFamily']>(params.get('font'), ['', ...FONTS], ''),
    buttonRadius: integer(params.get('radius'), 0, 40),
    contentWidth: integer(params.get('width'), 320, 900),
    blocks: blocks.length && blocks.length < BLOCK_TYPES.length ? blocks : null,
    maxRows: integer(params.get('rows'), 1, 50),
    imageUpload: params.get('upload') !== 'off',
  };
}

export function serializeSettings(settings: PlaygroundSettings): string {
  const entries: [string, string | number | null, string | number | null][] = [
    ['theme', settings.theme, DEFAULT_SETTINGS.theme],
    ['locale', settings.locale, DEFAULT_SETTINGS.locale],
    ['direction', settings.direction, DEFAULT_SETTINGS.direction],
    ['accent', settings.accentColor, ''],
    ['name', settings.brandName, ''],
    ['primary', settings.primaryColor, ''],
    ['font', settings.fontFamily, ''],
    ['radius', settings.buttonRadius, null],
    ['width', settings.contentWidth, null],
    ['blocks', settings.blocks?.join(',') ?? null, null],
    ['rows', settings.maxRows, null],
    ['upload', settings.imageUpload ? null : 'off', null],
  ];
  const params = new URLSearchParams();
  for (const [key, value, fallback] of entries) {
    if (value !== fallback && value !== null) params.set(key, String(value));
  }
  return params.toString();
}

/** Drop unset keys, and whole groups that end up empty. */
function compact<T extends object>(group: T): T | undefined {
  const entries = Object.entries(group).filter(([, value]) => value !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}

export function toConfig(settings: PlaygroundSettings): EditorConfiguration {
  return (
    compact<EditorConfiguration>({
      theme: settings.theme === 'light' ? undefined : settings.theme,
      localization: compact({
        locale: settings.locale === 'en' ? undefined : settings.locale,
        direction: settings.direction === 'auto' ? undefined : settings.direction,
      }),
      branding: compact({
        name: settings.brandName || undefined,
        accentColor: settings.accentColor || undefined,
      }),
      brandKit: compact({
        primaryColor: settings.primaryColor || undefined,
        fontFamily: settings.fontFamily || undefined,
        buttonBorderRadius: settings.buttonRadius ?? undefined,
        contentWidth: settings.contentWidth ?? undefined,
      }),
      restrictions: compact({
        allowedBlocks: settings.blocks ? [...settings.blocks] : undefined,
        maxRows: settings.maxRows ?? undefined,
        allowImageUpload: settings.imageUpload ? undefined : false,
      }),
    }) ?? {}
  );
}

export function toSnippet(settings: PlaygroundSettings): string {
  const config = toConfig(settings);
  // `<` is escaped so typed text can never close the script element.
  const literal = JSON.stringify(config, null, 2).replace(/</g, '\\u003c').replace(/\n/g, '\n  ');
  const options = Object.keys(config).length ? `{\n  config: ${literal},\n}` : '';
  return [
    '<script setup lang="ts">',
    "import { EmailEditor, createBrowserEditor } from '@openmailbuilder/vue';",
    "import '@openmailbuilder/vue/style.css';",
    '',
    `const editor = createBrowserEditor(${options});`,
    '</script>',
    '',
    '<template>',
    '  <EmailEditor :editor="editor" />',
    '</template>',
    '',
  ].join('\n');
}

/** A copy of the design that satisfies the restrictions, and how many items were dropped. */
export function fitDesign(
  design: Design,
  restrictions: EditorRestrictions,
): { design: Design; removed: number } {
  const next = structuredClone(design);
  let removed = 0;
  if (restrictions.maxRows !== undefined && next.rows.length > restrictions.maxRows) {
    removed += next.rows.length - restrictions.maxRows;
    next.rows = next.rows.slice(0, restrictions.maxRows);
  }
  const allowed = restrictions.allowedBlocks;
  if (allowed) {
    for (const column of next.rows.flatMap((row) => row.columns)) {
      const kept = column.blocks.filter((block) => allowed.includes(block.type));
      removed += column.blocks.length - kept.length;
      column.blocks = kept;
    }
  }
  const [issue] = validateDesignRestrictions(next, restrictions);
  if (issue) throw new Error(issue);
  return { design: next, removed };
}
