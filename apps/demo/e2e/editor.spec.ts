import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  // The demo opens with a starter template when nothing is saved.
  await expect(page.locator('.omb-row').first()).toBeVisible();
});

test('adds, edits and undoes a text block', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await expect(page.getByTestId('empty-state')).toBeVisible();

  await page.getByTestId('palette-text').click();
  await expect(page.getByTestId('prop-content')).toBeVisible();
  await page.getByTestId('prop-content').fill('<p>Hello from E2E</p>');
  await expect(page.locator('[data-block-type="text"]')).toContainText('Hello from E2E');

  await page.getByTestId('undo-btn').click();
  await expect(page.locator('[data-block-type="text"]')).toContainText('Write something');
});

test('builds a two-column layout and exports HTML', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('add-row-2').click();
  await expect(page.locator('.omb-col')).toHaveCount(2);

  await page.getByTestId('palette-button').click();
  await page.getByTestId('prop-button-text').fill('Book a demo');
  await page.getByTestId('prop-button-href').fill('https://example.com/demo');

  await page.getByTestId('export-html-btn').click();
  const html = await page.getByTestId('export-html-code').inputValue();
  expect(html).toContain('<!DOCTYPE html>');
  expect(html).toContain('role="presentation"');
  expect(html).toContain('Book a demo');
  expect(html).toContain('https://example.com/demo');
  expect(html).not.toContain('data-block-id');
  await page.getByTestId('modal-close').click();
});

test('previews and toggles mobile width', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('palette-text').click();
  await page.getByTestId('preview-btn').click();
  const frame = page.getByTestId('preview-frame');
  await expect(frame).toBeVisible();
  const srcdoc = await frame.getAttribute('srcdoc');
  expect(srcdoc).toContain('<!DOCTYPE html>');
  expect(srcdoc).toContain('Write something');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('mobile-btn').click();
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
  await page.getByTestId('desktop-btn').click();
  await expect(page.getByTestId('canvas')).not.toHaveClass(/is-mobile/);
});

test('adds a custom promo tool and persists a design across reload', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('palette-custom-promo').click();
  await expect(page.locator('[data-block-type="custom"]')).toContainText('SAVE10');
  await page.getByTestId('prop-custom-code').fill('WELCOME20');
  await expect(page.locator('[data-block-type="custom"]')).toContainText('WELCOME20');

  await page.getByTestId('save-btn').click();
  await expect(page.getByTestId('toast')).toContainText('Design saved');
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await expect(page.locator('[data-block-type="custom"]')).toContainText('WELCOME20');
});

test('drags a block into the second column', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('add-row-2').click();
  await page.getByTestId('palette-text').click();
  const block = page.locator('[data-block-type="text"]');
  await expect(block).toBeVisible();
  const columns = page.locator('.omb-col');
  const handle = block.locator('.omb-handle');
  await handle.dragTo(columns.nth(1));
  await expect(columns.nth(0).locator('[data-block-type="text"]')).toHaveCount(0);
  await expect(columns.nth(1).locator('[data-block-type="text"]')).toHaveCount(1);
});
