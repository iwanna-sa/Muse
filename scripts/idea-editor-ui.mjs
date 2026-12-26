import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mediaHandler } from '../apps/api/src/media-http.ts';
import { prepareImage } from '../apps/api/src/media-image.ts';

export async function checkIdeaEditor(probe, next) {
  // Only the identity provider, data store and scanner verdict are fixtures.
  const token = 'm'.repeat(43);
  const owner = {
    accountId: '11111111-1111-4111-8111-111111111111',
    subject: '22222222-2222-4222-8222-222222222222',
  };
  const post = '33333333-3333-4333-8333-333333333333';
  let draft = null;
  let images;
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const media = mediaHandler(
    port,
    async (t) => (t === token ? owner : { error: 'session_expired' }),
    {
      owns: async (_who, slot) => slot.post === draft?.id && slot.version === draft.version,
      save: async (_who, _slot, value) => {
        images = value;
        draft.hasImage = true;
        return true;
      },
      read: async (_who, _slot, variant) => images?.[variant],
    },
    (bytes, mime) => prepareImage(bytes, mime, async () => {}),
  );
  server.on('request', async (req, res) => {
    const json = (value) =>
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    if (req.url === '/v1/auth/login')
      return json({ status: 'signed_in', nativeToken: token, sessionSeconds: 300 });
    if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(401).end();
    if (req.url.startsWith('/v1/media/')) {
      req.url = req.url.slice('/v1/media'.length);
      return media(req, res);
    }
    if (req.url === '/v1/auth/session')
      return json({
        status: 'authenticated',
        accountId: owner.accountId,
        expiresAt: Date.now() + 300000,
      });
    if (req.headers['x-muse-account'] !== owner.accountId) return res.writeHead(403).end();
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url === '/v1/ideas/read') return json({ draft });
    if (req.url === '/v1/ideas/save') {
      draft = {
        ...JSON.parse(body),
        id: post,
        version: (draft?.version ?? 0) + 1,
        hasImage: Boolean(images),
      };
      return json({ draft });
    }
    if (req.url === '/v1/ideas/submit' && images && draft.original && draft.credit) {
      draft = null;
      images = undefined;
      return json({ submitted: true });
    }
    res.writeHead(404).end('{}');
  });
  try {
    await probe(
      'apps/web',
      [next, 'start', '-H', '127.0.0.1'],
      '/',
      async (_res, url) => {
        const browser = await chromium.launch(
          process.env.CHROME_PATH
            ? { executablePath: process.env.CHROME_PATH }
            : { channel: 'chrome' },
        );
        try {
          const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
          await page.goto(url);
          const status = await page.evaluate(
            async () =>
              (
                await fetch('/api/auth/login', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: '{}',
                })
              ).status,
          );
          assert.equal(status, 200);
          await page.goto(new URL('/create', url).href);
          await page.locator('a[href="/create/post?type=idea"]').first().click();
          await page.getByLabel('Title', { exact: true }).fill('Spacing study');
          await page.getByRole('button', { name: 'Save draft', exact: true }).click();
          await page.getByText('Draft saved', { exact: true }).waitFor();
          await page.reload();
          await page.waitForFunction(
            () => document.getElementById('idea-title')?.value === 'Spacing study',
          );
          const png = await sharp({
            create: { width: 32, height: 24, channels: 3, background: 'blue' },
          })
            .png()
            .toBuffer();
          await page
            .locator('input[type=file]')
            .setInputFiles({ name: 'idea.png', mimeType: 'image/png', buffer: png });
          await page.getByText('Image checked and saved', { exact: true }).waitFor();
          const preview = page.getByRole('img', { name: 'Uploaded image preview' });
          assert.equal(
            await preview.evaluate(async (img) => {
              await img.decode();
              return img.naturalWidth;
            }),
            32,
          );
          const submit = page.getByRole('button', { name: 'Send for review' });
          assert.equal(await submit.isDisabled(), true);
          await page.getByLabel('Creator credit').fill('Muse creator');
          await page.getByRole('checkbox').check();
          await submit.click();
          await page.getByText('Sent for review', { exact: true }).waitFor();
          assert.equal(draft, null);
          console.log(
            'PASS browser draft restore, same-origin upload, decoded thumbnail and private submission',
          );
        } finally {
          await browser.close();
        }
      },
      { MUSE_AUTH_FLOWS: 'local-email', MUSE_API_ORIGIN: `http://127.0.0.1:${port}` },
    );
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}
