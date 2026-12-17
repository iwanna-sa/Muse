import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, createClient } from '../packages/contracts/src/index.ts';

const local = { environment: 'local', origin: 'http://127.0.0.1:3001' };
const staging = { environment: 'staging', origin: 'https://staging.muse.invalid' };
const valid = { service: 'Muse', status: 'ok', version: 1, environment: 'local', mode: 'mock' };
test('local is loopback only and staging requires both configuration keys', () => {
  assert.deepEqual(readConfig({}), local);
  assert.deepEqual(readConfig({ MUSE_ENV: 'staging', MUSE_API_ORIGIN: staging.origin }), staging);
  for (const bad of [
    { MUSE_ENV: 'production' },
    { MUSE_ENV: '' },
    { MUSE_ENV: 'staging' },
    { MUSE_ENV: 'staging', MUSE_API_ORIGIN: local.origin },
    { MUSE_API_ORIGIN: staging.origin },
    { MUSE_ENV: 'staging', MUSE_API_ORIGIN: 'https://api.muse.example' },
    ...[
      'http://127.0.0.1:0',
      'http://127.0.0.1:65536',
      'http://example.com:3001',
      'http://user@127.0.0.1:3001',
      'http://127.0.0.1:3001/?secret=x',
      'http://127.0.0.1:3001/path',
      '',
    ].map((MUSE_API_ORIGIN) => ({ MUSE_ENV: 'local', MUSE_API_ORIGIN })),
  ])
    assert.throws(() => readConfig(bad), RangeError);
});
test('fetches a fixed versioned path without cookies or redirect following', async () => {
  let request;
  const config = { ...local };
  const client = createClient(config, async (url, options) => {
    request = { url, options };
    return Response.json(valid);
  });
  config.origin = 'https://wrong.invalid';
  assert.deepEqual(await client.status(), valid);
  assert.equal(request.url, `${local.origin}/v1/status`);
  assert.equal(request.options.credentials, 'omit');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.signal.aborted, false);
});
test('rejects cross-environment, malformed, redirected and non-JSON responses', async () => {
  for (const payload of [
    null,
    [],
    {},
    { ...valid, status: 'failed' },
    { ...valid, version: '1' },
    { ...valid, environment: 'staging' },
    { ...valid, mode: 'live' },
    { ...valid, extra: true },
  ]) {
    await assert.rejects(createClient(local, async () => Response.json(payload)).status(), {
      code: 'contract',
    });
  }
  for (const response of [
    new Response(JSON.stringify(valid)),
    new Response('broken', { headers: { 'Content-Type': 'application/json' } }),
    { ...Response.json(valid), redirected: true },
  ]) {
    await assert.rejects(createClient(local, async () => response).status(), { code: 'contract' });
  }
});
test('errors expose a stable category without reflecting remote data', async () => {
  const remote = createClient(local, async () => new Response('confidential', { status: 503 }));
  await assert.rejects(remote.status(), { code: 'http', status: 503, message: 'Muse API http' });
  const failure = createClient(local, async () => {
    throw new Error('confidential');
  });
  await assert.rejects(failure.status(), { code: 'network', message: 'Muse API network' });
});
test('deadline covers transport and body decoding, including uncooperative transports', async () => {
  let signal;
  const never = () => new Promise(() => {});
  const slow = createClient(
    local,
    (_url, options) => {
      signal = options.signal;
      return never();
    },
    25,
  );
  await assert.rejects(slow.status(), { code: 'timeout' });
  assert.equal(signal.aborted, true);
  const body = createClient(
    local,
    async () => Object.assign(Response.json(valid), { json: never }),
    25,
  );
  await assert.rejects(body.status(), { code: 'timeout' });
  for (const value of [0, -1, Infinity, NaN, 1.2, 60001])
    assert.throws(() => createClient(local, never, value), RangeError);
});
test('staging is restricted to explicit test transports and never falls through to real fetch', async () => {
  assert.throws(() => createClient(staging), RangeError);
  assert.throws(() => createClient({ environment: 'local', origin: staging.origin }), RangeError);
  assert.throws(() => createClient({ environment: 'other', origin: local.origin }), RangeError);
  const payload = { ...valid, environment: 'staging' };
  assert.deepEqual(
    await createClient(staging, async () => Response.json(payload)).status(),
    payload,
  );
});
