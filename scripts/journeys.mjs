import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
export async function checkJourneys(url) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    const page = await browser.newPage({ hasTouch: true });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== new URL(url).origin || route.request().method() !== 'GET') {
        errors.push(`${route.request().method()} ${u.origin}`);
        return route.abort();
      }
      return route.continue();
    });
    const open = (path) => page.goto(new URL(path, url).href, { waitUntil: 'networkidle' });
    const field = (selector) => page.locator(selector);
    const tap = (selector) => field(selector).tap();
    const wait = (selector) => field(selector).waitFor();
    const fit = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        page.url(),
      );
    for (const [width, locale] of [
      [320, 'th'],
      [1440, 'en'],
    ]) {
      await page.setViewportSize({ width, height: 840 });
      await open('/');
      if ((await page.locator('html').getAttribute('lang')) !== locale) {
        await tap('[data-demo]');
        await page.locator('dialog').getByText(locale.toUpperCase(), { exact: true }).tap();
        await tap('dialog .close');
        await wait(`html[lang=${locale}]`);
      }
      await wait('[data-mock]');
      await tap('[data-idea=juniper] a');
      await tap('.detail [data-save]');
      await tap('[data-login]');
      await tap('[data-auth]');
      await tap('[data-new]');
      await field('[data-name]').fill('   ');
      assert.equal(await field('[data-confirm]').isDisabled(), true);
      await field('[data-name]').fill('ไอเดีย 35');
      await tap('[data-confirm]');
      await tap('[data-library]');
      await wait('.masonry [data-idea=juniper]');
      assert.match(await field('.masonry').innerText(), /ไอเดีย 35/);
      await fit();
      await tap('nav a[href="/create"]');
      await tap('[href="/create/post?type=idea"]');
      await field('[data-title]').fill('   ');
      assert.equal(await field('[data-draft]').isDisabled(), true);
      await field('[data-title]').fill('Quiet checkout');
      await tap('[data-draft]');
      await tap('[data-edit]');
      assert.equal(await field('[data-title]').inputValue(), 'Quiet checkout');
      await field('[data-title]').fill('Quiet checkout 2');
      await tap('[data-draft]');
      await wait('[data-edit]');
      assert.equal(await field('[data-edit]').count(), 1);
      assert.match(await field('.journey').innerText(), /Quiet checkout 2/);
      await fit();
      await tap('[data-demo]');
      await tap('[data-role=guest]');
      await wait('[data-guard=member]');
      await tap('[data-guard] .cta');
      assert.equal(await field('[data-edit]').count(), 0);
      await tap('nav [href="/library"]');
      await wait('[data-screen=S25]');
      assert.equal(await field('[data-idea=juniper]').count(), 0);
      assert.equal(
        await page.evaluate(() => /ไอเดีย 35|Quiet checkout/.test(JSON.stringify(localStorage))),
        false,
      );
      await open('/search/results?q=dark%20dashboard');
      await tap('[data-filters]');
      await tap('[data-choice=mobile]');
      await tap('[data-apply]');
      await wait('[data-idea=sora]');
      assert.equal(await field('.masonry article').count(), 1);
      await tap('[data-idea=sora] a');
      await tap('[data-preview-template]');
      await wait('[data-step=template]');
      await tap('[data-close-preview]');
      await wait('[data-screen=S17]');
      await fit();
      await tap('[data-back]');
      await wait('[data-filters]');
      assert.equal(await field('.masonry article').count(), 1);
      await tap('[data-reset]');
      await wait('[data-idea=orbit]');
      await tap('nav a[href="/me"]');
      await tap('[data-guard] a[href="/welcome"]');
      await tap('.welcome .sheet .chip');
      await tap('[data-auth]');
      await wait('[data-demo=member]');
      await wait('[data-screen=S05]');
      assert.equal(await field('input[type=password]').count(), 0);
      await fit();
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS journeys in Thai and English — guest sign-in, saves, Library, draft edit, role reset, search, filters and template preview without external requests',
    );
  } finally {
    await browser.close();
  }
}
