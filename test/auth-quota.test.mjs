import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuthQuota } from '../apps/api/src/auth-quota.ts';

test('a slot returns exactly one minute after its request and each action has its own budget', () => {
  let clock = 0;
  const allow = createAuthQuota(() => clock);
  assert.equal(allow('login'), true);
  clock = 1000;
  for (let i = 0; i < 11; i++) assert.equal(allow('login'), true);
  clock = 59999;
  assert.equal(allow('login'), false);
  assert.equal(allow('reset'), true);
  clock = 60000;
  assert.equal(allow('login'), true);
  assert.equal(allow('login'), false);
});
