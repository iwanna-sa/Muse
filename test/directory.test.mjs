import assert from 'node:assert/strict';
import { test } from 'node:test';
import { access, fallback, resolveRoute, tabs, rail } from '../packages/design/src/navigation.ts';
import { screens, entries } from '../packages/design/src/directory.ts';

test('CP3.4 covers all IDs exactly once, with separate review scope and no product tab', () => {
  assert.deepEqual(
    screens.map((s) => s.id),
    Array.from({ length: 53 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`),
  );
  assert.deepEqual(
    ['mock', 'future', 'proposed'].map((key) => screens.filter((s) => s.stage === key).length),
    [37, 11, 5],
  );
  assert.equal(entries('web').length, 53);
  assert.equal(entries('native').length, 47);
  assert.ok(![...rail, ...tabs].includes('directory'));
  for (const s of screens) {
    assert.ok(s.en && s.th);
    const route = resolveRoute(`/directory/${s.id}`);
    assert.equal(route.screen?.id, s.id);
    assert.equal(fallback(route), '/directory');
    if (s.path) assert.equal(resolveRoute(s.path).screen?.id, s.id, s.path);
  }
});
test('review access never grants admin via URL or mobile', () => {
  for (const s of screens.slice(47)) {
    for (const path of [`/directory/${s.id}`, s.path]) {
      const route = resolveRoute(`${path}?role=admin`);
      for (const role of ['guest', 'member']) assert.equal(access(route, role, 'web'), 'denied');
      assert.equal(access(route, 'admin', 'native'), 'denied');
      assert.equal(access(route, 'admin', 'web'), 'allow');
    }
  }
  for (const path of [
    '/directory/S54',
    '/directory/S01/extra',
    '/save',
    '/safety',
    '/_concept/anything',
  ])
    assert.equal(resolveRoute(path).name, 'missing');
});
test('product deep links keep guards and direct fallback distinct from demo entries', () => {
  for (const url of ['/drafts', '/onboarding', '/projects/new', '/settings'])
    assert.equal(access(resolveRoute(url), 'guest', 'web'), 'member');
  assert.equal(fallback(resolveRoute('/auth/recovery')), '/auth/sign-in');
  assert.equal(fallback(resolveRoute('/auth/sign-in')), '/welcome');
  assert.equal(fallback(resolveRoute('/projects/fridge/moodboard')), '/projects/fridge');
  assert.equal(fallback(resolveRoute('/projects/new')), '/library');
  assert.equal(fallback(resolveRoute('/directory')), '/');
});

test('product guards also apply to extra query parameters and aliases', () => {
  for (const url of [
    '/create/post?type=idea&role=admin',
    '/create/post?type=case-study',
    '/create/asset?type=resource',
    '/create/asset?type=template&utm=abc',
  ]) {
    const route = resolveRoute(url);
    assert.equal(access(route, 'guest', 'web'), 'member');
    assert.equal(fallback(route), '/create');
  }
});
test('review routes do not expose an owner or admin context on a product link', () => {
  for (const s of screens) {
    const route = resolveRoute(`/directory/${s.id}`);
    if (s.internal) continue;
    assert.equal(access(route, 'guest', 'native'), 'allow');
    if (s.path && s.member) assert.equal(access(resolveRoute(s.path), 'guest', 'native'), 'member');
  }
});
test('signed-out pages and future concepts can be inspected independently in review only', () => {
  for (const s of screens.slice(1, 4)) {
    assert.equal(access(resolveRoute(s.path), 'member', 'web'), 'signedIn');
    assert.equal(access(resolveRoute(`/directory/${s.id}`), 'member', 'native'), 'allow');
  }
  for (const s of screens.slice(36, 47)) {
    assert.equal(access(resolveRoute(s.path), 'guest', 'web'), 'reviewOnly');
    assert.equal(access(resolveRoute(`/directory/${s.id}`), 'guest', 'web'), 'allow');
  }
});
test('directory groups search by ID and either language without exposing admin on mobile', async () => {
  const { groups } = await import('../packages/design/src/directory.ts');
  const list = (device, q) => groups(device, q).flatMap((g) => g.entries.map((s) => s.id));
  for (const q of [' s34 ', 'Settings', 'ตั้งค่า']) assert.deepEqual(list('web', q), ['S34']);
  assert.deepEqual(list('native', 'S48'), []);
  assert.equal(list('web', '').length, 53);
  assert.equal(list('native', '').length, 47);
});
test('welcome stays public while example private resources require a member', () => {
  for (const platform of ['web', 'native']) {
    assert.equal(access(resolveRoute('/welcome'), 'member', platform), 'allow');
    for (const path of ['/collections/quiet', '/projects/fridge', '/projects/fridge/moodboard']) {
      const route = resolveRoute(path);
      assert.equal(access(route, 'guest', platform), 'member');
      assert.equal(access(route, 'member', platform), 'allow');
      assert.equal(
        access(resolveRoute(`/directory/${route.screen.id}`), 'guest', platform),
        'allow',
      );
    }
  }
});
test('editor aliases use matching preview content', async () => {
  const { preview } = await import('../packages/design/src/previews.ts');
  for (const [url, id, title] of [
    ['/create/post?type=case-study', 'S22', 'The quieter checkout'],
    ['/create/asset?type=resource', 'S23', 'Tempo calendar'],
  ]) {
    const route = resolveRoute(url);
    assert.equal(route.screen.id, id);
    assert.equal(preview(id, 'en', route.name).fields[0][1], title);
  }
});
