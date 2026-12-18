import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../src/style.css'), 'utf8');

function extractTokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`Missing selector ${selector}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const block = css.slice(open + 1, close);
  const tokens: Record<string, string> = {};
  for (const match of block.matchAll(/(--omb-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g)) {
    tokens[match[1]!] = match[2]!;
  }
  return tokens;
}

function luminance(hex: string): number {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized;
  const channels = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const light = extractTokens('.omb-shell {');
const dark = { ...light, ...extractTokens('.omb-shell.is-theme-dark {') };

const textPairs: Array<[string, string]> = [
  ['--omb-ink', '--omb-surface'],
  ['--omb-ink', '--omb-bg'],
  ['--omb-ink', '--omb-surface-muted'],
  ['--omb-ink', '--omb-surface-subtle'],
  ['--omb-ink', '--omb-surface-accent'],
  ['--omb-ink-soft', '--omb-surface'],
  ['--omb-ink-soft', '--omb-surface-muted'],
  ['--omb-ink-soft', '--omb-surface-subtle'],
  ['--omb-muted', '--omb-surface'],
  ['--omb-muted', '--omb-surface-muted'],
  ['--omb-muted', '--omb-bg'],
  ['--omb-accent', '--omb-surface'],
  ['--omb-accent', '--omb-bg'],
  ['--omb-accent', '--omb-surface-accent'],
  ['--omb-accent-ink', '--omb-accent-solid'],
  ['--omb-danger-strong', '--omb-surface'],
  ['--omb-danger-strong', '--omb-danger-bg'],
  ['--omb-warning-text', '--omb-warning-soft'],
  ['--omb-info-text', '--omb-surface'],
  ['--omb-code-ink', '--omb-code-bg'],
];

describe('theme contrast tokens', () => {
  for (const [name, tokens] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    it.each(textPairs)(`${name}: %s on %s meets WCAG AA`, (foreground, background) => {
      const fg = tokens[foreground];
      const bg = tokens[background];
      expect(fg, `missing ${foreground}`).toBeTruthy();
      expect(bg, `missing ${background}`).toBeTruthy();
      expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
