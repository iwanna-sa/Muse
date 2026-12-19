import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

export async function checkAuthUi(url, localAccounts) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
    const failures = [];
    const requests = [];
    page.on('pageerror', (error) => failures.push(error.message));
    page.on('request', (request) => {
      if (request.url().includes('/api/auth/')) requests.push(request);
    });
    const open = async (path) => {
      await page.goto(new URL(path, url).href, { waitUntil: 'networkidle' });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    const input = (id) => page.locator(`#account-${id}`);
    await open(localAccounts ? '/directory/S02' : '/auth/sign-in');
    assert.match(await page.locator('.sample-field').first().innerText(), /Email/);
    assert.equal(await page.locator('input[type=password], input[type=email]').count(), 0);
    await page.locator('[data-auth]').click();
    await page.waitForURL(localAccounts ? '**/directory/S05' : '**/onboarding');
    assert.equal(requests.length, 0);

    if (localAccounts) {
      const calls = [];
      let signedIn = false;
      let savedProfile = { revision: 0, displayName: '', handle: '', bio: '', visibility: 'private',
        interests: [], onboardingComplete: false, locale: 'system', theme: 'system', alerts: false };
      let conflict = false;
      let release;
      const response = new Promise((resolve) => {
        release = resolve;
      });
      await page.route('**/api/auth/*', async (route) => {
        const action = new URL(route.request().url()).pathname.split('/').at(-1);
        if (action === 'session') {
          if (route.request().method() === 'DELETE') {
            signedIn = false;
            return route.fulfill({ json: { status: 'signed_out', providerRevoked: true } });
          }
          return route.fulfill({ json: signedIn
            ? { status: 'authenticated', accountId: 'fixed-ui-fixture', expiresAt: Date.now() + 60000, csrfToken: 'b'.repeat(43) }
            : { status: 'guest' } });
        }
        if (action === 'profile') {
          assert.equal(route.request().headers()['x-muse-account'], 'fixed-ui-fixture');
          if (!signedIn) return route.fulfill({ status: 401, json: { error: 'session_expired' } });
          if (route.request().method() === 'POST') {
            assert.equal(route.request().headers()['x-csrf-token'], 'b'.repeat(43));
            if (conflict) return route.fulfill({ status: 409, json: { error: 'conflict' } });
            const data = route.request().postDataJSON();
            assert.equal(data.revision, savedProfile.revision);
            savedProfile = { ...data, revision: data.revision + 1 };
          }
          return route.fulfill({ json: { status: 'ok', profile: savedProfile } });
        }
        calls.push([action, route.request().postDataJSON()]);
        if (action === 'login') {
          await response;
          signedIn = true;
          await route.fulfill({ status: 200, json: { status: 'signed_in', returnTo: route.request().postDataJSON().returnTo } });
        } else {
          await route.fulfill({ status: 400, json: { error: 'invalid_code' } });
        }
      });
      await open('/auth/sign-up');
      await input('name').fill('Example');
      await input('email').fill('account@example.test');
      await input('password').fill('Synthetic fixture 42');
      await button('Sign up').click();
      assert.match(await page.locator('form').getByRole('alert').innerText(), /Accept/);
      assert.equal(calls.length, 0);
      await button('TH').click();
      assert.equal(await input('email').inputValue(), 'account@example.test');
      assert.match(await page.locator('main').innerText(), /สมัครสมาชิก/);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await button('EN').click();
      await open('/auth/recovery');
      await button('I have a recovery code').click();
      await input('email').fill('account@example.test');
      await input('code').fill('123456');
      await input('password').fill('Synthetic fixture 42');
      await button('Reset password').click();
      await page
        .getByRole('alert')
        .getByText(/invalid, expired, or already used/)
        .waitFor();
      assert.equal(await input('password').inputValue(), '');
      assert.equal(await input('code').inputValue(), '');

      await page.setViewportSize({ width: 1440, height: 900 });
      await open('/auth/sign-in?returnTo=%2Fexplore');
      assert.equal(await button('Continue with Google').isDisabled(), true);
      assert.equal(await button('Continue with Apple').isDisabled(), true);
      assert.equal(await button('Log in without password').isDisabled(), true);
      await input('email').fill('account@example.test');
      await input('password').fill('Synthetic fixture 42');
      await page.locator('[data-auth]').click();
      await button('Please wait…').waitFor();
      assert.equal(await button('Please wait…').isDisabled(), true);
      release();
      await page.getByText(/Local sign-in verified/).waitFor();
      await button('Continue').click();
      await page.waitForURL('**/explore');
      assert.equal(calls.length, 2);
      assert.equal(calls[1][1].returnTo, '/explore');
      assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), [
        'muse.locale',
      ]);
      assert.equal((await page.context().cookies()).length, 0);
      await button('Log out').click();
      await page.locator('[data-save=juniper]').click();
      await page.waitForURL('**/auth/sign-in?returnTo=%2Fideas%2Fjuniper');
      await input('email').fill('account@example.test');
      await input('password').fill('Synthetic fixture 42');
      await page.locator('[data-auth]').click();
      await button('Continue').click();
      await page.waitForURL('**/ideas/juniper');
      await page.locator('[data-resume-save=juniper]').getByRole('button', { name: 'Continue save' }).click();
      assert.equal(await page.getByRole('button', { name: 'Quiet interfaces' }).isDisabled(), true);
      assert.equal(await page.locator('[data-step=saved]').count(), 0);
      await button('Close').click();
      assert.equal(await page.locator('[data-resume-save]').count(), 0);
      await page.setViewportSize({ width: 320, height: 800 });
      await open('/me');
      await page.getByLabel('Display name').fill('Nara Studio');
      await page.getByLabel('Handle').fill('nara_fixture');
      await page.getByLabel('Bio').fill('Designing UI');
      await button('Save changes').click();
      await page.getByText('Changes saved', { exact: true }).waitFor();
      assert.equal(savedProfile.handle, 'nara_fixture');
      await open('/me');
      assert.equal(await page.getByLabel('Display name').inputValue(), 'Nara Studio');
      for (const width of [390, 768, 1440, 320]) {
        await page.setViewportSize({ width, height: 900 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      await button('Interests').click();
      await button('Mobile').click();
      await button('Minimal').click();
      await button('Continue').click();
      await page.waitForURL(url);
      assert.deepEqual(savedProfile.interests, ['mobile','minimal']);
      assert.equal(savedProfile.onboardingComplete, true);
      await open('/settings');
      await page.getByLabel('Appearance').selectOption('dark');
      await page.getByLabel('Language').selectOption('th');
      await page.getByLabel('Notification preference').check();
      await button('Save changes').click();
      await page.getByText('บันทึกแล้ว', { exact: true }).waitFor();
      assert.equal(savedProfile.theme, 'dark');
      assert.equal(savedProfile.locale, 'th');
      assert.equal(savedProfile.alerts, true);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      await open('/me');
      conflict = true;
      await page.getByLabel('ชื่อที่แสดง').fill('Other value');
      await button('บันทึกการเปลี่ยนแปลง').click();
      await page.getByText(/โปรไฟล์ถูกแก้ไขจากอุปกรณ์อื่น/).waitFor();
      assert.equal(await button('บันทึกการเปลี่ยนแปลง').isDisabled(), true);
      conflict = false;
      await button('โหลดโปรไฟล์ที่บันทึกใหม่').click();
      assert.equal(await page.getByLabel('ชื่อที่แสดง').inputValue(), 'Nara Studio');
      await button('ออกจากระบบ').click();
      await page.locator('[data-guard=member]').waitFor();
      assert.equal(await page.locator('[data-account-profile]').count(), 0);
      await open('/directory/S32');
      assert.equal(await page.locator('[data-account-profile]').count(), 0);

    }
    assert.deepEqual(failures, []);
    console.log(
      `PASS auth UI · ${localAccounts ? 'local mode with fixture responses and isolated directory' : 'offline demo'}`,
    );
  } finally {
    await browser.close();
  }
}
