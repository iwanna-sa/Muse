import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProfile, createProfileClient } from '../packages/contracts/src/profile.ts';
import { createProfileService } from '../apps/api/src/profile.ts';

const profile = { revision: 0, displayName: 'นารา Studio', handle: 'nara_studio', bio: 'Design\nUI', visibility: 'private',
  interests: ['mobile', 'minimal'], onboardingComplete: true, locale: 'th', theme: 'dark', alerts: false };
const identity = { subject: 'subject-a', accountId: 'account-a' };
const token = 'a'.repeat(43);

test('profile allowlist accepts valid multilingual data and rejects malicious or ambiguous fields', () => {
  assert.deepEqual(parseProfile(profile), profile);
  for (const patch of [
    { role: 'admin' }, { userId: 'account-b' }, { revision: -1 }, { revision: 1.5 },
    { displayName: 'x'.repeat(81) }, { displayName: 'a\u0000b' }, { handle: 'UPPER' },
    { bio: 'x'.repeat(501) }, { visibility: 'everyone' }, { interests: ['mobile', 'mobile'] },
    { interests: ['unknown'] }, { onboardingComplete: 'true' }, { locale: 'es' }, { theme: 'auto' }, { alerts: 1 },
  ]) assert.equal(parseProfile({ ...profile, ...patch }), undefined);
  assert.equal(parseProfile(null), undefined);
  assert.equal(parseProfile({ revision: 0 }), undefined);
  assert.deepEqual(parseProfile({ ...profile, handle: '', displayName: '', interests: [] })?.interests, []);
});

test('profile service derives identity only from checked session and refuses guests or invalid writes', async () => {
  const calls = [];
  const service = createProfileService({
    async authorize(value) { return value === token ? identity : { error: 'session_expired' }; },
    async read(owner) { calls.push(['read', owner]); return { status: 'ok', profile }; },
    async update(owner, data) { calls.push(['update', owner, data]); return { status: 'ok', profile: { ...data, revision: 1 } }; },
  });
  assert.deepEqual(await service.read(undefined, identity.accountId), { error: 'session_expired' });
  assert.deepEqual(await service.read('wrong', identity.accountId), { error: 'session_expired' });
  assert.deepEqual(await service.update(token, identity.accountId, { ...profile, accountId: 'victim' }), { error: 'invalid_input' });
  assert.deepEqual(await service.update(token, 'another-account', profile), { error: 'conflict' });
  assert.deepEqual(await service.read(token, undefined), { error: 'conflict' });
  assert.equal(calls.length, 0);
  assert.deepEqual(await service.read(token, identity.accountId), { status: 'ok', profile });
  assert.equal((await service.update(token, identity.accountId, profile)).profile.revision, 1);
  assert.deepEqual(calls, [['read', identity], ['update', identity, profile]]);
});

test('profile contract returns only validated payloads and preserves conflict/expiry errors', async () => {
  const request = [];
  const client = createProfileClient('/api/auth', identity.accountId, async (url, init) => {
    assert.equal(init.headers['X-Muse-Account'], identity.accountId);
    request.push([url, init.method, init.body]);
    return Response.json({ status: 'ok', profile: { ...profile, revision: 1 } });
  });
  assert.equal((await client()).profile.revision, 1);
  assert.equal((await client(profile)).profile.revision, 1);
  assert.deepEqual(request, [['/api/auth/profile', 'GET', undefined], ['/api/auth/profile', 'POST', JSON.stringify(profile)]]);
  for (const error of ['conflict', 'handle_taken', 'session_expired']) {
    const failed = createProfileClient('/api/auth', identity.accountId, async () => Response.json({ error }, { status: 409 }));
    assert.deepEqual(await failed(profile), { error });
  }
  const malformed = createProfileClient('/api/auth', identity.accountId, async () => Response.json({ status: 'ok', profile: { ...profile, email: 'private' } }));
  assert.deepEqual(await malformed(), { error: 'unavailable' });
});
