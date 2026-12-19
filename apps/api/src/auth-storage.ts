import { spawn } from 'node:child_process';
import { parseProfileResult, type AccountProfile } from '@muse/contracts';
import type { ProfileIdentity } from './profile.js';

export function localAuthStorage(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.startsWith('PG') && !key.startsWith('MUSE_AUTH_'),
    ),
  );
  Object.assign(env, {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
    PGPORT: url.port || '5432',
    PGDATABASE: url.pathname.slice(1),
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGCONNECT_TIMEOUT: '3',
    PGOPTIONS: '-c statement_timeout=4000',
  });
  function run(sql: string, fields: Record<string, string>) {
    return new Promise<string>((resolve, reject) => {
      const process = spawn(
        'psql',
        ['-X', '--no-password', '-Atq', '--single-transaction', '-v', 'ON_ERROR_STOP=1'],
        { env: { ...env, ...fields }, stdio: ['pipe', 'pipe', 'ignore'], timeout: 5000 },
      );
      const fail = () => reject(new Error('Local account storage unavailable'));
      let output = '';
      process.stdout.setEncoding('utf8');
      process.stdout.on('data', (chunk: string) => { output += chunk; });
      process.once('error', fail);
      process.stdin.once('error', fail);
      process.once('close', (code) => (code === 0 ? resolve(output.trim()) : fail()));
      process.stdin.end(sql);
    });
  }
  async function profile(identity: ProfileIdentity, data?: AccountProfile) {
    const command = data
      ? "\\getenv data MUSE_DB_PROFILE\nSELECT muse_auth.update_account_profile(:'subject'::uuid, :'account'::uuid, :'data'::jsonb);"
      : "SELECT muse_auth.read_account_profile(:'subject'::uuid, :'account'::uuid);";
    const result = await run(
      `\\getenv subject MUSE_DB_SUBJECT
\\getenv account MUSE_DB_ACCOUNT
${command}
`,
      { MUSE_DB_SUBJECT: identity.subject, MUSE_DB_ACCOUNT: identity.accountId,
        ...(data ? { MUSE_DB_PROFILE: JSON.stringify(data) } : {}) },
    );
    return parseProfileResult(JSON.parse(result));
  }
  return {
    readProfile: (identity: ProfileIdentity) => profile(identity),
    updateProfile: (identity: ProfileIdentity, data: AccountProfile) => profile(identity, data),
    async provision(subject: string, consent: { revision: string; acceptedAt: string }) {
      const accountId = await run(
        `\\getenv subject MUSE_DB_SUBJECT
\\getenv revision MUSE_DB_REVISION
\\getenv accepted_at MUSE_DB_ACCEPTED_AT
SELECT muse_auth.complete_supabase_registration(:'subject'::uuid, :'revision', :'accepted_at'::timestamptz);
SELECT muse_auth.provision_supabase_identity(:'subject'::uuid);
`,
        { MUSE_DB_SUBJECT: subject, MUSE_DB_REVISION: consent.revision, MUSE_DB_ACCEPTED_AT: consent.acceptedAt },
      );
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(accountId))
        throw Error('Local account storage unavailable');
      return accountId;
    },
    async active(subject: string, accountId: string) {
      return (await run(
        `\\getenv subject MUSE_DB_SUBJECT
\\getenv account MUSE_DB_ACCOUNT
SELECT muse_auth.permitted(:'subject'::uuid, 'account:read', :'account'::uuid);
`,
        { MUSE_DB_SUBJECT: subject, MUSE_DB_ACCOUNT: accountId },
      )) === 't';
    },
  };
}
