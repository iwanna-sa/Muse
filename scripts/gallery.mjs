import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

export async function checkGallery(url) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1100 },
      colorScheme: 'light',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    const first = page.locator('.buttons button').first();
    const testLayout = async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (const group of await page.locator('.selection > div').all()) {
        const [a, b] = await group
          .locator('.target')
          .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y));
        assert.equal(a, b);
      }
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    await button('Compare').click();
    await page.locator('[data-preview="dark"]').waitFor();
    for (const theme of ['light', 'dark']) {
      const panel = page.locator(`[data-preview="${theme}"]`);
      assert.equal(await panel.locator('.buttons button').count(), 9);
      assert.equal(await panel.locator('input[type=email]').count(), 4);
      assert.deepEqual(
        await panel
          .locator('.buttons button')
          .first()
          .evaluate((el) => [el.offsetWidth, el.offsetHeight, getComputedStyle(el).borderRadius]),
        [144, 48, '12px'],
      );
      assert.equal(
        await panel
          .locator('.skeleton span')
          .first()
          .evaluate((el) => el.offsetHeight),
        180,
      );
    }
    await testLayout();
    await button('Compare').click();
    await first.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'hidden' });
    assert.ok(await first.evaluate((el) => document.activeElement === el));
    const field = page.locator('input[data-state="error"]');
    await field.fill('user@example.test');
    assert.equal(await field.getAttribute('aria-invalid'), 'false');
    const toggle = page.getByRole('switch').first();
    await toggle.focus();
    await page.keyboard.press('Space');
    assert.ok(await toggle.isChecked());
    await button('Dark').click();
    await button('TH').click();
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('html').getAttribute('lang'), 'th');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.ok(await page.getByText('ปุ่ม', { exact: true }).isVisible());
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await testLayout();
    }
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('storage blocked');
        },
      });
    });
    await page.reload({ waitUntil: 'networkidle' });
    await button('Dark').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.deepEqual(errors, []);
    console.log('PASS gallery comparison, keyboard, validation, persistence and storage fallback');
  } finally {
    await browser.close();
  }
}
