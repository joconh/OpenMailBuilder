export interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const FALLBACK_COLOR: ParsedColor = { r: 255, g: 255, b: 255, a: 1 };

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function parseAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) return clamp(Number.parseFloat(trimmed) / 100, 0, 1);
  return clamp(Number.parseFloat(trimmed), 0, 1);
}

export function parseCssColor(value: string | undefined): ParsedColor {
  if (!value) return { ...FALLBACK_COLOR };
  const raw = value.trim().toLowerCase();
  if (!raw) return { ...FALLBACK_COLOR };
  if (raw === 'transparent') return { r: 255, g: 255, b: 255, a: 0 };

  const hex = /^#([0-9a-f]{3,8})$/.exec(raw);
  if (hex) {
    const digits = hex[1]!;
    if (digits.length === 3 || digits.length === 4) {
      return {
        r: Number.parseInt(digits[0]! + digits[0]!, 16),
        g: Number.parseInt(digits[1]! + digits[1]!, 16),
        b: Number.parseInt(digits[2]! + digits[2]!, 16),
        a: digits.length === 4 ? Number.parseInt(digits[3]! + digits[3]!, 16) / 255 : 1,
      };
    }
    if (digits.length === 6 || digits.length === 8) {
      return {
        r: Number.parseInt(digits.slice(0, 2), 16),
        g: Number.parseInt(digits.slice(2, 4), 16),
        b: Number.parseInt(digits.slice(4, 6), 16),
        a: digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
      };
    }
    return { ...FALLBACK_COLOR };
  }

  const rgb = /^rgba?\(\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)(?:\s*[,/]\s*(-?[\d.]+%?))?\s*\)$/i.exec(raw);
  if (rgb) {
    return {
      r: clamp(Number.parseFloat(rgb[1]!), 0, 255),
      g: clamp(Number.parseFloat(rgb[2]!), 0, 255),
      b: clamp(Number.parseFloat(rgb[3]!), 0, 255),
      a: parseAlpha(rgb[4]),
    };
  }
  return { ...FALLBACK_COLOR };
}

export function colorToHex(color: ParsedColor): string {
  const toHex = (channel: number) =>
    Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0');
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}

export function formatCssColor(color: ParsedColor): string {
  const r = Math.round(clamp(color.r, 0, 255));
  const g = Math.round(clamp(color.g, 0, 255));
  const b = Math.round(clamp(color.b, 0, 255));
  const alpha = clamp(color.a, 0, 1);
  if (alpha >= 0.995) return colorToHex({ r, g, b, a: 1 });
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(2))})`;
}
