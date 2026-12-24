import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The rules give the same answers in every engine, so one is enough.
test.skip(({ browserName }) => browserName !== 'chromium');

const BLOCKS = [
  'text', 'image', 'button', 'divider', 'spacer', 'html', 'menu', 'table',
  'countdown', 'cards', 'social', 'video',
];

/** Fail on WCAG 2.1 A/AA problems that axe rates serious or critical. */
async function check(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // The email preview is the author's content, not the editor.
    .exclude('iframe')
    .analyze();
  const serious = violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      state,
      rule: violation.id,
      nodes: violation.nodes.slice(0, 4).map((node) => node.target.join(' ')),
      count: violation.nodes.length,
    }));
  expect.soft(serious, state).toEqual([]);
}

for (const theme of ['light', 'dark']) {
  test(`has no serious accessibility problems in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await expect(page.getByTestId('email-editor')).toBeVisible();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('new-btn').click();
    await page.getByTestId('confirm-accept').click({ timeout: 1000 }).catch(() => {});
    if (theme === 'dark') {
      await page.evaluate(() => {
        document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
      });
      // Buttons fade their background; scanning mid-fade reports colors nobody sees.
      await page.waitForTimeout(500);
    }
    await check(page, 'empty email');

    for (const block of BLOCKS) {
      await page.getByTestId(`palette-${block}`).click();
      if (block === 'countdown') await page.getByTestId('prop-countdown-target').click();
      await check(page, `${block} selected`);
    }

    for (const tab of ['rows', 'saved', 'designs', 'templates', 'audit', 'history']) {
      await page.getByTestId(`${tab}-tab`).click();
      await check(page, `${tab} panel`);
    }

    for (const dialog of ['preview', 'export-html', 'export-text', 'export-json', 'import-json']) {
      await page.getByTestId(`${dialog}-btn`).click();
      await check(page, `${dialog} dialog`);
      await page.getByTestId('modal-close').click();
    }
  });
}
