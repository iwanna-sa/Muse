import type { AuthAction } from '@muse/contracts';

// A single local API serves web and native. Keep timestamps only, never account identifiers.
export function createAuthQuota(now = () => performance.now()) {
  const timestamps = new Map<AuthAction, number[]>();
  return (action: AuthAction) => {
    const current = now();
    const recent = (timestamps.get(action) ?? []).filter(time => current - time < 60_000);
    if (recent.length >= 12) return false;
    recent.push(current);
    timestamps.set(action, recent);
    return true;
  };
}
