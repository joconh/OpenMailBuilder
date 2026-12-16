import { describe, expect, it } from 'vitest';
import { clampWidth, computeResizedWidth } from '../src/resize.js';

describe('image resize helper', () => {
  it('clamps widths between 10% and 100%', () => {
    expect(clampWidth(5)).toBe(10);
    expect(clampWidth(150)).toBe(100);
    expect(clampWidth(62.6)).toBe(63);
    expect(clampWidth(Number.NaN)).toBe(10);
  });

  it('computes width changes from pointer movement and direction', () => {
    expect(computeResizedWidth(50, 100, 140, 400, 1)).toBe(60);
    expect(computeResizedWidth(50, 100, 60, 400, 1)).toBe(40);
    expect(computeResizedWidth(50, 100, 60, 400, -1)).toBe(60);
    expect(computeResizedWidth(50, 100, -500, 400, 1)).toBe(10);
    expect(computeResizedWidth(50, 100, 5000, 400, 1)).toBe(100);
    expect(computeResizedWidth(50, 100, 200, 0, 1)).toBe(50);
  });
});
