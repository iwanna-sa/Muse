import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

export async function checkDirectory(url) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 840 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== new URL(url).origin) errors.push(request.url());
    });
    const visit = (path) => page.goto(new URL(path, url).href, { waitUntil: 'networkidle' });
    const fit = async (id) =>
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    await visit('/');
    assert.equal(await page.locator('nav a[href^="/directory"]').count(), 0);
    await page.locator('[data-demo]').tap();
    await page.locator('dialog a[href="/directory"]').press('Enter');
    await page.locator('[data-entry=S01]').waitFor();
    assert.equal(await page.locator('[data-entry]').count(), 53);
    await page.locator('[data-filter]').fill('ตั้งค่า');
    assert.equal(await page.locator('[data-entry]').count(), 1);
    await page.locator('[data-entry=S34]').tap();
    await page.locator('[data-back]').tap();
    await page.locator('[data-filter]').waitFor();
    assert.equal(await page.locator('[data-filter]').inputValue(), 'ตั้งค่า');
    await page.locator('[data-filter]').fill('');
    await page.locator('[data-entry=S48]').tap();
    await page.locator('[data-guard=denied]').waitFor();
    await page.locator('[data-demo]').tap();
    await page.locator('[data-role=admin]').tap();
    await page.locator('[data-screen=S48]').waitFor();
    await page.locator('[data-back]').click();
    await page.locator('[data-entry=S01]').waitFor();
    for (let n = 1; n <= 53; n++) {
      const id = `S${String(n).padStart(2, '0')}`;
      await page.locator(`[data-entry=${id}]`).press('Enter');
      await page.locator(`[data-screen=${id}]`).waitFor();
      assert.equal(new URL(page.url()).pathname, `/directory/${id}`);
      await fit(id);
      await page.locator('[data-back]').click();
      await page.locator(`[data-entry=${id}]`).waitFor();
    }
    await visit('/directory/S02');
    await page.getByRole('button', { name: 'Show', exact: true }).click();
    await page.getByText('muse-demo', { exact: true }).waitFor();
    await page.locator('[data-back]').tap();
    await page.locator('[data-entry=S02]').waitFor();
    await visit('/directory/S53?role=admin');
    await page.locator('[data-guard=denied]').waitFor();
    await visit('/_concept/visual');
    await page.locator('[data-guard=reviewOnly]').waitFor();
    for (const path of ['/collections/quiet', '/projects/fridge', '/projects/fridge/moodboard']) {
      await visit(path);
      await page.locator('[data-guard=member]').waitFor();
    }
    for (const [path, title] of [
      ['/create/post?type=case-study', 'The quieter checkout'],
      ['/create/asset?type=resource', 'Tempo calendar'],
    ]) {
      await visit(path);
      await page.locator('[data-guard=member] .cta').click();
      assert.equal(await page.locator('.sample-field input').first().inputValue(), title);
    }
    await visit('/welcome');
    await page.getByRole('button', { name: 'TH', exact: true }).click();
    await page.locator('.welcome .sheet .chip').click();
    await page.locator('[data-screen=S02]').waitFor();
    for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 860 });
      await fit(`S02 TH ${width}`);
    }
    await page.getByRole('button', { name: 'แสดง', exact: true }).click();
    assert.equal(await page.locator('input[type=password]').count(), 0);
    assert.equal(
      await page.evaluate(() => JSON.stringify(localStorage).includes('muse-demo')),
      false,
    );
    await page.keyboard.press('Escape');
    await page.locator('[data-screen=S01]').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'PASS directory · 53 previews and Back · 320px · admin restrictions · TH auth at eight widths',
    );
  } finally {
    await browser.close();
  }
}
