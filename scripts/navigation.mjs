import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

export async function checkNavigation(url) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    const errors = [];
    const page = await browser.newPage({ hasTouch: true });
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(6000);
    const nav = (path) => page.locator(`nav .nav-link[href="${path}"]`);
    const visit = (path) => page.goto(new URL(path, url).href, { waitUntil: 'networkidle' });
    await visit('/');
    for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
      const compact = width < 600;
      await page.setViewportSize({ width, height: 900 });
      await page.locator(`nav[data-nav="${compact ? 'bottom' : 'rail'}"]`).waitFor();
      assert.equal(await page.locator('nav .nav-link').count(), compact ? 5 : 9);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await nav('/explore').tap();
      await page.locator('nav [href="/explore"][aria-current]').waitFor();
      await nav('/').press('Enter');
      await page.locator('nav [href="/"][aria-current]').waitFor();
    }
    const before = await page.evaluate(() => history.length);
    await nav('/').click();
    assert.equal(await page.evaluate(() => history.length), before);
    await nav('/library').click();
    await page.locator('[data-guard=member]').waitFor();
    await page.goBack();
    await page.locator('nav [href="/"][aria-current]').waitFor();
    await page.goForward();
    await page.locator('[data-guard=member]').waitFor();
    await page.locator('[data-demo]').click();
    await page.locator('dialog').waitFor();
    await page.goBack();
    await page.locator('dialog').waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).pathname, '/library');
    await page.locator('[data-guard] .cta').click();
    await page.locator('[data-demo=member]').waitFor();
    await nav('/').click();
    await page.locator('[data-idea=juniper] button').click();
    await nav('/library').click();
    await page.locator('[data-idea=juniper]').waitFor();
    await visit('/admin/moderation?role=admin');
    await page.locator('[data-guard=denied]').waitFor();
    await visit('/search/results?q=dark%20dashboard');
    assert.equal(await page.locator('.masonry article').count(), 2);
    await page.locator('.heading button').click();
    await page.waitForURL('**/search');
    await page.locator('input[type=search]').fill('Sora');
    await page.keyboard.press('Enter');
    await page.locator('[data-idea=sora] a').click();
    await page.locator('.detail[data-idea=sora]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.masonry [data-idea=sora]').waitFor();
    // A real history entry takes precedence over S28's direct-entry fallback.
    await visit('/create');
    await page.locator('[data-guard=member] .cta').click();
    await page.locator('a[href="/projects/new"]').click();
    await page.waitForURL('**/projects/new');
    await page.locator('.heading button').click();
    await page.waitForURL('**/create');
    await visit('/projects/new');
    await page.locator('[data-guard=member] .cta').click();
    await page.locator('[data-demo=member]').waitFor();
    await page.locator('.heading button').click();
    await page.waitForURL((entry) => entry.pathname !== '/projects/new');
    assert.equal(new URL(page.url()).pathname, '/library');
    assert.deepEqual(errors, []);
    console.log(
      'PASS navigation across 8 widths, touch, keyboard, history, layers, guards and deep links',
    );
  } finally {
    await browser.close();
  }
}
