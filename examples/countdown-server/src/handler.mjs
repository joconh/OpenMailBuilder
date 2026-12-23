import gifenc from 'gifenc';
import { GLYPHS } from './font.mjs';

const { GIFEncoder } = gifenc;

const UNITS = ['days', 'hours', 'minutes', 'seconds'];
// To translate a label, add any new letters to font.mjs.
const LABELS = { days: 'DAYS', hours: 'HOURS', minutes: 'MINUTES', seconds: 'SECONDS' };
const FRAMES = 60;
const CELL = { width: 104, height: 86, gap: 8 };
const DIGIT_SCALE = 6;
const LABEL_SCALE = 2;
// Palette positions.
const EMPTY = 0;
const BACKGROUND = 1;
const DIGITS = 2;
const LABEL = 3;

function parseColor(value) {
  const text = value.trim().toLowerCase();
  if (text === '' || text === 'transparent') return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16));
  }
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(text);
  if (rgb) return rgb.slice(1).map((part) => Math.min(255, Number(part)));
  throw new RangeError('Colors must be #rgb, #rrggbb, rgb() or transparent');
}

export function parseCountdownQuery(params) {
  const raw = params.get('target') ?? '';
  const target = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})?$/.test(raw) && raw.length <= 35
    ? Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(raw) ? raw : `${raw}Z`)
    : NaN;
  if (!Number.isFinite(target)) throw new RangeError('target must be an ISO 8601 date and time');
  const requested = (params.get('units') || UNITS.join(',')).split(',');
  if (requested.some((unit) => !UNITS.includes(unit))) throw new RangeError('Unknown unit');
  const color = parseColor(params.get('color') || '#1e293b') ?? [30, 41, 59];
  return {
    target,
    units: UNITS.filter((unit) => requested.includes(unit)),
    color,
    labelColor: parseColor(params.get('labelColor') || '') ?? color,
    background: parseColor(params.get('background') ?? ''),
  };
}

/** The numbers shown in each frame, one frame per second, ending at zero. */
export function countdownFrames({ target, units }, now) {
  const remaining = Math.max(0, Math.floor((target - now) / 1000));
  const count = Math.min(FRAMES, remaining + 1);
  return Array.from({ length: count }, (_, second) => {
    const left = remaining - second;
    const parts = {
      days: Math.min(9999, Math.floor(left / 86_400)),
      hours: Math.floor((left % 86_400) / 3_600),
      minutes: Math.floor((left % 3_600) / 60),
      seconds: left % 60,
    };
    return units.map((unit) => parts[unit]);
  });
}

function drawText(pixels, stride, text, centerX, top, scale, color) {
  let x = Math.round(centerX - (text.length * 6 - 1) * scale / 2);
  for (const character of text) {
    GLYPHS[character].forEach((row, rowIndex) => {
      for (let column = 0; column < 5; column++) {
        if (row[column] !== '1') continue;
        for (let dy = 0; dy < scale; dy++) {
          const start = (top + rowIndex * scale + dy) * stride + x + column * scale;
          pixels.fill(color, start, start + scale);
        }
      }
    });
    x += 6 * scale;
  }
}

export function renderCountdownGif(query, now) {
  const width = query.units.length * (CELL.width + CELL.gap) - CELL.gap;
  const height = CELL.height;
  const palette = [[255, 0, 255], query.background ?? [255, 0, 255], query.color, query.labelColor];
  const gif = GIFEncoder();
  countdownFrames(query, now).forEach((values, frame) => {
    const pixels = new Uint8Array(width * height).fill(EMPTY);
    values.forEach((value, index) => {
      const left = index * (CELL.width + CELL.gap);
      if (query.background) {
        for (let y = 0; y < height; y++) pixels.fill(BACKGROUND, y * width + left, y * width + left + CELL.width);
      }
      const center = left + CELL.width / 2;
      const digits = String(value).padStart(2, '0');
      const scale = digits.length > 3 ? DIGIT_SCALE - 2 : DIGIT_SCALE;
      drawText(pixels, width, digits, center, 12, scale, DIGITS);
      drawText(pixels, width, LABELS[query.units[index]], center, 62, LABEL_SCALE, LABEL);
    });
    // Play once: repeating would jump back up to the first second.
    gif.writeFrame(pixels, width, height, {
      ...(frame === 0 ? { palette, repeat: -1 } : {}),
      delay: 1000,
      transparent: true,
      transparentIndex: EMPTY,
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
