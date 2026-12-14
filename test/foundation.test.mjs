import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePort } from '../apps/api/src/port.ts';
import { health } from '../packages/contracts/src/index.ts';

test('a missing port uses the development API port', () => {
  assert.equal(parsePort(undefined), 3001);
  assert.equal(parsePort('65535'), 65535);
  assert.equal(parsePort('1'), 1);
});

test('malformed or out-of-range port fails before opening a socket', () => {
  for (const value of ['', '0', '65536', '42x', '1e2', ' 3000', '-1', '1.2']) {
    assert.throws(() => parsePort(value), RangeError);
  }
});

test('liveness response contains no environment or account data', () => {
  assert.deepEqual(health(), { service: 'Muse', status: 'ok' });
});

test('all workspaces stay private and do not run install hooks', () => {
  for (const directory of [
    '.',
    'apps/mobile',
    'apps/web',
    'apps/api',
    'packages/contracts',
    'packages/design',
  ]) {
    const manifest = JSON.parse(readFileSync(`${directory}/package.json`, 'utf8'));
    assert.equal(manifest.private, true);
    for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
      assert.equal(manifest.scripts?.[hook], undefined);
    }
  }
});
