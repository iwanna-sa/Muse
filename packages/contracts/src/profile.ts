import type { Transport } from './index.js';

export const profileInterests = ['mobile', 'web', 'minimal', 'editorial', 'productivity', 'health'] as const;
export type ProfileInterest = typeof profileInterests[number];
export type AccountProfile = {
  revision: number;
  displayName: string;
  handle: string;
  bio: string;
  visibility: 'private' | 'public';
  interests: ProfileInterest[];
  onboardingComplete: boolean;
  locale: 'system' | 'en' | 'th';
  theme: 'system' | 'light' | 'dark';
  alerts: boolean;
};
const keys = ['revision', 'displayName', 'handle', 'bio', 'visibility', 'interests', 'onboardingComplete', 'locale', 'theme', 'alerts'] as const;
const errorCodes = ['invalid_input', 'session_expired', 'unavailable', 'conflict', 'handle_taken'] as const;
export type ProfileError = typeof errorCodes[number];
export type ProfileResult = { status: 'ok'; profile: AccountProfile } | { error: ProfileError };
const oneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  typeof value === 'string' && choices.some((choice) => choice === value);
function text(value: unknown, limit: number, multiline = false): value is string {
  return typeof value === 'string' && Array.from(value).length <= limit &&
    !/[\uD800-\uDFFF]/u.test(value) &&
    Array.from(value).every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127 || multiline && char === '\n');
}

export function parseProfile(value: unknown): AccountProfile | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== keys.length || !keys.every((key) => Object.hasOwn(row, key))) return;
  const { revision, displayName, handle, bio, visibility, interests, onboardingComplete, locale, theme, alerts } = row;
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647 ||
      !text(displayName, 80) || displayName.trim() !== displayName ||
      typeof handle !== 'string' || (handle !== '' && !/^[a-z0-9_]{3,32}$/.test(handle)) ||
      !text(bio, 500, true) || !oneOf(visibility, ['private', 'public'] as const) ||
      !Array.isArray(interests) || interests.length > profileInterests.length ||
      !interests.every((item) => oneOf(item, profileInterests)) || new Set(interests).size !== interests.length ||
      typeof onboardingComplete !== 'boolean' || !oneOf(locale, ['system', 'en', 'th'] as const) ||
      !oneOf(theme, ['system', 'light', 'dark'] as const) || typeof alerts !== 'boolean') return;
  return { revision, displayName, handle, bio, visibility, interests: [...interests], onboardingComplete, locale, theme, alerts };
}

export function parseProfileResult(value: unknown): ProfileResult {
  if (value && typeof value === 'object') {
    const result = value as Record<string, unknown>;
    const profile = result.status === 'ok' && parseProfile(result.profile);
    if (profile) return { status: 'ok', profile };
    if (oneOf(result.error, errorCodes)) return { error: result.error };
  }
  return { error: 'unavailable' };
}

export function createProfileClient(endpoint: string, accountId: string, send: Transport = fetch) {
  return async (update?: AccountProfile): Promise<ProfileResult> => {
    if (update && !parseProfile(update)) return { error: 'invalid_input' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 19000);
    try {
      const response = await send(`${endpoint}/profile`, {
        method: update ? 'POST' : 'GET', credentials: 'omit', redirect: 'error',
        signal: controller.signal,
        headers: { 'X-Muse-Account': accountId, ...(update ? { 'Content-Type': 'application/json' } : {}) },
        ...(update ? { body: JSON.stringify(update) } : {}),
      });
      if (response.redirected) return { error: 'unavailable' };
      const result = parseProfileResult(await response.json());
      return response.ok === ('status' in result) ? result : { error: 'unavailable' };
    } catch {
      return { error: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  };
}
