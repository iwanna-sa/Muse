import { createLocalAuthClient, createProfileClient, validSessionToken, type SessionResult, type Transport } from '@muse/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';

type WebResult = SessionResult & { csrfToken?: string };
const unavailable = { error: 'unavailable' } as const;
const guest = { status: 'guest' } as const;

async function request(action: 'session' | 'refresh', init?: RequestInit): Promise<WebResult> {
  try {
    const response = await fetch(`/api/auth/${action}`, {
      ...init,
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(19000),
    });
    const value = await response.json();
    const proof = validSessionToken(value.csrfToken) ? { csrfToken: value.csrfToken } : {};
    if (response.status === 401) return { error: 'session_expired', ...proof };
    if (!response.ok) return { ...unavailable, ...proof };
    if (value.status === 'authenticated' && typeof value.accountId === 'string' && Number.isSafeInteger(value.expiresAt))
      return { status: value.status, accountId: value.accountId, expiresAt: value.expiresAt, ...proof };
    if (value.status === 'guest' || value.status === 'refresh_required')
      return { status: value.status, ...proof };
    if (value.status === 'signed_out') return { status: value.status, providerRevoked: value.providerRevoked === true };
  } catch {
    // Account controls will offer a retry.
  }
  return unavailable;
}

function csrf(proof?: string) {
  return proof ? { 'X-CSRF-Token': proof } : undefined;
}

// Serialize responses that set or clear the same cookie across tabs on loopback.
function write<T>(send: () => Promise<T>) {
  return navigator.locks ? navigator.locks.request('muse-local-auth', send) : send();
}

const webTransport: Transport = (url, init) => write(async () => {
  const session = await request('session');
  return fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...init.headers, 'Content-Type': 'application/json', ...csrf(session.csrfToken) },
  });
});
export const submitWebAuth = createLocalAuthClient('/api/auth', webTransport);
export const requestWebProfile = (accountId: string) => createProfileClient('/api/auth', accountId, (url, init) => {
  if (init?.method === 'GET') return fetch(url, { ...init, credentials: 'same-origin', cache: 'no-store' });
  return webTransport(url, init);
});


export function useWebSession(enabled: boolean) {
  const [session, setSession] = useState<SessionResult>(guest);
  const [pending, setPending] = useState(false);
  const [hasHandle, setHasHandle] = useState(false);
  const generation = useRef(0);
  const signingOut = useRef(false);
  const reload = useCallback(async () => {
    if (!enabled || signingOut.current) return;
    const expected = ++generation.current;
    let result = await request('session');
    const initialProof = Boolean(result.csrfToken);
    if (generation.current !== expected || signingOut.current) return;
    if ('status' in result && result.status === 'refresh_required') {
      result = await write(async () => {
        if (generation.current !== expected || signingOut.current) return unavailable;
        const fresh = await request('session');
        if (generation.current !== expected || signingOut.current) return unavailable;
        if ('status' in fresh && fresh.status === 'refresh_required' && fresh.csrfToken) {
          return request('refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...csrf(fresh.csrfToken) },
            body: '{}',
          });
        }
        return fresh;
      });
    }
    if (generation.current !== expected || signingOut.current) return;
    if ('status' in result || result.error !== 'unavailable' || initialProof)
      setHasHandle(initialProof);
    setSession((previous) => {
      if ('status' in result && result.status === 'guest') {
        if ('status' in previous && previous.status === 'authenticated')
          return { error: 'session_expired' };
        if (('status' in previous && previous.status === 'signed_out') ||
            ('error' in previous && previous.error === 'session_expired'))
          return previous;
      }
      return result;
    });
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    void reload();
    const refresh = () => { if (document.visibilityState === 'visible') void reload(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      generation.current++;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [enabled, reload]);
  async function logout() {
    if (signingOut.current) return;
    signingOut.current = true;
    generation.current++;
    setPending(true);
    try {
      const result = await write(async () => {
        const proof = await request('session');
        return request('session', { method: 'DELETE', headers: csrf(proof.csrfToken) });
      });
      if ('status' in result && result.status === 'signed_out') setHasHandle(false);
      setSession(result);
    } catch {
      setSession(unavailable);
    } finally {
      signingOut.current = false;
      setPending(false);
    }
  }
  return { session, reload, logout, pending, hasHandle };
}

export async function webIdeaRequest(account: string, path: string, method: string, body?: string | ArrayBuffer, mime?: string) {
  if (!path.startsWith('/v1/')) throw Error('invalid_input');
  const proof = method === 'GET' ? undefined : (await request('session')).csrfToken;
  return fetch(`/api/work/${path.slice(4)}`, {method,body,credentials:'same-origin',redirect:'error',cache:'no-store',
    headers:{...csrf(proof),'X-Muse-Account':account,...(mime ? {'Content-Type':mime} : {})}});
}
