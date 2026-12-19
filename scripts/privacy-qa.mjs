import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';

// Exercise the built Next and Nest services. Only the recovery-email provider is a fixture.
export async function checkPrivacy(probe, next) {
  let recoveryCalls = 0;
  const provider = createServer((request, response) => {
    if (request.url === '/recover' && request.method === 'POST') {
      recoveryCalls++;
      response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    } else response.writeHead(404).end();
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  const issuer = `http://127.0.0.1:${provider.address().port}`;
  const settings = {
    MUSE_AUTH_FLOWS: 'local-email', MUSE_AUTH_MODE: 'local-schema',
    MUSE_AUTH_URL: issuer, MUSE_AUTH_ISSUER: issuer, MUSE_AUTH_CONSENT_KEY: 'f'.repeat(64),
    MUSE_AUTH_DATABASE_URL: 'postgresql://fixture@127.0.0.1:5432/muse_test',
  };
  try {
    await probe('apps/api', ['dist/main.js'], '/health', async (_, health) => {
      const api = new URL(health).origin;
      await probe('apps/web', [next, 'start', '-H', '127.0.0.1'], '/', async (_, root) => {
        const web = new URL(root).origin;
        const clients = [
          { base: `${api}/v1/auth`, headers: { 'Content-Type': 'application/json' } },
          { base: `${web}/api/auth`, headers: { 'Content-Type': 'application/json', Origin: web } },
        ];
        for (const client of clients) {
          assert.equal((await fetch(`${client.base}/profile`)).status, 401);
          for (const action of ['export', 'delete-account']) {
            const result = await fetch(`${client.base}/${action}`, { method: 'POST', headers: client.headers, body: '{}' });
            assert.equal(result.status, 404);
          }
        }
        for (let i = 0; i < 14; i++) {
          const client = clients[i % clients.length];
          const result = await fetch(`${client.base}/recovery`, {
            method: 'POST', headers: client.headers, body: JSON.stringify({ email: 'fixture@example.test' }),
          });
          assert.equal(result.status, i < 12 ? 202 : 429);
          assert.deepEqual(await result.json(), i < 12 ? { status: 'recovery_requested' } : { error: 'try_later' });
        }
        assert.equal(recoveryCalls, 12);
        console.log('PASS local privacy gates and shared email quota through Next and Nest');
      }, { MUSE_AUTH_FLOWS: 'local-email', MUSE_API_ORIGIN: api });
    }, settings);
  } finally {
    const closed = once(provider, 'close');
    provider.close();
    await closed;
  }
}
