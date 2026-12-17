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
