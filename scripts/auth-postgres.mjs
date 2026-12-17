import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readAuthSchemaConfig } from '../apps/api/src/auth-config.ts';

export function postgres(input) {
  const config = readAuthSchemaConfig(process.env);
  if (config.mode !== 'local-schema') throw new RangeError('Local auth schema mode is required');
  const url = new URL(config.databaseUrl);
  // Ignore ambient libpq overrides; never put credentials in process arguments or errors.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('PG')));
  Object.assign(env, { PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432',
    PGDATABASE: url.pathname.slice(1), PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '5' });
  const result = spawnSync('psql', ['-X', '--no-password', '-v', 'ON_ERROR_STOP=1', '-Atq',
    '--single-transaction'], { env, input, encoding: 'utf8', timeout: 30000 });
  if (result.error || result.status !== 0) throw new Error('Local PostgreSQL operation failed; check PostgreSQL availability and migration integrity');
  return result.stdout.trim();
}

export function migrationSql(files) {
  const names = files.map(({ name }) => {
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(name)) throw new RangeError('Invalid migration name');
    return `'${name}'`;
  });
  if (new Set(names).size !== names.length) throw new RangeError('Duplicate migration name');
  let sql = `SELECT pg_catalog.pg_advisory_xact_lock(41001);
CREATE SCHEMA IF NOT EXISTS muse_auth;
REVOKE ALL ON SCHEMA muse_auth FROM PUBLIC;
CREATE TABLE IF NOT EXISTS muse_auth.schema_migrations (
  version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON muse_auth.schema_migrations FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM muse_auth.schema_migrations
  WHERE version <> ALL(ARRAY[${names.join(',')}]::text[])) THEN
  RAISE EXCEPTION 'Missing migration history'; END IF; END $$;\n`;
  for (const { name, source } of files) {
    const checksum = createHash('sha256').update(source).digest('hex');
    sql += `SELECT NOT EXISTS (
  SELECT 1 FROM muse_auth.schema_migrations WHERE version='${name}'
) AS apply
\\gset
\\if :apply
${source}
INSERT INTO muse_auth.schema_migrations(version,checksum) VALUES('${name}','${checksum}');
\\else
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM muse_auth.schema_migrations
    WHERE version='${name}' AND checksum='${checksum}') THEN
    RAISE EXCEPTION 'Migration checksum mismatch';
  END IF;
END $$;
\\endif
`;
  }
  return sql;
}
