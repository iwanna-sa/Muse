import { createLocalAuthClient, createProfileClient, readConfig, validSessionToken, type AccountProfile, type ProfileResult, type AuthAction, type AuthFields, type AuthResult, type SessionResult, type Transport } from '@muse/contracts';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

const unavailable = { error: 'unavailable' } as const;
const guest = { status: 'guest' } as const;
const storage = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
function configuredOrigin() {
  const origin: unknown = Constants.expoConfig?.extra?.localAccountOrigin;
  if (typeof origin !== 'string') return;
  try {
    return readConfig({ MUSE_API_ORIGIN: origin }).origin;
  } catch {
    return;
  }
}
const origin = configuredOrigin();
export const publishedOrigin = Constants.expoConfig?.extra?.publishedEnabled === true ? origin : undefined;
const key = origin ? `muse.local.session.${origin.split(':').at(-1)}` : 'muse.local.session';
const endpoint = origin && `${origin}/v1/auth`;

async function request(token: string, action: 'session' | 'refresh', method = 'GET'): Promise<SessionResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 19000);
  try {
    const response = await fetch(`${endpoint}/${action}`, {
      method,
      credentials: 'omit',
      redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
      ...(method === 'POST' ? { body: '{}' } : {}),
      signal: controller.signal,
    });
    if (response.status === 401) return { error: 'session_expired' };
    if (!response.ok || response.redirected) return unavailable;
    const value = await response.json();
    if (value.status === 'authenticated' && typeof value.accountId === 'string' && Number.isSafeInteger(value.expiresAt))
      return { status: value.status, accountId: value.accountId, expiresAt: value.expiresAt };
    if (value.status === 'refresh_required') return { status: value.status };
    if (value.status === 'signed_out') return { status: value.status, providerRevoked: value.providerRevoked === true };
  } catch {
    // Leave the stored handle usable for retry if the provider is temporarily unavailable.
  } finally {
    clearTimeout(timeout);
  }
  return unavailable;
}

type Intent = { path: string; deadline: number };
type Local = {
  enabled: boolean;
  session: SessionResult;
  pending: boolean;
  hasHandle: boolean;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
  submit: (action: AuthAction, fields: AuthFields) => Promise<AuthResult>;
  profile: (accountId: string, update?: AccountProfile) => Promise<ProfileResult>;
  intent?: Intent;
  remember: (path?: string) => void;
};
const Context = createContext<Local | null>(null);

export function LocalSession({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionResult>(guest);
  const [pending, setPending] = useState(false);
  const [hasHandle, setHasHandle] = useState(false);
  const [intent, setIntent] = useState<Intent>();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const queuedRead = useRef(false);
  const enqueue = useCallback(<T,>(run: () => Promise<T>) => {
    const work = queue.current.then(run);
    queue.current = work.catch(() => undefined);
    return work;
  }, []);
  const read = useCallback(async (token: string) => {
    let result = await request(token, 'session');
    if ('status' in result && result.status === 'refresh_required')
      result = await request(token, 'refresh', 'POST');
    if ('error' in result && result.error === 'session_expired') {
      await SecureStore.deleteItemAsync(key, storage);
      setHasHandle(false);
    }
    return result;
  }, []);
  const reload = useCallback(() => {
    if (!endpoint || queuedRead.current) return Promise.resolve();
    queuedRead.current = true;
    return enqueue(async () => {
      try {
        const token = await SecureStore.getItemAsync(key, storage);
        const present = validSessionToken(token);
        setHasHandle(present);
        if (present) setSession(await read(token));
        else setSession((previous) =>
          ('status' in previous && previous.status === 'signed_out') ||
          ('error' in previous && previous.error === 'session_expired') ? previous : guest);
      } catch {
        setSession(unavailable);
      } finally {
        queuedRead.current = false;
      }
    });
  }, [enqueue, read]);
  function logout() {
    if (!endpoint) return Promise.resolve();
    setPending(true);
    setIntent(undefined);
    return enqueue(async () => {
      try {
        const token = await SecureStore.getItemAsync(key, storage);
        // Ensure an offline sign-out cannot restore the same device session on next launch.
        await SecureStore.deleteItemAsync(key, storage);
        setHasHandle(false);
        setSession({ status: 'signed_out', providerRevoked: false });
        if (validSessionToken(token)) {
          const result = await request(token, 'session', 'DELETE');
          if ('status' in result && result.status === 'signed_out') setSession(result);
        }
      } catch {
        setSession(unavailable);
      } finally {
        setPending(false);
      }
    });
  }
  function submit(action: AuthAction, fields: AuthFields): Promise<AuthResult> {
    if (!endpoint) return Promise.resolve(unavailable);
    return enqueue(async () => {
      try {
        const previous = action === 'login' ? await SecureStore.getItemAsync(key, storage) : null;
        const send: Transport = (url, init) => fetch(url, {
          ...init,
          headers: { 'Content-Type': 'application/json', ...(validSessionToken(previous) ? { Authorization: `Bearer ${previous}` } : {}) },
        });
        const result = await createLocalAuthClient(endpoint, send, true)(action, fields);
        if ('status' in result && result.status === 'signed_in' && result.nativeToken) {
          const { nativeToken, ...publicResult } = result;
          try {
            await SecureStore.setItemAsync(key, nativeToken, storage);
          } catch {
            await request(nativeToken, 'session', 'DELETE');
            return unavailable;
          }
          setHasHandle(true);
          setSession(await read(nativeToken));
          return publicResult;
        }
        if ('status' in result && result.status === 'password_reset') {
          const token = await SecureStore.getItemAsync(key, storage);
          setSession(validSessionToken(token) ? await read(token) : guest);
        }
        return result;
      } catch {
        return unavailable;
      }
    });
  }
  const profile = useCallback((accountId: string, update?: AccountProfile) => {
    if (!endpoint) return Promise.resolve(unavailable);
    return enqueue(async () => {
      try {
        const token = await SecureStore.getItemAsync(key, storage);
        if (!validSessionToken(token)) return { error: 'session_expired' } as const;
        const send: Transport = (url, init) => fetch(url, {
          ...init,
          headers: { ...init?.headers, Authorization: `Bearer ${token}` },
        });
        const result = await createProfileClient(endpoint, accountId, send)(update);
        if ('error' in result && result.error === 'session_expired') {
          await SecureStore.deleteItemAsync(key, storage);
          setHasHandle(false);
          setSession({ error: 'session_expired' });
        }
        return result;
      } catch { return unavailable; }
    });
  }, [enqueue]);
  const remember = useCallback((path?: string) => {
    setIntent(path ? { path, deadline: Date.now() + 10 * 60 * 1000 } : undefined);
  }, []);
  return <Context.Provider value={{ enabled: Boolean(endpoint), session, hasHandle, pending, reload, logout, submit, profile, intent, remember }}>
    {children}
  </Context.Provider>;
}

export function useLocalSession() {
  const local = useContext(Context);
  if (!local) throw Error('Missing local account session');
  return local;
}

export async function nativeIdeaRequest(account:string, path:string, method:string, body?:string|ArrayBuffer, mime?:string) {
  if (!origin || !path.startsWith('/v1/')) throw Error('unavailable');
  const token=await SecureStore.getItemAsync(key,storage);
  if (!validSessionToken(token)) throw Error('session_expired');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65000);
  try {
    return await fetch(origin + path, {
      method, body, signal: controller.signal, redirect: 'error', credentials: 'omit',
      headers: { Authorization: `Bearer ${token}`, 'X-Muse-Account': account,
        ...(mime ? { 'Content-Type': mime } : {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}
