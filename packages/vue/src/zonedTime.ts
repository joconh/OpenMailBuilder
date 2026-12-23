import { parseCountdownTarget } from '@openmailbuilder/core';

export interface WallTime {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function clockAt(time: number, timeZone: string): WallTime {
  let format: Intl.DateTimeFormat;
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  };
  try {
    format = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
  } catch {
    format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  }
  const parts = Object.fromEntries(format.formatToParts(time).map((part) => [part.type, Number(part.value)]));
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour! % 24,
    minute: parts.minute!,
  };
}

const asUtc = ({ year, month, day, hour, minute }: WallTime) => Date.UTC(year, month - 1, day, hour, minute);

/** What the clock in `timeZone` reads at an ISO instant; `null` if it cannot be read. */
export function partsInZone(iso: string, timeZone: string): WallTime | null {
  const time = parseCountdownTarget(iso);
  return time ? clockAt(time.getTime(), timeZone) : null;
}

/** The ISO instant at which the clock in `timeZone` reads `wall`. */
export function instantFromParts(wall: WallTime, timeZone: string): string {
  const wanted = asUtc(wall);
  const offset = (time: number) => asUtc(clockAt(time, timeZone)) - time;
  // Correct twice, so times next to a daylight saving change use the right offset.
  const guess = wanted - offset(wanted);
  const corrected = wanted - offset(guess);
  const time = asUtc(clockAt(corrected, timeZone)) === wanted ? corrected : Math.max(guess, corrected);
  return new Date(time).toISOString().replace('.000Z', 'Z');
}
