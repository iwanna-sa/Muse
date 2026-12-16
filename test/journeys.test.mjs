import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  journey,
  initial,
  filtered,
  filterPath,
  readFacet,
  editor,
  findDraft,
} from '../packages/design/src/journeys.ts';
import { fixtures, resolveRoute, visibleItems } from '../packages/design/src/navigation.ts';

const login = { type: 'role', role: 'member' };
const save = { type: 'save', id: 'juniper', collection: '  Calm  ' };
const draft = {
  type: 'draft',
  kind: 'idea',
  fields: [' Quiet checkout ', 'Notes', 'UI', 'studio.example.test', 'Muse Studio'],
};
test('guests cannot mutate collections or private drafts', () => {
  assert.equal(journey(initial, save), initial);
  assert.equal(journey(initial, draft), initial);
});
test('saving is idempotent, unknown IDs are rejected and role changes isolate the library', () => {
  const member = journey(initial, login);
  assert.equal(journey(member, { ...save, id: 'not-an-item' }), member);
  assert.equal(journey(member, { ...save, collection: ' ' }), member);
  const saved = journey(journey(member, save), save);
  assert.deepEqual(saved.saved, [{ id: 'juniper', collection: 'Calm' }]);
  assert.deepEqual(journey(saved, { type: 'remove', id: 'juniper' }).saved, []);
  assert.deepEqual(journey(saved, { type: 'role', role: 'guest' }), initial);
});
test('draft creation, edit by id, type isolation and sign out', () => {
  const member = journey(initial, login);
  assert.equal(journey(member, { ...draft, fields: [' '] }), member);
  const first = journey(member, draft);
  const second = journey(first, draft);
  const edited = journey(second, { ...draft, id: 1, fields: ['V2', 'new'] });
  assert.equal(edited.drafts.length, 2);
  assert.equal(findDraft(edited, '/create/post?type=idea&draft=1', 'idea')?.fields[0], 'V2');
  assert.equal(
    findDraft(edited, '/create/post?type=idea&draft=2', 'idea')?.fields[0],
    'Quiet checkout',
  );
  assert.equal(findDraft(edited, '/create/asset?type=resource&draft=1', 'resource'), undefined);
  assert.equal(journey(edited, { ...draft, id: 99 }), edited);
  assert.equal(journey(edited, { ...draft, id: 1, kind: 'study' }), edited);
  assert.equal(editor('project'), false);
  assert.deepEqual(journey(edited, { type: 'role', role: 'guest' }), initial);
});
test('filter preserves the original search and does not mutate fixtures', () => {
  const path = filterPath('dark dashboard', 'mobile');
  const route = resolveRoute(path);
  assert.equal(route.query, 'dark dashboard');
  const list = visibleItems(route, []);
  assert.deepEqual(
    filtered(list, readFacet(path)).map((i) => i.id),
    ['sora'],
  );
  assert.deepEqual(
    filtered(list, 'web').map((i) => i.id),
    ['orbit'],
  );
  assert.equal(filtered(list, 'resource').length, 0);
  assert.equal(readFacet('/search/results?q=hello&facet=bad'), 'all');
  assert.equal(filtered(fixtures, 'all').length, 12);
  assert.equal(resolveRoute(filterPath('ทดลอง & 42', 'all')).query, 'ทดลอง & 42');
});
