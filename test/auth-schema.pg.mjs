import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { verifyIdeas } from './idea-editor.fixture.mjs';
import { verifyMedia } from './media-pipeline.fixture.mjs';
import { verifyContentSchema } from './content-schema.fixture.mjs';
import { migrationSql } from '../scripts/auth-postgres.mjs';
import { readAuthSchemaConfig } from '../apps/api/src/auth-config.ts';

// Explicit dedicated local database required. Never skips when PostgreSQL is missing.
const config = { ...process.env, MUSE_AUTH_MODE: 'local-schema' };
const run = (cmd, args, input) => spawnSync(cmd, args, { env: config, input, encoding: 'utf8' });
const migrate = () => run(process.execPath, ['scripts/auth-migrate.mjs']);
const asyncRun = (cmd, args, input) => new Promise((resolve, reject) => {
  const child = spawn(cmd, args, { env: config });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.resume();
  child.on('error', reject);
  child.on('close', code => code === 0 ? resolve(output.trim()) : reject(new Error('PostgreSQL child failed')));
  child.stdin.end(input);
});
const sql = (input, ok = true, errorPattern) => {
  const result = run('psql', ['-X', '--no-password', '--set', 'ON_ERROR_STOP=1', '-Atq',
    '--single-transaction', process.env.MUSE_AUTH_DATABASE_URL], input);
  assert.equal(result.status === 0, ok, result.stderr);
  if (errorPattern) assert.match(result.stderr, errorPattern);
  return result.stdout.trim();
};
const actualMigrations = () => readdirSync('apps/api/migrations').filter((name) => name.endsWith('.sql'))
  .sort().map((name) => ({ name, source: readFileSync(`apps/api/migrations/${name}`, 'utf8') }));
const subjectA = '11111111-1111-4111-8111-111111111111';
const subjectB = '22222222-2222-4222-8222-222222222222';

test('auth schema on actual PostgreSQL', async t => {
  assert.ok(process.env.MUSE_AUTH_DATABASE_URL, 'Set MUSE_AUTH_DATABASE_URL to a dedicated local fixture DB');
  readAuthSchemaConfig(config);
  assert.match(sql('SHOW server_version;'), /^1[7-9]\./);
  const first = migrate();
  assert.equal(first.status, 0, first.stderr);
  await Promise.all([0, 1].map(() => asyncRun(process.execPath, ['scripts/auth-migrate.mjs'])));
  // The test owns only these fixture subjects; it never drops the database/schema.
  sql(`DELETE FROM muse_auth.users WHERE id IN
    (SELECT user_id FROM muse_auth.provider_identities WHERE subject IN ('${subjectA}','${subjectB}'));`);
  const provision = subject => sql(`SET ROLE muse_auth_provisioner;
    SELECT muse_auth.provision_supabase_identity('${subject}');`);
  const [a, replay] = await Promise.all([0, 1].map(() => asyncRun('psql',
    ['-X', '--no-password', '-v', 'ON_ERROR_STOP=1', '-Atq', process.env.MUSE_AUTH_DATABASE_URL],
    `SET ROLE muse_auth_provisioner; SELECT muse_auth.provision_supabase_identity('${subjectA}');`)));
  assert.equal(a, replay);
  const b = provision(subjectB);
  assert.notEqual(a, b);
  assert.notEqual(a, subjectA);

  await t.test('provider replay preserves the mapping and member defaults', () => {
    assert.equal(provision(subjectA), a);
    assert.equal(sql('SELECT count(*) FROM muse_auth.users'), '2');
    assert.equal(sql('SELECT count(*) FROM muse_auth.profiles'), '2');
    assert.equal(sql('SELECT count(*) FROM muse_auth.preferences'), '2');
    assert.equal(sql(`SELECT role||':'||status FROM muse_auth.users WHERE id='${a}'`), 'member:active');
    assert.equal(sql(`SELECT locale||':'||theme||':'||alerts||':'||revision FROM muse_auth.preferences
      WHERE user_id='${a}'`), 'system:system:false:0');
    assert.equal(sql(`SELECT count(*) FROM muse_auth.profiles WHERE user_id='${a}'`), '1');
  });
  await t.test('database constraints reject duplicate identity, handle, invalid values and missing parents', () => {
    for (const statement of [
      `INSERT INTO muse_auth.provider_identities(user_id,provider,subject) VALUES('${b}','supabase','${subjectA}')`,
      `INSERT INTO muse_auth.provider_identities(user_id,provider,subject) VALUES('${b}','other',gen_random_uuid())`,
      `INSERT INTO muse_auth.preferences(user_id) VALUES(gen_random_uuid())`,
      `UPDATE muse_auth.users SET role='guest' WHERE id='${a}'`,
      `UPDATE muse_auth.preferences SET theme='unknown' WHERE user_id='${a}'`,
      `UPDATE muse_auth.preferences SET revision=-1 WHERE user_id='${a}'`,
    ]) sql(statement, false);
    sql(`UPDATE muse_auth.profiles SET handle='alice' WHERE user_id='${a}'`);
    sql(`UPDATE muse_auth.profiles SET handle='Alice' WHERE user_id='${b}'`, false);
    sql(`UPDATE muse_auth.profiles SET handle='alice' WHERE user_id='${b}'`, false);
    assert.equal(sql(`SELECT count(*) FROM muse_auth.users WHERE email_key IS NULL`), '2');
    sql(`UPDATE muse_auth.users SET email_key=decode(repeat('ab',32),'hex') WHERE id='${a}'`);
    sql(`UPDATE muse_auth.users SET email_key=decode(repeat('ab',32),'hex') WHERE id='${b}'`, false);
  });
  await t.test('non-owner roles cannot read raw tables, write roles or reassign identities', () => {
    for (const role of ['muse_auth_runtime', 'muse_auth_provisioner']) {
      for (const statement of [
        'SELECT * FROM muse_auth.users', 'SELECT * FROM muse_auth.preferences',
        `UPDATE muse_auth.users SET role='admin' WHERE id='${a}'`,
        `UPDATE muse_auth.provider_identities SET user_id='${b}' WHERE subject='${subjectA}'`,
      ]) sql(`SET ROLE ${role}; ${statement}`, false);
    }
    sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.provision_supabase_identity('${subjectA}')`, false);
    assert.equal(sql(`SELECT has_schema_privilege('public','muse_auth','USAGE')`), 'f');
  });
  await t.test('stored roles enforce own-account permissions and deny unknown or privileged actions', () => {
    for (const role of ['member', 'creator', 'admin']) {
      sql(`UPDATE muse_auth.users SET role='${role}' WHERE id='${a}'`);
      for (const action of ['account:read', 'profile:write', 'preferences:read', 'preferences:write']) {
        assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.permitted('${subjectA}','${action}','${a}')`), 't');
        assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.permitted('${subjectA}','${action}','${b}')`), 'f');
      }
      for (const action of ['roles:assign', 'moderation:review', 'unknown']) {
        assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.permitted('${subjectA}','${action}','${a}')`), 'f');
      }
    }
    assert.equal(sql("SET ROLE muse_auth_runtime; SELECT muse_auth.permitted(NULL,'public:browse',NULL)"), 't');
    assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.permitted(NULL,'account:read','${a}')`), 'f');
  });
  await t.test('suspended, deletion-pending and erased accounts cannot regain access through replay', () => {
    for (const status of ['suspended', 'deletion_pending', 'erased']) {
      sql(`UPDATE muse_auth.users SET status='${status}' WHERE id='${a}'`);
      assert.equal(sql(`SET ROLE muse_auth_runtime; SELECT muse_auth.permitted('${subjectA}','account:read','${a}')`), 'f');
      sql(`SET ROLE muse_auth_provisioner; SELECT muse_auth.provision_supabase_identity('${subjectA}')`, false);
    }
    sql(`UPDATE muse_auth.users SET status='active',role='member' WHERE id='${a}'`);
  });
  await t.test('profile defaults, owner-scoped read/write, stale revision and narrow grants', async () => {
    const read = (subject, owner) => JSON.parse(sql(`SET ROLE muse_auth_runtime;
      SELECT muse_auth.read_account_profile('${subject}','${owner}');`));
    const fixture = { revision: 0, displayName: 'นารา', handle: 'nara_fixture', bio: 'Design UI',
      visibility: 'private', interests: ['mobile','minimal'], onboardingComplete: true,
      locale: 'th', theme: 'dark', alerts: true };
    const statement = (subject, owner, profile) => `SET ROLE muse_auth_runtime;
      SELECT muse_auth.update_account_profile('${subject}','${owner}', $profile$${JSON.stringify(profile)}$profile$::jsonb);`;
    const update = (subject, owner, profile) => JSON.parse(sql(statement(subject, owner, profile)));
    const before = read(subjectA, a).profile;
    assert.equal(before.visibility, 'private');
    assert.deepEqual(before.interests, []);
    assert.equal(before.onboardingComplete, false);
    assert.deepEqual(read(subjectA, b), { error: 'session_expired' });
    assert.deepEqual(update(subjectA, b, fixture), { error: 'session_expired' });
    for (const query of ['SELECT * FROM muse_auth.profiles', `SELECT muse_auth.profile_snapshot('${a}')`])
      sql(`SET ROLE muse_auth_runtime; ${query}`, false);
    const result = update(subjectA, a, fixture);
    assert.deepEqual(result, { status: 'ok', profile: { ...fixture, revision: 1 } });
    assert.deepEqual(read(subjectA, a), result);
    assert.deepEqual(update(subjectA, a, fixture), { error: 'conflict' });
    assert.deepEqual(update(subjectB, b, fixture), { error: 'handle_taken' });
    assert.equal(read(subjectB, b).profile.revision, 0);
    assert.deepEqual(update(subjectB, b, { ...fixture, handle: 'other_fixture', interests: ['mobile','mobile'] }), { error: 'invalid_input' });
    const results = await Promise.all(['one','two'].map(bio => asyncRun('psql',
      ['-X','--no-password','-v','ON_ERROR_STOP=1','-Atq',process.env.MUSE_AUTH_DATABASE_URL],
      statement(subjectA,a,{ ...fixture, revision: 1, bio }))));
    assert.deepEqual(results.map(JSON.parse).map(result => result.error ?? result.status).sort(), ['conflict','ok']);
    assert.equal(read(subjectA,a).profile.revision, 2);
    sql(`UPDATE muse_auth.users SET status='suspended' WHERE id='${a}'`);
    assert.deepEqual(read(subjectA,a), { error: 'session_expired' });
    assert.deepEqual(update(subjectA,a,fixture), { error: 'session_expired' });
    sql(`UPDATE muse_auth.users SET status='active' WHERE id='${a}'`);
  });
  await t.test('content schema, discovery eligibility and keyset ordering', () => verifyContentSchema(sql, a));
  await t.test('local media HTTP and PostgreSQL pipeline', () => verifyMedia(sql,
    {subject:subjectA,accountId:a}, {subject:subjectB,accountId:b}));
  await t.test('private idea lifecycle and submission freeze', () => verifyIdeas(sql,
    {subject:subjectA,accountId:a}, {subject:subjectB,accountId:b}));
  await t.test('migration reapply preserves data and rejects changed historical SQL', () => {
    assert.equal(migrate().status, 0);
    assert.equal(provision(subjectA), a);
    const changed = actualMigrations();
    changed[0].source += '\n-- changed fixture';
    sql(migrationSql(changed), false, /checksum mismatch/);
    sql(migrationSql([]), false);
  });
  await t.test('failed migration rolls back DDL and ledger together, then recovers', () => {
    sql(migrationSql([...actualMigrations(),
      { name: '005_success_fixture.sql', source: 'CREATE TABLE muse_auth.failure_fixture(id int);' },
      { name: '006_failure_fixture.sql', source: 'SELECT 1/0;' }]), false, /division by zero/);
    assert.equal(sql("SELECT to_regclass('muse_auth.failure_fixture') IS NULL"), 't');
    assert.equal(sql("SELECT count(*) FROM muse_auth.schema_migrations WHERE version IN ('005_success_fixture.sql','006_failure_fixture.sql')"), '0');
    assert.equal(migrate().status, 0);
  });
  await t.test('provisioning failure leaves no account or partial child records', () => {
    sql(`CREATE FUNCTION muse_auth.reject_fixture() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Fixture write failure'; END $$;
      CREATE TRIGGER reject_fixture BEFORE INSERT ON muse_auth.preferences
      FOR EACH ROW EXECUTE FUNCTION muse_auth.reject_fixture();`);
    try {
      sql("SET ROLE muse_auth_provisioner; SELECT muse_auth.provision_supabase_identity('33333333-3333-4333-8333-333333333333')", false);
      assert.equal(sql('SELECT count(*) FROM muse_auth.users'), '2');
      assert.equal(sql('SELECT count(*) FROM muse_auth.profiles'), '2');
    } finally {
      sql('DROP TRIGGER reject_fixture ON muse_auth.preferences; DROP FUNCTION muse_auth.reject_fixture()');
    }
  });
  await t.test('confirmed registration records immutable revision atomically under the narrow role', async () => {
    const statement = `SET ROLE muse_auth_provisioner;
      SELECT muse_auth.complete_supabase_registration('${subjectA}','muse-local-terms-v1','2025-01-01');`;
    await Promise.all([0, 1].map(() => asyncRun('psql',
      ['-X', '--no-password', '-v', 'ON_ERROR_STOP=1', '-Atq', process.env.MUSE_AUTH_DATABASE_URL],
      statement)));
    sql(statement.replace('2025-01-01', '2026-01-01'));
    assert.equal(sql(`SELECT revision||':'||accepted_at::date FROM muse_auth.registration_consents WHERE user_id='${a}'`),
      'muse-local-terms-v1:2025-01-01');
    sql(statement.replace('muse-local-terms-v1', 'old-terms'), false, /registration consent required/);
    sql(statement.replace('muse_auth_provisioner', 'muse_auth_runtime'), false, /permission denied/);
    sql('SET ROLE muse_auth_provisioner; SELECT * FROM muse_auth.registration_consents', false, /permission denied/);
    const newSubject = '44444444-4444-4444-8444-444444444444';
    sql(`ALTER TABLE muse_auth.registration_consents ADD CONSTRAINT reject_fixture_consent CHECK (accepted_at > '2025-06-01') NOT VALID;`);
    try {
      sql(statement.replace(subjectA, newSubject), false, /reject_fixture_consent/);
      assert.equal(sql(`SELECT count(*) FROM muse_auth.provider_identities WHERE subject='${newSubject}'`), '0');
    } finally {
      sql('ALTER TABLE muse_auth.registration_consents DROP CONSTRAINT reject_fixture_consent');
    }
  });
  sql(`DELETE FROM muse_auth.users WHERE id IN ('${a}','${b}')`);
  assert.equal(sql(`SELECT count(*) FROM muse_auth.registration_consents WHERE user_id IN ('${a}','${b}')`), '0');
  assert.equal(sql(`SELECT count(*) FROM muse_auth.preferences WHERE user_id IN ('${a}','${b}')`), '0');
});
