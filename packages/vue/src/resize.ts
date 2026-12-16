export function clampWidth(value: number, min = 10, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function computeResizedWidth(
  startWidth: number,
  startX: number,
  clientX: number,
  containerWidth: number,
  direction: 1 | -1 = 1,
): number {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) return clampWidth(startWidth);
  const deltaPercent = ((clientX - startX) / containerWidth) * 100 * direction;
  return clampWidth(startWidth + deltaPercent);
}
