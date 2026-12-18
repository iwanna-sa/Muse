import type { Labels } from './copy.ts';
export * from './tokens.ts';
export * from './copy.ts';

export const themes = ['light', 'dark', 'system'] as const;
export type Theme = (typeof themes)[number];
export type Locale = 'en' | 'th';
export type Preferences = { theme: Theme; locale: Locale };
export function parsePreferences(theme: unknown, locale: unknown): Preferences {
  return {
    theme: theme === 'dark' || theme === 'light' ? theme : 'system',
    locale: locale === 'th' ? 'th' : 'en',
  };
}
export function resolveDark(theme: Theme, system: boolean) {
  return theme === 'dark' || (theme === 'system' && system);
}
export async function savePreference<K extends keyof Preferences>(
  write: (key: string, value: string) => unknown,
  key: K,
  value: Preferences[K],
) {
  try {
    await write(`muse.${key}`, value);
  } catch {
    // Keep the user's choice in memory when persistence is unavailable.
  }
}
export const buttonStates = [
  'default',
  'hover',
  'pressed',
  'focus',
  'disabled',
  'loading',
  'saved',
  'error',
  'success',
] as const;
export const fieldStates = ['default', 'focus', 'error', 'disabled'] as const;
export type ButtonState = (typeof buttonStates)[number];
export type FieldState = (typeof fieldStates)[number];
export function buttonTone(state: ButtonState) {
  switch (state) {
    case 'hover':
      return 'accentHover';
    case 'pressed':
      return 'accentPressed';
    case 'disabled':
      return 'surface';
    case 'saved':
      return 'selected';
    case 'error':
    case 'success':
      return state;
    default:
      return 'accent';
  }
}
export function caption(state: ButtonState, t: Labels) {
  switch (state) {
    case 'saved':
      return t.saved;
    case 'loading':
      return `${t.loading}...`;
    case 'error':
      return t.again;
    case 'success':
      return t.done;
    default:
      return t.continue;
  }
}
export function invalidEmail(value: string) {
  return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
export * from './navigation.ts';
export * from './labels.ts';
export * from './directory.ts';
export * from './previews.ts';
export * from './journeys.ts';

export { localAccountText, sessionText } from './local-account.ts';

export * from './profile.ts';
