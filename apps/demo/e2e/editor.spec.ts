import { expect, test, type Locator, type Page } from '@playwright/test';


async function viewerText(page: Page, testid: string): Promise<string> {
  return page
    .getByTestId(testid)
    .locator('.omb-code-line-text')
    .evaluateAll((lines) => lines.map((line) => line.textContent ?? '').join('\n'));
}

async function pickCountdownDate(page: Page, day: string) {
  const [year, month] = day.split('-');
  await page.getByTestId('prop-countdown-target').click();
  await page.getByTestId('picker-year').fill(year!);
  await page.getByTestId('picker-month').selectOption(String(Number(month)));
  await page.getByTestId(`picker-day-${day}`).click();
}

async function newDesign(page: Page) {
  await page.getByTestId('new-btn').click();
  const accept = page.getByTestId('confirm-accept');
  try {
    await accept.waitFor({ state: 'visible', timeout: 750 });
    await accept.click();
  } catch {
    // A blank design does not need confirmation.
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  // The demo opens with a starter template when nothing is saved.
  await expect(page.locator('.omb-row').first()).toBeVisible();
});

test('localizes the editor in Spanish, pseudo-locale and RTL', async ({ page }) => {
  await page.goto('/?locale=es');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  const shell = page.getByTestId('email-editor');
  await expect(shell).toHaveAttribute('lang', 'es');
  await expect(shell).toHaveAttribute('dir', 'ltr');
  await expect(page.getByTestId('export-html-btn')).toContainText('Exportar HTML');
  await page.getByTestId('export-html-btn').click();
  await expect(page.locator('#omb-modal-title')).toHaveText('Exportar HTML');
  await expect(page.getByTestId('export-html-code-search')).toHaveAttribute(
    'aria-label',
    /Buscar en la salida/,
  );
  await expect(page.getByTestId('modal-close')).toHaveAttribute('aria-label', 'Cerrar');
  await page.getByTestId('modal-close').click();

  await page.goto('/?locale=en-XA');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await expect(page.getByTestId('export-html-btn')).toContainText('⟦');
  await expect(page.getByTestId('email-editor')).toHaveAttribute('dir', 'ltr');

  await page.goto('/?locale=ar');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  const rtlShell = page.getByTestId('email-editor');
  await expect(rtlShell).toHaveAttribute('dir', 'rtl');
  await expect(rtlShell).toHaveAttribute('lang', 'ar');
  await expect(rtlShell).toHaveAttribute('data-direction', 'rtl');
  const leftSidebar = page.locator('.omb-sidebar-left');
  const rightSidebar = page.locator('.omb-sidebar-right');
  await expect(leftSidebar).toBeVisible();
  await expect(rightSidebar).toBeVisible();
  const boxes = await page.locator('.omb-workspace').evaluate((workspace) => {
    const left = workspace.querySelector('.omb-sidebar-left')!.getBoundingClientRect();
    const right = workspace.querySelector('.omb-sidebar-right')!.getBoundingClientRect();
    return { leftX: left.x, rightX: right.x };
  });
  expect(boxes.leftX).toBeGreaterThan(boxes.rightX);
  await page.getByTestId('export-html-btn').click();
  await expect(page.getByTestId('export-html-code')).toBeVisible();
  await expect(page.getByTestId('modal')).toHaveCSS('direction', 'rtl');
  await page.getByTestId('modal-close').click();

  // On phones the RTL properties panel stays a bottom sheet, not a side drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('toggle-properties-panel').click();
  await expect(page.locator('.omb-sidebar-right')).toHaveClass(/is-open/);
  // Polled: the sheet slides in, and a slow machine may not have moved it yet.
  await expect
    .poll(() =>
      page.locator('.omb-sidebar-right').evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return { bottom: Math.round(rect.bottom), width: Math.round(rect.width) };
      }),
    )
    .toEqual({ bottom: 844, width: 390 });
  await page.getByTestId('close-right-panel').click();
});

test('adds, edits and undoes a text block', async ({ page }) => {
  await newDesign(page);
  await expect(page.getByTestId('empty-state')).toBeVisible();

  await page.getByTestId('palette-text').click();
  await expect(page.getByTestId('prop-content')).toBeVisible();
  await page.getByTestId('prop-content').fill('<p>Hello from E2E</p>');
  await expect(page.locator('[data-block-type="text"]')).toContainText('Hello from E2E');

  await page.getByTestId('undo-btn').click();
  await expect(page.locator('[data-block-type="text"]').last()).toContainText('Write something');
});

test('builds a two-column layout and exports HTML', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('add-row-2').click();
  await expect(page.locator('.omb-col')).toHaveCount(2);

  await page.getByTestId('palette-button').click();
  await page.getByTestId('prop-button-text').fill('Book a demo');
  await page.getByTestId('prop-button-href').fill('https://example.com/demo');

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('<!DOCTYPE html>');
  expect(html).toContain('role="presentation"');
  expect(html).toContain('Book a demo');
  expect(html).toContain('https://example.com/demo');
  expect(html).not.toContain('data-block-id');
  await page.getByTestId('modal-close').click();
});

test('automatically switches to mobile preview when the window narrows', async ({ page }) => {
  await newDesign(page);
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

  // On tablet widths the sidebars become drawers, so the canvas gets the full
  // width and stays in desktop preview.
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(page.getByTestId('canvas')).not.toHaveClass(/is-mobile/);

  // Narrow phone widths still switch to mobile preview automatically.
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
});

test('uses overlay drawers and a compact action menu on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('empty-state')).toBeHidden();
  const metrics = await page.evaluate(() => {
    const canvas = document.querySelector('.omb-canvas')!.getBoundingClientRect();
    const topbar = document.querySelector('.omb-topbar')!.getBoundingClientRect();
    const stage = document.querySelector('.omb-stage')!.getBoundingClientRect();
    return { canvasHeight: canvas.height, stageHeight: stage.height, topbarHeight: topbar.height };
  });
  expect(metrics.canvasHeight).toBeGreaterThan(420);
  expect(metrics.stageHeight).toBeGreaterThan(500);
  expect(metrics.topbarHeight).toBeLessThan(150);

  // More menu holds the secondary actions on narrow screens.
  await expect(page.getByTestId('export-html-btn')).toBeHidden();
  await page.getByTestId('more-actions-btn').click();
  await expect(page.getByTestId('export-html-btn')).toBeVisible();
  await page.getByTestId('export-html-btn').click();
  await expect(page.getByTestId('modal')).toBeVisible();
  await page.getByTestId('modal-close').click();

  // Left panel opens as an overlay drawer rather than squeezing the canvas.
  await page.getByTestId('toggle-blocks-panel').click();
  await expect(page.locator('.omb-sidebar-left')).toHaveClass(/is-open/);
  await expect(page.getByTestId('drawer-scrim')).toBeVisible();
  const canvasDuringDrawer = await page
    .getByTestId('canvas')
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(canvasDuringDrawer).toBeGreaterThan(420);
  await page.getByTestId('close-left-panel').click();
  await expect(page.getByTestId('drawer-scrim')).toBeHidden();

  // Properties panel becomes a bottom sheet on phones.
  await page.getByTestId('toggle-properties-panel').click();
  await expect(page.locator('.omb-sidebar-right')).toHaveClass(/is-open/);
  // Poll rather than wait a fixed time: the slide-in is slower on a busy machine.
  const rightSheet = page.locator('.omb-sidebar-right');
  await expect
    .poll(() => rightSheet.evaluate((el) => Math.round(el.getBoundingClientRect().bottom)))
    .toBe(844);
  expect(await rightSheet.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(540);
  await page.getByTestId('close-right-panel').click();
  await expect(page.getByTestId('drawer-scrim')).toBeHidden();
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
  await expect(page.getByTestId('modal')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(page.getByTestId('modal').locator('h2')).toHaveCSS('color', 'rgb(241, 245, 249)');
  await expect(page.getByTestId('export-html-code')).toHaveCSS('color', 'rgb(226, 232, 240)');
  await page.getByTestId('modal-close').click();
  await expect(page.locator('.omb-field > span').first()).toHaveCSS('color', 'rgb(203, 213, 225)');
  await expect(page.getByTestId('prop-email-name')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(page.getByTestId('prop-email-name')).toHaveCSS('color', 'rgb(241, 245, 249)');
});

test('supports formatted export viewer options and import validation preview', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>PAR-7 viewer content</p>');

  await page.getByTestId('export-html-btn').click();
  const viewer = page.getByTestId('export-html-code');
  await expect(viewer.locator('.omb-code-line-number').first()).toHaveText('1');
  expect(await viewer.locator('.omb-code-line').count()).toBeGreaterThan(5);
  await expect(page.getByTestId('export-html-code-bytes')).toContainText(/\d+ bytes/);

  await page.getByTestId('export-html-code-search').fill('PAR-7 viewer content');
  await expect(page.getByTestId('export-html-code-search-count')).toContainText('of');
  await expect(viewer.locator('.omb-code-match.is-active')).toHaveCount(1);
  await page.getByTestId('export-html-code-search').press('Enter');
  await expect(viewer.locator('.omb-code-match.is-active')).toHaveCount(1);
  await page.getByTestId('export-html-code-search').fill('not-present-anywhere');
  await expect(page.getByTestId('export-html-code-search-count')).toHaveText('0 matches');

  const wrap = page.getByTestId('export-html-code-wrap-toggle');
  await expect(wrap).toHaveAttribute('aria-pressed', 'false');
  await wrap.click();
  await expect(wrap).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer.locator('.omb-code-viewer-scroll')).toHaveClass(/is-wrap/);

  await page.getByTestId('export-option-minify').check();
  await expect(viewer.locator('.omb-code-line')).toHaveCount(1);
  expect(await viewerText(page, 'export-html-code')).not.toContain('\n');
  await page.getByTestId('export-option-inline-styles').uncheck();
  const noInline = await viewerText(page, 'export-html-code');
  expect(noInline).not.toContain(' style="');
  await expect(page.getByTestId('export-option-plain-text')).toBeVisible();
  await page.getByTestId('export-option-plain-text').check();
  const mime = await viewerText(page, 'export-html-code');
  expect(mime).toContain('MIME-Version: 1.0');
  expect(mime).toContain('Content-Type: text/plain; charset=utf-8');
  expect(mime).toContain('<p>PAR-7 viewer content</p>');
  await expect(page.getByTestId('download-html')).toContainText('.eml');
  await expect(page.getByTestId('export-plain-text-hint')).toBeVisible();
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-json-btn').click();
  await expect(page.getByTestId('export-json-code-bytes')).toContainText(/\d+ bytes/);
  await page.getByTestId('export-json-minify').check();
  await expect(page.getByTestId('export-json-code').locator('.omb-code-line')).toHaveCount(1);
  await page.getByTestId('export-json-minify').uncheck();
  const designJson = await viewerText(page, 'export-json-code');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('import-json-btn').click();
  await expect(page.getByTestId('import-schema-guide')).toContainText('schemaVersion 1');
  const importInput = page.getByTestId('import-json-input');
  await importInput.fill('{\n  "schemaVersion": 1,\n  "body": {,}\n}');
  await expect(page.getByTestId('import-error')).toContainText('Invalid JSON');
  await expect(page.getByTestId('import-error-location')).toContainText('Line 3');
  await expect(page.getByTestId('import-error-line')).toContainText('"body"');
  await expect(page.getByTestId('import-preview-invalid')).toBeVisible();

  await importInput.fill(designJson);
  await expect(page.getByTestId('import-preview-status')).toContainText('Valid design');
  await expect(page.getByTestId('import-preview-rows')).toHaveText('1');
  await expect(page.getByTestId('import-preview-blocks')).toHaveText('1');
  await expect(page.getByTestId('import-preview-frame')).toHaveAttribute('sandbox', '');
  await expect(page.getByTestId('import-preview-frame')).toHaveAttribute(
    'srcdoc',
    /PAR-7 viewer content/,
  );
  await page.getByTestId('import-apply').click();
  await page.getByTestId('confirm-accept').click();
  await expect(page.locator('.omb-row').first()).toBeVisible();
  await expect(page.locator('.omb-row').first()).toContainText('PAR-7 viewer content');
  await expect(page.getByTestId('modal')).toHaveCount(0);
});

test('previews and toggles mobile width', async ({ page }) => {
  await newDesign(page);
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
  await newDesign(page);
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
  await newDesign(page);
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
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('Hello {{first_name}}');
  await page.locator('[data-block-type="text"] .omb-text-content').click();
  await page.getByTestId('inline-format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<strong>Hello {{first_name}}</strong>');

  await page.getByTestId('preview-btn').click();
  await page.getByTestId('preview-data-first_name').fill('Ada & Co');
  const srcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  expect(srcdoc).toContain('Hello Ada &amp; Co');
  expect(srcdoc).not.toContain('{{first_name}}');

  const lightSrcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  await page.getByTestId('preview-dark-toggle').check();
  await expect(page.getByTestId('preview-stage')).toHaveClass(/is-dark/);
  const darkSrcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  expect(darkSrcdoc).not.toBe(lightSrcdoc);
  expect(darkSrcdoc).not.toContain('background-color:#f1f5f9');
  expect(darkSrcdoc).toContain('background-color:#1b2937');
  await page.getByTestId('preview-mobile-btn').click();
  await expect(page.getByTestId('preview-stage')).toHaveClass(/is-mobile/);
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-text-btn').click();
  const text = await viewerText(page, 'export-text-code');
  expect(text).toContain('Hello {{first_name}}');
  expect(text).not.toContain('<strong>');
  await page.getByTestId('download-text').waitFor();
});

test('inserts merge tags at the caret and suggests condition fields', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Hello world</p>');
  await page.getByTestId('properties-panel').getByRole('button', { name: 'Email' }).click();
  await page.getByTestId('merge-tag-input').fill('first_name');
  await page.getByTestId('merge-tag-add').click();

  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');
  await selectContentText(content, 6, 11);
  await page.locator('.omb-tag-btn').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello {{first_name}}</p>');

  await page.getByTestId('condition-add').click();
  await expect(page.getByTestId('prop-condition-field')).toHaveAttribute(
    'list',
    'omb-condition-field-options',
  );
  const options = await page
    .locator('#omb-condition-field-options option')
    .evaluateAll((nodes) => nodes.map((node) => (node as HTMLOptionElement).value));
  expect(options).toEqual(expect.arrayContaining(['first_name', 'last_name', 'email']));
  await page.getByTestId('prop-condition-field').fill('plan');
  await expect(page.locator('#omb-condition-field-options option[value="plan"]')).toHaveCount(1);
});

test('resizes an image with canvas handles', async ({ page }) => {
  await newDesign(page);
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
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Autosaved copy</p>');
  await expect(page.getByTestId('autosave-status')).toContainText('Saved', { timeout: 4000 });
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await expect(page.locator('[data-block-type="text"]')).toContainText('Autosaved copy');
});


async function setRange(locator: Locator, value: number) {
  await locator.evaluate((element, next) => {
    const input = element as HTMLInputElement;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('uses vertical sidebar tabs and 1-4 column layouts with presets and custom widths', async ({ page }) => {
  await expect(page.locator('.omb-tabs')).toHaveCSS('flex-direction', 'column');
  const tabBoxes = await page
    .locator('.omb-tabs [role="tab"]')
    .evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect()));
  expect(tabBoxes).toHaveLength(7);
  for (let index = 1; index < tabBoxes.length; index++) {
    expect(tabBoxes[index]!.y).toBeGreaterThan(tabBoxes[index - 1]!.y);
  }

  await newDesign(page);
  await expect(page.getByTestId('rows-add-row-4')).toHaveCount(0);
  for (const count of [1, 2, 3, 4]) {
    await expect(page.getByTestId(`add-row-${count}`)).toBeVisible();
  }
  await page.getByTestId('add-row-4').click();
  await expect(page.locator('.omb-col')).toHaveCount(4);

  await page.getByTestId('rows-tab').click();
  await expect(page.getByTestId('rows-add-row-4')).toBeVisible();
  await expect(page.getByTestId('properties-panel')).toContainText('Row settings');

  await page.getByTestId('row-column-count-2').click();
  await expect(page.locator('.omb-col')).toHaveCount(2);
  await page.getByTestId('row-preset-2-33-67').click();
  await expect(page.locator('.omb-col').nth(0)).toHaveAttribute('style', /width: 33%/);
  await expect(page.locator('.omb-col').nth(1)).toHaveAttribute('style', /width: 67%/);
  await expect(page.getByTestId('row-preset-2-33-67')).toHaveClass(/active/);

  await page.getByTestId('row-column-count-3').click();
  await expect(page.locator('.omb-col')).toHaveCount(3);
  await page.getByTestId('row-preset-3-25-50-25').click();
  await expect(page.locator('.omb-col').nth(0)).toHaveAttribute('style', /width: 25%/);
  await expect(page.locator('.omb-col').nth(1)).toHaveAttribute('style', /width: 50%/);
  await expect(page.locator('.omb-col').nth(2)).toHaveAttribute('style', /width: 25%/);

  await page.getByTestId('row-column-count-4').click();
  await expect(page.locator('.omb-col')).toHaveCount(4);
  await page.getByTestId('row-preset-4-20-20-30-30').click();
  await expect(page.locator('.omb-col').nth(0)).toHaveAttribute('style', /width: 20%/);
  await expect(page.locator('.omb-col').nth(1)).toHaveAttribute('style', /width: 20%/);
  await expect(page.locator('.omb-col').nth(2)).toHaveAttribute('style', /width: 30%/);
  await expect(page.locator('.omb-col').nth(3)).toHaveAttribute('style', /width: 30%/);

  await page.getByTestId('row-column-count-2').click();
  await setRange(page.getByTestId('column-width-0'), 70);
  await expect(page.locator('.omb-col').nth(0)).toHaveAttribute('style', /width: 70%/);
  await expect(page.locator('.omb-col').nth(1)).toHaveAttribute('style', /width: 30%/);
});

test('preserves blocks when reducing column count and supports undo and redo', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('add-row-4').click();
  const columns = page.locator('.omb-col');
  await expect(columns).toHaveCount(4);
  await page.getByTestId('rows-tab').click();
  for (let index = 0; index < 4; index++) {
    await page.locator('[role="treeitem"][aria-level="1"]').first().click();
    await page.getByTestId(`row-column-${index}`).click();
    await page.getByTestId('blocks-tab').click();
    await page.getByTestId('palette-text').click();
    await page.getByTestId('rows-tab').click();
  }
  await expect(page.locator('[data-block-type="text"]')).toHaveCount(4);

  await page.locator('[role="treeitem"][aria-level="1"]').first().click();
  await expect(page.getByTestId('properties-panel')).toContainText('Row settings');
  await page.getByTestId('row-column-count-2').click();
  await expect(columns).toHaveCount(2);
  await expect(columns.nth(0).locator('[data-block-type="text"]')).toHaveCount(1);
  await expect(columns.nth(1).locator('[data-block-type="text"]')).toHaveCount(3);

  await page.getByTestId('undo-btn').click();
  await expect(columns).toHaveCount(4);
  for (let index = 0; index < 4; index++) {
    await expect(columns.nth(index).locator('[data-block-type="text"]')).toHaveCount(1);
  }
  await page.getByTestId('redo-btn').click();
  await expect(columns).toHaveCount(2);
  await expect(columns.nth(1).locator('[data-block-type="text"]')).toHaveCount(3);
});

test('edits column styling, transparency and responsive visibility and exports HTML', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('add-row-2').click();
  const second = page.locator('.omb-col').nth(1);
  await second.click({ position: { x: 6, y: 6 } });
  await expect(page.getByTestId('properties-panel')).toContainText('Column settings');
  await expect(second).toHaveClass(/is-selected/);
  await expect(page.getByTestId('condition-editor')).toBeVisible();

  await expect(page.getByTestId('column-bg-alpha')).toHaveCount(0);
  await page.getByTestId('column-bg-swatch').click();
  await expect(page.getByTestId('column-bg-popover')).toBeVisible();
  await expect(page.getByTestId('column-bg-picker')).toBeVisible();
  await expect(page.getByTestId('column-bg-alpha')).toBeVisible();
  await page.getByTestId('column-bg').fill('#0f766e');
  await setRange(page.getByTestId('column-bg-alpha'), 50);
  await expect(page.getByTestId('column-bg')).toHaveValue('rgba(15, 118, 110, 0.5)');
  await expect(second).toHaveCSS('background-color', 'rgba(15, 118, 110, 0.5)');
  await setRange(page.getByTestId('column-bg-alpha'), 100);
  await expect(page.getByTestId('column-bg')).toHaveValue('#0f766e');
  await expect(second).toHaveCSS('background-color', 'rgb(15, 118, 110)');
  await setRange(page.getByTestId('column-bg-alpha'), 50);

  await page.getByTestId('column-padding-top').fill('18');
  await page.getByTestId('column-border-width').fill('2');
  await page.getByTestId('column-border-style').selectOption('dashed');
  await page.getByTestId('column-border-color').fill('#0f172a');
  await page.getByTestId('column-border-radius').fill('12');
  await expect(second).toHaveCSS('padding-top', '18px');
  await expect(second).toHaveCSS('border-top-width', '2px');
  await expect(second).toHaveCSS('border-top-style', 'dashed');
  await expect(second).toHaveCSS('border-top-color', 'rgb(15, 23, 42)');
  await expect(second).toHaveCSS('border-top-left-radius', '12px');

  await page.getByTestId('column-hide-desktop').check();
  await expect(second).toHaveClass(/is-hide-desktop/);
  await expect(second).not.toBeVisible();
  await page.getByTestId('mobile-btn').click();
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
  await expect(second).toBeVisible();
  await page.getByTestId('column-hide-mobile').check();
  await expect(second).toHaveClass(/is-hide-mobile/);
  await expect(second).not.toBeVisible();
  await page.getByTestId('column-hide-desktop').uncheck();
  await expect(second).not.toBeVisible();
  await page.getByTestId('desktop-btn').click();
  await expect(page.getByTestId('canvas')).not.toHaveClass(/is-mobile/);
  await expect(second).toBeVisible();
  await page.getByTestId('column-hide-desktop').check();
  await expect(second).not.toBeVisible();

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('class="omb-col omb-col-hide-desktop omb-col-hide-mobile"');
  expect(html).toContain('background-color:rgba(15, 118, 110, 0.5);');
  expect(html).toContain('border:2px dashed #0f172a;');
  expect(html).toContain('border-radius:12px;');
  expect(html).toContain('@media (min-width: 601px){.omb-col-hide-desktop,.omb-hide-desktop{display:none!important;}}');
  expect(html).toContain('@media (max-width: 600px){.omb-col-hide-mobile,.omb-hide-mobile{display:none!important;}}');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('preview-btn').click();
  const srcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  expect(srcdoc).toContain('rgba(15, 118, 110, 0.5)');
  expect(srcdoc).toContain('omb-col-hide-desktop');
  await page.getByTestId('modal-close').click();
});

test('stacks and reorders columns on mobile and can keep columns side by side', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('add-row-2').click();
  const columns = page.locator('.omb-col');
  await expect(columns).toHaveCount(2);
  const desktopIds = await columns.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-column-id') ?? ''),
  );
  expect(desktopIds[0]).toBeTruthy();
  expect(desktopIds[1]).toBeTruthy();

  const layout = page.getByTestId('row-mobile-layout');
  await expect(layout).toBeVisible();
  await expect(page.getByTestId('row-mobile-stack')).toBeChecked();
  const items = page.locator('[data-testid^="mobile-order-item-"]');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('Column 1');
  await expect(items.nth(1)).toContainText('Column 2');
  await expect(page.getByTestId('mobile-order-up-0')).toBeDisabled();

  await page.getByTestId('mobile-order-down-0').focus();
  await expect(page.getByTestId('mobile-order-down-0')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(items.nth(0)).toHaveAttribute('data-column-id', desktopIds[1]!);
  await expect(items.nth(1)).toHaveAttribute('data-column-id', desktopIds[0]!);
  // Focus follows the moved column so repeated keyboard moves stay in place.
  await expect(page.getByTestId('mobile-order-up-1')).toBeFocused();
  await expect(page.getByTestId('mobile-order-reset')).toBeVisible();

  await page.getByTestId('mobile-btn').click();
  await expect(page.getByTestId('canvas')).toHaveClass(/is-mobile/);
  const mobileIds = await columns.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-column-id') ?? ''),
  );
  expect(mobileIds).toEqual([desktopIds[1], desktopIds[0]]);
  const stacked = await columns.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width };
    }),
  );
  expect(stacked[0]!.y).toBeLessThan(stacked[1]!.y);
  expect(Math.abs(stacked[0]!.x - stacked[1]!.x)).toBeLessThan(5);

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('<tr class="omb-row-mobile-order omb-row-mobile-order-0">');
  expect(html).toContain('.omb-row-mobile-order-0 .omb-col:nth-child(1){order:1;}');
  expect(html).toContain('.omb-row-mobile-order-0 .omb-col:nth-child(2){order:0;}');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('row-mobile-stack').uncheck();
  await expect(page.getByTestId('row-mobile-order')).toHaveCount(0);
  await expect(page.getByTestId('row-mobile-no-stack-hint')).toBeVisible();
  await expect(page.locator('.omb-row').first()).toHaveClass(/is-mobile-no-stack/);
  const sideIds = await columns.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-column-id') ?? ''),
  );
  expect(sideIds).toEqual(desktopIds);
  const sideBySide = await columns.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width };
    }),
  );
  expect(Math.abs(sideBySide[0]!.y - sideBySide[1]!.y)).toBeLessThan(5);
  expect(sideBySide[1]!.x).toBeGreaterThan(sideBySide[0]!.x);
  expect(Math.abs(sideBySide[0]!.width - sideBySide[1]!.width)).toBeLessThan(5);
  expect(sideBySide[0]!.width).toBeGreaterThan(60);

  await page.getByTestId('row-mobile-stack').check();
  await expect(items.nth(0)).toHaveAttribute('data-column-id', desktopIds[1]!);
  await page.getByTestId('mobile-order-reset').click();
  await expect(items.nth(0)).toHaveAttribute('data-column-id', desktopIds[0]!);
  await expect(page.getByTestId('mobile-order-reset')).toHaveCount(0);
  await expect(columns.nth(0)).toHaveAttribute('data-column-id', desktopIds[0]!);
});

test('applies component backgrounds and shows the email background through transparent rows', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('prop-body-bg').fill('#dbeafe');
  await expect(page.getByTestId('email-canvas')).toHaveCSS('background-color', 'rgb(219, 234, 254)');

  await page.getByTestId('add-row-1').click();
  await expect(page.getByTestId('row-bg')).toHaveValue('transparent');
  await expect(page.locator('.omb-row').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  await page.getByTestId('palette-text').click();
  await expect(page.getByTestId('prop-text-bg')).toBeVisible();
  await page.getByTestId('prop-text-bg').fill('#fef3c7');
  await expect(page.locator('[data-block-type="text"] .omb-text-content')).toHaveCSS(
    'background-color',
    'rgb(254, 243, 199)',
  );

  for (const type of ['image', 'button', 'divider', 'spacer', 'html', 'menu', 'table', 'social', 'video']) {
    await page.getByTestId(`palette-${type}`).click();
    await expect(page.getByTestId(`prop-${type}-bg`)).toBeVisible();
  }

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('style="width:100%;max-width:640px;background-color:#dbeafe;border-collapse:separate;border-spacing:0;"');
  expect(html).toContain('background-color:#fef3c7');
  expect(html).not.toContain('background-color:#ffffff;');
  await page.getByTestId('modal-close').click();
});

test('edits background images and gradients on the body, rows, columns and blocks', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('body-image-url').fill('https://example.com/body bg.png');
  await expect(page.getByTestId('email-canvas')).toHaveAttribute('style', /body%20bg\.png/);
  await page.getByTestId('body-image-size').selectOption('contain');
  await page.getByTestId('body-image-repeat').selectOption('repeat-x');
  await page.getByTestId('body-image-position').selectOption('bottom right');
  await expect(page.getByTestId('email-canvas')).toHaveAttribute('style', /background-position: right bottom/);

  await page.getByTestId('body-gradient-add').click();
  await page.getByTestId('body-gradient-type').selectOption('radial');
  await expect(page.getByTestId('body-gradient-angle')).toHaveCount(0);
  await page.getByTestId('body-gradient-type').selectOption('linear');
  await page.getByTestId('body-gradient-angle').fill('45');
  await page.getByTestId('body-gradient-stop-0-color').fill('#ffffff');
  await page.getByTestId('body-gradient-stop-0-position').fill('10');
  await expect(page.getByTestId('body-preview')).toHaveAttribute('style', /linear-gradient\(45deg/);
  await expect(page.getByTestId('body-preview')).toHaveAttribute('style', /10%/);
  await expect(page.getByTestId('email-canvas')).toHaveAttribute('style', /linear-gradient\(45deg/);
  await page.getByTestId('body-gradient-stop-add').click();
  await expect(page.getByTestId('body-gradient-stop-2')).toBeVisible();
  await page.getByTestId('body-gradient-stop-remove-2').click();
  await expect(page.getByTestId('body-gradient-stop-remove-0')).toHaveCount(0);

  await page.getByTestId('add-row-2').click();
  await page.getByTestId('rows-tab').click();
  await page.locator('[role="treeitem"][aria-level="1"]').first().click();
  await expect(page.getByTestId('properties-panel')).toContainText('Row settings');
  await page.getByTestId('row-image-url').fill('https://example.com/row.png');
  await expect(page.locator('.omb-row').first()).toHaveAttribute('style', /row\.png/);
  await page.getByTestId('row-gradient-add').click();
  await expect(page.locator('.omb-row').first()).toHaveAttribute('style', /linear-gradient/);

  const secondColumn = page.locator('.omb-col').nth(1);
  await secondColumn.click({ position: { x: 6, y: 6 } });
  await expect(page.getByTestId('column-image-url')).toBeVisible();
  await page.getByTestId('column-image-url').fill('https://example.com/col.png');
  await page.getByTestId('column-image-size').selectOption('contain');
  await page.getByTestId('column-image-position').selectOption('top left');
  await expect(secondColumn).toHaveAttribute('style', /col\.png/);
  await expect(secondColumn).toHaveAttribute('style', /background-position: left top/);

  await page.getByTestId('blocks-tab').click();
  await page.getByTestId('palette-text').click();
  await expect(page.getByTestId('prop-text-bg-editor')).toBeVisible();
  await page.getByTestId('prop-text-image-url').fill('https://example.com/text.png');
  await page.getByTestId('prop-text-gradient-add').click();
  await expect(page.locator('[data-block-type="text"] .omb-text-content')).toHaveAttribute(
    'style',
    /linear-gradient/,
  );
  await expect(page.locator('[data-block-type="text"] .omb-text-content')).toHaveAttribute(
    'style',
    /text\.png/,
  );

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('background-image:linear-gradient(45deg, #ffffff 10%, #1e293b), url(https://example.com/body%20bg.png);');
  expect(html).toContain('background="https://example.com/body%20bg.png"');
  expect(html).toContain('background-size:100% 100%, contain;');
  expect(html).toContain('background-repeat:no-repeat, repeat-x;');
  expect(html).toContain('background-position:center, bottom right;');
  expect(html).toContain('style="width:100%;max-width:640px;background-color:transparent;border-collapse:separate;border-spacing:0;"');
  expect(html).toContain('url(https://example.com/row.png)');
  expect(html).toContain('url(https://example.com/col.png)');
  expect(html).toContain('url(https://example.com/text.png)');
  await page.getByTestId('modal-close').click();
});

test('adds button icons and exports email-safe icon markup', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-button').click();
  const picker = page.getByTestId('prop-button-icon');
  await expect(picker).toBeVisible();
  await picker.focus();
  await expect(picker).toBeFocused();
  const options = await picker
    .locator('option')
    .evaluateAll((nodes) => nodes.map((node) => (node as HTMLOptionElement).value));
  expect(options).toEqual(expect.arrayContaining(['none', 'arrow-right', 'custom', 'user']));

  const block = page.locator('[data-block-type="button"]');
  const icon = block.getByTestId('button-icon');
  await expect(icon).toHaveCount(0);
  await picker.selectOption('arrow-right');
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute('src', /^data:image\/svg\+xml;charset=utf-8,/);
  await expect(icon).toHaveAttribute('alt', '');

  const iconBeforeLabel = await block.locator('a').evaluate((anchor) => {
    const image = anchor.querySelector('[data-testid="button-icon"]');
    const label = anchor.querySelector('[data-testid="inline-button-label"]');
    return (
      !!image &&
      !!label &&
      (image.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
  });
  expect(iconBeforeLabel).toBe(true);

  await page.getByTestId('prop-button-icon-position').selectOption('right');
  await page.getByTestId('prop-button-icon-size').fill('20');
  await page.getByTestId('prop-button-icon-gap').fill('6');
  await page.getByTestId('prop-button-icon-color').fill('#fde047');
  await expect(icon).toHaveAttribute('style', /width: 20px/);
  await expect(icon).toHaveAttribute('style', /height: 20px/);
  await expect(icon).toHaveAttribute('style', /margin-left: 6px/);
  await expect(icon).toHaveAttribute('src', /%23fde047/);
  const iconAfterLabel = await block.locator('a').evaluate((anchor) => {
    const image = anchor.querySelector('[data-testid="button-icon"]');
    const label = anchor.querySelector('[data-testid="inline-button-label"]');
    return (
      !!image &&
      !!label &&
      (label.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
  });
  expect(iconAfterLabel).toBe(true);

  await page.getByTestId('export-html-btn').click();
  const presetHtml = await viewerText(page, 'export-html-code');
  expect(presetHtml).toContain('Click me<img src="data:image/svg+xml;charset=utf-8,');
  expect(presetHtml).toContain('%23fde047');
  expect(presetHtml).toContain('margin-left:6px;');
  await page.getByTestId('modal-close').click();

  await picker.selectOption('custom');
  await expect(page.getByTestId('prop-button-icon-src')).toBeVisible();
  await page.getByTestId('prop-button-icon-src').fill('https://example.com/icon.png');
  await expect(icon).toHaveAttribute('src', 'https://example.com/icon.png');
  await page.getByTestId('export-html-btn').click();
  const customHtml = await viewerText(page, 'export-html-code');
  expect(customHtml).toContain(
    'Click me<img src="https://example.com/icon.png" alt="" width="20" height="20" style="display:inline-block;vertical-align:middle;width:20px;height:20px;border:0;outline:none;text-decoration:none;margin-left:6px;" />',
  );
  await page.getByTestId('modal-close').click();

  await picker.selectOption('none');
  await expect(icon).toHaveCount(0);
  await expect(page.getByTestId('prop-button-icon-position')).toHaveCount(0);
});

test('focuses new and clicked text blocks and shows the Unlayer-style inline toolbar', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await expect(content).toHaveAttribute('contenteditable', 'true');
  await expect(content).toHaveClass(/omb-editing/);
  await expect(content).toBeFocused();
  await expect(page.getByTestId('inline-text-toolbar')).toBeVisible();
  const textBox = await content.boundingBox();
  const inlineBox = await page.getByTestId('inline-text-toolbar').boundingBox();
  expect(inlineBox).not.toBeNull();
  expect(textBox).not.toBeNull();
  expect(inlineBox!.y + inlineBox!.height).toBeLessThanOrEqual(textBox!.y + 1);
  expect(Math.abs(inlineBox!.x - textBox!.x)).toBeLessThan(2);
  const blockBox = await page.locator('[data-block-type="text"]').boundingBox();
  const blockToolbarBox = await page.locator('[data-block-type="text"] > .omb-block-toolbar').boundingBox();
  expect(blockBox).not.toBeNull();
  expect(blockToolbarBox).not.toBeNull();
  expect(blockToolbarBox!.y).toBeGreaterThanOrEqual(blockBox!.y + blockBox!.height - 1);
  const rowBox = await page.locator('.omb-row').first().boundingBox();
  const rowToolbarBox = await page.locator('.omb-row > .omb-row-toolbar').first().boundingBox();
  expect(rowBox).not.toBeNull();
  expect(rowToolbarBox).not.toBeNull();
  expect(rowToolbarBox!.y).toBeGreaterThanOrEqual(rowBox!.y + rowBox!.height - 1);
  for (const id of [
    'inline-block-type',
    'inline-font-size',
    'inline-format-bold',
    'inline-format-italic',
    'inline-format-underline',
    'inline-format-strikethrough',
    'inline-format-superscript',
    'inline-format-subscript',
    'inline-align-left',
    'inline-align-center',
    'inline-align-right',
    'inline-list-ul',
    'inline-list-ol',
    'inline-format-link',
    'inline-clear-format',
  ]) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId('inline-color-swatch')).toBeVisible();
  await expect(page.getByTestId('inline-highlight-swatch')).toBeVisible();

  await page.keyboard.type('Inline typing');
  await expect(content).toContainText('Inline typing');
  await expect(content).not.toContainText('Write something');

  await page.getByTestId('canvas').click({ position: { x: 8, y: 8 } });
  await expect(content).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByTestId('inline-text-toolbar')).toHaveCount(0);

  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');
  await expect(content).toBeFocused();
  await expect(page.getByTestId('inline-text-toolbar')).toBeVisible();
});

async function selectContentText(locator: Locator, start: number, end: number) {
  await locator.evaluate(
    (element, offsets) => {
      const root = element as HTMLElement;
      const point = (target: number) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let remaining = target;
        let node = walker.nextNode() as Text | null;
        let last: Text | null = null;
        while (node) {
          const length = node.textContent?.length ?? 0;
          if (remaining < length) return { node, offset: remaining };
          if (remaining === length) {
            const next = walker.nextNode() as Text | null;
            if (!next) return { node, offset: length };
            if ((next.textContent?.length ?? 0) > 0) return { node: next, offset: 0 };
            node = next;
            last = node;
            continue;
          }
          remaining -= length;
          last = node;
          node = walker.nextNode() as Text | null;
        }
        if (!last) throw new Error('No text node');
        return { node: last, offset: last.textContent?.length ?? 0 };
      };
      const from = point(offsets.start);
      const to = point(offsets.end);
      const range = document.createRange();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    },
    { start, end },
  );
}

test('formats selected text with the inline toolbar without duplicate sidebar controls', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Hello world</p>');
  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello <strong>world</strong></p>');
  await expect(page.getByTestId('inline-format-bold')).toHaveClass(/active/);
  for (const id of ['format-bold', 'format-h1', 'prop-font-size', 'prop-text-color', 'prop-align']) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await expect(page.getByTestId('prop-content')).toBeVisible();
  await expect(page.getByTestId('format-link-input')).toBeVisible();
  await expect(page.getByTestId('prop-link-utm-source')).toBeVisible();

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-italic').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/<em>world<\/em>|<em><strong>world<\/strong><\/em>/);

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-font-size').fill('24');
  await expect(page.getByTestId('prop-content')).toHaveValue(/font-size: 24px/);

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-align-center').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/text-align: center/);

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-superscript').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/<sup>/);

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-link').click();
  await page.getByTestId('inline-link-input').fill('https://example.com');
  await page.getByTestId('inline-link-apply').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/href="https:\/\/example.com"/);
});

test('converts blocks, lists and clears inline formatting', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Hello world</p>');
  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');

  await selectContentText(content, 0, 11);
  await page.getByTestId('inline-block-type').selectOption('h2');
  await expect(page.getByTestId('prop-content')).toHaveValue('<h2>Hello world</h2>');

  await selectContentText(content, 0, 11);
  await page.getByTestId('inline-list-ul').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<ul><li>Hello world</li></ul>');

  await selectContentText(content, 0, 11);
  await page.getByTestId('inline-list-ol').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<ol><li>Hello world</li></ol>');

  await selectContentText(content, 0, 11);
  await page.getByTestId('inline-clear-format').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello world</p>');
});

test('shows row and block toolbars only for selected elements without move arrows', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('add-row-1').click();
  await page.getByTestId('add-row-1').click();
  const rows = page.locator('.omb-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator(':scope > .omb-row-toolbar')).toHaveCSS('opacity', '0');
  await expect(rows.nth(1).locator(':scope > .omb-row-toolbar')).toHaveCSS('opacity', '1');
  await rows.nth(0).hover();
  await expect(rows.nth(0).locator(':scope > .omb-row-toolbar')).toHaveCSS('opacity', '0');
  const rowToolbar = rows.nth(1).locator(':scope > .omb-row-toolbar');
  await expect(rowToolbar.locator('.omb-handle')).toHaveCount(1);
  await expect(rowToolbar.locator('.omb-row-label')).toContainText('Row 2');
  await expect(rowToolbar.locator('[title="Delete row"]')).toHaveCount(1);
  await expect(rowToolbar.locator('[title="Move row up"]')).toHaveCount(0);
  await expect(rowToolbar.locator('[title="Move row down"]')).toHaveCount(0);

  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('palette-image').click();
  const textBlock = page.locator('[data-block-type="text"]');
  const imageBlock = page.locator('[data-block-type="image"]');
  await expect(textBlock.locator(':scope > .omb-block-toolbar')).toHaveCSS('opacity', '0');
  await expect(imageBlock.locator(':scope > .omb-block-toolbar')).toHaveCSS('opacity', '1');
  await textBlock.hover();
  await expect(textBlock.locator(':scope > .omb-block-toolbar')).toHaveCSS('opacity', '0');
  const blockToolbar = imageBlock.locator(':scope > .omb-block-toolbar');
  await expect(blockToolbar.locator('.omb-handle')).toHaveCount(1);
  await expect(blockToolbar.locator('[title="Duplicate block"]')).toHaveCount(1);
  await expect(blockToolbar.locator('[title="Delete block"]')).toHaveCount(1);
  await expect(blockToolbar.locator('[title="Move block up"]')).toHaveCount(0);
  await expect(blockToolbar.locator('[title="Move block down"]')).toHaveCount(0);
});

test('formats extended selections without nesting duplicate strong tags', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Hello world again</p>');
  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello <strong>world</strong> again</p>');

  await selectContentText(content, 6, 17);
  await page.getByTestId('inline-format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello <strong>world again</strong></p>');

  await selectContentText(content, 6, 17);
  await page.getByTestId('inline-format-bold').click();
  await expect(page.getByTestId('prop-content')).toHaveValue('<p>Hello world again</p>');
});

test('supports Unlayer-style link options, built-in social logos and video provider controls', async ({ page }) => {
  // The logos are served from the deployed demo, so answer those requests from the build.
  await page.route('https://joconh.github.io/OpenMailBuilder/brand/*', async (route) => {
    const file = route.request().url().split('/').pop()!;
    const local = await page.request.get(`/OpenMailBuilder/demo/brand/${file}`);
    await route.fulfill({ response: local });
  });
  await newDesign(page);
  await page.getByTestId('palette-button').click();
  await page.getByTestId('prop-button-href').fill('https://example.com/demo');
  await page.getByTestId('button-link-target').selectOption('_self');
  await page.getByTestId('button-link-nofollow').check();
  await page.getByTestId('button-link-utm-source').fill('email');
  await page.getByTestId('prop-button-height').fill('48');
  await page.getByTestId('prop-button-full-width').check();
  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('href="https://example.com/demo?utm_source=email"');
  expect(html).toContain('target="_self" rel="nofollow"');
  expect(html).toContain('height:48px');
  expect(html).toContain('display:table;width:100%');
  await page.getByTestId('modal-close').click();

  await newDesign(page);
  await page.getByTestId('palette-social').click();
  const social = page.locator('[data-block-type="social"]');
  await expect(social.locator('img').first()).toHaveAttribute('src', /\/brand\/website\.png$/);
  await page.getByTestId('prop-social-link-network-0').selectOption('email');
  await page.getByTestId('prop-social-icon-only').check();
  await expect(social.locator('a').first()).not.toContainText('Website');
  await expect(social.locator('img').first()).toHaveAttribute('src', /\/brand\/email\.png$/);

  await newDesign(page);
  await page.route('https://vimeo.com/api/oembed.json?*', (route) =>
    route.fulfill({
      json: { thumbnail_url: 'https://i.vimeocdn.com/video/76979871_1280' },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  await page.getByTestId('palette-video').click();
  await page.getByTestId('prop-video-href').fill('https://vimeo.com/76979871');
  await expect(page.getByTestId('prop-video-thumbnail-src')).toHaveValue(
    'https://i.vimeocdn.com/video/76979871_1280',
  );
  await page.getByTestId('prop-video-aspect-ratio').selectOption('16:9');
  await page.getByTestId('prop-video-provider-badge').check();
  await expect(page.locator('[data-block-type="video"] .omb-video-provider-badge')).toBeVisible();
  await page.getByTestId('prop-video-play-size').fill('64');
  await expect(page.locator('[data-block-type="video"] .omb-video-play-brand')).toHaveCSS(
    'height',
    '64px',
  );
});

test('manages multiple design drafts with save, rename, duplicate and delete', async ({ page }) => {
  await page.getByTestId('designs-tab').click();
  await expect(page.getByTestId('designs-panel')).toBeVisible();
  await expect(page.getByTestId('designs-empty')).toBeVisible();

  // Save the starter email as a named draft.
  await page.getByTestId('draft-name-input').fill('Spring campaign');
  await page.getByTestId('save-as-draft-btn').click();
  await expect(page.getByTestId('draft-item-0')).toContainText('Spring campaign');
  await expect(page.getByTestId('draft-item-0')).toContainText('Current');
  await expect(page.getByTestId('draft-status-0')).toContainText('Saved');

  // Editing the active draft shows unsaved state, then autosaves.
  await page.getByTestId('blocks-tab').click();
  await page.getByTestId('palette-text').click();
  await page.getByTestId('designs-tab').click();
  await expect(page.getByTestId('draft-status-0')).toContainText('Unsaved changes');
  await expect(page.getByTestId('draft-status-0')).toContainText('Saved', { timeout: 5000 });

  // Create a second blank draft; the first draft was already saved, so no confirmation is needed.
  await page.getByTestId('draft-name-input').fill('Empty shell');
  await page.getByTestId('create-draft-btn').click();
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(2);
  const emptyIndex = await page
    .locator('[data-testid^="draft-item-"]')
    .filter({ hasText: 'Empty shell' })
    .evaluate((el) => Number(el.dataset.testid!.replace('draft-item-', '')));

  // Rename the blank draft inline.
  await page.getByTestId(`rename-draft-${emptyIndex}`).click();
  await page.getByTestId(`draft-rename-input-${emptyIndex}`).fill('');
  await page.getByTestId(`draft-rename-save-${emptyIndex}`).click();
  await expect(page.getByTestId(`draft-rename-error-${emptyIndex}`)).toContainText(
    'Design name is required',
  );
  await page.getByTestId(`draft-rename-input-${emptyIndex}`).fill('Welcome flow');
  await page.getByTestId(`draft-rename-save-${emptyIndex}`).click();
  await expect(page.getByTestId('draft-item-0')).toContainText('Welcome flow');
  await expect(page.getByTestId('prop-email-name')).toHaveValue('Welcome flow');

  // Duplicate the draft, then open the original campaign.
  await page.getByTestId('duplicate-draft-0').click();
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(3);
  await expect(page.getByTestId('draft-item-0')).toContainText('Welcome flow (copy)');
  const campaignIndex = await page
    .locator('[data-testid^="draft-item-"]')
    .filter({ hasText: 'Spring campaign' })
    .evaluate((el) => Number(el.dataset.testid!.replace('draft-item-', '')));
  await page.getByTestId(`open-draft-${campaignIndex}`).click();
  await expect(page.locator('[data-block-type="text"]').last()).toContainText('Write something');
  await expect(page.locator(`[data-testid="draft-item-${campaignIndex}"]`)).toContainText('Current');

  // Delete the active campaign with confirmation; the canvas stays open and unlinked.
  await page.getByTestId(`delete-draft-${campaignIndex}`).click();
  await expect(page.getByTestId('confirm-dialog')).toBeVisible();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Delete draft?');
  await page.getByTestId('confirm-cancel').click();
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(3);
  await page.getByTestId(`delete-draft-${campaignIndex}`).click();
  await page.getByTestId('confirm-accept').click();
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(2);
  await expect(page.getByTestId('toast')).toContainText('Canvas unlinked');
  await expect(page.locator('[data-block-type="text"]').last()).toContainText('Write something');

  // Search filters drafts and reload keeps them persisted.
  await page.getByTestId('draft-search').fill('Welcome');
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(2);
  await page.getByTestId('draft-search').fill('missing');
  await expect(page.getByTestId('designs-empty')).toContainText('No drafts match');
  await page.getByTestId('draft-search').fill('');
  await page.reload();
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await page.getByTestId('designs-tab').click();
  await expect(page.locator('[data-testid^="draft-item-"]')).toHaveCount(2);
});

test('previews, searches, renames and safely restores saved versions', async ({ page }) => {
  await page.getByTestId('history-tab').click();
  await expect(page.getByTestId('history-panel')).toBeVisible();
  await expect(page.getByTestId('history-empty')).toBeVisible();

  await page.getByTestId('version-name').fill('Baseline');
  await page.getByTestId('save-version-btn').click();
  await expect(page.getByTestId('history-item-0')).toContainText('Baseline');

  // Change the design, then restore the baseline; the change is auto-snapshotted.
  await page.getByTestId('prop-email-name').fill('Changed after snapshot');
  await page.getByTestId('restore-version-0').click();
  await expect(page.getByTestId('confirm-dialog')).toBeVisible();
  await page.getByTestId('confirm-accept').click();
  await expect(page.getByTestId('prop-email-name')).not.toHaveValue('Changed after snapshot');
  await expect(page.locator('[data-testid^="history-item-"]')).toHaveCount(2);
  const autoItem = page
    .locator('[data-testid^="history-item-"]')
    .filter({ hasText: 'Auto-snapshot' });
  await expect(autoItem).toHaveCount(1);
  await expect(autoItem.getByTestId('version-auto-badge')).toBeVisible();

  // Preview the auto snapshot in a sandboxed frame, then rename it.
  const autoIndex = await autoItem.evaluate((el) =>
    Number(el.dataset.testid!.replace('history-item-', '')),
  );
  await page.getByTestId(`preview-version-${autoIndex}`).click();
  await expect(page.getByTestId('modal')).toBeVisible();
  await expect(page.locator('#omb-modal-title')).toContainText('Version preview');
  const frame = page.frameLocator('[data-testid="version-preview-frame"]');
  await expect(frame.locator('body')).toBeVisible();
  await page.getByTestId('modal-close').click();
  await expect(page.getByTestId('modal')).toHaveCount(0);

  await page.getByTestId(`rename-version-${autoIndex}`).click();
  await page.getByTestId(`rename-version-input-${autoIndex}`).fill('Before restore');
  await page.getByTestId(`rename-version-save-${autoIndex}`).click();
  await expect(page.locator('[data-testid^="history-item-"]').filter({ hasText: 'Before restore' })).toHaveCount(1);

  // Search matches version names and design names.
  await page.getByTestId('version-search').fill('Before restore');
  await expect(page.locator('[data-testid^="history-item-"]')).toHaveCount(1);
  await page.getByTestId('version-search').fill('Changed after snapshot');
  await expect(page.locator('[data-testid^="history-item-"]')).toHaveCount(1);
  await page.getByTestId('version-search').fill('missing');
  await expect(page.getByTestId('history-empty')).toContainText('No versions match');
  await page.getByTestId('version-search').fill('');

  // Restoring is undoable.
  const renamedIndex = await page
    .locator('[data-testid^="history-item-"]')
    .filter({ hasText: 'Before restore' })
    .evaluate((el) => Number(el.dataset.testid!.replace('history-item-', '')));
  await page.getByTestId(`restore-version-${renamedIndex}`).click();
  await expect(page.getByTestId('confirm-accept')).toBeVisible();
  await page.getByTestId('confirm-accept').click();
  await expect(page.getByTestId('prop-email-name')).toHaveValue('Changed after snapshot');
  await page.getByTestId('undo-btn').click();
  await expect(page.getByTestId('prop-email-name')).not.toHaveValue('Changed after snapshot');
});

test('manages saved templates and content with previews, filters and validation', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Reusable offer</p>');

  // Save both the row and block for reuse.
  await page.getByTestId('rows-tab').click();
  await page.getByTestId('save-row-name').fill('Offer row');
  await page.getByTestId('save-row-btn').click();
  await expect(page.getByTestId('toast')).toContainText('Row saved');

  await page.getByTestId('saved-tab').click();
  await page.getByTestId('save-block-name').fill('Offer block');
  await page.getByTestId('save-block-btn').click();
  await expect(page.getByTestId('saved-block-item-0')).toContainText('Offer block');
  await expect(page.getByTestId('saved-row-item-0')).toContainText('Offer row');
  expect(await page.getByTestId('saved-block-preview-0').getAttribute('srcdoc')).toContain(
    'Reusable offer',
  );
  expect(await page.getByTestId('saved-row-preview-0').getAttribute('srcdoc')).toContain(
    'Reusable offer',
  );

  // Search and filters narrow the lists, with dedicated no-match states.
  await page.getByTestId('saved-search').fill('Offer row');
  await expect(page.getByTestId('saved-row-item-0')).toContainText('Offer row');
  await expect(page.getByTestId('saved-block-item-0')).toHaveCount(0);
  await page.getByTestId('saved-search').fill('missing');
  await expect(page.getByTestId('saved-blocks-no-match')).toBeVisible();
  await expect(page.getByTestId('saved-rows-no-match')).toBeVisible();
  await page.getByTestId('saved-search').fill('');
  await page.getByTestId('saved-filter-blocks').click();
  await expect(page.getByTestId('saved-block-item-0')).toBeVisible();
  await expect(page.getByTestId('saved-row-item-0')).toHaveCount(0);
  await page.getByTestId('saved-filter-rows').click();
  await expect(page.getByTestId('saved-row-item-0')).toBeVisible();
  await page.getByTestId('saved-filter-all').click();

  // Rename validates inline and duplicate adds a copy.
  await page.getByTestId('rename-saved-block-0').click();
  await page.getByTestId('rename-saved-block-input-0').fill('   ');
  await page.getByTestId('rename-saved-block-save-0').click();
  await expect(page.getByTestId('rename-saved-block-error-0')).toContainText(
    'Block name is required',
  );
  await page.getByTestId('rename-saved-block-input-0').fill('Offer CTA');
  await page.getByTestId('rename-saved-block-save-0').click();
  await expect(page.getByTestId('saved-block-item-0')).toContainText('Offer CTA');
  await page.getByTestId('duplicate-saved-row-0').click();
  await expect(page.locator('[data-testid^="saved-row-item-"]')).toHaveCount(2);
  await expect(page.getByTestId('saved-rows-list')).toContainText('Offer row (copy)');

  // Deleting asks for confirmation and can be cancelled.
  await page.getByTestId('delete-saved-block-0').click();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Delete saved block?');
  await page.getByTestId('confirm-cancel').click();
  await expect(page.locator('[data-testid^="saved-block-item-"]')).toHaveCount(1);
  await page.getByTestId('delete-saved-block-0').click();
  await page.getByTestId('confirm-accept').click();
  await expect(page.getByTestId('saved-blocks-empty')).toBeVisible();

  // Templates have previews, search, filters, validation and actions.
  await page.getByTestId('templates-tab').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(3);
  expect(await page.getByTestId('template-preview-0').getAttribute('srcdoc')).toContain('Welcome');
  await page.getByTestId('save-template-name').fill('Offer template');
  await page.getByTestId('save-template-btn').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(4);
  let customIndex = await page
    .locator('.omb-template-card')
    .filter({ hasText: 'Offer template' })
    .evaluate((el) => Number(el.dataset.testid!.replace('template-card-', '')));
  expect(await page.getByTestId(`template-preview-${customIndex}`).getAttribute('srcdoc')).toContain(
    'Reusable offer',
  );

  await page.getByTestId('template-search').fill('onboarding');
  await expect(page.locator('.omb-template-card')).toHaveCount(1);
  await expect(page.locator('.omb-template-card')).toContainText('Welcome email');
  await page.getByTestId('template-search').fill('missing');
  await expect(page.getByTestId('templates-empty')).toContainText('No templates match');
  await page.getByTestId('template-search').fill('');
  await page.getByTestId('template-filter-custom').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(1);
  await page.getByTestId('template-filter-starters').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(3);
  await page.getByTestId('template-filter-all').click();

  await page.getByTestId(`rename-template-${customIndex}`).click();
  await page.getByTestId(`rename-template-input-${customIndex}`).fill('');
  await page.getByTestId(`rename-template-save-${customIndex}`).click();
  await expect(page.getByTestId(`rename-template-error-${customIndex}`)).toContainText(
    'Template name is required',
  );
  await page.getByTestId(`rename-template-input-${customIndex}`).fill('Renamed template');
  await page.getByTestId(`rename-template-save-${customIndex}`).click();
  await expect(page.locator('.omb-template-card').filter({ hasText: 'Renamed template' })).toHaveCount(1);

  await page.getByTestId('duplicate-template-0').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(5);
  await expect(page.locator('.omb-template-list')).toContainText('Welcome email (copy)');
  customIndex = await page
    .locator('.omb-template-card')
    .filter({ hasText: 'Renamed template' })
    .evaluate((el) => Number(el.dataset.testid!.replace('template-card-', '')));
  await page.getByTestId(`delete-template-${customIndex}`).click();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Delete template?');
  await page.getByTestId('confirm-accept').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(4);

  // Using a template with existing content confirms and keeps the replacement undoable.
  await page.getByTestId('use-template-0').click();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Use this template?');
  await page.getByTestId('confirm-accept').click();
  await expect(page.getByTestId('blocks-tab')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('email-canvas')).toContainText('Welcome');
  await page.getByTestId('undo-btn').click();
  await expect(page.locator('[data-block-type="text"]').last()).toContainText('Reusable offer');
});

test('supports accessible keyboard editing and exposes touch-friendly controls', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await expect(page.locator('.omb-block-toolbar').first()).toHaveCSS('visibility', 'hidden');

  const expectTouchTargets = async (state: string) => {
    const tooSmall = await page.evaluate(() => {
      const root = document.querySelector('.omb-shell');
      if (!root) return [];
      const selector = [
        'button',
        'a[href]',
        '[role="button"]',
        '[role="tab"]',
        '[role="treeitem"]',
        'input:not([type="checkbox"]):not([type="hidden"])',
        'select',
        'textarea',
        'label.omb-toggle',
        'summary',
      ].join(',');
      return Array.from(root.querySelectorAll<HTMLElement>(selector)).flatMap((el) => {
        if (el.closest('.omb-email, .omb-preview-frame, .omb-preview-stage')) return [];
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return [];
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return [];
        // Allow for sub-pixel rounding while panels animate.
        if (Math.round(rect.width) >= 44 && Math.round(rect.height) >= 44) return [];
        return [
          {
            selector: el.dataset.testid || el.getAttribute('aria-label') || el.className || el.tagName,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        ];
      });
    });
    expect(tooSmall, state).toEqual([]);
  };

  await expectTouchTargets('initial shell');
  await page.getByTestId('more-actions-btn').click();
  await expectTouchTargets('more menu');
  await page.getByTestId('more-actions-btn').click();

  await page.getByTestId('toggle-blocks-panel').click();
  await expect(page.locator('.omb-sidebar-left')).toHaveClass(/is-open/);
  await expectTouchTargets('blocks panel');
  await page.getByTestId('palette-image').click();
  await page.getByTestId('rows-tab').click();
  await expectTouchTargets('rows and layers panel');
  await page.getByTestId('audit-tab').click();
  await expectTouchTargets('audit panel');
  await page.getByTestId('designs-tab').click();
  await expect(page.getByTestId('designs-panel')).toBeVisible();
  await expectTouchTargets('designs panel');
  await page.getByTestId('draft-name-input').fill('Touch draft');
  await page.getByTestId('save-as-draft-btn').click();
  await expect(page.getByTestId('draft-item-0')).toContainText('Touch draft');
  await expectTouchTargets('designs panel with drafts');
  await page.getByTestId('rename-draft-0').click();
  await expectTouchTargets('designs rename form');
  await page.getByTestId('draft-rename-cancel-0').click();
  await page.getByTestId('saved-tab').click();
  await expect(page.getByTestId('saved-panel')).toBeVisible();
  await expectTouchTargets('saved content panel');
  await page.getByTestId('save-block-name').fill('Touch block');
  await page.getByTestId('save-block-btn').click();
  await expect(page.getByTestId('saved-block-item-0')).toContainText('Touch block');
  await expectTouchTargets('saved content panel with items');
  await page.getByTestId('rename-saved-block-0').click();
  await expectTouchTargets('saved content rename form');
  await page.getByTestId('rename-saved-block-cancel-0').click();
  await page.getByTestId('templates-tab').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(3);
  await expectTouchTargets('templates panel');
  await page.getByTestId('save-template-btn').click();
  await expect(page.locator('.omb-template-card')).toHaveCount(4);
  await expectTouchTargets('templates panel with custom template');
  await page.getByTestId('history-tab').click();
  await page.getByTestId('version-name').fill('Touch version');
  await page.getByTestId('save-version-btn').click();
  await expect(page.getByTestId('history-item-0')).toContainText('Touch version');
  await expectTouchTargets('history panel');
  await page.getByTestId('preview-version-0').click();
  await expect(page.getByTestId('modal')).toBeVisible();
  await expectTouchTargets('version preview modal');
  await page.getByTestId('modal-close').click();
  await page.getByTestId('close-left-panel').click();

  await page.getByTestId('toggle-properties-panel').click();
  await expect(page.locator('.omb-sidebar-right')).toHaveClass(/is-open/);
  await expectTouchTargets('properties sheet');
  await page.getByTestId('prop-image-library').click();
  await expect(page.getByTestId('media-dialog')).toBeVisible();
  await expectTouchTargets('media library dialog');
  await page.getByTestId('media-close').click();
  await expect(page.getByTestId('media-dialog')).toHaveCount(0);
  await page.getByTestId('props-back-to-design').click();
  await expect(page.getByTestId('section-design-brand-kit')).toBeVisible();
  await expectTouchTargets('brand styles panel');
  await page.getByTestId('brand-primary-color').fill('#123456');
  await expect(page.getByTestId('brand-reset-primaryColor')).toBeVisible();
  await expectTouchTargets('brand style override reset');
  await page.getByTestId('brand-reset-primaryColor').click();
  await expect(page.getByTestId('brand-state-primaryColor')).toHaveText('Default');
  await page.getByTestId('close-right-panel').click();

  const textBlock = page.locator('.omb-text-content').first();
  await textBlock.focus();
  await page.keyboard.press('Enter');
  await expect(textBlock).toHaveAttribute('aria-readonly', 'false');
  await expect(page.getByTestId('inline-text-toolbar')).toBeVisible();
  await expectTouchTargets('inline editing toolbar');
  await page.getByTestId('inline-format-link').click();
  await expect(page.getByTestId('inline-link-popover')).toBeVisible();
  await expectTouchTargets('inline link popover');
  await page.keyboard.press('Escape');
  await context.close();
});

test('validates inline links, edits existing UTM values and removes links', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('prop-content').fill('<p>Hello world</p>');
  const content = page.locator('[data-block-type="text"] .omb-text-content');
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');

  await selectContentText(content, 6, 11);
  await page.getByTestId('inline-format-link').click();
  await page.getByTestId('inline-link-input').fill('javascript:alert(1)');
  await page.getByTestId('inline-link-apply').click();
  await expect(page.getByTestId('inline-link-error')).toHaveAttribute('role', 'alert');
  await expect(page.getByTestId('inline-link-input')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('prop-content')).not.toHaveValue(/<a/);

  await page.getByTestId('inline-link-input').fill('example.com');
  await page.getByTestId('inline-link-apply').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/href="https:\/\/example.com"/);
  await expect(page.getByTestId('inline-link-popover')).toHaveCount(0);

  await page
    .getByTestId('prop-content')
    .fill(
      '<p>Read <a href="https://example.com/docs?utm_source=old&amp;utm_campaign=launch#top" target="_self" rel="nofollow">docs</a> now</p>',
    );
  await content.click();
  await expect(content).toHaveAttribute('contenteditable', 'true');
  await selectContentText(content, 5, 9);
  await page.getByTestId('inline-format-link').click();
  await expect(page.getByTestId('inline-link-input')).toHaveValue('https://example.com/docs#top');
  await expect(page.getByTestId('inline-link-utm-source')).toHaveValue('old');
  await expect(page.getByTestId('inline-link-utm-campaign')).toHaveValue('launch');
  await page.getByTestId('inline-link-utm-source').fill('updated');
  await page.getByTestId('inline-link-apply').click();
  await expect(page.getByTestId('prop-content')).toHaveValue(/utm_source=updated/);
  await expect(page.getByTestId('prop-content')).not.toHaveValue(/utm_source=old/);

  await selectContentText(content, 5, 9);
  await page.getByTestId('inline-format-link').click();
  await page.getByTestId('inline-link-remove').click();
  await expect(page.getByTestId('prop-content')).not.toHaveValue(/<a/);
  await expect(page.getByTestId('prop-content')).toHaveValue(/Read docs now/);
});

test('filters audit findings by severity', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-image').click();
  await page.getByTestId('prop-image-src').fill('');
  await page.getByTestId('prop-image-alt').fill('');
  await page.getByTestId('audit-tab').click();
  await expect(page.getByTestId('audit-count-error')).toHaveText('1');
  await expect(page.getByTestId('audit-count-warning')).toHaveText('1');
  await page.getByTestId('audit-filter-error').click();
  await expect(page.getByTestId('audit-filter-error')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('audit-issue-0')).toContainText('Image block has no source');
  await page.getByTestId('audit-issue-0').click();
  await expect(page.getByTestId('prop-image-src')).toBeVisible();
  await page.getByTestId('audit-tab').click();
  await page.getByTestId('audit-filter-warning').click();
  await expect(page.getByTestId('audit-issue-0')).toContainText('Image is missing alt text');
});

test('inserts rows and blocks from visible insertion affordances', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await expect(page.locator('.omb-block')).toHaveCount(1);
  await page.locator('[data-testid^="insert-block-after-"]').click();
  await expect(page.locator('.omb-block')).toHaveCount(2);
  await expect(page.locator('.omb-block.is-selected')).toHaveCount(1);
  await page.getByTestId('add-row-1').click();
  await expect(page.locator('.omb-row')).toHaveCount(2);
  await page.getByTestId('insert-row-after-1').click();
  await expect(page.locator('.omb-row')).toHaveCount(3);
  await page.getByTestId('canvas-add-row').click();
  await expect(page.locator('.omb-row')).toHaveCount(4);
});

test('navigates and edits structure from the keyboard-accessible layers tree', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-text').click();
  await page.getByTestId('palette-image').click();
  await page.getByTestId('rows-tab').click();
  await expect(page.getByTestId('layers-tree')).toHaveAttribute('role', 'tree');
  const rows = page.locator('[role="treeitem"][aria-level="1"]');
  const columns = page.locator('[role="treeitem"][aria-level="2"]');
  const blocks = page.locator('[role="treeitem"][aria-level="3"]');
  await expect(rows).toHaveCount(1);
  await expect(columns).toHaveCount(1);
  await expect(blocks).toHaveCount(2);

  await blocks.first().click();
  await expect(blocks.first()).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-block-type="text"]')).toHaveClass(/is-selected/);
  await blocks.first().focus();
  await blocks.first().press('ArrowDown');
  await expect(blocks.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(blocks.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-block-type="image"]')).toHaveClass(/is-selected/);

  await page.keyboard.press('ArrowLeft');
  await expect(columns.first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(columns.first()).toHaveAttribute('aria-expanded', 'false');
  await expect(blocks).toHaveCount(0);
  await columns.first().press('ArrowRight');
  await expect(blocks).toHaveCount(2);

  await rows.first().locator('.omb-tree-toggle').click();
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'false');
  await expect(columns).toHaveCount(0);
});

test('organizes the inspector into collapsible keyboard-accessible sections', async ({ page }) => {
  await newDesign(page);
  const details = page.getByTestId('section-design-details');
  await expect(details).toBeVisible();
  await expect(details).toHaveAttribute('open', '');
  await expect(page.getByTestId('section-design-theme')).toBeVisible();
  await expect(page.getByTestId('section-design-merge-tags')).toBeVisible();
  await expect(page.getByTestId('section-spacing')).toHaveCount(0);
  const designTitles = await page.locator('.omb-inspector-summary .omb-inspector-title').allTextContents();
  expect(designTitles).toEqual(['Details', 'Layout & typography', 'Brand styles', 'Merge tags']);

  await details.locator('summary').click();
  await expect(details).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('prop-email-name')).toBeHidden();
  await details.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');
  await expect(page.getByTestId('prop-email-name')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(details).not.toHaveAttribute('open', '');
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');

  await page.getByTestId('palette-text').click();
  await expect(page.getByTestId('section-content')).toHaveAttribute('open', '');
  await expect(page.getByTestId('section-link')).toBeVisible();
  await expect(page.getByTestId('section-typography')).toBeVisible();
  await expect(page.getByTestId('section-block-appearance')).toBeVisible();
  await expect(page.getByTestId('section-spacing')).toBeVisible();
  await expect(page.getByTestId('section-visibility')).toBeVisible();
  await expect(page.getByTestId('section-condition')).toBeVisible();
  const textTitles = await page.locator('.omb-inspector-summary .omb-inspector-title').allTextContents();
  expect(textTitles).toEqual([
    'Content',
    'Link & tracking',
    'Typography',
    'Appearance',
    'Spacing',
    'Visibility',
    'Display condition',
  ]);

  await page.getByTestId('section-visibility').locator('summary').click();
  await expect(page.getByTestId('section-visibility')).not.toHaveAttribute('open', '');
  await page.getByTestId('palette-image').click();
  await expect(page.getByTestId('section-block-size')).toBeVisible();
  await expect(page.getByTestId('section-visibility')).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('prop-image-src')).toBeVisible();
});

test('edits labels, captions, menu items and table cells inline with cancel and undo', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-button').click();
  await page.getByTestId('prop-button-text').fill('Original label');
  const buttonLabel = page.getByTestId('inline-button-label');
  await expect(buttonLabel).toHaveAttribute('contenteditable', 'false');
  await buttonLabel.click();
  await expect(buttonLabel).toHaveAttribute('contenteditable', 'false');
  await buttonLabel.dblclick();
  await expect(buttonLabel).toHaveAttribute('contenteditable', 'true');
  await buttonLabel.fill('Buy now');
  await page.keyboard.press('Enter');
  await expect(buttonLabel).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByTestId('prop-button-text')).toHaveValue('Buy now');
  await page.getByTestId('undo-btn').click();
  await expect(page.getByTestId('prop-button-text')).toHaveValue('Original label');

  await page.getByTestId('palette-image').click();
  await page.getByTestId('prop-image-caption').fill('Original caption');
  const caption = page.getByTestId('inline-image-caption');
  await caption.dblclick();
  await expect(caption).toHaveAttribute('contenteditable', 'true');
  await caption.fill('Updated caption');
  await page.keyboard.press('Enter');
  await expect(caption).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByTestId('prop-image-caption')).toHaveValue('Updated caption');
  await caption.dblclick();
  await caption.fill('Discard this caption');
  await page.keyboard.press('Escape');
  await expect(caption).toHaveAttribute('contenteditable', 'false');
  await expect(caption).toHaveText('Updated caption');
  await expect(page.getByTestId('prop-image-caption')).toHaveValue('Updated caption');

  await page.getByTestId('palette-menu').click();
  const menuLabel = page.getByTestId('inline-menu-label-0');
  await menuLabel.dblclick();
  await menuLabel.fill('Start');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prop-menu-label-0')).toHaveValue('Start');

  await page.getByTestId('palette-table').click();
  const header = page.getByTestId('inline-table-header-0');
  await header.dblclick();
  await header.fill('Tier');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prop-table-header-0')).toHaveValue('Tier');
  const cell = page.getByTestId('inline-table-cell-0-0');
  await cell.dblclick();
  await cell.fill('Basic plan');
  await cell.press('Tab');
  await expect(cell).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByTestId('prop-table-cell-0-0')).toHaveValue('Basic plan');
});


const PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nB0AAAAASUVORK5CYII=',
  'base64',
);

test('uploads, validates, searches, replaces and deletes media from the library', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-image').click();
  await page.getByTestId('prop-image-library').click();
  await expect(page.getByTestId('media-dialog')).toBeVisible();
  await expect(page.getByTestId('media-empty')).toBeVisible();
  await expect(page.getByTestId('media-use-btn')).toBeDisabled();

  await page.getByTestId('media-upload-input').setInputFiles({
    name: 'pixel.png',
    mimeType: 'image/png',
    buffer: PIXEL_PNG,
  });
  const card = page.locator('.omb-media-asset').first();
  await expect(card).toContainText('pixel.png');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  const uploadedSrc = await card.locator('img').getAttribute('src');
  expect(uploadedSrc).toMatch(/^data:image\/png;base64,/);
  await page.getByTestId('media-alt-input').fill('Team photo');
  await page.getByTestId('media-use-btn').click();
  await expect(page.getByTestId('media-dialog')).toHaveCount(0);
  await expect(page.getByTestId('prop-image-src')).toHaveValue(uploadedSrc!);
  await expect(page.getByTestId('prop-image-alt')).toHaveValue('Team photo');

  await page.getByTestId('prop-image-library').click();
  await expect(page.getByTestId('media-dialog')).toBeVisible();
  await page.getByTestId('media-upload-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image'),
  });
  await expect(page.getByTestId('media-upload-error')).toContainText('Only image files can be uploaded');

  await page.getByTestId('media-search').fill('missing');
  await expect(page.getByTestId('media-empty')).toContainText('No images match your search');
  await page.getByTestId('media-search').fill('pixel');
  await expect(page.locator('.omb-media-asset')).toHaveCount(1);
  await page.locator('.omb-media-asset').first().click();
  await page.getByTestId('media-alt-input').fill('Replaced alt');
  await page.getByTestId('media-use-btn').click();
  await expect(page.getByTestId('prop-image-alt')).toHaveValue('Replaced alt');
  await expect(page.getByTestId('prop-image-src')).toHaveValue(uploadedSrc!);

  await page.getByTestId('prop-image-library').click();
  await expect(page.locator('.omb-media-asset')).toHaveCount(1);
  await page.locator('.omb-media-delete').first().click();
  await expect(page.getByTestId('media-delete-confirm-panel')).toBeVisible();
  await page.getByTestId('media-delete-cancel').click();
  await expect(page.locator('.omb-media-asset')).toHaveCount(1);
  await page.locator('.omb-media-delete').first().click();
  await page.getByTestId('media-delete-confirm').click();
  await expect(page.getByTestId('media-empty')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('media-dialog')).toHaveCount(0);
});

test('edits brand styles, propagates defaults, preserves overrides and resets them', async ({ page }) => {
  await newDesign(page);
  const brandSection = page.getByTestId('section-design-brand-kit');
  await expect(brandSection).toBeVisible();
  await expect(page.getByTestId('brand-state-primaryColor')).toHaveText('Default');
  await page.getByTestId('brand-primary-color').fill('#ef4444');
  await page.getByTestId('brand-button-radius').fill('12');
  await page.getByTestId('brand-content-width').evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = '680';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.getByTestId('brand-state-primaryColor')).toHaveText('Customized');
  await expect(page.getByTestId('brand-state-buttonBorderRadius')).toHaveText('Customized');

  await page.getByTestId('palette-button').click();
  const button = page.locator('.omb-el-button a');
  await expect(button).toHaveCSS('background-color', 'rgb(239, 68, 68)');
  await expect(button).toHaveCSS('border-radius', '12px');
  await expect(page.getByTestId('brand-state-button-bg')).toHaveText('Inherited');
  await expect(page.getByTestId('brand-reset-button-bg')).toHaveCount(0);

  await page.getByTestId('preview-btn').click();
  const previewButtonCell = page
    .frameLocator('[data-testid="preview-frame"]')
    .locator('td[bgcolor="#ef4444"]');
  await expect(previewButtonCell).toHaveCSS('background-color', 'rgb(239, 68, 68)');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('background-color:#ef4444');
  expect(html).toContain('border-radius:12px');
  expect(html).toContain('max-width:680px');
  await page.getByTestId('modal-close').click();

  // Element override wins over brand updates until reset.
  await page.getByTestId('prop-button-bg').fill('#2563eb');
  await expect(page.getByTestId('brand-state-button-bg')).toHaveText('Overridden');
  await page.getByTestId('props-back-to-design').click();
  await page.getByTestId('brand-primary-color').fill('#db2777');
  await expect(button).toHaveCSS('background-color', 'rgb(37, 99, 235)');

  // Reset all brand styles keeps explicit element overrides, then the element
  // can be reset back to the configured brand default.
  await page.getByTestId('brand-reset-all').click();
  await expect(page.getByTestId('brand-state-primaryColor')).toHaveText('Default');
  await expect(page.getByTestId('brand-reset-all')).toBeDisabled();
  await expect(button).toHaveCSS('background-color', 'rgb(37, 99, 235)');
  await page.locator('.omb-el-button').click({ position: { x: 40, y: 4 } });
  await expect(page.getByTestId('brand-state-button-bg')).toHaveText('Overridden');
  await page.getByTestId('brand-reset-button-bg').click();
  await expect(button).toHaveCSS('background-color', 'rgb(15, 118, 110)');
  await expect(page.getByTestId('brand-state-button-bg')).toHaveText('Inherited');

  // Resetting a single brand field also follows inherited elements.
  await page.getByTestId('props-back-to-design').click();
  await page.getByTestId('brand-primary-color').fill('#db2777');
  await expect(button).toHaveCSS('background-color', 'rgb(219, 39, 119)');
  await page.getByTestId('brand-reset-primaryColor').click();
  await expect(page.getByTestId('brand-state-primaryColor')).toHaveText('Default');
  await expect(button).toHaveCSS('background-color', 'rgb(15, 118, 110)');
});

test('edits advanced typography and RTL text direction in canvas, preview and export', async ({ page }) => {
  await newDesign(page);
  const bodyDirection = page.getByTestId('prop-body-direction');
  await bodyDirection.focus();
  await expect(bodyDirection).toBeFocused();
  await bodyDirection.selectOption('rtl');
  const canvas = page.getByTestId('email-canvas');
  await expect(canvas).toHaveAttribute('dir', 'rtl');
  await expect(canvas).toHaveCSS('direction', 'rtl');

  await page.getByTestId('palette-text').click();
  const textContent = page.locator('[data-block-type="text"] .omb-text-content');
  const inlineDirection = page.getByTestId('inline-direction');
  await expect(inlineDirection).toBeVisible();
  await inlineDirection.selectOption('auto');
  await expect(textContent).toHaveAttribute('dir', 'auto');
  await expect(textContent).toHaveCSS('text-align', 'start');
  await inlineDirection.selectOption('rtl');
  await expect(textContent).toHaveAttribute('dir', 'rtl');
  await expect(textContent).toHaveCSS('text-align', 'right');

  await page.getByTestId('prop-content').fill('<p>مرحبا</p>');
  await page.getByTestId('prop-text-font').selectOption('Georgia, "Times New Roman", serif');
  await page.getByTestId('prop-text-font-weight').fill('600');
  await page.getByTestId('prop-text-font-style').selectOption('italic');
  await page.getByTestId('prop-text-text-transform').selectOption('uppercase');
  await expect(textContent).toHaveCSS('font-weight', '600');
  await expect(textContent).toHaveCSS('font-style', 'italic');
  await expect(textContent).toHaveCSS('text-transform', 'uppercase');
  await expect(textContent).toHaveCSS('text-align', 'right');

  await page.getByTestId('palette-button').click();
  await page.getByTestId('prop-button-text').fill('Shop now');
  await page.getByTestId('prop-button-font-family').selectOption('Verdana, Geneva, sans-serif');
  await page.getByTestId('prop-button-line-height').fill('22');
  await page.getByTestId('prop-button-font-style').selectOption('italic');
  await page.getByTestId('prop-button-direction').selectOption('rtl');
  const buttonLink = page.locator('[data-block-type="button"] a');
  await expect(buttonLink).toHaveCSS('font-family', /Verdana/);
  await expect(buttonLink).toHaveCSS('line-height', '22px');
  await expect(buttonLink).toHaveCSS('font-style', 'italic');
  await expect(buttonLink).toHaveCSS('direction', 'rtl');
  await expect(page.locator('[data-block-type="button"] .omb-el-button')).toHaveAttribute('dir', 'rtl');

  await page.getByTestId('palette-menu').click();
  await page.getByTestId('prop-menu-line-height').fill('30');
  await page.getByTestId('prop-menu-text-transform').selectOption('uppercase');
  await page.getByTestId('prop-menu-font-style').selectOption('italic');
  await page.getByTestId('prop-menu-direction').selectOption('rtl');
  const menu = page.locator('[data-block-type="menu"] nav');
  await expect(menu).toHaveCSS('line-height', '30px');
  await expect(menu).toHaveCSS('font-style', 'italic');
  await expect(menu).toHaveCSS('text-transform', 'uppercase');
  await expect(menu).toHaveCSS('direction', 'rtl');

  await page.getByTestId('palette-table').click();
  await page.getByTestId('prop-table-line-height').fill('21');
  await page.getByTestId('prop-table-font-weight').fill('500');
  await page.getByTestId('prop-table-header-font-weight').fill('800');
  await page.getByTestId('prop-table-letter-spacing').fill('0.75');
  await page.getByTestId('prop-table-text-transform').selectOption('uppercase');
  await page.getByTestId('prop-table-direction').selectOption('rtl');
  const table = page.locator('[data-block-type="table"] table');
  await expect(table).toHaveCSS('line-height', '21px');
  await expect(table).toHaveCSS('letter-spacing', '0.75px');
  await expect(table).toHaveCSS('text-transform', 'uppercase');
  await expect(table).toHaveCSS('direction', 'rtl');
  await expect(page.locator('[data-block-type="table"] th').first()).toHaveCSS('font-weight', '800');
  await expect(page.locator('[data-block-type="table"] th').first()).toHaveCSS('text-align', 'right');
  await expect(page.locator('[data-block-type="table"] td').first()).toHaveCSS('font-weight', '500');

  await page.getByTestId('palette-social').click();
  await page.getByTestId('prop-social-font-family').selectOption('Tahoma, Verdana, Segoe UI, sans-serif');
  await page.getByTestId('prop-social-line-height').fill('20');
  await page.getByTestId('prop-social-font-weight').fill('500');
  await page.getByTestId('prop-social-letter-spacing').fill('1');
  await page.getByTestId('prop-social-text-transform').selectOption('lowercase');
  await page.getByTestId('prop-social-direction').selectOption('rtl');
  const socialLink = page.locator('[data-block-type="social"] a').first();
  await expect(socialLink).toHaveCSS('line-height', '20px');
  await expect(socialLink).toHaveCSS('font-weight', '500');
  await expect(socialLink).toHaveCSS('letter-spacing', '1px');
  await expect(socialLink).toHaveCSS('text-transform', 'lowercase');
  await expect(socialLink).toHaveCSS('direction', 'rtl');

  await page.getByTestId('preview-btn').click();
  const preview = page.frameLocator('[data-testid="preview-frame"]');
  await expect(preview.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(preview.locator('body')).toHaveAttribute('dir', 'rtl');
  await expect(preview.locator('[data-block-type="text"] .omb-text-content')).toHaveCount(0);
  await expect(preview.locator('div').filter({ hasText: 'مرحبا' }).first()).toHaveCSS(
    'direction',
    'rtl',
  );
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('<html lang="en" xmlns="http://www.w3.org/1999/xhtml" dir="rtl">');
  expect(html).toContain('direction:rtl;word-break:break-word;"');
  expect(html).toContain('dir="rtl"');
  expect(html).toContain('font-weight:600;');
  expect(html).toContain('font-style:italic;');
  expect(html).toContain('text-transform:uppercase;');
  expect(html).toContain('text-align:right;');
  expect(html).toContain('font-family:Verdana, Geneva, sans-serif;');
  expect(html).toContain('line-height:22px;');
  expect(html).toContain('line-height:30px;');
  expect(html).toContain('font-weight:800;');
  expect(html).toContain('letter-spacing:0.75px;');
  expect(html).toContain('line-height:20px;');
  expect(html).toContain('text-transform:lowercase;');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-json-btn').click();
  const json = await viewerText(page, 'export-json-code');
  expect(json).toContain('"direction": "rtl"');
  expect(json).toContain('"headerFontWeight": 800');
  await page.getByTestId('modal-close').click();
});

test('localizes typography controls and keeps them accessible in dark and RTL shells', async ({ page }) => {
  await page.goto('/?locale=es');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  const direction = page.getByTestId('prop-body-direction');
  await expect(direction.locator('label')).toHaveCount(0);
  await expect(direction.locator('xpath=..')).toContainText('Dirección del texto');
  await expect(direction.locator('option')).toHaveText([
    'Predeterminado',
    'De izquierda a derecha',
    'De derecha a izquierda',
    'Automático',
  ]);

  await page.evaluate(() => {
    document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
  });
  await expect(direction).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(direction).toHaveCSS('color', 'rgb(241, 245, 249)');

  await page.getByTestId('palette-text').click();
  const inlineDirection = page.getByTestId('inline-direction');
  await expect(inlineDirection).toHaveAttribute('aria-label', 'Dirección del texto');
  await inlineDirection.focus();
  await expect(inlineDirection).toBeFocused();
  // Type-ahead changes a closed <select> on every platform; arrows open a popup on macOS.
  await page.keyboard.press('d');
  await expect(inlineDirection).toHaveValue('ltr');
  await expect(
    page.locator('[data-block-type="text"] .omb-text-content[contenteditable="true"]'),
  ).toHaveAttribute('dir', 'ltr');

  await page.goto('/?locale=ar');
  await expect(page.getByTestId('email-editor')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('prop-body-direction')).toBeVisible();
});

test('edits image crop, focal point and zoom in canvas, preview and export', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-image').click();
  await page
    .getByTestId('prop-image-src')
    .fill(
      'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22300%22%3E%3Crect width=%22100%25%22 height=%22100%25%22 fill=%22%230f766e%22/%3E%3C/svg%3E',
    );

  const fit = page.getByTestId('prop-image-crop-fit');
  const ratio = page.getByTestId('prop-image-crop-ratio');
  const frame = page.locator('.omb-image-frame');
  const image = page.locator('[data-block-type="image"] img');
  await fit.selectOption('contain');
  await ratio.selectOption({ label: '16:9' });
  await expect(frame).toHaveCSS('overflow', 'hidden');
  await expect(image).toHaveCSS('object-fit', 'contain');
  const presetBox = await frame.boundingBox();
  expect(presetBox).not.toBeNull();
  expect(presetBox!.width / presetBox!.height).toBeCloseTo(16 / 9, 1);

  const setRange = (locator: Locator, value: string) =>
    locator.evaluate((element, nextValue) => {
      const input = element as HTMLInputElement;
      input.value = nextValue;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  await setRange(page.getByTestId('prop-image-crop-zoom'), '2');
  await setRange(page.getByTestId('prop-image-crop-focal-x'), '25');
  await setRange(page.getByTestId('prop-image-crop-focal-y'), '75');
  await expect(image).toHaveAttribute('style', /transform: scale\(2\)/);
  await expect(image).toHaveAttribute('style', /transform-origin: 25% 75%/);
  await expect(image).toHaveCSS('object-position', '25% 75%');

  await ratio.selectOption('custom');
  const customRatio = page.getByTestId('prop-image-crop-ratio-custom');
  await expect(customRatio).toBeVisible();
  await customRatio.fill('2');
  const customBox = await frame.boundingBox();
  expect(customBox).not.toBeNull();
  expect(customBox!.width / customBox!.height).toBeCloseTo(2, 1);

  await page.getByTestId('preview-btn').click();
  const srcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  expect(srcdoc).toContain('class="omb-image-crop"');
  expect(srcdoc).toContain('aspect-ratio:2;');
  expect(srcdoc).toContain('object-fit:contain;object-position:25% 75%;');
  expect(srcdoc).toContain('transform:scale(2);transform-origin:25% 75%;');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toContain('class="omb-image-crop"');
  expect(html).toContain('overflow:hidden;aspect-ratio:2;');
  expect(html).toContain('object-fit:contain;object-position:25% 75%;');
  expect(html).toContain('transform:scale(2);transform-origin:25% 75%;');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-json-btn').click();
  const json = await viewerText(page, 'export-json-code');
  expect(json).toContain('"crop": {');
  expect(json).toContain('"aspectRatio": 2');
  expect(json).toContain('"fit": "contain"');
  expect(json).toContain('"zoom": 2');
  expect(json).toContain('"focalX": 25');
  expect(json).toContain('"focalY": 75');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('prop-image-crop-reset').click();
  await expect(frame).not.toHaveCSS('overflow', 'hidden');
  await expect(page.getByTestId('prop-image-crop-ratio-custom')).toHaveCount(0);
  await page.getByTestId('export-html-btn').click();
  const resetHtml = await viewerText(page, 'export-html-code');
  expect(resetHtml).not.toContain('omb-image-crop');
  await page.getByTestId('modal-close').click();
});

test('saves a real cropped copy and uses it in the email', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-image').click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 1000;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#dc2626';
    context.fillRect(0, 0, 1000, 1000);
    context.fillStyle = '#2563eb';
    context.fillRect(1000, 0, 1000, 1000);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByTestId('prop-image-file').setInputFiles({
    name: 'two-colors.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await page.getByTestId('prop-image-crop-ratio').selectOption('1');
  await page.getByTestId('prop-image-crop-focal-x').evaluate((element) => {
    (element as HTMLInputElement).value = '100';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.getByTestId('crop-status')).toContainText('Not saved');
  await page.getByTestId('prop-image-crop-save').click();
  await expect(page.getByTestId('crop-status')).toContainText('Cropped image saved');

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).not.toContain('object-fit');
  const src = /<img src="(data:image\/png;base64,[^"]+)"/.exec(html)![1]!;
  // The right-hand (blue) half, cut square.
  const cut = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return {
      square: image.width === image.height,
      left: Array.from(context.getImageData(2, 2, 1, 1).data.slice(0, 3)),
    };
  }, src);
  expect(cut).toEqual({ square: true, left: [37, 99, 235] });
});

test('keeps image crop controls localized, keyboard operable and dark/RTL friendly', async ({ page }) => {
  await page.goto('/?locale=es');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  await page.getByTestId('palette-image').click();
  const fit = page.getByTestId('prop-image-crop-fit');
  await expect(fit.locator('xpath=..')).toContainText('Modo de recorte');
  await expect(fit.locator('option')).toHaveText(['Recortar para rellenar', 'Ajustar imagen']);
  const ratio = page.getByTestId('prop-image-crop-ratio');
  await expect(ratio.locator('xpath=..')).toContainText('Relación de aspecto');
  await expect(ratio.locator('option')).toContainText([
    'Original',
    '1:1',
    '4:3',
    '3:2',
    '16:9',
    '3:4',
    '9:16',
    'Relación personalizada',
  ]);

  await page.evaluate(() => {
    document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
  });
  await expect(fit).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(fit).toHaveCSS('color', 'rgb(241, 245, 249)');

  await page.goto('/?locale=ar');
  await expect(page.getByTestId('email-editor')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('palette-image').click();
  const rtlRatio = page.getByTestId('prop-image-crop-ratio');
  await rtlRatio.focus();
  await expect(rtlRatio).toBeFocused();
  // Type-ahead changes a closed <select> on every platform; arrows open a popup on macOS.
  await page.keyboard.press('1');
  await expect(rtlRatio).toHaveValue('1');
  await expect(page.locator('.omb-el-image.is-selected .omb-image-frame')).toHaveCSS(
    'overflow',
    'hidden',
  );
});

test('adds countdown blocks with live preview, styling and HTML/text/JSON export', async ({ page }) => {
  await newDesign(page);
  await page.getByTestId('palette-countdown').click();
  const view = page.getByTestId('block-countdown');
  await expect(view).toBeVisible();
  await expect(view).toHaveAttribute('role', 'timer');
  await expect(view).toHaveAttribute('aria-label', /^Countdown timer: /);
  for (const unit of ['days', 'hours', 'minutes', 'seconds']) {
    await expect(page.getByTestId(`countdown-${unit}`)).toBeVisible();
  }
  await expect(page.getByTestId('countdown-label')).toHaveText([
    'Days',
    'Hours',
    'Minutes',
    'Seconds',
  ]);

  await page.getByTestId('prop-countdown-timezone').selectOption('UTC');
  await pickCountdownDate(page, '2035-06-15');
  await expect(page.getByTestId('prop-countdown-target')).toContainText('Jun 15, 2035');
  const seconds = page.getByTestId('countdown-seconds').getByTestId('countdown-value');
  await expect(seconds).toHaveText(/^\d{2}$/);
  const before = await seconds.textContent();
  await page.waitForTimeout(1100);
  await expect(seconds).not.toHaveText(before ?? '');

  await page.getByTestId('prop-countdown-unit-minutes').uncheck();
  await page.getByTestId('prop-countdown-unit-seconds').uncheck();
  await expect(page.getByTestId('countdown-minutes')).toHaveCount(0);
  await expect(page.getByTestId('countdown-seconds')).toHaveCount(0);
  await expect(page.locator('.omb-countdown-cell')).toHaveCount(2);

  await page.getByTestId('prop-countdown-days-label').fill('D');
  await page.getByTestId('prop-countdown-hours-label').fill('H');
  await expect(
    page.getByTestId('countdown-days').getByTestId('countdown-label'),
  ).toHaveText('D');
  await expect(
    page.getByTestId('countdown-hours').getByTestId('countdown-label'),
  ).toHaveText('H');

  await page.getByTestId('prop-countdown-show-labels').uncheck();
  await expect(page.getByTestId('countdown-label')).toHaveCount(0);
  await page.getByTestId('prop-countdown-show-labels').check();
  await expect(page.getByTestId('countdown-label')).toHaveCount(2);

  await page.getByTestId('prop-countdown-align').selectOption('left');
  await page.getByTestId('prop-countdown-direction').selectOption('rtl');
  await page
    .getByTestId('prop-countdown-font-family')
    .selectOption({ label: 'Georgia, "Times New Roman", serif' });
  await page.getByTestId('prop-countdown-font-size').fill('32');
  await page.getByTestId('prop-countdown-font-weight').fill('800');
  await page.getByTestId('prop-countdown-line-height').fill('40');
  await page.getByTestId('prop-countdown-letter-spacing').fill('1');
  await page.getByTestId('prop-countdown-label-size').fill('14');
  await page.getByTestId('prop-countdown-label-font-weight').fill('700');
  await page.getByTestId('prop-countdown-color').fill('#111111');
  await page.getByTestId('prop-countdown-label-color').fill('#222222');
  await page.getByTestId('prop-countdown-cell-bg').fill('#f8fafc');
  await page.getByTestId('prop-countdown-cell-border').fill('#333333');
  await page.getByTestId('prop-countdown-cell-radius').fill('4');
  await page.getByTestId('prop-countdown-cell-gap').fill('12');
  await page.getByTestId('prop-countdown-cell-padding').fill('6');

  await expect(view).toHaveAttribute('dir', 'rtl');
  await expect(view).toHaveCSS('direction', 'rtl');
  await expect(view).toHaveCSS('text-align', 'right');
  const cell = page.locator('.omb-countdown-cell').first();
  await expect(cell).toHaveCSS('border-radius', '4px');
  await expect(cell).toHaveCSS('background-color', 'rgb(248, 250, 252)');
  await expect(cell).toHaveCSS('border-top-color', 'rgb(51, 51, 51)');
  const value = cell.getByTestId('countdown-value');
  await expect(value).toHaveCSS('font-size', '32px');
  await expect(value).toHaveCSS('font-weight', '800');
  await expect(value).toHaveCSS('color', 'rgb(17, 17, 17)');
  const label = cell.getByTestId('countdown-label');
  await expect(label).toHaveCSS('font-size', '14px');
  await expect(label).toHaveCSS('color', 'rgb(34, 34, 34)');

  await page.getByTestId('preview-btn').click();
  const srcdoc = await page.getByTestId('preview-frame').getAttribute('srcdoc');
  // Mail apps cannot tick, so the email states the deadline.
  expect(srcdoc).toMatch(/Ends .+ UTC<\/div>/);
  expect(srcdoc).toContain('data-omb-countdown-units="days,hours"');
  expect(srcdoc).toContain('letter-spacing:1px');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  expect(html).toMatch(/Ends .+ UTC<\/div>/);
  expect(html).toContain('data-omb-countdown-state="active"');
  expect(html).toContain('data-omb-countdown-units="days,hours"');
  expect(html).toContain('font-weight:800');
  expect(html).toContain('letter-spacing:1px');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-text-btn').click();
  const text = await viewerText(page, 'export-text-code');
  expect(text).toMatch(/Ends .+ UTC/);
  await page.getByTestId('modal-close').click();

  await page.getByTestId('prop-countdown-completed').fill('Offer expired');
  // The calendar is still open from the first pick.
  await page.getByTestId('picker-year').fill('2020');
  await page.getByTestId('picker-month').selectOption('1');
  await page.getByTestId('picker-day-2020-01-01').click();
  await page.getByTestId('picker-hour').selectOption('0');
  await page.getByTestId('picker-minute').selectOption('0');
  await expect(page.getByTestId('countdown-completed')).toHaveText('Offer expired');
  await expect(view).toHaveAttribute('role', 'status');

  await page.getByTestId('export-html-btn').click();
  const expiredHtml = await viewerText(page, 'export-html-code');
  expect(expiredHtml).toContain('data-omb-countdown-state="expired"');
  expect(expiredHtml).toContain('role="status"');
  expect(expiredHtml).toContain('Offer expired');
  expect(expiredHtml).not.toContain('role="timer"');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-text-btn').click();
  const expiredText = await viewerText(page, 'export-text-code');
  expect(expiredText).toContain('Offer expired');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('export-json-btn').click();
  const json = await viewerText(page, 'export-json-code');
  expect(json).toContain('"type": "countdown"');
  expect(json).toContain('"targetDate": "2020-01-01T00:00:00Z"');
  expect(json).toContain('"units": [');
  expect(json).toContain('"daysLabel": "D"');
  expect(json).toContain('"hoursLabel": "H"');
  expect(json).toContain('"completedText": "Offer expired"');
  expect(json).toContain('"cellGap": 12');
  await page.getByTestId('modal-close').click();

  await page.getByTestId('rows-tab').click();
  await expect(page.locator('[data-testid^="layer-block-"]').first()).toContainText(
    'Countdown · Jan 1, 2020, 00:00 UTC',
  );
});

test('keeps countdown controls localized, keyboard operable and dark/RTL friendly', async ({ page }) => {
  await page.goto('/?locale=es');
  await expect(page.getByTestId('email-editor')).toBeVisible();
  const palette = page.getByTestId('palette-countdown');
  await expect(palette).toContainText('Cuenta regresiva');
  await palette.click();
  const target = page.getByTestId('prop-countdown-target');
  await expect(target.locator('xpath=..')).toContainText('Fecha y hora de destino');
  await target.click();
  await expect(page.getByTestId('picker-hour').locator('xpath=..')).toContainText('Hora');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('picker-calendar')).toHaveCount(0);
  await expect(target).toBeFocused();
  await expect(page.getByTestId('prop-countdown-unit-days').locator('xpath=..')).toContainText('Días');
  await expect(page.getByTestId('prop-countdown-completed')).toHaveAttribute(
    'placeholder',
    'Se muestra después de la fecha de destino',
  );
  await expect(page.getByTestId('properties-panel')).toContainText('Ajustes de Cuenta regresiva');
  await expect(page.getByTestId('block-countdown')).toHaveAttribute(
    'aria-label',
    /^Temporizador de cuenta regresiva: /,
  );

  await page.evaluate(() => {
    document.querySelector('.omb-shell')?.classList.replace('is-theme-light', 'is-theme-dark');
  });
  await expect(target).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(target).toHaveCSS('color', 'rgb(241, 245, 249)');

  await page.goto('/?locale=ar');
  await expect(page.getByTestId('email-editor')).toHaveAttribute('dir', 'rtl');
  // The first countdown may have been autosaved.
  await newDesign(page);
  await page.getByTestId('palette-countdown').click();
  const rtlView = page.getByTestId('block-countdown');
  await expect(rtlView).toHaveCSS('direction', 'rtl');
  const rtlTarget = page.getByTestId('prop-countdown-target');
  await rtlTarget.focus();
  await expect(rtlTarget).toBeFocused();
  // The calendar works from the keyboard alone.
  await page.keyboard.press('Enter');
  await expect(page.locator('.omb-picker-day:focus')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(rtlTarget).toBeFocused();
  const unit = page.getByTestId('prop-countdown-unit-seconds');
  await unit.focus();
  await expect(unit).toBeFocused();
  await page.keyboard.press('Space');
  await expect(unit).not.toBeChecked();
  await expect(page.locator('.omb-countdown-cell')).toHaveCount(3);
  const align = page.getByTestId('prop-countdown-align');
  await align.focus();
  await expect(align).toBeFocused();
  // Type-ahead changes a closed <select> on every platform; arrows open a popup on macOS.
  await page.keyboard.press('r');
  await expect(align).toHaveValue('right');
  await page.getByTestId('prop-countdown-direction').selectOption('rtl');
  await expect(rtlView).toHaveAttribute('dir', 'rtl');
  await expect(rtlView).toHaveCSS('direction', 'rtl');
});

test('builds a product card grid that stacks in the exported email', async ({ page, context }) => {
  await newDesign(page);
  await page.getByTestId('palette-cards').click();
  await page.getByTestId('card-add').click();
  await page.getByTestId('prop-card-title-2').fill('Travel mug');
  await page.getByTestId('prop-card-price-2').fill('$19');
  await page.getByTestId('prop-card-compareAtPrice-2').fill('$25');
  await page.getByTestId('prop-card-buttonText-2').fill('Buy now');
  await page.getByTestId('prop-card-href-2').fill('https://shop.test/mug');
  await page.getByTestId('prop-cards-columns').selectOption('3');

  const views = page.locator('.omb-card-view');
  await expect(views).toHaveCount(3);

  const title = page.getByTestId('inline-card-title-2');
  await title.dblclick();
  await page.keyboard.type('Steel mug');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prop-card-title-2')).toHaveValue('Steel mug');

  await page.getByTestId('export-html-btn').click();
  const html = await viewerText(page, 'export-html-code');
  await page.getByTestId('modal-close').click();

  const email = await context.newPage();
  const boxes = () =>
    email.locator('.omb-card').evaluateAll((cells) =>
      cells.map((cell) => {
        const box = cell.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }),
    );
  const overflow = () =>
    email.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  await email.setViewportSize({ width: 800, height: 900 });
  await email.setContent(html);
  const wide = await boxes();
  expect(new Set(wide.map((box) => Math.round(box.y))).size).toBe(1);
  expect(Math.max(...wide.map((box) => box.width)) - Math.min(...wide.map((box) => box.width))).toBeLessThan(2);
  expect(Math.max(...wide.map((box) => box.height)) - Math.min(...wide.map((box) => box.height))).toBeLessThan(2);
  expect(await overflow()).toBeLessThanOrEqual(0);

  await email.setViewportSize({ width: 375, height: 900 });
  const narrow = await boxes();
  expect(new Set(narrow.map((box) => Math.round(box.x))).size).toBe(1);
  expect(narrow[1]!.y).toBeGreaterThanOrEqual(narrow[0]!.y + narrow[0]!.height + 15);
  expect(narrow[2]!.y).toBeGreaterThan(narrow[1]!.y);
  expect(narrow[0]!.width).toBeGreaterThan(wide[0]!.width);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await email.close();

  await page.getByTestId('export-json-btn').click();
  const json = await viewerText(page, 'export-json-code');
  expect(json).toContain('"type": "cards"');
  expect(json).toContain('"compareAtPrice": "$25"');
});

test('keeps product card controls localized and keyboard operable in RTL', async ({ page }) => {
  await page.goto('/?locale=ar');
  await expect(page.getByTestId('email-editor')).toHaveAttribute('dir', 'rtl');
  await newDesign(page);
  await page.getByTestId('palette-cards').click();
  await page.getByTestId('card-down-0').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('card-up-1')).toBeFocused();
  await expect(page.getByTestId('prop-card-title-1')).toHaveValue('Product one');
  await page.getByTestId('prop-cards-direction').selectOption('rtl');
  await expect(page.getByTestId('block-cards')).toHaveAttribute('dir', 'rtl');
  const [first, second] = await page.locator('.omb-card-view').evaluateAll((cards) =>
    cards.map((card) => card.getBoundingClientRect().x),
  );
  expect(first).toBeGreaterThan(second!);

  await page.goto('/?locale=es');
  await newDesign(page);
  await page.getByTestId('palette-cards').click();
  await expect(page.getByTestId('properties-panel')).toContainText('Tarjetas por fila');
});

for (const locale of ['en', 'es', 'en-XA']) {
  test(`keeps the block palette inside the sidebar (${locale})`, async ({ page }) => {
    await page.goto(`/?locale=${locale}`);
    await expect(page.getByTestId('palette-countdown')).toBeVisible();
    const overflow = await page
      .locator('.omb-sidebar-left .omb-sidebar-body')
      .evaluate((body) => body.scrollWidth - body.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
