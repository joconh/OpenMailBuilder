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

test('automatically switches to mobile preview when the window narrows', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await expect(page.getByTestId('canvas')).not.toHaveClass(/is-mobile/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
  await expect(page.locator('.omb-stage-meta')).toHaveText('Mobile · 375px');
  const mobileWidth = await page
    .getByTestId('email-canvas')
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(mobileWidth).toBeGreaterThan(300);
  expect(mobileWidth).toBeLessThanOrEqual(375);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId('canvas')).not.toHaveClass(/is-mobile/);
  await expect(page.locator('.omb-stage-meta')).toContainText('Desktop');

  // With both sidebars visible, the canvas can be narrower than the email even
  // on a tablet-width window, so it should still switch to mobile.
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
});

test('mobile canvas and preview fit without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTestId('preview-btn').click();
  await page.getByTestId('preview-mobile-btn').click();
  await expect(page.getByTestId('preview-stage')).toHaveClass(/is-mobile/);
  const desktopViewportPreview = page.frameLocator('[data-testid="preview-frame"]');
  await desktopViewportPreview.locator('h1').waitFor();
  const desktopPreview = await desktopViewportPreview.locator('html').evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(desktopPreview.clientWidth).toBeGreaterThan(0);
  expect(desktopPreview.scrollWidth).toBeLessThanOrEqual(desktopPreview.clientWidth);
  await page.getByTestId('modal-close').click();

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
    const canvas = await page.getByTestId('canvas').evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(canvas.scrollWidth).toBeLessThanOrEqual(canvas.clientWidth);

    await page.getByTestId('preview-btn').click();
    await expect(page.getByTestId('preview-stage')).toHaveClass(/is-mobile/);
    const narrowViewportPreview = page.frameLocator('[data-testid="preview-frame"]');
    await narrowViewportPreview.locator('h1').waitFor();
    const narrowPreview = await narrowViewportPreview.locator('html').evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(narrowPreview.clientWidth).toBeGreaterThan(0);
    expect(narrowPreview.scrollWidth).toBeLessThanOrEqual(narrowPreview.clientWidth);
    await page.getByTestId('modal-close').click();
  }
});

test('export and import modals keep code readable with contrast', async ({ page }) => {
  const modals = [
    ['export-html-btn', 'export-html-code'],
    ['export-text-btn', 'export-text-code'],
    ['export-json-btn', 'export-json-code'],
    ['import-json-btn', 'import-json-input'],
  ];
  for (const [open, code] of modals) {
    await page.getByTestId(open).click();
    const box = page.getByTestId(code);
    await expect(box).toBeVisible();
    await expect(box).toHaveCSS('color', 'rgb(226, 232, 240)');
    await expect(box).toHaveCSS('background-color', 'rgb(15, 23, 42)');
    await page.getByTestId('modal-close').click();
  }

  await page.evaluate(() => {
    document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
  });
  await page.getByTestId('export-html-btn').click();
  await expect(page.getByTestId('modal')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByTestId('modal').locator('h2')).toHaveCSS('color', 'rgb(15, 23, 42)');
  await expect(page.getByTestId('export-html-code')).toHaveCSS('color', 'rgb(226, 232, 240)');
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

test('formats text, previews merge data in dark mobile mode and exports plain text', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('Hello {{first_name}}');
  await page.getByTestId('format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<strong>Hello {{first_name}}</strong>');

  await page.getByTestId('preview-btn').click();
  await page.getByTestId('preview-data-first_name').fill('Ada & Co');
  const srcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  expect(srcdoc).toContain('Hello Ada &amp; Co');
  expect(srcdoc).not.toContain('{{first_name}}');

  await page.getByTestId('preview-dark-toggle').check();
  await expect(page.getByTestId('preview-stage')).toHaveClass(/is-dark/);
  await page.getByTestId('preview-mobile-btn').click();
  await expect(page.getByTestId('preview-stage')).toHaveClass(/is-mobile/);
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-text-btn').click();
  const text = await page.getByTestId('export-text-code').inputValue();
  expect(text).toContain('Hello {{first_name}}');
  expect(text).not.toContain('<strong>');
  await page.getByTestId('download-text').waitFor();
});

test('resizes an image with canvas handles', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('palette-image').click();
  await page
    .getByTestId('prop-image-src')
    .fill(
      'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22300%22%3E%3Crect width=%22100%25%22 height=%22100%25%22 fill=%22%230f766e%22/%3E%3C/svg%3E',
    );
  const frame = page.locator('.omb-image-frame');
  const handle = page.getByTestId('image-resize-handle');
  await expect(handle).toBeVisible();
  const before = await frame.evaluate((element) => element.getBoundingClientRect().width);
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x - 80, box!.y + box!.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = await frame.evaluate((element) => element.getBoundingClientRect().width);
  expect(after).toBeLessThan(before);
});

test('autosaves edits and restores them after reload', async ({ page }) => {
  await page.getByTestId('new-btn').click();
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Autosaved copy</p>');
  await expect(page.getByTestId('autosave-status')).toContainText('Saved', { timeout: 4000 });
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await expect(page.locator('[data-block-type="text"]')).toContainText('Autosaved copy');
});
