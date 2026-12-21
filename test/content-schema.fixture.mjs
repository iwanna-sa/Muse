import assert from 'node:assert/strict';
import { parseContentCard } from '../packages/contracts/src/content.ts';

// Called only in the disposable PG regression suite, using its fixture account.
export function verifyContentSchema(sql, creator) {
  const ids = [1, 2, 3].map(n => `00000000-0000-4000-8000-00000000000${n}`);
  const [one, two, three] = ids;
  const cards = 'muse_content.discover_cards';
  const posts = 'muse_content.posts';
  const versions = 'muse_content.post_versions';
  const media = 'muse_content.media';
  const count = () => Number(sql(`SELECT count(*) FROM ${cards} WHERE creator_id='${creator}'`));
  const where = `WHERE creator_id='${creator}'`;
  sql(`INSERT INTO ${posts}(id,creator_id,kind) VALUES
    ${ids.map(id => `('${id}','${creator}','idea')`).join(',')};
    INSERT INTO ${versions}(post_id,version,title,rights,review)
    SELECT id,1,'Original fixture','original','approved' FROM ${posts} ${where};`);
  assert.equal(count(), 0);
  sql(`INSERT INTO muse_content.tags(label) VALUES('cp51-fixture');
    INSERT INTO muse_content.post_tags(post_id,version,tag_id)
    SELECT '${one}',1,id FROM muse_content.tags WHERE label='cp51-fixture'`);
  sql(`INSERT INTO muse_content.post_tags SELECT * FROM muse_content.post_tags WHERE post_id='${one}'`, false);
  sql(`INSERT INTO ${media}(post_id,version,position) VALUES('${one}',2,0)`, false);
  sql(`UPDATE ${posts} SET status='published', visibility='public' ${where}`);
  assert.equal(count(), 3);
  sql(`UPDATE muse_auth.users SET status='suspended' WHERE id='${creator}'`);
  assert.equal(count(), 0);
  sql(`UPDATE muse_auth.users SET status='active' WHERE id='${creator}'`);
  const orderKey = sql(`SELECT published_at FROM ${posts} WHERE id='${one}'`);
  assert.equal(sql(`SELECT count(DISTINCT published_at) FROM ${cards} ${where}`), '1');
  assert.equal(sql(`SELECT id FROM ${cards} ${where} ORDER BY published_at DESC,id DESC LIMIT 1`), three);
  assert.equal(sql(`SELECT id FROM ${cards} ${where} AND (published_at,id) <
    (SELECT published_at,id FROM ${cards} WHERE id='${three}') ORDER BY published_at DESC,id DESC`), [two,one].join('\n'));

  const card = JSON.parse(sql(`SELECT json_build_object('id',id,'creatorId',creator_id,'kind',kind,
    'title',title,'version',version,'publishedAt',to_char(published_at AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) FROM ${cards} WHERE id='${one}'`));
  assert.deepEqual(parseContentCard(card), card);
  sql(`SET ROLE muse_auth_runtime; SELECT * FROM ${cards}`, false, /permission denied/);
  sql(`UPDATE ${versions} SET title='Overwritten' WHERE post_id='${one}'`, false, /new content version/);
  sql(`INSERT INTO ${versions}(post_id,version,title,rights) VALUES('${one}',2,'Uncredited','licensed')`, false);
  sql(`UPDATE ${posts} SET current_version=99 WHERE id='${one}'`, false);
  sql(`INSERT INTO ${versions}(post_id,version,title) VALUES('${one}',2,'Awaiting review');
    UPDATE ${posts} SET current_version=2 WHERE id='${one}'`);
  assert.equal(count(), 2);
  assert.equal(sql(`SELECT published_at FROM ${posts} WHERE id='${one}'`), orderKey);
  sql(`UPDATE ${versions} SET review='approved' WHERE post_id='${one}' AND version=2`);
  assert.equal(count(), 2); // An approved review still needs verified rights.
  sql(`INSERT INTO ${media}(post_id,version,position) VALUES('${two}',1,0)`);
  assert.equal(count(), 1);
  sql(`UPDATE ${media} SET scan_state='cleared' WHERE post_id='${two}'`);
  assert.equal(count(), 2);
  sql(`UPDATE ${posts} SET status='removed' WHERE id='${two}';
    UPDATE ${posts} SET visibility='private' WHERE id='${three}'`);
  assert.equal(count(), 0);
  sql(`DELETE FROM ${posts} ${where}`);
  sql("DELETE FROM muse_content.tags WHERE label='cp51-fixture'");
  assert.equal(sql(`SELECT count(*) FROM ${versions} WHERE post_id='${one}'`), '0');
}
