import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { chromium } from 'playwright-core';
import { createLocalAuthClient, readConfig } from '@muse/contracts';

// Uses a new fictional account in the operator's disposable local stack.
const apiOrigin = readConfig({ MUSE_ENV: 'local', MUSE_API_ORIGIN: process.env.MUSE_API_ORIGIN }).origin;
const web = new URL(process.env.MUSE_QA_WEB_ORIGIN ?? 'http://127.0.0.1:3000');
if (web.hostname !== '127.0.0.1' || !['http:', 'https:'].includes(web.protocol) ||
    web.href !== `${web.origin}/`) throw Error('Set a loopback web origin');
const email = `muse-${randomUUID()}@example.test`;
const password = randomUUID();
const nextPassword = randomUUID();
const endpoint = `${apiOrigin}/v1/auth`;
const browser = await chromium.launch(process.env.CHROME_PATH ?
  { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const inbox = createInterface({ input: process.stdin, output: process.stdout });
try {
  const page = await browser.newPage({ locale: 'en-US' });
  const field = name => page.locator(`#account-${name}`);
  const button = name => page.getByRole('button', { name, exact: true });
  const submit = () => page.locator('[data-auth]').click();
  const open = path => page.goto(new URL(path, web).href);
  async function enterEmailCode(purpose) {
    await field('code').waitFor();
    const code = (await inbox.question(`Enter the ${purpose} code for ${email} from the local test inbox: `)).trim();
    if (!/^\d{6}$/.test(code)) throw Error('Expected six digits from the local inbox');
    await field('code').fill(code);
  }

  await open('/auth/sign-up');
  await field('name').fill('Muse QA');
  await field('email').fill(email);
  await field('password').fill(password);
  await field('agreed').check();
  await submit();
  await enterEmailCode('confirmation');
  await submit();
  await page.getByText('Email confirmed. Log in with your password.').waitFor();
  console.log('PASS browser registration and email confirmation');

  await open('/auth/sign-in?returnTo=%2Fexplore');
  await field('email').fill(email);
  await field('password').fill(password);
  await submit();
  await page.getByText('Local sign-in verified.').waitFor();
  await button('Continue').click();
  await page.waitForURL('**/explore');
  await open('/me');
  await page.getByLabel('Display name').fill('Muse QA Studio');
  await button('Save changes').click();
  await page.getByText('Changes saved', { exact: true }).waitFor();
  await page.reload();
  assert.equal(await page.getByLabel('Display name').inputValue(), 'Muse QA Studio');
  console.log('PASS browser login, profile save and reload');

  const native = createLocalAuthClient(endpoint, fetch, true);
  const login = await native('login', { email, password });
  assert.equal(login.status, 'signed_in');
  const headers = { Authorization: `Bearer ${login.nativeToken}` };
  const session = await (await fetch(`${endpoint}/session`, { headers })).json();
  assert.equal(session.status, 'authenticated');
  const profile = await (await fetch(`${endpoint}/profile`, {
    headers: { ...headers, 'X-Muse-Account': session.accountId },
  })).json();
  assert.equal(profile.profile.displayName, 'Muse QA Studio');
  console.log('PASS native client contract login and persisted profile');

  await open('/auth/recovery');
  await field('email').fill(email);
  await submit();
  await enterEmailCode('recovery');
  await field('password').fill(nextPassword);
  await submit();
  await page.getByText('Password updated. Log in with your new password.').waitFor();
  assert.equal((await fetch(`${endpoint}/session`, { headers })).status, 401);
  assert.equal((await native('login', { email, password })).error, 'invalid_credentials');
  const fresh = await native('login', { email, password: nextPassword });
  assert.equal(fresh.status, 'signed_in');
  const freshHeaders = { Authorization: `Bearer ${fresh.nativeToken}` };
  const logout = await fetch(`${endpoint}/session`, { method: 'DELETE', headers: freshHeaders });
  assert.equal((await logout.json()).status, 'signed_out');
  assert.equal((await fetch(`${endpoint}/session`, { headers: freshHeaders })).status, 401);
  console.log('PASS recovery, session invalidation, new password and logout');
} finally {
  inbox.close();
  await browser.close();
}
