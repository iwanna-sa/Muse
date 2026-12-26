import assert from 'node:assert/strict';
import sharp from 'sharp';
import { localAuthStorage } from '../apps/api/src/auth-storage.ts';

export async function verifyIdeas(sql, owner, other) {
  const { idea, media } = localAuthStorage(process.env.MUSE_AUTH_DATABASE_URL);
  const read = (who) => idea(who, 'read', {});
  assert.deepEqual(await read(owner), { draft: null });
  const initial = {
    title: 'การ์ดรายการ',
    description: 'Mobile study',
    credit: '',
    original: false,
    id: null,
    version: 0,
  };
  const concurrent = await Promise.all([
    idea(owner, 'save', initial),
    idea(owner, 'save', initial),
  ]);
  assert.equal(concurrent.filter((r) => r.error === 'conflict').length, 1);
  const { draft } = concurrent.find((r) => r.draft);
  const ref = { id: draft.id, version: 1 };
  assert.deepEqual(await read(owner), { draft });
  assert.deepEqual(await read(other), { draft: null });
  assert.equal((await read({ ...other, accountId: owner.accountId })).error, 'session_expired');
  const submit = (version) => idea(owner, 'submit', { id: draft.id, version });
  assert.equal((await submit(1)).error, 'incomplete');
  const slot = { post: draft.id, version: 1, position: 0 };
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } })
    .webp()
    .toBuffer();
  const images = { preview: bytes, thumbnail: bytes };
  assert.equal(await media.save(owner, { ...slot, position: 1 }, images), false);
  assert.equal(await media.save(owner, slot, images), true);
  assert.equal((await submit(1)).error, 'incomplete');
  const revised = await idea(owner, 'save', { ...initial, ...ref, original: true, credit: 'Nara' });
  assert.equal(revised.draft.hasImage, true);
  assert.equal(revised.draft.version, 2);
  assert.deepEqual(await media.read(owner, { ...slot, version: 2 }, 'thumbnail'), bytes);
  assert.equal((await idea(owner, 'remove-image', ref)).error, 'conflict');
  const removed = await idea(owner, 'remove-image', { ...ref, version: 2 });
  assert.equal(removed.draft.hasImage, false);
  assert.equal((await submit(3)).error, 'incomplete');
  const last = { ...slot, version: 3 };
  assert.equal(await media.save(owner, last, images), true);
  assert.deepEqual(await submit(3), { submitted: true });
  assert.deepEqual(await submit(3), { submitted: true });
  assert.equal(await media.save(owner, last, images), false);
  assert.equal(await media.read(owner, last, 'thumbnail'), undefined);
  assert.deepEqual(await read(owner), { draft: null });
  assert.equal(
    sql(`SELECT status||':'||visibility FROM muse_content.posts WHERE id='${draft.id}'`),
    'draft:private',
  );
  assert.equal((await idea(owner, 'save', initial)).draft.version, 1);
}
