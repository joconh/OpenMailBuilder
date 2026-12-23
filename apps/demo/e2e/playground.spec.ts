import { expect, test } from '@playwright/test';

const PLAYGROUND = '/OpenMailBuilder/demo/playground.html';

test('applies settings to the editor and shows matching code', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(PLAYGROUND);
  await expect(page.locator('.omb-row').first()).toBeVisible();
  // Beside the panel the canvas is narrow; with the panel hidden it fits the desktop email.
  await page.getByTestId('pg-toggle').click();
  await expect(page.getByTestId('email-editor')).toContainText('Desktop · 640px');
  await page.getByTestId('pg-toggle').click();

  await page.getByTestId('pg-name').fill('Acme Mail');
  await page.getByTestId('pg-name').blur();
  await expect(page.getByTestId('email-editor')).toContainText('Acme Mail');
  await page.getByTestId('pg-theme').selectOption('dark');
  await page.getByTestId('pg-block-video').uncheck();
  await expect(page.getByTestId('palette-text')).toBeVisible();
  await expect(page.getByTestId('palette-video')).toHaveCount(0);
  await expect(page.getByTestId('pg-code')).toContainText('"theme": "dark"');
  await expect(page.getByTestId('pg-code')).toContainText('"name": "Acme Mail"');
  expect(errors).toEqual([]);
});

test('keeps the design across changes and reports removed content', async ({ page }) => {
  await page.goto(PLAYGROUND);
  await expect(page.locator('.omb-row').first()).toBeVisible();
  const rows = await page.locator('.omb-row').count();
  await page.getByTestId('pg-theme').selectOption('dark');
  await expect(page.locator('.omb-row')).toHaveCount(rows);

  await page.getByTestId('pg-rows').fill('1');
  await page.getByTestId('pg-rows').blur();
  await expect(page.locator('.omb-row')).toHaveCount(1);
  await expect(page.getByTestId('pg-removed')).toBeVisible();
});

test('restores settings from the link and leaves demo drafts alone', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('openmailbuilder:design', 'demo draft');
  });
  await page.goto(`${PLAYGROUND}#locale=es&upload=off`);
  await expect(page.getByTestId('pg-locale')).toHaveValue('es');
  await expect(page.getByTestId('pg-upload')).not.toBeChecked();
  await page.getByTestId('palette-text').click();
  await page.getByTestId('save-btn').click();
  expect(await page.evaluate(() => Object.entries({ ...localStorage }))).toEqual([
    ['openmailbuilder:design', 'demo draft'],
  ]);
});
