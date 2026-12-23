import { DesignValidationError } from './errors.js';
import type { CountdownBlock, CountdownUnit } from './types.js';

export const COUNTDOWN_UNITS: ReadonlyArray<CountdownUnit> = ['days', 'hours', 'minutes', 'seconds'];

export const DEFAULT_COUNTDOWN_LABELS: Readonly<Record<CountdownUnit, string>> = Object.freeze({
  days: 'Days',
  hours: 'Hours',
  minutes: 'Minutes',
  seconds: 'Seconds',
});

export const DEFAULT_COUNTDOWN_COMPLETED_TEXT = 'The countdown has ended';

const COUNTDOWN_LABEL_FIELDS: Record<
  CountdownUnit,
  'daysLabel' | 'hoursLabel' | 'minutesLabel' | 'secondsLabel'
> = {
  days: 'daysLabel',
  hours: 'hoursLabel',
  minutes: 'minutesLabel',
  seconds: 'secondsLabel',
};

const COUNTDOWN_TARGET_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?([Zz]|[+-]\d{2}:?\d{2})?)?$/;

export interface CountdownCalculation {
  expired: boolean;
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface CountdownSegment {
  unit: CountdownUnit;
  numeric: number;
  value: string;
  label: string;
}

export interface CountdownState {
  expired: boolean;
  segments: CountdownSegment[];
  text: string;
  completedText: string;
}

export function isCountdownUnit(value: unknown): value is CountdownUnit {
  return typeof value === 'string' && (COUNTDOWN_UNITS as readonly string[]).includes(value);
}

/**
 * Parse an ISO 8601 target date/time. Date-only values and datetimes without a
 * timezone offset are interpreted as UTC so email renders are deterministic
 * regardless of the build machine's timezone.
 */
export function parseCountdownTarget(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const match = COUNTDOWN_TARGET_PATTERN.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] === undefined ? 0 : Number(match[4]);
  const minute = match[5] === undefined ? 0 : Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const fraction = match[7] ?? '';
  const millisecond = fraction ? Number(fraction.slice(0, 3).padEnd(3, '0')) : 0;
  const zone = match[8];
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  let offsetMinutes = 0;
  if (zone && zone !== 'Z' && zone !== 'z') {
    const sign = zone.startsWith('-') ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    const offsetHours = Number(digits.slice(0, 2));
    const offsetRemainder = Number(digits.slice(2, 4));
    if (offsetHours > 23 || offsetRemainder > 59) return null;
    offsetMinutes = sign * (offsetHours * 60 + offsetRemainder);
  }
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millisecond);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second
  ) {
    return null;
  }
  const timestamp = date.getTime() - offsetMinutes * 60_000;
  if (!Number.isFinite(timestamp)) return null;
  const resolved = new Date(timestamp);
  return Number.isNaN(resolved.getTime()) ? null : resolved;
}

export function isValidCountdownTarget(value: unknown): value is string {
  return parseCountdownTarget(value) !== null;
}

/** Resolve the reference timestamp used to render countdown blocks. */
export function resolveCountdownNow(now?: number | string | Date): number {
  if (now instanceof Date) {
    const time = now.getTime();
    if (Number.isFinite(time)) return time;
  } else if (typeof now === 'number') {
    if (Number.isFinite(now)) return now;
  } else if (typeof now === 'string') {
    const parsed = parseCountdownTarget(now);
    if (parsed) return parsed.getTime();
    const fallback = Date.parse(now);
    if (Number.isFinite(fallback)) return fallback;
  }
  return Date.now();
}

function targetTimestamp(target: Date | number | string): number | null {
  if (target instanceof Date) {
    const time = target.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (typeof target === 'number') return Number.isFinite(target) ? target : null;
  return parseCountdownTarget(target)?.getTime() ?? null;
}

/** Calculate whole remaining days/hours/minutes/seconds until the target. */
export function calculateCountdown(
  target: Date | number | string,
  now?: number | string | Date,
): CountdownCalculation {
  const targetMs = targetTimestamp(target);
  const nowMs = resolveCountdownNow(now);
  if (targetMs === null) {
    return { expired: true, totalSeconds: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diff = targetMs - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) {
    return { expired: true, totalSeconds: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return { expired: false, totalSeconds, days, hours, minutes, seconds };
}

/** Return selected units in canonical order, removing duplicates and unsupported entries. */
export function resolveCountdownUnits(units?: readonly unknown[] | null): CountdownUnit[] {
  if (!Array.isArray(units)) return [...COUNTDOWN_UNITS];
  const selected = new Set(units.filter(isCountdownUnit));
  return COUNTDOWN_UNITS.filter((unit) => selected.has(unit));
}

export function countdownLabelField(
  unit: CountdownUnit,
): 'daysLabel' | 'hoursLabel' | 'minutesLabel' | 'secondsLabel' {
  return COUNTDOWN_LABEL_FIELDS[unit];
}

export function countdownUnitLabel(
  block: Partial<Pick<CountdownBlock, 'daysLabel' | 'hoursLabel' | 'minutesLabel' | 'secondsLabel'>>,
  unit: CountdownUnit,
): string {
  const override = block[COUNTDOWN_LABEL_FIELDS[unit]];
  if (typeof override === 'string' && override.trim()) return override.trim();
  return DEFAULT_COUNTDOWN_LABELS[unit];
}

export function formatCountdownValue(value: number): string {
  const safe = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  return String(safe).padStart(2, '0');
}

export function resolveCountdownCompletedText(
  block: Partial<Pick<CountdownBlock, 'completedText'>> = {},
): string {
  const text = block.completedText;
  return typeof text === 'string' && text.trim() ? text.trim() : DEFAULT_COUNTDOWN_COMPLETED_TEXT;
}

/** Resolve everything the renderers, canvas and plain-text exporter need for a countdown. */
export function countdownBlockState(
  block: Pick<
    CountdownBlock,
    | 'targetDate'
    | 'units'
    | 'showLabels'
    | 'daysLabel'
    | 'hoursLabel'
    | 'minutesLabel'
    | 'secondsLabel'
    | 'completedText'
  >,
  now?: number | string | Date,
): CountdownState {
  const completedText = resolveCountdownCompletedText(block);
  const calculation = calculateCountdown(block.targetDate, now);
  if (calculation.expired) {
    return { expired: true, segments: [], text: completedText, completedText };
  }
  const segments = resolveCountdownUnits(block.units).map((unit) => ({
    unit,
    numeric: calculation[unit],
    value: formatCountdownValue(calculation[unit]),
    label: countdownUnitLabel(block, unit),
  }));
  const text = segments.map((segment) => `${segment.value} ${segment.label}`).join(', ');
  return { expired: false, segments, text, completedText };
}

/** Validate an optional countdown units selection for design import and edits. */
export function validateCountdownUnits(value: unknown, path = 'countdown.units'): void {
  if (!Array.isArray(value)) throw new DesignValidationError(`${path} must be an array`);
  const seen = new Set<string>();
  value.forEach((unit, index) => {
    if (!isCountdownUnit(unit)) {
      throw new DesignValidationError(
        `${path}[${index}] is not supported: ${String(unit)}`,
      );
    }
    if (seen.has(unit)) {
      throw new DesignValidationError(`${path} contains duplicate unit: ${unit}`);
    }
    seen.add(unit);
  });
}

export const DEFAULT_COUNTDOWN_DEADLINE_TEXT = 'Ends {date}';

function formatInZone(time: Date, lang: string, timeZone: string): string {
  const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone });
  const clock = new Intl.DateTimeFormat(lang, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
    timeZoneName: 'short',
  });
  return `${date.format(time)}, ${clock.format(time)}`;
}

/** A target date for people, in its zone. An unknown language or zone falls back to English or UTC. */
export function formatCountdownDate(target: string, lang = 'en', timeZone = 'UTC'): string {
  const time = parseCountdownTarget(target);
  if (time === null) return '';
  for (const [language, zone] of [
    [lang, timeZone],
    [lang, 'UTC'],
    ['en', timeZone],
  ]) {
    try {
      return formatInZone(time, language!, zone!);
    } catch {
      // Try the next combination.
    }
  }
  return formatInZone(time, 'en', 'UTC');
}

/** The deadline as a sentence. Unlike remaining time, it never goes out of date. */
export function countdownDeadlineText(
  block: Pick<CountdownBlock, 'targetDate' | 'deadlineText' | 'timeZone'>,
  lang = 'en',
): string {
  const date = formatCountdownDate(block.targetDate, lang, block.timeZone || 'UTC');
  if (!date) return '';
  const template = block.deadlineText?.trim() || DEFAULT_COUNTDOWN_DEADLINE_TEXT;
  return template.replaceAll('{date}', date);
}

/** Keep only https timer addresses, plus local ones for development. */
export function resolveCountdownImageUrl(value?: string): string {
  const url = value?.trim() ?? '';
  return /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)[^\s"'<>]*$/i.test(url) ? url : '';
}

/** Fill the timer address for one countdown; every value is URL-encoded. */
export function countdownImageSrc(
  template: string,
  block: Pick<CountdownBlock, 'targetDate' | 'units' | 'color' | 'labelColor' | 'cellBackgroundColor'>,
  style: object = {},
): string {
  const time = parseCountdownTarget(block.targetDate);
  if (time === null) return '';
  const values: Record<string, string> = {
    target: new Date(time).toISOString(),
    units: resolveCountdownUnits(block.units).join(','),
    color: block.color,
    labelColor: block.labelColor || block.color,
    background: block.cellBackgroundColor ?? '',
    style: JSON.stringify(style),
  };
  return template.replace(/\{(target|units|color|labelColor|background|style)\}/g, (_, key: string) =>
    encodeURIComponent(values[key]!),
  );
}
