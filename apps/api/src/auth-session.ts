import { createHash, randomBytes } from 'node:crypto';
import type { SessionResult } from '@muse/contracts';

export const maxSessionSeconds = 8 * 60 * 60;

export type ProviderSession = {
  subject: string;
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};
type Credentials = ProviderSession & { accountId: string };
type Entry = { credentials: Credentials; deadline: number; queue: Promise<unknown> };
type Options = {
  ttlSeconds: number;
  now?: () => number;
  check: (current: Credentials) => Promise<boolean>;
  refresh: (current: Credentials) => Promise<ProviderSession | undefined>;
  revoke: (current: ProviderSession) => Promise<void>;
};
const expired = { error: 'session_expired' } as const;
const unavailable = { error: 'unavailable' } as const;
const renewal = { status: 'refresh_required' } as const;
const signedOut = (providerRevoked: boolean) => ({ status: 'signed_out', providerRevoked }) as const;
const authenticated = (entry: Entry) =>
  ({ status: 'authenticated', accountId: entry.credentials.accountId, expiresAt: entry.deadline }) as const;
const key = (token: string) => createHash('sha256').update(token).digest('base64url');

export function createSessionStore({ ttlSeconds, now = Date.now, check, refresh, revoke }: Options) {
  const entries = new Map<string, Entry>();

  function prune() {
    const nowMs = now();
    for (const [digest, entry] of entries) {
      if (entry.deadline <= nowMs) entries.delete(digest);
    }
  }

  async function inspect(token: string, renew: boolean): Promise<SessionResult> {
    const digest = key(token);
    const entry = entries.get(digest);
    if (!entry) return expired;
    const run = entry.queue.then(async () => {
      const end = () => {
        entries.delete(digest);
        return expired;
      };
      const current = () => entries.get(digest) === entry && now() < entry.deadline;
      if (!current()) return end();
      try {
        const before = entry.credentials;
        if (before.expiresAt <= now()) {
          if (!renew) return renewal;
          const next = await refresh(before);
          if (!next || next.subject !== before.subject || next.sessionId !== before.sessionId)
            return end();
          entry.credentials = { ...next, accountId: before.accountId };
        }
        const active = await check(entry.credentials);
        if (!current()) return end();
        // A normal provider JWT expiry can occur during the upstream check.
        if (entry.credentials.expiresAt <= now()) return renewal;
        return active ? authenticated(entry) : end();
      } catch {
        return current() ? unavailable : end();
      }
    });
    entry.queue = run;
    return run;
  }

  return {
    issue(credentials: Credentials) {
      prune();
      if (entries.size >= 1024) throw Error('Local session capacity reached');
      const token = randomBytes(32).toString('base64url');
      entries.set(key(token), { credentials, deadline: now() + ttlSeconds * 1000, queue: Promise.resolve() });
      return token;
    },
    prune,
    read: (token: string) => inspect(token, false),
    refresh: (token: string) => inspect(token, true),
    async authorize(token: string) {
      const result = await inspect(token, true);
      if ('error' in result) return result;
      if (result.status !== 'authenticated') return unavailable;
      const entry = entries.get(key(token));
      if (!entry || entry.deadline <= now()) return expired;
      if (entry.credentials.expiresAt <= now()) return unavailable;
      return { subject: entry.credentials.subject, accountId: entry.credentials.accountId };
    },
    clearSubject(subject: string) {
      for (const [digest, entry] of entries) {
        if (entry.credentials.subject === subject) entries.delete(digest);
      }
    },
    async logout(token: string): Promise<ReturnType<typeof signedOut>> {
      const digest = key(token);
      const entry = entries.get(digest);
      if (!entry) return signedOut(false);
      entries.delete(digest);
      await entry.queue;
      try {
        const previous = entry.credentials;
        const current = previous.expiresAt > now() ? previous : await refresh(previous);
        if (current?.sessionId === previous.sessionId && current.subject === previous.subject) {
          await revoke(current);
          return signedOut(true);
        }
      } catch {
        // The Muse handle is already gone. Report an unconfirmed provider result separately.
      }
      return signedOut(false);
    },
  };
}
