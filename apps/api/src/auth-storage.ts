import { spawn } from 'node:child_process';
import { parseProfileResult, type AccountProfile } from '@muse/contracts';
import type { MediaStore, MediaSlot } from './media-http.ts';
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
  function mediaFields(who: ProfileIdentity, slot: MediaSlot) {
    return { MUSE_SUBJECT: who.subject, MUSE_OWNER: who.accountId, MUSE_POST: slot.post,
      MUSE_VERSION: String(slot.version), MUSE_SLOT: String(slot.position) };
  }
  const bindings = String.raw`\getenv subject MUSE_SUBJECT
\getenv owner MUSE_OWNER
\getenv post MUSE_POST
\getenv ver MUSE_VERSION
\getenv pos MUSE_SLOT
`;
  const args = ":'subject'::uuid, :'owner'::uuid, :'post'::uuid, :'ver'::integer, :'pos'::integer";
  const media: MediaStore = {
    async owns(who, slot) {
      return await run(`${bindings}SELECT muse_auth.owns_media_slot(${args});`, mediaFields(who, slot)) === 't';
    },
    async save(who, slot, images) {
      // Base64 from server-generated buffers has no SQL quote or psql escape characters.
      // Send image bytes on stdin, keeping process arguments and environment bounded.
      const preview = images.preview.toString('base64');
      const thumb = images.thumbnail.toString('base64');
      return await run(`${bindings}SELECT muse_auth.save_local_image(${args},
        decode('${preview}','base64'),decode('${thumb}','base64'));`, mediaFields(who, slot)) === 't';
    },
    async read(who, slot, variant) {
      const result = await run(bindings + String.raw`\getenv variant MUSE_VARIANT
SELECT encode(muse_auth.read_local_image(${args}, :'variant'),'base64');`,
        { ...mediaFields(who, slot), MUSE_VARIANT: variant });
      return result ? Buffer.from(result, 'base64') : undefined;
    },
  };
  return {
    media,
    async searchPublished(q:string, platform:string) {
      const data=await run(String.raw`\getenv q MUSE_QUERY
\getenv platform MUSE_PLATFORM
SELECT muse_auth.search_published_ideas(:'q',:'platform');`,{MUSE_QUERY:q,MUSE_PLATFORM:platform});
      return JSON.parse(data);
    },
    async published(id: string) {
      const result = await run(String.raw`\getenv key MUSE_POST
SELECT muse_auth.published_idea(NULLIF(:'key','latest')::uuid);`, { MUSE_POST: id });
      return result ? JSON.parse(result) : null;
    },
    async idea(who: ProfileIdentity, op: string, data: unknown) {
      const result = await run(String.raw`\getenv subject MUSE_SUBJECT
\getenv owner MUSE_OWNER
\getenv op MUSE_OP
\getenv data MUSE_DATA
SELECT muse_auth.idea_editor(:'subject'::uuid, :'owner'::uuid, :'op', :'data'::jsonb);`,
        { MUSE_SUBJECT:who.subject, MUSE_OWNER:who.accountId, MUSE_OP:op, MUSE_DATA:JSON.stringify(data) });
      return JSON.parse(result);
    },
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
