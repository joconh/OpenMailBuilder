import { readdirSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import gifenc from 'gifenc';

const { GIFEncoder, quantize, applyPalette } = gifenc;

// Fonts your emails use that the host does not have (.ttf or .otf files).
if (process.env.FONTS_DIR) {
  if (readdirSync(process.env.FONTS_DIR).length) GlobalFonts.loadFontsFromDir(process.env.FONTS_DIR);
}

const UNITS = ['days', 'hours', 'minutes', 'seconds'];
const FRAMES = 60;
/** Images are drawn at twice their displayed size, unless that would be very large. */
const MAX_SHARP_PIXELS = 400_000;

function color(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^(#([0-9a-f]{3}|[0-9a-f]{6})|rgba?\([\d\s.,%]{5,30}\))$/i.test(text) ? text : fallback;
}

function number(value, min, max, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

const string = (value, max, fallback) => (typeof value === 'string' && value ? value.slice(0, max) : fallback);

/** Every value is checked here, because anyone can call the address. */
function parseStyle(input, units) {
  const textColor = color(input.color, '#1e293b');
  const family = string(input.fontFamily, 200, '');
  return {
    width: Math.round(number(input.width, 100, 900, 600)),
    align: ['left', 'center', 'right'].includes(input.align) ? input.align : 'center',
    direction: input.direction === 'rtl' ? 'rtl' : 'ltr',
    backdrop: color(input.backdrop, '#ffffff'),
    fontFamily: /^[\p{L}\p{N}\s,'"-]+$/u.test(family) ? family : 'Arial, sans-serif',
    fontSize: number(input.fontSize, 8, 96, 28),
    lineHeight: number(input.lineHeight, 0, 160, 0),
    letterSpacing: number(input.letterSpacing, -5, 20, 0),
    fontWeight: number(input.fontWeight, 100, 900, 700),
    labelFontSize: number(input.labelFontSize, 6, 48, 12),
    labelFontWeight: number(input.labelFontWeight, 100, 900, 600),
    color: textColor,
    labelColor: color(input.labelColor, textColor),
    showLabels: input.showLabels !== false,
    labels: units.map((unit, index) =>
      string(input.labels?.[index], 30, unit[0].toUpperCase() + unit.slice(1)),
    ),
    completedText: string(input.completedText, 200, 'The countdown has ended'),
    cellBackgroundColor: color(input.cellBackgroundColor, ''),
    cellBorderColor: color(input.cellBorderColor, ''),
    cellBorderRadius: number(input.cellBorderRadius, 0, 100, 0),
    cellPadding: number(input.cellPadding, 0, 40, 10),
    cellGap: number(input.cellGap, 0, 48, 8),
  };
}

export function parseCountdownQuery(params) {
  const raw = params.get('target') ?? '';
  const target = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})?$/.test(raw) && raw.length <= 35
    ? Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(raw) ? raw : `${raw}Z`)
    : NaN;
  if (!Number.isFinite(target)) throw new RangeError('target must be an ISO 8601 date and time');
  const requested = (params.get('units') || UNITS.join(',')).split(',');
  if (requested.some((unit) => !UNITS.includes(unit))) throw new RangeError('Unknown unit');
  const units = UNITS.filter((unit) => requested.includes(unit));
  const json = params.get('style') || '{}';
  let input;
  try {
    input = json.length <= 4000 ? JSON.parse(json) : null;
  } catch {
    input = null;
  }
  if (!input || typeof input !== 'object') throw new RangeError('style must be a small JSON object');
  return { target, units, style: parseStyle(input, units) };
}

/** The numbers in each frame, one per second. `null` is the finished countdown. */
export function countdownFrames({ target, units }, now) {
  return Array.from({ length: FRAMES }, (_, second) => {
    const left = target - now - second * 1000;
    if (left <= 0) return null;
    const seconds = Math.floor(left / 1000);
    const parts = {
      days: Math.min(9999, Math.floor(seconds / 86_400)),
      hours: Math.floor((seconds % 86_400) / 3_600),
      minutes: Math.floor((seconds % 3_600) / 60),
      seconds: seconds % 60,
    };
    return units.map((unit) => parts[unit]);
  }).filter((frame, index, all) => frame !== null || index === 0 || all[index - 1] !== null);
}

const valueFont = (style) => `${style.fontWeight} ${style.fontSize}px ${style.fontFamily}`;
const labelFont = (style) => `${style.labelFontWeight} ${style.labelFontSize}px ${style.fontFamily}`;
const valueHeight = (style) => style.lineHeight || Math.round(style.fontSize * 1.15);

/** Box sizes and positions, following the editor's flex layout. `first` is the first frame. */
function layout({ units, style }, first) {
  const context = createCanvas(1, 1).getContext('2d');
  const border = style.cellBorderColor ? 1 : 0;
  const measure = (font, spacing, text) => {
    context.font = font;
    context.letterSpacing = `${spacing}px`;
    return context.measureText(text).width;
  };
  const boxHeight =
    border * 2 + style.cellPadding * 2 + valueHeight(style) +
    (style.showLabels ? 4 + Math.round(style.labelFontSize * 1.2) : 0);
  const rows = [[]];
  let rowWidth = 0;
  units.forEach((_, index) => {
    // Sized with zeros, so the box does not change while counting. Days can exceed two digits.
    const places = String(first?.[index] ?? 0).padStart(2, '0').length;
    const digits = measure(valueFont(style), style.letterSpacing, '0'.repeat(places));
    const label = style.showLabels ? measure(labelFont(style), 0, style.labels[index]) : 0;
    const width = Math.ceil(Math.max(digits, label)) + (style.cellPadding + 4) * 2 + border * 2;
    const outer = width + style.cellGap;
    if (rowWidth + outer > style.width && rows.at(-1).length) {
      rows.push([]);
      rowWidth = 0;
    }
    rows.at(-1).push({ index, width, outer });
    rowWidth += outer;
  });
  const boxes = [];
  rows.forEach((row, line) => {
    const used = row.reduce((sum, box) => sum + box.outer, 0);
    const free = Math.max(0, style.width - used);
    let x = style.align === 'left' ? 0 : style.align === 'right' ? free : free / 2;
    for (const box of style.direction === 'rtl' ? [...row].reverse() : row) {
      boxes.push({ ...box, x: Math.round(x + style.cellGap / 2), y: line * boxHeight });
      x += box.outer;
    }
  });
  return { boxes, boxHeight, height: rows.length * boxHeight, border };
}

function wrap(context, text, width) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && context.measureText(next).width > width) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines.slice(0, 3);
}

/** Draw one frame and return its RGBA pixels. */
export function renderFrame(query, values, geometry = layout(query, values)) {
  const { style } = query;
  const { boxes, boxHeight, height, border } = geometry;
  const scale = style.width * height * 4 <= MAX_SHARP_PIXELS * 4 ? 2 : 1;
  const canvas = createCanvas(style.width * scale, height * scale);
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.fillStyle = style.backdrop;
  context.fillRect(0, 0, style.width, height);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const write = (text, x, y, font, fill, spacing, maxWidth) => {
    context.font = font;
    context.fillStyle = fill;
    context.letterSpacing = `${spacing}px`;
    context.fillText(text, x, y, maxWidth);
  };
  if (values === null) {
    context.font = valueFont(style);
    const lines = wrap(context, style.completedText, style.width);
    // One line height, shrunk if the message needs more room than the boxes did.
    const line = Math.min(valueHeight(style), height / lines.length);
    const font = `${style.fontWeight} ${Math.min(style.fontSize, line * 0.85)}px ${style.fontFamily}`;
    const x = style.align === 'left' ? style.width / 4 : style.align === 'right' ? (style.width * 3) / 4 : style.width / 2;
    lines.forEach((text, index) => {
      const y = (height - line * lines.length) / 2 + line * (index + 0.5);
      context.textAlign = style.align;
      const anchor = style.align === 'left' ? 0 : style.align === 'right' ? style.width : x;
      write(text, anchor, y, font, style.color, style.letterSpacing, style.width);
    });
  } else {
    for (const box of boxes) {
      context.beginPath();
      context.roundRect(box.x + border / 2, box.y + border / 2, box.width - border, boxHeight - border, style.cellBorderRadius);
      if (style.cellBackgroundColor) {
        context.fillStyle = style.cellBackgroundColor;
        context.fill();
      }
      if (border) {
        context.strokeStyle = style.cellBorderColor;
        context.lineWidth = border;
        context.stroke();
      }
      const middle = box.x + box.width / 2;
      const top = box.y + border + style.cellPadding;
      const value = String(values[box.index]).padStart(2, '0');
      write(value, middle, top + valueHeight(style) / 2, valueFont(style), style.color, style.letterSpacing);
      if (style.showLabels) {
        const y = top + valueHeight(style) + 4 + (style.labelFontSize * 1.2) / 2;
        write(style.labels[box.index], middle, y, labelFont(style), style.labelColor, 0, box.width);
      }
    }
  }
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function renderCountdownGif(query, now) {
  const frames = countdownFrames(query, now);
  const geometry = layout(query, frames[0]);
  const gif = GIFEncoder();
  let palette;
  let previous;
  frames.forEach((values, index) => {
    const { data, width, height } = renderFrame(query, values, geometry);
    if (index === 0) {
      // Include the finished frame's colors, and keep one slot for transparency.
      const last = frames.at(-1) === null ? renderFrame(query, null, geometry).data : new Uint8ClampedArray(0);
      const sample = new Uint8Array(data.length + last.length);
      sample.set(data);
      sample.set(last, data.length);
      palette = quantize(sample, 255);
      palette.push([255, 0, 255]);
    }
    const pixels = applyPalette(data, palette.slice(0, -1));
    const changed = previous
      ? pixels.map((pixel, at) => (pixel === previous[at] ? palette.length - 1 : pixel))
      : pixels;
    previous = pixels;
    // Play once: repeating would jump back up to the first second.
    gif.writeFrame(changed, width, height, {
      ...(index === 0 ? { palette, repeat: -1 } : { transparent: true, transparentIndex: palette.length - 1 }),
      delay: 1000,
      dispose: 1,
    });
  });
  gif.finish();
  return gif.bytes();
}

const text = (status, body) => ({ status, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body });

/** Framework-independent: give it a request path, get status, headers and body. */
export function handleCountdown(path, now = Date.now()) {
  const url = new URL(path, 'http://localhost');
  if (url.pathname !== '/countdown.gif') return text(404, 'Not found');
  let query;
  try {
    query = parseCountdownQuery(url.searchParams);
  } catch (error) {
    return text(400, error.message);
  }
  return {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      // Every open must draw the time left now.
      'Cache-Control': 'no-store, no-cache, max-age=0, must-revalidate',
    },
    body: renderCountdownGif(query, now),
  };
}
