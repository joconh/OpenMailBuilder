export interface ColumnPreset {
  id: string;
  label: string;
  widths: number[];
}

export const COLUMN_COUNTS = [1, 2, 3, 4] as const;

const PRESET_WIDTHS: Record<number, number[][]> = {
  1: [[100]],
  2: [
    [50, 50],
    [33, 67],
    [67, 33],
  ],
  3: [
    [34, 33, 33],
    [25, 50, 25],
    [50, 25, 25],
    [25, 25, 50],
  ],
  4: [
    [25, 25, 25, 25],
    [20, 20, 30, 30],
    [20, 30, 30, 20],
    [30, 20, 20, 30],
  ],
};

function labelForWidths(widths: number[]): string {
  const equal =
    widths.length > 1 &&
    Math.max(...widths) - Math.min(...widths) <= 1 &&
    widths.every((width) => width >= 25);
  if (equal) return 'Equal';
  return widths.join(' / ');
}

export const COLUMN_PRESETS: Record<number, ColumnPreset[]> = Object.fromEntries(
  COLUMN_COUNTS.map((count) => {
    const widths = PRESET_WIDTHS[count] ?? [[100]];
    return [
      count,
      widths.map((item) => ({
        id: `${count}-${item.join('-')}`,
        label: labelForWidths(item),
        widths: item,
      })),
    ];
  }),
);

export function activeColumnPreset(widths: number[]): string | null {
  const preset = COLUMN_PRESETS[widths.length]?.find(
    (item) =>
      item.widths.length === widths.length &&
      item.widths.every((width, index) => width === widths[index]),
  );
  return preset?.id ?? null;
}
