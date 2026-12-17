import assert from 'node:assert/strict';
import test from 'node:test';
import { readAuthSchemaConfig } from '../apps/api/src/auth-config.ts';

const local = {
  MUSE_AUTH_MODE: 'local-schema',
  MUSE_AUTH_DATABASE_URL: 'postgresql://agent@127.0.0.1:55441/muse_cp41',
};

test('auth schema is disabled by default and local mode selects only Supabase', () => {
  assert.deepEqual(readAuthSchemaConfig({}), { mode: 'disabled' });
  assert.deepEqual(readAuthSchemaConfig(local), {
    mode: 'local-schema', provider: 'supabase', databaseUrl: local.MUSE_AUTH_DATABASE_URL,
  });
});

test('auth schema fails closed for staging, unknown modes, public secrets and remote databases', () => {
  for (const overrides of [
    { MUSE_AUTH_MODE: 'staging' }, { MUSE_ENV: 'staging' },
    { MUSE_AUTH_MODE: 'production' }, { MUSE_AUTH_PROVIDER: 'firebase' },
    { MUSE_AUTH_DATABASE_URL: '' },
    { MUSE_AUTH_DATABASE_URL: 'postgresql://agent@db.example/muse_cp41' },
    { MUSE_AUTH_DATABASE_URL: 'postgresql://agent@127.0.0.1/muse_cp41?host=db.example' },
    { MUSE_AUTH_DATABASE_URL: 'postgresql://agent@127.0.0.1/postgres' },
    { NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: 'fixture-do-not-use' },
    { EXPO_PUBLIC_MUSE_AUTH_DATABASE_URL: local.MUSE_AUTH_DATABASE_URL },
    { SUPABASE_SERVICE_ROLE_KEY: 'fixture-do-not-use' },
  ]) assert.throws(() => readAuthSchemaConfig({ ...local, ...overrides }), RangeError);
  assert.throws(() => readAuthSchemaConfig({ MUSE_AUTH_DATABASE_URL: local.MUSE_AUTH_DATABASE_URL }));
});

test('configuration errors never include supplied credentials', () => {
  assert.throws(() => readAuthSchemaConfig({ ...local,
    MUSE_AUTH_DATABASE_URL: 'postgresql://user:sensitive-fixture@remote.test/db',
  }), error => error instanceof RangeError && !error.message.includes('sensitive-fixture'));
});
