import {
  resolveBackgroundStyle,
  type BackgroundStyle,
} from '@openmailbuilder/core';
import type { CSSProperties } from 'vue';

/** CSS properties for sanitized background image/gradient layers. */
export function backgroundLayerStyle(background: BackgroundStyle | null | undefined): CSSProperties {
  const resolved = resolveBackgroundStyle(undefined, background);
  const style: CSSProperties = {};
  if (resolved.backgroundImage) style.backgroundImage = resolved.backgroundImage;
  if (resolved.backgroundSize) style.backgroundSize = resolved.backgroundSize;
  if (resolved.backgroundRepeat) style.backgroundRepeat = resolved.backgroundRepeat;
  if (resolved.backgroundPosition) style.backgroundPosition = resolved.backgroundPosition;
  return style;
}

/** Existing background color plus sanitized background image/gradient layers. */
export function withBackground(
  color: string | undefined,
  background: BackgroundStyle | null | undefined,
): CSSProperties {
  const style: CSSProperties = {};
  if (color) style.backgroundColor = color;
  const layers = backgroundLayerStyle(background);
  if (layers.backgroundImage) style.backgroundImage = layers.backgroundImage;
  if (layers.backgroundSize) style.backgroundSize = layers.backgroundSize;
  if (layers.backgroundRepeat) style.backgroundRepeat = layers.backgroundRepeat;
  if (layers.backgroundPosition) style.backgroundPosition = layers.backgroundPosition;
  return Object.keys(style).length ? style : {};
}

/** Sanitized background preview style used by the background inspector. */
export function previewBackgroundStyle(
  color: string | undefined,
  background: BackgroundStyle | null | undefined,
): CSSProperties {
  const resolved = resolveBackgroundStyle(color, background);
  const style: CSSProperties = {};
  if (resolved.backgroundColor) style.backgroundColor = resolved.backgroundColor;
  if (resolved.backgroundImage) style.backgroundImage = resolved.backgroundImage;
  if (resolved.backgroundSize) style.backgroundSize = resolved.backgroundSize;
  if (resolved.backgroundRepeat) style.backgroundRepeat = resolved.backgroundRepeat;
  if (resolved.backgroundPosition) style.backgroundPosition = resolved.backgroundPosition;
  return style;
}
