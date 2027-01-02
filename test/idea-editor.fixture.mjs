import assert from 'node:assert/strict';
import sharp from 'sharp';
import { localAuthStorage } from '../apps/api/src/auth-storage.ts';

export async function verifyIdeas(sql, owner, other) {
  const { idea, media, published, searchPublished } = localAuthStorage(process.env.MUSE_AUTH_DATABASE_URL);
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
  const decide = (op, ver=3) => `SELECT muse_content.decide_idea('${draft.id}',${ver},'${op}')`;
  const visible = () => sql(`SELECT count(*) FROM muse_content.discover_cards WHERE id='${draft.id}'`);
  const queued = () => sql(`SELECT count(*) FROM muse_content.idea_review_queue WHERE id='${draft.id}'`);
  assert.equal(queued(), '1');
  sql(`SET ROLE muse_auth_runtime; ${decide('approve')}`, false);
  sql(decide('approve', 2), false);
  assert.equal(visible(), '0');
  sql(`SAVEPOINT reject_test; ${decide('reject')};
    DO $check$ BEGIN IF EXISTS (SELECT FROM muse_content.idea_review_queue WHERE id='${draft.id}')
      OR EXISTS (SELECT FROM muse_content.discover_cards WHERE id='${draft.id}') THEN
      RAISE EXCEPTION 'Rejected submission exposed'; END IF; END $check$;
    ROLLBACK TO reject_test`);
  assert.equal(await published(draft.id),null);
  const finds = async (term,platform) =>
    (await searchPublished(term,platform)).items.some(item=>item.id===draft.id);
  assert.equal(await finds('รายการ','all'),false);
  sql(decide('approve'));
  assert.equal(await finds('รายการ','all'),true);
  assert.equal(await finds('NARA','all'),true);
  assert.equal(await finds('study','all'),true);
  assert.equal(await finds('%','all'),false);
  assert.equal(await finds('study','mobile'),false);
  sql(`WITH tag AS (INSERT INTO muse_content.tags(label) VALUES ('platform:mobile')
    ON CONFLICT(label) DO UPDATE SET label=EXCLUDED.label RETURNING id)
    INSERT INTO muse_content.post_tags SELECT '${draft.id}',3,id FROM tag`);
  assert.equal(await finds('study','mobile'),true);
  assert.equal(await finds('study','web'),false);
  assert.ok((await published('latest')).items.some(item=>item.id===draft.id));
  const detail=await published(draft.id);
  assert.equal(detail.credit,'Nara');
  assert.deepEqual(Buffer.from(detail.image,'base64'),bytes);
  assert.equal(visible(), '1');
  assert.equal(queued(), '0');
  sql(decide('reject'), false);
  sql(decide('remove'));
  assert.equal(await finds('study','mobile'),false);
  assert.equal(await published(draft.id),null);
  assert.ok(!(await published('latest')).items.some(item=>item.id===draft.id));
  assert.equal(visible(), '0');
  sql(decide('approve'), false);
  assert.equal(sql(`SELECT count(*) FROM muse_content.idea_review_events WHERE post_id='${draft.id}'`), '2');
  assert.equal((await idea(owner, 'save', initial)).draft.version, 1);
}
