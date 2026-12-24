import { expect, test, type Locator } from '@playwright/test';

/** WCAG contrast of the label against the button's own fill, which must be opaque. */
function readability(button: Locator) {
  return button.evaluate((element) => {
    const parse = (color: string) => color.match(/[\d.]+/g)!.map(Number);
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.slice(0, 3).map((value) => {
        const channel = value / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const style = getComputedStyle(element);
    const fill = parse(style.backgroundColor);
    const [light, dark] = [luminance(parse(style.color)), luminance(fill)].sort((a, b) => b - a);
    return { opacity: fill[3] ?? 1, ratio: (light! + 0.05) / (dark! + 0.05) };
  });
}

for (const theme of ['light', 'dark']) {
  test(`keeps the add buttons readable over any email color (${theme})`, async ({ page }) => {
    await page.goto('/');
    if (theme === 'dark') {
      await page.evaluate(() => {
        document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
      });
    }
    await page.getByTestId('row-0').hover();
    for (const button of [page.locator('.omb-col-add').first(), page.getByTestId('canvas-add-row')]) {
      for (const state of ['resting', 'hovered']) {
        if (state === 'hovered') await button.hover();
        // Polled: colors fade between states.
        await expect.poll(async () => (await readability(button)).ratio, state).toBeGreaterThanOrEqual(4.5);
        expect((await readability(button)).opacity, state).toBe(1);
      }
      // A pill that leaves most of the design visible.
      expect((await button.boundingBox())!.width).toBeLessThan(160);
    }
  });
}
