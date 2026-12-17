import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  authReturnTo,
  isLocalAccountEmail,
  localConsent,
  validEmailCode,
  validLocalAuthName,
  validLocalPassword,
  type AuthAction,
  type AuthError,
  type AuthResult,
  type Transport,
} from '@muse/contracts';
import { readAuthSchemaConfig } from './auth-config.ts';

type LocalConfig = {
  mode: 'local-email';
  url: string;
  issuer: string;
  anonKey?: string;
  consentKey: string;
  databaseUrl: string;
};
type Consent = { revision: typeof localConsent; acceptedAt: string };
type Reply = { http: number; body: AuthResult };
type Json = Record<string, unknown>;

export function readAuthFlowConfig(
  env: Record<string, string | undefined>,
): LocalConfig | { mode: 'disabled' } {
  const schema = readAuthSchemaConfig(env);
  const {
    MUSE_AUTH_FLOWS: mode = 'disabled',
    MUSE_AUTH_URL: url,
    MUSE_AUTH_ISSUER: issuer,
    MUSE_AUTH_ANON_KEY: anonKey,
    MUSE_AUTH_CONSENT_KEY: consentKey,
  } = env;
  if (
    mode === 'disabled' &&
    [url, issuer, anonKey, consentKey].every((value) => value === undefined)
  )
    return { mode };
  const port = url?.match(/^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})(?:\/auth\/v1)?$/)?.[1];
  if (
    mode !== 'local-email' ||
    schema.mode !== 'local-schema' ||
    !url ||
    !port ||
    Number(port) > 65535 ||
    issuer !== url ||
    !consentKey ||
    !/^[0-9a-f]{64}$/i.test(consentKey) ||
    (anonKey !== undefined && !/^[\w.-]{1,4096}$/.test(anonKey))
  )
    throw new RangeError('Auth flows require a matching local provider and local schema');
  return { mode, url, issuer, anonKey, consentKey, databaseUrl: schema.databaseUrl };
}

const fields = {
  register: ['email', 'name', 'password', 'consent'],
  confirm: ['email', 'code'],
  login: ['email', 'password', 'returnTo'],
  recovery: ['email'],
  reset: ['email', 'code', 'password'],
} as const;

function object(value: unknown): Json | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : undefined;
}
function input(action: AuthAction, body: unknown) {
  const row = object(body);
  if (!row || Object.keys(row).some((key) => !(fields[action] as readonly string[]).includes(key)))
    return;
  const { email: address, name, password, consent, code, returnTo } = row;
  const email =
    typeof address === 'string' && address.length <= 256 ? address.trim().toLowerCase() : '';
  if (!isLocalAccountEmail(email)) return;
  if (
    (action === 'register' || action === 'login' || action === 'reset') &&
    (typeof password !== 'string' || !validLocalPassword(password, action === 'login'))
  )
    return;
  if (
    action === 'register' &&
    (typeof name !== 'string' || !validLocalAuthName(name) || consent !== localConsent)
  )
    return;
  if (
    (action === 'confirm' || action === 'reset') &&
    (typeof code !== 'string' || !validEmailCode(code))
  )
    return;
  if (returnTo !== undefined && (typeof returnTo !== 'string' || returnTo.length > 256)) return;
  return {
    email,
    name: typeof name === 'string' ? name.trim() : undefined,
    password,
    code,
    returnTo,
  };
}
function fail(http: number, error: AuthError): Reply {
  return { http, body: { error } };
}
class ProviderError extends Error {
  readonly status: number;
  readonly code: unknown;
  constructor(status: number, code: unknown) {
    super('Local provider request failed');
    this.status = status;
    this.code = code;
  }
}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function createAuthFlow(
  config: LocalConfig | { mode: 'disabled' },
  provision: (subject: string, consent: Consent) => Promise<void>,
  send: Transport = fetch,
): (action: AuthAction, body: unknown) => Promise<Reply> {
  if (config.mode === 'disabled') return async () => fail(503, 'unavailable');
  const { url, issuer, anonKey, consentKey } = config;

  async function provider(
    path: string,
    method: 'GET' | 'POST' | 'PUT',
    value?: Json,
    token?: string,
  ) {
    const response = await send(url + path, {
      method,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: {
        Accept: 'application/json',
        ...(value ? { 'Content-Type': 'application/json' } : {}),
        ...(anonKey ? { apikey: anonKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: value ? JSON.stringify(value) : undefined,
    });
    const payload = object(await response.json().catch(() => undefined));
    if (!response.ok)
      throw new ProviderError(response.status, payload?.error_code ?? payload?.code);
    if (!payload) throw Error('Invalid local provider response');
    return payload;
  }

  function signature(email: string, receipt: Consent) {
    return createHmac('sha256', Buffer.from(consentKey, 'hex'))
      .update(JSON.stringify([issuer, email, receipt.revision, receipt.acceptedAt]))
      .digest();
  }

  async function verified(session: Json, email: string) {
    const token = session.access_token;
    if (typeof token !== 'string' || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
      return;
    const user = await provider('/user', 'GET', undefined, token);
    // These claims are used only after the pinned provider verifies this exact token.
    let claims: Json | undefined;
    try {
      claims = object(
        JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')),
      );
    } catch {
      return;
    }
    const id = user.id;
    const confirmedAt = user.email_confirmed_at;
    if (
      typeof id !== 'string' ||
      !uuid.test(id) ||
      typeof user.email !== 'string' ||
      user.email.toLowerCase() !== email ||
      user.is_anonymous === true ||
      typeof confirmedAt !== 'string' ||
      !Number.isFinite(Date.parse(confirmedAt)) ||
      claims?.sub !== id ||
      claims.iss !== issuer ||
      claims.aud !== 'authenticated' ||
      typeof claims.exp !== 'number' ||
      !Number.isSafeInteger(claims.exp) ||
      claims.exp <= Date.now() / 1000
    )
      return;
    const raw = object(object(user.user_metadata)?.muse_consent);
    if (
      !raw ||
      raw.revision !== localConsent ||
      typeof raw.acceptedAt !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(raw.acceptedAt) ||
      !Number.isFinite(Date.parse(raw.acceptedAt)) ||
      Date.parse(raw.acceptedAt) > Date.now() ||
      typeof raw.mac !== 'string' ||
      !/^[0-9a-f]{64}$/.test(raw.mac)
    )
      return;
    const receipt = { revision: localConsent, acceptedAt: raw.acceptedAt } as const;
    if (!timingSafeEqual(signature(email, receipt), Buffer.from(raw.mac, 'hex'))) return;
    return { id, receipt, token };
  }

  async function confirmationRequired() {
    const settings = await provider('/settings', 'GET');
    return settings.mailer_autoconfirm === false;
  }

  return async (action, body) => {
    const data = input(action, body);
    if (!data) return fail(400, 'invalid_input');
    const { email, name, password, code, returnTo } = data;
    try {
      if (action !== 'recovery' && !(await confirmationRequired())) return fail(503, 'unavailable');
      if (action === 'register') {
        const receipt = { revision: localConsent, acceptedAt: new Date().toISOString() } as const;
        const account = await provider('/signup', 'POST', {
          email,
          password,
          data: {
            display_name: name,
            muse_consent: { ...receipt, mac: signature(email, receipt).toString('hex') },
          },
        });
        if (account.access_token || account.refresh_token) return fail(503, 'unavailable');
        return { http: 202, body: { status: 'confirmation_required' } };
      }
      if (action === 'recovery') {
        await provider('/recover', 'POST', { email });
        return { http: 202, body: { status: 'recovery_requested' } };
      }
      if (action === 'login') {
        const session = await provider('/token?grant_type=password', 'POST', { email, password });
        const identity = await verified(session, email);
        if (!identity) return fail(401, 'invalid_credentials');
        await provision(identity.id, identity.receipt);
        return { http: 200, body: { status: 'signed_in', returnTo: authReturnTo(returnTo) } };
      }
      const type = action === 'confirm' ? 'signup' : 'recovery';
      const session = await provider('/verify', 'POST', { email, token: code, type });
      const identity = await verified(session, email);
      if (!identity) return fail(400, 'invalid_code');
      if (action === 'confirm') return { http: 200, body: { status: 'confirmed' } };
      await provider('/user', 'PUT', { password }, identity.token);
      return { http: 200, body: { status: 'password_reset' } };
    } catch (error) {
      if (!(error instanceof ProviderError) || error.status >= 500) return fail(503, 'unavailable');
      if (action === 'recovery') return { http: 202, body: { status: 'recovery_requested' } };
      if (
        action === 'register' &&
        ['user_already_exists', 'email_exists'].includes(String(error.code))
      )
        return { http: 202, body: { status: 'confirmation_required' } };
      if (error.status === 429) return fail(429, 'try_later');
      if (action === 'login') return fail(401, 'invalid_credentials');
      if (action === 'confirm' || action === 'reset') return fail(400, 'invalid_code');
      return fail(400, 'invalid_input');
    }
  };
}
