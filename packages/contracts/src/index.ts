export const product = 'Muse';

export function health() {
  return { service: product, status: 'ok' } as const;
}
// A distinct, non-routable origin for injected staging fixtures only.
// No approved staging host or production adapter exists in Phase 3.
export type Environment = 'local' | 'staging';
export type ClientConfig = Readonly<{ environment: Environment; origin: string }>;
export const localOrigin = 'http://127.0.0.1:3001';
const stagingFixture = 'https://staging.muse.invalid';
function validate(environment: unknown, origin: unknown): ClientConfig {
  if (environment === 'staging' && origin === stagingFixture) return { environment, origin };
  if (
    environment === 'local' &&
    typeof origin === 'string' &&
    /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) &&
    Number(origin.split(':')[2]) <= 65535
  ) {
    return { environment, origin };
  }
  throw new RangeError('Invalid Muse environment or API origin');
}
export function readConfig(env: Readonly<Record<string, string | undefined>>): ClientConfig {
  const environment = env.MUSE_ENV === undefined ? 'local' : env.MUSE_ENV;
  const origin =
    env.MUSE_API_ORIGIN === undefined && environment === 'local'
      ? localOrigin
      : env.MUSE_API_ORIGIN;
  return validate(environment, origin);
}
export function foundationStatus(environment: Environment) {
  return { ...health(), version: 1, mode: 'mock', environment } as const;
}
export type FoundationStatus = ReturnType<typeof foundationStatus>;
export type ApiFailure = 'timeout' | 'network' | 'http' | 'contract';
export class ApiError extends Error {
  readonly code: ApiFailure;
  readonly status?: number;
  constructor(code: ApiFailure, status?: number) {
    super(`Muse API ${code}`);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}
export type Transport = (url: string, init: RequestInit) => Promise<Response>;
export interface MuseClient {
  status(): Promise<FoundationStatus>;
}
function decodeStatus(raw: unknown, environment: Environment): FoundationStatus {
  const expected = foundationStatus(environment);
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).length !== Object.keys(expected).length ||
    Object.entries(expected).some(
      ([key, value]) => !Object.hasOwn(raw, key) || Reflect.get(raw, key) !== value,
    )
  ) {
    throw new ApiError('contract');
  }
  return expected;
}
export function createClient(
  config: ClientConfig,
  transport?: Transport,
  timeoutMs = 5000,
): MuseClient {
  const { environment, origin } = validate(config.environment, config.origin);
  if (environment === 'staging' && !transport)
    throw new RangeError('Staging requires a fixture transport');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000)
    throw new RangeError('Invalid Muse timeout');
  const request = transport ?? fetch;
  async function read(signal: AbortSignal): Promise<FoundationStatus> {
    let response: Response;
    try {
      response = await request(`${origin}/v1/status`, {
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch {
      throw new ApiError('network');
    }
    if (response.redirected) throw new ApiError('contract');
    if (response.status !== 200) throw new ApiError('http', response.status);
    if (
      response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !==
      'application/json'
    )
      throw new ApiError('contract');
    try {
      return decodeStatus(await response.json(), environment);
    } catch {
      throw new ApiError('contract');
    }
  }
  return {
    async status() {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new ApiError('timeout'));
          controller.abort();
        }, timeoutMs);
      });
      try {
        return await Promise.race([read(controller.signal), deadline]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const localConsent = 'muse-local-terms-v1';
export const authActions = ['register', 'confirm', 'login', 'recovery', 'reset'] as const;
export type AuthAction = (typeof authActions)[number];
export type AuthFields = {
  email: string;
  name?: string;
  password?: string;
  code?: string;
  consent?: typeof localConsent;
  returnTo?: string;
};
const authResults = {
  register: 'confirmation_required',
  confirm: 'confirmed',
  login: 'signed_in',
  recovery: 'recovery_requested',
  reset: 'password_reset',
} as const;
export type AuthSuccess = { status: (typeof authResults)[AuthAction]; returnTo?: string; nativeToken?: string; sessionSeconds?: number };
export const authErrors = [
  'invalid_input',
  'invalid_credentials',
  'invalid_code',
  'unavailable',
  'try_later',
] as const;
export type AuthError = (typeof authErrors)[number];
export type AuthResult = AuthSuccess | { error: AuthError };
export type SessionResult =
  | { status: 'authenticated'; accountId: string; expiresAt: number }
  | { status: 'guest' | 'refresh_required' }
  | { status: 'signed_out'; providerRevoked: boolean }
  | { error: 'session_expired' | 'unavailable' };
export const validSessionToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(value);

const publicReturns = [
  '/', '/explore', '/screens', '/templates', '/resources',
  '/ideas/juniper', '/templates/sora', '/ideas/forma', '/resources/tempo',
  '/case-studies/nori', '/templates/orbit', '/templates/sunday', '/ideas/kado',
  '/resources/mika', '/case-studies/field', '/resources/tide', '/ideas/terra',
] as const;
export function authReturnTo(value: unknown): string {
  return publicReturns.find((path) => path === value) ?? '/';
}
export function isLocalAccountMode(env: Record<string, string | undefined>) {
  return env.MUSE_AUTH_FLOWS === 'local-email' && (env.MUSE_ENV ?? 'local') === 'local';
}
export function isLocalAccountEmail(value: string) {
  return value.length <= 254 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9.-]{0,185}[a-z0-9])?\.test$/i.test(value) &&
    !value.includes('..') && !value.startsWith('.') && !value.includes('.@');
}
export function validLocalPassword(value: string, login = false) {
  if (value.includes(String.fromCharCode(0)) || /[\uD800-\uDFFF]/u.test(value)) return false;
  // Percent-encoded octets count as one byte. This also runs in native JS.
  const bytes = encodeURIComponent(value).replace(/%[0-9A-F]{2}/g, 'x').length;
  return bytes <= 72 &&
    (login ? bytes > 0 : Array.from(value).length >= 10);
}
export function validLocalAuthName(value: string) {
  const characters = Array.from(value);
  return value.trim().length > 0 && characters.length <= 80 &&
    !/[\uD800-\uDFFF]/u.test(value) &&
    characters.every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127);
}
export function validEmailCode(value: string) {
  return /^[0-9]{6}$/.test(value);
}
export function createLocalAuthClient(endpoint: string, send: Transport = fetch, native = false) {
  return async (action: AuthAction, fields: AuthFields): Promise<AuthResult> => {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await send(`${endpoint}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        body: JSON.stringify(fields),
      });
      if (response.redirected) return { error: 'unavailable' };
      const body = await response.json();
      if (response.ok && body?.status === authResults[action])
        return action === 'login'
          ? native && !validSessionToken(body.nativeToken)
            ? { error: 'unavailable' }
            : { status: body.status, returnTo: authReturnTo(body.returnTo),
                ...(native ? { nativeToken: body.nativeToken } : {}) }
          : { status: body.status };
      if (!response.ok && authErrors.includes(body?.error)) return { error: body.error };
    } catch {
      // Keep provider details and form values out of user-facing errors.
    } finally {
      clearTimeout(deadline);
    }
    return { error: 'unavailable' };
  };
}

export type LocalAuthForm = { email: string; name: string; password: string; code: string; agreed: boolean };
export type LocalAuthField = keyof LocalAuthForm;
export function localAuthFields(
  action: AuthAction, values: LocalAuthForm, returnTo?: string,
): { fields: AuthFields } | { field: LocalAuthField } {
  const email = values.email.trim().toLowerCase();
  if (!isLocalAccountEmail(email)) return { field: 'email' };
  if (action === 'register' && !validLocalAuthName(values.name)) return { field: 'name' };
  if ((action === 'register' || action === 'reset' || action === 'login') &&
      !validLocalPassword(values.password, action === 'login')) return { field: 'password' };
  if ((action === 'confirm' || action === 'reset') && !validEmailCode(values.code)) return { field: 'code' };
  if (action === 'register' && !values.agreed) return { field: 'agreed' };
  switch (action) {
    case 'register': return { fields: { email, name: values.name.trim(), password: values.password, consent: localConsent } };
    case 'confirm': return { fields: { email, code: values.code } };
    case 'login': return { fields: { email, password: values.password, returnTo: authReturnTo(returnTo) } };
    case 'recovery': return { fields: { email } };
    case 'reset': return { fields: { email, code: values.code, password: values.password } };
  }
}

export * from './profile.ts';

export { contentCursor, parseContentCard, parseContentCursor, type ContentCard, type ContentCursor } from './content.ts';
export { blankIdea, validIdeaInput, type IdeaDraft, type IdeaFields } from './idea.ts';

export const discoverPlatforms = ['all','mobile','web'] as const;
export type DiscoverPlatform = typeof discoverPlatforms[number];

export function parseDiscoverSearch(params: URLSearchParams) {
  const q = (params.get('q') ?? '').trim();
  const platform = params.get('platform') ?? 'all';
  if ([...q].length > 100 || q.includes('\0') || !discoverPlatforms.some(value=>value===platform) ||
      [...params.keys()].some(key=>key!=='q' && key!=='platform') ||
      params.getAll('q').length>1 || params.getAll('platform').length>1) return null;
  return {q,platform:platform as DiscoverPlatform};
}

export function discoverQuery(q:string,platform:DiscoverPlatform) {
  const params=new URLSearchParams();
  if(q.trim()) params.set('q',q.trim());
  if(platform!=='all') params.set('platform',platform);
  const query=params.toString();
  return query ? `?${query}` : '';
}

export function discoverSearchPath(q:string,platform:DiscoverPlatform) {
  return (q.trim()?'/search/results':'/search')+discoverQuery(q,platform);
}
