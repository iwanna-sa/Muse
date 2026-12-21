import assert from 'node:assert/strict';
import test from 'node:test';
import { contentCursor, parseContentCard, parseContentCursor } from '../packages/contracts/src/content.ts';

const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const publishedAt = '2026-12-21T01:02:03.456Z';
const card = { id, creatorId: id, publishedAt, kind: 'idea', version: 1, title: 'แบบร่าง' };

test('public card keeps only its display fields and validates database bounds', () => {
  assert.deepEqual(parseContentCard({ ...card, storageKey: id, licenseReference: 'private' }), card);
  for (const patch of [{ kind: 'invalid' }, { version: 0 }, { title: ' ' }, { title: 'x'.repeat(161) },
    { creatorId: '' }, { publishedAt: '2026-02-31T08:00:00.000Z' }]) {
    assert.equal(parseContentCard({ ...card, ...patch }), undefined);
  }
});
test('content cursor preserves the entire sort key and rejects incomplete or invalid keys', () => {
  assert.deepEqual(parseContentCursor(contentCursor(card)), { publishedAt, id });
  for (const invalid of [id, publishedAt, null, `${publishedAt}~${id}~x`, `${publishedAt}!${id}`]) {
    assert.equal(parseContentCursor(invalid), undefined);
  }
});
