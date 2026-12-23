<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { formatCountdownDate, type EditorMessages } from '@openmailbuilder/core';
import { instantFromParts, partsInZone, type WallTime } from '../zonedTime';

const props = defineProps<{
  label: string;
  value: string;
  timeZone: string;
  locale: string;
  messages: EditorMessages;
  testId: string;
}>();
const emit = defineEmits<{ change: [{ value: string; timeZone: string }] }>();

const open = ref(false);
const root = ref<HTMLElement>();
const selected = computed(() => partsInZone(props.value, props.timeZone));
const shown = computed(() => formatCountdownDate(props.value, props.locale, props.timeZone));

const pad = (number: number) => String(number).padStart(2, '0');
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const utcDay = (year: number, month: number, day: number) => {
  // setUTCFullYear carries months and days over into the next year or month.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
};

/** The day keyboard focus is on; its month is the one displayed. */
const cursor = ref(utcDay(2030, 1, 1));
const selectedDay = computed(() =>
  selected.value ? isoDay(utcDay(selected.value.year, selected.value.month, selected.value.day)) : '',
);

function fallback(): WallTime {
  const now = partsInZone(new Date().toISOString(), props.timeZone)!;
  return { ...now, hour: 23, minute: 59 };
}

async function toggle() {
  open.value = !open.value;
  if (!open.value) return;
  const day = selected.value ?? fallback();
  cursor.value = utcDay(day.year, day.month, day.day);
  await focusCursor();
}

async function focusCursor() {
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[data-day="${isoDay(cursor.value)}"]`)?.focus();
}

function close() {
  open.value = false;
  root.value?.querySelector<HTMLElement>('.omb-picker-toggle')?.focus();
}

const year = computed(() => cursor.value.getUTCFullYear());
const month = computed(() => cursor.value.getUTCMonth() + 1);

function format(options: Intl.DateTimeFormatOptions, date: Date) {
  try {
    return new Intl.DateTimeFormat(props.locale, { ...options, timeZone: 'UTC' }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(date);
  }
}

const monthNames = computed(() =>
  Array.from({ length: 12 }, (_, index) => format({ month: 'long' }, utcDay(2030, index + 1, 1))),
);
// Weeks start on Sunday in US English and on Monday elsewhere.
const firstWeekday = computed(() => (/^en(-US)?$/i.test(props.locale) ? 0 : 1));
const weekdays = computed(() =>
  // 6 January 2030 is a Sunday.
  Array.from({ length: 7 }, (_, index) => format({ weekday: 'narrow' }, utcDay(2030, 1, 6 + firstWeekday.value + index))),
);
const weeks = computed(() => {
  const first = utcDay(year.value, month.value, 1);
  const lead = (first.getUTCDay() - firstWeekday.value + 7) % 7;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = utcDay(year.value, month.value, 1 - lead + week * 7 + weekday);
      return {
        iso: isoDay(date),
        date,
        label: format({ dateStyle: 'full' }, date),
        outside: date.getUTCMonth() + 1 !== month.value,
      };
    }),
  );
});

const zones = computed(() => {
  const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ];
  return [...new Set(['UTC', props.timeZone, ...supported])];
});

function showMonth(nextYear: number, nextMonth: number) {
  const last = utcDay(nextYear, nextMonth + 1, 0).getUTCDate();
  cursor.value = utcDay(nextYear, nextMonth, Math.min(cursor.value.getUTCDate(), last));
}

function onYear(event: Event) {
  const next = Number((event.target as HTMLInputElement).value);
  if (next >= 1970 && next <= 9999) showMonth(next, month.value);
}

function pick(change: Partial<WallTime>, timeZone = props.timeZone) {
  const value = instantFromParts({ ...(selected.value ?? fallback()), ...change }, timeZone);
  emit('change', { value, timeZone });
}

function pickDay(date: Date) {
  cursor.value = date;
  pick({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() });
}

const number = (event: Event) => Number((event.target as HTMLSelectElement).value);

function onDayKey(event: KeyboardEvent) {
  const weekday = (cursor.value.getUTCDay() - firstWeekday.value + 7) % 7;
  const days: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
    Home: -weekday,
    End: 6 - weekday,
  };
  if (event.key === 'PageUp') showMonth(year.value, month.value - 1);
  else if (event.key === 'PageDown') showMonth(year.value, month.value + 1);
  else if (event.key in days) cursor.value = new Date(cursor.value.getTime() + days[event.key]! * 86_400_000);
  else return;
  // Keep these keys away from the editor's own shortcuts.
  event.preventDefault();
  event.stopPropagation();
  void focusCursor();
}
</script>

<template>
  <div ref="root" class="omb-picker" @keydown.esc.stop="close">
    <div class="omb-field">
      <span>{{ label }}</span>
      <button
        type="button"
        class="omb-picker-toggle"
        :data-testid="`${testId}-target`"
        :aria-expanded="open"
        :aria-label="`${label}: ${shown || messages.datePickerChoose}`"
        @click="toggle"
      >
        {{ shown || messages.datePickerChoose }}
      </button>
    </div>

    <div v-if="open" class="omb-picker-calendar" role="group" :aria-label="label" data-testid="picker-calendar">
      <div class="omb-picker-header">
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="picker-previous"
          :aria-label="messages.datePickerPreviousMonth"
          @click="showMonth(year, month - 1)"
        >
          ‹
        </button>
        <select
          :value="month"
          data-testid="picker-month"
          :aria-label="messages.datePickerMonth"
          @change="showMonth(year, number($event))"
        >
          <option v-for="(name, index) in monthNames" :key="name" :value="index + 1">{{ name }}</option>
        </select>
        <input
          type="number"
          min="1970"
          max="9999"
          :value="year"
          data-testid="picker-year"
          :aria-label="messages.datePickerYear"
          @input="onYear"
        />
        <button
          type="button"
          class="omb-btn omb-btn-small"
          data-testid="picker-next"
          :aria-label="messages.datePickerNextMonth"
          @click="showMonth(year, month + 1)"
        >
          ›
        </button>
      </div>

      <table class="omb-picker-grid" role="grid">
        <thead>
          <tr>
            <th v-for="(weekday, index) in weekdays" :key="index" scope="col">{{ weekday }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(week, index) in weeks" :key="index">
            <td v-for="day in week" :key="day.iso">
              <button
                type="button"
                class="omb-picker-day"
                :class="{ 'omb-picker-outside': day.outside }"
                :data-day="day.iso"
                :data-testid="`picker-day-${day.iso}`"
                :tabindex="day.iso === isoDay(cursor) ? 0 : -1"
                :aria-label="day.label"
                :aria-selected="day.iso === selectedDay"
                @click="pickDay(day.date)"
                @keydown="onDayKey"
              >
                {{ day.date.getUTCDate() }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.datePickerHour }}</span>
          <select :value="selected?.hour ?? 23" data-testid="picker-hour" @change="pick({ hour: number($event) })">
            <option v-for="hour in 24" :key="hour" :value="hour - 1">{{ pad(hour - 1) }}</option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.datePickerMinute }}</span>
          <select :value="selected?.minute ?? 59" data-testid="picker-minute" @change="pick({ minute: number($event) })">
            <option v-for="minute in 60" :key="minute" :value="minute - 1">{{ pad(minute - 1) }}</option>
          </select>
        </label>
      </div>
    </div>

    <label class="omb-field">
      <span>{{ messages.countdownTimeZone }}</span>
      <select
        :value="timeZone"
        :data-testid="`${testId}-timezone`"
        @change="pick({}, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="zone in zones" :key="zone" :value="zone">{{ zone.replaceAll('_', ' ') }}</option>
      </select>
    </label>
  </div>
</template>
