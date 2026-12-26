import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import sharp from 'sharp';
import { localAuthStorage } from '../apps/api/src/auth-storage.ts';
import { prepareImage, scanImage, MediaError } from '../apps/api/src/media-image.ts';
import { mediaHandler } from '../apps/api/src/media-http.ts';

export async function verifyMedia(sql, owner, other) {
  const post = '00000000-0000-4000-8000-000000000052';
  sql(`INSERT INTO muse_content.posts(id,creator_id,kind) VALUES('${post}','${owner.accountId}','idea');
    INSERT INTO muse_content.post_versions(post_id,version,title) VALUES('${post}',1,'Local original');`);
  const store = localAuthStorage(process.env.MUSE_AUTH_DATABASE_URL).media;
  const token = 'a'.repeat(43);
  const otherToken = 'b'.repeat(43);
  const authorize = async value => value === token ? owner : value === otherToken ? other : {error:'session_expired'};
  let clock = Date.now();
  let clean = false;
  const image = (bytes, mime) => prepareImage(bytes, mime, async bytes => {
    if (!clean) throw new MediaError(503, 'scanner_unavailable');
    if (process.env.MUSE_QA_CLAMAV === '1') await scanImage(bytes);
  });
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const handler = mediaHandler(port, authorize, store, image, () => clock);
  server.on('request', (req, res) => {
    req.url = req.url.slice('/v1/media'.length);
    void handler(req, res);
  });
  const origin = `http://127.0.0.1:${port}`;
  const base = `/v1/media/${post}/1/0`;
  const headers = { Authorization: `Bearer ${token}` };
  const foreign = { Authorization: `Bearer ${otherToken}` };
  const fetchPath = (path, init) => fetch(new URL(path, origin), init);
  try {
    const ticket = (auth = headers) => fetchPath(`${base}/ticket`, {method:'POST', headers:auth});
    assert.equal((await ticket({})).status, 401);
    assert.equal((await ticket(foreign)).status, 404);
    const response = await ticket();
    assert.equal(response.status, 200);
    const links = await response.json();
    assert.equal((await fetchPath(links.preview, {headers})).status, 404);
    const make = color => sharp({create:{width:450,height:250,channels:3,background:color}}).png().toBuffer();
    const input = await make('#334455');
    const put = (bytes, mime = 'image/png') => fetchPath(links.upload, {
      method:'PUT', headers:{...headers,'Content-Type':mime}, body:bytes,
    });
    assert.equal((await put(input, 'image/jpeg')).status, 415);
    assert.equal((await put(input)).status, 503);
    assert.equal(sql(`SELECT count(*) FROM muse_content.media WHERE post_id='${post}'`), '0');
    clean = true;
    assert.equal((await put(input)).status, 201);
    assert.equal((await put(input)).status, 201);
    assert.equal((await put(await make('red'))).status, 409);
    assert.equal(sql(`SELECT count(*) FROM muse_content.media WHERE post_id='${post}' AND scan_state='cleared'`), '1');
    assert.equal((await fetchPath(links.preview, {headers:foreign})).status, 403);
    assert.equal((await fetchPath(links.preview.replace('/preview/', '/thumbnail/'), {headers})).status, 403);
    const thumb = await fetchPath(links.thumbnail, {headers});
    assert.equal(thumb.status, 200);
    assert.equal(thumb.headers.get('cache-control'), 'private, no-store');
    const meta = await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();
    assert.equal(meta.width, 320);
    sql('SET ROLE muse_auth_runtime; SELECT * FROM muse_content.local_images', false, /permission denied/);
    assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.owns_media_slot(
      '${owner.subject}','${owner.accountId}','${post}',1,0)`), 't');
    const slot = {post,version:1,position:0};
    assert.equal(await store.read(other, slot, 'preview'), undefined);
    assert.equal(await store.save(other, slot, {preview:input,thumbnail:input}), false);
    clock = links.expiresAt;
    assert.equal((await fetchPath(links.preview, {headers})).status, 403);
    const renewal = await (await ticket()).json();
    assert.equal((await fetchPath(renewal.preview, {headers})).status, 200);
    sql(`UPDATE muse_content.posts SET status='removed' WHERE id='${post}'`);
    assert.equal((await fetchPath(renewal.preview, {headers})).status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    sql(`DELETE FROM muse_content.posts WHERE id='${post}'`);
  }
}
