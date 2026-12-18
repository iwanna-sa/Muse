import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';

const token = 'a'.repeat(43);
const proof = createHmac('sha256', token).update('muse-web-csrf-v1').digest('base64url');
const accountId = '11111111-1111-4111-8111-111111111111';
const profile = { revision: 0, displayName: '', handle: '', bio: '', visibility: 'private',
  interests: [], onboardingComplete: false, locale: 'system', theme: 'system', alerts: false };

export async function withProfileFixture(run) {
  const calls = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    calls.push({ method: request.method, url: request.url, headers: request.headers, body });
    response.setHeader('Content-Type', 'application/json');
    if (request.url === '/v1/auth/profile') {
      response.end(JSON.stringify({ status: 'ok', profile, backendOnly: 'discard-me' }));
    } else {
      response.statusCode = 404;
      response.end('{}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}`, calls);
  } finally {
    const closed = once(server, 'close');
    server.close();
    await closed;
  }
}

export async function checkProfileProxy(url, calls) {
  const endpoint = new URL('/api/auth/profile', url);
  const origin = endpoint.origin;
  const cookie = `__Host-muse_session=${token}`;
  const headers = { Cookie: cookie, 'X-Muse-Account': accountId, Origin: origin, 'Content-Type': 'application/json' };
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(profile) })).status, 403);
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { ...headers, Origin: 'http://example.test', 'X-CSRF-Token': proof }, body: JSON.stringify(profile) })).status, 403);
  assert.equal((await fetch(endpoint, { method: 'DELETE', headers })).status, 404);
  assert.equal(calls.length, 0);
  const read = await fetch(endpoint, { headers });
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await read.json(), { status: 'ok', profile });
  const write = await fetch(endpoint, { method: 'POST', headers: { ...headers, 'X-CSRF-Token': proof }, body: JSON.stringify(profile) });
  assert.equal(write.status, 200);
  assert.deepEqual(await write.json(), { status: 'ok', profile });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.url, '/v1/auth/profile');
    assert.equal(call.headers.authorization, `Bearer ${token}`);
    assert.equal(call.headers['x-muse-account'], accountId);
    assert.equal(call.headers.cookie, undefined);
    assert.equal(call.headers.origin, undefined);
    assert.equal(call.headers['x-csrf-token'], undefined);
  }
  assert.deepEqual(JSON.parse(calls[1].body), profile);
  console.log('PASS live Next profile proxy · guest, CSRF, Origin, bounded route and safe forwarded account');
}
