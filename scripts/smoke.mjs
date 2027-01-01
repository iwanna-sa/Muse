import { createClient, readConfig } from '@muse/contracts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

const host = '127.0.0.1';
const require = createRequire(import.meta.url);

async function freePort() {
  const probe = createServer();
  probe.listen(0, host);
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return String(port);
}

async function probe(cwd, args, path, verify, settings = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: port,
      MUSE_ENV: 'local',
      MUSE_API_ORIGIN: `http://127.0.0.1:${port}`,
      ...settings,
    },
  });
  try {
    const url = `http://${host}:${port}${path}`;
    for (let i = 0; i < 100; i++) {
      assert.equal(child.exitCode, null, `${cwd} stopped before readiness`);
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) }).catch((error) => {
        if (error.cause?.code !== 'ECONNREFUSED') throw error;
      });
      if (response) {
        assert.equal(response.status, 200);
        await verify(response, url);
        console.log(`PASS ${cwd} ${path}`);
        return;
      }
      await delay(100);
    }
    throw new Error(`${cwd} did not start`);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }
  }
}

await probe('apps/api', ['dist/main.js'], '/health', async (response) => {
  assert.deepEqual(await response.json(), { service: 'Muse', status: 'ok' });
  const origin = new URL(response.url).origin;
  const config = readConfig({ MUSE_ENV: 'local', MUSE_API_ORIGIN: origin });
  assert.deepEqual(await createClient(config).status(), {
    service: 'Muse',
    status: 'ok',
    version: 1,
    mode: 'mock',
    environment: 'local',
  });
  const status = new URL('/v1/status', origin);
  assert.equal((await fetch(status)).headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(new URL('/v1/status?environment=production', origin))).status, 400);
  assert.equal((await fetch(status, { method: 'POST' })).status, 404);
  const auth = await fetch(new URL('/v1/auth/login', origin), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal(auth.status, 404);
  assert.equal(auth.headers.get('cache-control'), 'no-store');
  console.log('PASS typed client, loopback /v1/status contract and default disabled auth');
});
await probe(
  'apps/web',
  [require.resolve('next/dist/bin/next'), 'start', '-H', host],
  '/',
  async (response, url) => {
    assert.match(await response.text(), /<h1>Muse<\/h1>/);
    if (process.argv.includes('--auth-ui')) {
      const { checkAuthUi } = await import('./auth-ui.mjs');
      await checkAuthUi(url, false);
    }
    if (process.argv.includes('--parity')) {
      const { checkParity } = await import('./parity.mjs');
      await checkParity(url);
    }
    if (process.argv.includes('--journeys')) {
      const { checkJourneys } = await import('./journeys.mjs');
      await checkJourneys(url);
    }
    if (process.argv.includes('--directory')) {
      const { checkDirectory } = await import('./directory.mjs');
      await checkDirectory(url);
    }
    if (process.argv.includes('--navigation')) {
      const { checkNavigation } = await import('./navigation.mjs');
      await checkNavigation(url);
    }
    if (process.argv.includes('--gallery')) {
      const { checkGallery } = await import('./gallery.mjs');
      await checkGallery(new URL('/design-system', url).href);
    }
  },
);
if (process.argv.includes('--auth-ui')) {
  const { checkAuthUi } = await import('./auth-ui.mjs');
  await probe('apps/web', [require.resolve('next/dist/bin/next'), 'start', '-H', host], '/',
    async (_response, url) => checkAuthUi(url, true), { MUSE_AUTH_FLOWS: 'local-email' });
  const { withProfileFixture, checkProfileProxy } = await import('./profile-proxy.mjs');
  await withProfileFixture(async (origin, calls) => {
    await probe('apps/web', [require.resolve('next/dist/bin/next'), 'start', '-H', host], '/',
      async (_response, url) => checkProfileProxy(url, calls),
      { MUSE_AUTH_FLOWS: 'local-email', MUSE_API_ORIGIN: origin });
  });
}
if (process.argv.includes('--idea-ui') || process.argv.includes('--auth-ui')) {
  const { checkPublished } = await import('./published-ui.mjs');
  await checkPublished(probe, require.resolve('next/dist/bin/next'));
  const { checkIdeaEditor } = await import('./idea-editor-ui.mjs');
  await checkIdeaEditor(probe, require.resolve('next/dist/bin/next'));
}
if (process.argv.includes('--privacy') || process.argv.includes('--auth-ui')) {
  const { checkPrivacy } = await import('./privacy-qa.mjs');
  await checkPrivacy(probe, require.resolve('next/dist/bin/next'));
}
const mobile = 'apps/mobile/dist';
const metadata = JSON.parse(readFileSync(`${mobile}/metadata.json`, 'utf8'));
for (const platform of ['android', 'ios']) {
  const file = metadata.fileMetadata[platform].bundle;
  assert.ok(statSync(`${mobile}/${file}`).size > 0);
  console.log(`PASS ${platform} JS bundle`);
}
