import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { authReturnTo } from '@muse/contracts';
import { detail, fixtures } from '../packages/design/src/navigation.ts';
import { createSessionStore } from '../apps/api/src/auth-session.ts';

const subject = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const accountId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const deviceA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const deviceB = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function fixture() {
  let now = 1000;
  const provider = new Map();
  const revoked = [];
  const renewed = [];
  let check = true;
  let outage = false;
  let swapIdentity = false;
  const sessions = createSessionStore({
    ttlSeconds: 30,
    now: () => now,
    async check(current) {
      if (outage) throw Error('temporary');
      return provider.has(current.sessionId) && check;
    },
    async refresh(current) {
      renewed.push(current.sessionId);
      if (outage) throw Error('temporary');
      if (!provider.has(current.sessionId)) return;
      return { ...current, expiresAt: now + 50, subject: swapIdentity ? deviceB : subject };
    },
    async revoke(current) {
      if (outage) throw Error('temporary');
      revoked.push(current.sessionId);
      provider.delete(current.sessionId);
    },
  });
  return {
    sessions, revoked, renewed, provider,
    advance(ms) { now += ms; },
    active(value) { check = value; },
    outage(value) { outage = value; },
    changeSubject() { swapIdentity = true; },
    signIn(device) {
      provider.set(device, true);
      return sessions.issue({ subject, accountId, sessionId: device, expiresAt: now + 50,
        accessToken: 'access', refreshToken: 'refresh' });
    },
  };
}

test('two verified devices have distinct handles for one account; logout revokes only one', async () => {
  const { sessions, signIn, revoked } = fixture();
  const a = signIn(deviceA);
  const b = signIn(deviceB);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  assert.equal((await sessions.read(a)).accountId, accountId);
  assert.equal((await sessions.read(b)).accountId, accountId);
  assert.deepEqual(await sessions.logout(a), { status: 'signed_out', providerRevoked: true });
  assert.deepEqual(revoked, [deviceA]);
  assert.deepEqual(await sessions.read(a), { error: 'session_expired' });
  assert.equal((await sessions.read(b)).accountId, accountId);
});

test('concurrent requests share one provider renewal and preserve the fixed expiry', async () => {
  const { sessions, signIn, advance, renewed } = fixture();
  const a = signIn(deviceA);
  const before = await sessions.read(a);
  advance(51);
  assert.deepEqual(await sessions.read(a), { status: 'refresh_required' });
  const [first, second] = await Promise.all([sessions.refresh(a), sessions.refresh(a)]);
  assert.equal(first.status, 'authenticated');
  assert.deepEqual(first, second);
  assert.equal(first.expiresAt, before.expiresAt);
  assert.deepEqual(renewed, [deviceA]);
  advance(30000);
  assert.deepEqual(await sessions.refresh(a), { error: 'session_expired' });
});

test('provider logout and disabled account are rejected independently of JWT expiry', async () => {
  const { sessions, signIn, active, provider } = fixture();
  const a = signIn(deviceA);
  const b = signIn(deviceB);
  provider.delete(deviceA);
  assert.deepEqual(await sessions.read(a), { error: 'session_expired' });
  assert.equal((await sessions.read(b)).status, 'authenticated');
  active(false);
  assert.deepEqual(await sessions.read(b), { error: 'session_expired' });
});

test('temporary failures preserve retry rights; changed provider identity fails closed', async () => {
  const { sessions, signIn, advance, outage, changeSubject } = fixture();
  const a = signIn(deviceA);
  advance(51);
  outage(true);
  assert.deepEqual(await sessions.refresh(a), { error: 'unavailable' });
  outage(false);
  assert.equal((await sessions.refresh(a)).status, 'authenticated');
  advance(51);
  changeSubject();
  assert.deepEqual(await sessions.refresh(a), { error: 'session_expired' });
  assert.deepEqual(await sessions.read(a), { error: 'session_expired' });
});

test('local logout clears the Muse handle even if provider revocation cannot be confirmed', async () => {
  const { sessions, signIn, outage } = fixture();
  const a = signIn(deviceA);
  outage(true);
  assert.deepEqual(await sessions.logout(a), { status: 'signed_out', providerRevoked: false });
  outage(false);
  assert.deepEqual(await sessions.read(a), { error: 'session_expired' });
});

test('ordinary JWT expiration during a verification permits renewal', async () => {
  let now = 1000;
  const sessions = createSessionStore({
    ttlSeconds: 30,
    now: () => now,
    async check(current) {
      return current.expiresAt > ++now;
    },
    async refresh(current) {
      return { ...current, expiresAt: now + 100 };
    },
    async revoke() {},
  });
  const handle = sessions.issue({ subject, accountId, sessionId: deviceA,
    expiresAt: now + 1, accessToken: 'old', refreshToken: 'refresh' });
  assert.deepEqual(await sessions.read(handle), { status: 'refresh_required' });
  assert.equal((await sessions.refresh(handle)).status, 'authenticated');
});


test('guest redirects accept exact public fixture routes only', () => {
  for (const fixture of fixtures) assert.equal(authReturnTo(detail(fixture)), detail(fixture));
  for (const path of ['/ideas/missing', '/templates/juniper', '/ideas/juniper?save=1',
    '/ideas/%6auniper', '//127.0.0.1:3000/ideas/juniper', '/admin/moderation', '/collections/quiet']) {
    assert.equal(authReturnTo(path), '/');
  }
});

test('logout racing a refresh cannot restore the revoked handle', async () => {
  let now = 1000;
  let entered;
  let finish;
  const started = new Promise((resolve) => { entered = resolve; });
  const continuing = new Promise((resolve) => { finish = resolve; });
  const revoked = [];
  const sessions = createSessionStore({
    ttlSeconds: 30,
    now: () => now,
    async check() { return true; },
    async refresh(current) {
      entered();
      await continuing;
      return { ...current, expiresAt: now + 50, accessToken: 'rotated' };
    },
    async revoke(current) { revoked.push([current.sessionId, current.accessToken]); },
  });
  const handle = sessions.issue({ subject, accountId, sessionId: deviceA,
    expiresAt: now + 1, accessToken: 'old', refreshToken: 'refresh' });
  now += 2;
  const refresh = sessions.refresh(handle);
  await started;
  const logout = sessions.logout(handle);
  finish();
  assert.deepEqual(await refresh, { error: 'session_expired' });
  assert.deepEqual(await logout, { status: 'signed_out', providerRevoked: true });
  assert.deepEqual(revoked, [[deviceA, 'rotated']]);
  assert.deepEqual(await sessions.read(handle), { error: 'session_expired' });
});

test('profile authorization provides only checked owner identity and rejects revoked handles', async () => {
  const { sessions, signIn, advance } = fixture();
  const handle = signIn(deviceA);
  assert.deepEqual(await sessions.authorize(handle), { subject, accountId });
  advance(55);
  assert.deepEqual(await sessions.authorize(handle), { subject, accountId });
  await sessions.logout(handle);
  assert.deepEqual(await sessions.authorize(handle), { error: 'session_expired' });
});
