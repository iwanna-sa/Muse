import { spawn } from 'node:child_process';

export function registrationProvisioner(databaseUrl: string) {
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
  return (subject: string, consent: { revision: string; acceptedAt: string }) =>
    new Promise<void>((resolve, reject) => {
      const process = spawn(
        'psql',
        ['-X', '--no-password', '-Atq', '--single-transaction', '-v', 'ON_ERROR_STOP=1'],
        {
          env: {
            ...env,
            MUSE_DB_SUBJECT: subject,
            MUSE_DB_REVISION: consent.revision,
            MUSE_DB_ACCEPTED_AT: consent.acceptedAt,
          },
          stdio: ['pipe', 'ignore', 'ignore'],
          timeout: 5000,
        },
      );
      const fail = () => reject(new Error('Local account provisioning failed'));
      process.once('error', fail);
      process.stdin.once('error', fail);
      process.once('close', (code) => (code === 0 ? resolve() : fail()));
      process.stdin.end(
        `\\getenv subject MUSE_DB_SUBJECT
\\getenv revision MUSE_DB_REVISION
\\getenv accepted_at MUSE_DB_ACCEPTED_AT
SELECT muse_auth.complete_supabase_registration(:'subject'::uuid, :'revision', :'accepted_at'::timestamptz);
`,
      );
    });
}
