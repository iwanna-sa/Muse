import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuthFlow, readAuthFlowConfig } from '../apps/api/src/auth-flow.ts';

const issuer = 'http://127.0.0.1:55942';
const env = {
  MUSE_AUTH_FLOWS: 'local-email',
  MUSE_AUTH_URL: issuer,
  MUSE_AUTH_ISSUER: issuer,
  MUSE_AUTH_CONSENT_KEY: 'a'.repeat(64),
  MUSE_AUTH_MODE: 'local-schema',
  MUSE_AUTH_DATABASE_URL: 'postgresql://fixture@127.0.0.1:5432/muse_auth_test',
};
const email = 'account@example.test';
const password = 'Synthetic password 42';
const consent = 'muse-local-terms-v1';
const id = '147f3627-b212-4c63-a8b0-5eb729f0721e';
const accepted = { status: 'confirmation_required' };
const genericRecovery = { status: 'recovery_requested' };

function fixture() {
  const seen = [];
  const provisioned = [];
  let metadata;
  let confirmation = false;
  let autoConfirm = false;
  let resetCode = '123456';
  let currentPassword = password;
  let recoveryStatus = 200;
  let claimOverrides = {};
  let trustedUserStatus = 200;
  const user = () => ({
    id,
    email,
    email_confirmed_at: confirmation ? '2026-01-01T00:00:00Z' : null,
    user_metadata: metadata,
  });
  const token = () =>
    [
      'eyJhbGciOiJIUzI1NiJ9',
      Buffer.from(
        JSON.stringify({
          iss: issuer,
          aud: 'authenticated',
          sub: id,
          exp: Math.floor(Date.now() / 1000) + 300,
          ...claimOverrides,
        }),
      ).toString('base64url'),
      'test-signature',
    ].join('.');
  const session = () => ({
    access_token: token(),
    refresh_token: 'private-fixture-refresh',
    user: user(),
  });
  const send = async (url, options) => {
    assert.ok(url.startsWith(`${issuer}/`));
    assert.equal(options.redirect, 'error');
    const path = url.slice(issuer.length);
    const body = options.body ? JSON.parse(options.body) : undefined;
    seen.push([path, options.method]);
    if (path === '/settings') return Response.json({ mailer_autoconfirm: autoConfirm });
    if (path === '/signup') {
      metadata = body.data;
      return Response.json(user());
    }
    if (path === '/token?grant_type=password') {
      return body.password === currentPassword
        ? Response.json(session())
        : Response.json({ code: 'invalid_credentials' }, { status: 400 });
    }
    if (path === '/recover') return Response.json({}, { status: recoveryStatus });
    if (path === '/verify') {
      if (body.type === 'signup' && body.token === '654321' && !confirmation) {
        confirmation = true;
        return Response.json(session());
      }
      if (body.type === 'recovery' && body.token === resetCode && confirmation) {
        resetCode = '';
        return Response.json(session());
      }
      return Response.json({ code: 'otp_expired' }, { status: 403 });
    }
    if (path === '/user') {
      assert.equal(options.headers.Authorization, `Bearer ${token()}`);
      if (trustedUserStatus !== 200) return Response.json({}, { status: trustedUserStatus });
      if (options.method === 'PUT') currentPassword = body.password;
      return Response.json(user());
    }
    throw Error('Unexpected provider route');
  };
  const flow = createAuthFlow(
    readAuthFlowConfig(env),
    async (...args) => {
      provisioned.push(args);
    },
    send,
  );
  const register = (extra = {}) =>
    flow('register', { name: 'Muse Fixture', email, password, consent, ...extra });
  const confirm = () => flow('confirm', { email, code: '654321' });
  const login = (extra = {}) => flow('login', { email, password, ...extra });
  return {
    flow,
    register,
    confirm,
    login,
    seen,
    provisioned,
    enableAutoConfirm: () => {
      autoConfirm = true;
    },
    claims: (claims) => {
      claimOverrides = claims;
    },
    expireRecovery: () => {
      resetCode = '';
    },
    tamperConsent: () => {
      metadata.muse_consent = { ...metadata.muse_consent, acceptedAt: '2020-01-01T00:00:00.000Z' };
    },
    unavailableUser: () => {
      trustedUserStatus = 401;
    },
    recoveryStatus: (status) => {
      recoveryStatus = status;
    },
  };
}

test('local auth rejects disabled surprises, hosted providers, mismatched issuer and weak consent keys', () => {
  assert.deepEqual(readAuthFlowConfig({}), { mode: 'disabled' });
  for (const overrides of [
    { MUSE_AUTH_FLOWS: undefined },
    { MUSE_ENV: 'staging' },
    { MUSE_AUTH_URL: 'https://hosted.supabase.co/auth/v1' },
    { MUSE_AUTH_ISSUER: 'http://127.0.0.1:55943' },
    { MUSE_AUTH_CONSENT_KEY: 'weak' },
    { MUSE_AUTH_URL: `${issuer}?override=1` },
    { MUSE_AUTH_DATABASE_URL: 'postgres://fixture@example.test/muse_auth_test' },
  ])
    assert.throws(() => readAuthFlowConfig({ ...env, ...overrides }), /local/i);
});

test('registration requires exact local terms, fake email and accepted fields before provider access', async () => {
  const f = fixture();
  for (const extra of [
    { consent: false },
    { consent: 'old' },
    { email: 'one@example.org' },
    { password: 'short' },
    { role: 'admin' },
  ])
    assert.deepEqual(await f.register(extra), { http: 400, body: { error: 'invalid_input' } });
  assert.deepEqual(f.seen, []);
  assert.deepEqual(await f.register(), { http: 202, body: accepted });
  assert.equal(f.provisioned.length, 0);
});

test('signup confirmation releases no session and confirmed login provisions only the verified subject and consent', async () => {
  const f = fixture();
  await f.register();
  assert.deepEqual(await f.login(), { http: 401, body: { error: 'invalid_credentials' } });
  assert.deepEqual(await f.confirm(), { http: 200, body: { status: 'confirmed' } });
  assert.deepEqual(await f.confirm(), { http: 400, body: { error: 'invalid_code' } });
  assert.deepEqual(f.provisioned, []);
  assert.deepEqual(await f.login({ returnTo: '/explore' }), {
    http: 200,
    body: { status: 'signed_in', returnTo: '/explore' },
  });
  assert.equal(f.provisioned.length, 1);
  assert.equal(f.provisioned[0][0], id);
  assert.equal(f.provisioned[0][1].revision, consent);
  assert.deepEqual(Object.keys(f.provisioned[0][1]).sort(), ['acceptedAt', 'revision']);
  assert.deepEqual(await f.login({ password: 'wrong password' }), {
    http: 401,
    body: { error: 'invalid_credentials' },
  });
});

test('invalid issuer, audience, expiry, identity, provider verification or consent cannot provision', async () => {
  for (const mutation of [
    (f) => f.claims({ iss: 'https://wrong.example.test' }),
    (f) => f.claims({ aud: 'anon' }),
    (f) => f.claims({ exp: 1 }),
    (f) => f.claims({ sub: '9cca82a1-ec83-4f84-846c-0c3ab79f4f1d' }),
    (f) => f.unavailableUser(),
    (f) => f.tamperConsent(),
  ]) {
    const f = fixture();
    await f.register();
    await f.confirm();
    mutation(f);
    assert.equal((await f.login()).http, 401);
    assert.deepEqual(f.provisioned, []);
  }
});

test('sign-in returns only an allowlisted public path', async () => {
  const f = fixture();
  await f.register();
  await f.confirm();
  for (const returnTo of [
    '//example.test/x',
    'https://example.test',
    '/\\example.test',
    '/%2fexample.test',
    '/explore?next=//else',
    '/library',
    '/directory/S02',
  ])
    assert.deepEqual((await f.login({ returnTo })).body, { status: 'signed_in', returnTo: '/' });
});

test('recovery gives generic acceptance and valid code resets once without issuing client tokens', async () => {
  const f = fixture();
  await f.register();
  await f.confirm();
  assert.deepEqual(await f.flow('recovery', { email }), { http: 202, body: genericRecovery });
  f.recoveryStatus(429);
  assert.deepEqual(await f.flow('recovery', { email: 'absent@example.test' }), {
    http: 202,
    body: genericRecovery,
  });
  const reset = (code) => f.flow('reset', { email, code, password: 'Another synthetic password' });
  assert.deepEqual(await reset('999999'), { http: 400, body: { error: 'invalid_code' } });
  assert.deepEqual(await reset('123456'), { http: 200, body: { status: 'password_reset' } });
  assert.deepEqual(await reset('123456'), { http: 400, body: { error: 'invalid_code' } });
  assert.equal((await f.login()).http, 401);
  assert.equal((await f.login({ password: 'Another synthetic password' })).http, 200);
});

test('expired recovery and subsequent provider failure leave password unchanged', async () => {
  const f = fixture();
  await f.register();
  await f.confirm();
  f.expireRecovery();
  assert.deepEqual(
    await f.flow('reset', { email, code: '123456', password: 'Another synthetic password' }),
    { http: 400, body: { error: 'invalid_code' } },
  );
  assert.equal(
    f.seen.some(([path, method]) => path === '/user' && method === 'PUT'),
    false,
  );
  assert.equal((await f.login()).http, 200);
});

test('provider auto-confirmation fails closed before attempting signup or password login', async () => {
  const f = fixture();
  f.enableAutoConfirm();
  assert.deepEqual(await f.register(), { http: 503, body: { error: 'unavailable' } });
  assert.deepEqual(await f.login(), { http: 503, body: { error: 'unavailable' } });
  assert.deepEqual(f.seen, [
    ['/settings', 'GET'],
    ['/settings', 'GET'],
  ]);
  assert.deepEqual(f.provisioned, []);
});

test('local recovery quota is shared across addresses and rejects before provider work', async () => {
  let calls = 0;
  const flow = createAuthFlow(readAuthFlowConfig(env), async () => {}, async () => {
    calls++;
    return Response.json({});
  });
  for (let i = 0; i < 12; i++)
    assert.equal((await flow('recovery', { email: `sample${i}@example.test` })).http, 202);
  assert.deepEqual(await flow('recovery', { email }), { http: 429, body: { error: 'try_later' } });
  assert.equal(calls, 12);
});

test('registration gives the same public result for existing addresses and provider email cooldown', async () => {
  for (const [status, code] of [[422, 'email_exists'], [429, 'over_email_send_rate_limit']]) {
    const send = async url => url.endsWith('/settings')
      ? Response.json({ mailer_autoconfirm: false })
      : Response.json({ code }, { status });
    const flow = createAuthFlow(readAuthFlowConfig(env), async () => {}, send);
    assert.deepEqual(await flow('register', { email, name: 'Muse Fixture', password, consent }),
      { http: 202, body: accepted });
  }
});

test('provider login cooldown and unknown account share the same public login error', async () => {
  for (const status of [400, 429]) {
    const send = async url => url.endsWith('/settings')
      ? Response.json({ mailer_autoconfirm: false }) : Response.json({}, { status });
    const flow = createAuthFlow(readAuthFlowConfig(env), async () => {}, send);
    assert.deepEqual(await flow('login', { email, password }), { http: 401, body: { error: 'invalid_credentials' } });
  }
});
