import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { palettes } from '../packages/design/src/tokens.ts';

const viewports = [
  [320, 568],
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];
const modes = [
  ['light', 'dark'],
  ['dark', 'light'],
  ['system', 'light'],
  ['system', 'dark'],
];
const pages = [
  ['/welcome', 'S01'],
  ['/auth/sign-in', 'S02'],
  ['/', 'S06'],
];
export async function checkParity(url) {
  const capture = process.env.MUSE_CAPTURE_DIR;
  if (capture) await mkdir(capture, { recursive: true });
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    let count = 0;
    const errors = [];
    for (const locale of ['en', 'th']) {
      const page = await browser.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript((language) => localStorage.setItem('muse.locale', language), locale);
      for (const [path, id] of pages) {
        await page.goto(new URL(path, url).href, { waitUntil: 'networkidle' });
        await page.locator(`.shell[lang="${locale}"] [data-screen="${id}"]`).waitFor();
        for (const [mode, scheme] of modes) {
          await page.emulateMedia({ colorScheme: scheme });
          await page.evaluate((theme) => {
            document.documentElement.dataset.theme = theme;
          }, mode);
          for (const [width, height] of viewports) {
            await page.setViewportSize({ width, height });
            if (id === 'S06')
              await page
                .locator(width < 600 ? 'nav[data-nav=bottom]' : 'nav[data-nav=rail]')
                .waitFor();
            const label = `${id}-${locale}-${mode}-${scheme}-${width}`;
            const layout = await page.evaluate(async () => {
              const [latin, thai] = await Promise.all([
                document.fonts.load('14px "Inter Variable"', 'Muse'),
                document.fonts.load('14px "Noto Sans Thai Variable"', 'เข้าสู่ระบบ'),
              ]);
              await document.fonts.ready;
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              );
              const root = document.documentElement;
              return {
                width: root.scrollWidth,
                lang: root.lang,
                bg: getComputedStyle(root).getPropertyValue('--bg').trim(),
                loaded:
                  latin.length > 0 &&
                  thai.length > 0 &&
                  latin.concat(thai).every((font) => font.status === 'loaded'),
              };
            });
            assert.ok(layout.width <= width, label);
            assert.equal(layout.lang, locale, label);
            assert.equal(layout.bg, palettes[mode === 'system' ? scheme : mode].bg, label);
            assert.ok(layout.loaded, label);
            if (capture && (width === 390 || width === 1440) && mode !== 'system') {
              await page.screenshot({ path: join(capture, `${label}.png`) });
            }
            count++;
          }
        }
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium parity layout and theme checks · ${count} screen configurations`);
  } finally {
    await browser.close();
  }
}
