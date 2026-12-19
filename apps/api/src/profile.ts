import { parseProfile, type AccountProfile, type ProfileResult } from '@muse/contracts';

export type ProfileIdentity = { subject: string; accountId: string };
type Authorization = ProfileIdentity | { error: 'session_expired' | 'unavailable' };
type Dependencies = {
  authorize: (token: string) => Promise<Authorization>;
  read: (identity: ProfileIdentity) => Promise<ProfileResult>;
  update: (identity: ProfileIdentity, profile: AccountProfile) => Promise<ProfileResult>;
};

export function createProfileService(dependencies: Dependencies) {
  async function execute(token: string | undefined, expectedAccount: unknown, update?: AccountProfile): Promise<ProfileResult> {
    if (!token) return { error: 'session_expired' };
    try {
      const identity = await dependencies.authorize(token);
      if ('error' in identity) return identity;
      if (typeof expectedAccount !== 'string' || expectedAccount !== identity.accountId) return { error: 'conflict' };
      return update ? await dependencies.update(identity, update) : await dependencies.read(identity);
    } catch {
      return { error: 'unavailable' };
    }
  }
  return {
    read: (token: string | undefined, expectedAccount: unknown) => execute(token, expectedAccount),
    update(token: string | undefined, expectedAccount: unknown, body: unknown): Promise<ProfileResult> {
      const profile = parseProfile(body);
      return profile ? execute(token, expectedAccount, profile) : Promise.resolve({ error: 'invalid_input' });
    },
  };
}
