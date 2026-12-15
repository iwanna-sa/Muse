import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  access,
  columns,
  fixtures,
  fallback,
  detail,
  resolveRoute,
  results,
  visibleItems,
  tabs,
  rail,
} from '../packages/design/src/navigation.ts';

test('navigation reflows at reference widths without dropping destinations', () => {
  assert.deepEqual(
    [320, 360, 390, 430, 768, 1024, 1440, 1920].map(columns),
    [1, 2, 2, 2, 2, 4, 5, 6],
  );
  assert.deepEqual(tabs, ['home', 'explore', 'create', 'library', 'profile']);
  for (const item of tabs) assert.ok(rail.includes(item));
});
test('guest, member and web-only admin boundaries cannot be supplied by a link', () => {
  for (const path of ['/library', '/following', '/create', '/me', '/settings', '/notifications']) {
    const route = resolveRoute(`${path}?role=admin`);
    assert.equal(access(route, 'guest', 'web'), 'member');
    assert.equal(access(route, 'member', 'native'), 'allow');
  }
  const admin = resolveRoute('/admin/moderation');
  for (const role of ['guest', 'member']) assert.equal(access(admin, role, 'web'), 'denied');
  assert.equal(access(admin, 'admin', 'web'), 'allow');
  assert.equal(access(admin, 'admin', 'native'), 'denied');
});
test('only known local destinations and typed detail ids are reachable', () => {
  for (const item of fixtures) assert.equal(resolveRoute(detail(item)).item?.id, item.id);
  for (const path of [
    '/ideas/missing',
    '/resources/juniper',
    '/admin/unknown',
    '//external',
    '/ideas/%2f',
    'https://example.com',
    '/create/post?type=wrong',
  ])
    assert.equal(resolveRoute(path).name, 'missing');
});
test('search encodes text once and never interprets input as navigation', () => {
  const value = 'UI & UX / ใหม่?role=admin';
  assert.equal(resolveRoute(results(value)).query, value);
  assert.equal(resolveRoute(results('  ')).name, 'search');
  assert.deepEqual(
    visibleItems(resolveRoute(results('dark dashboard')), []).map((x) => x.id),
    ['sora', 'orbit'],
  );
  assert.equal(visibleItems(resolveRoute('/library'), ['juniper'])[0].id, 'juniper');
});
test('search round-trips complete Unicode points and replaces broken input', () => {
  const value = `${'a'.repeat(99)}🌱`;
  assert.equal(resolveRoute(results(value)).query, value);
  assert.equal(resolveRoute(results('\uD800')).query, '�');
});

test('direct project creation falls back to Library, other creation forms to Create', () => {
  assert.equal(fallback(resolveRoute('/projects/new')), '/library');
  for (const path of ['/create/post?type=idea', '/create/asset?type=template']) {
    assert.equal(fallback(resolveRoute(path)), '/create');
  }
});
