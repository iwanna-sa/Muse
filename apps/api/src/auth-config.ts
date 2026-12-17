// Server-only schema tooling. No provider SDK, login or session is enabled here.
type SchemaConfig = { mode: 'disabled' } | {
  mode: 'local-schema'; provider: 'supabase'; databaseUrl: string;
};

export function readAuthSchemaConfig(env: Record<string, string | undefined>): SchemaConfig {
  const fail = () => { throw new RangeError('Auth schema requires explicit local-only server configuration'); };
  for (const [name, value] of Object.entries(env)) {
    if (value !== undefined && (
      /^(NEXT_PUBLIC_|EXPO_PUBLIC_).*(AUTH|SUPABASE|DATABASE|SERVICE|SECRET)/.test(name) ||
      /^SUPABASE_(SERVICE_ROLE_KEY|SECRET_KEY)$/.test(name)
    )) fail();
  }
  const mode = env.MUSE_AUTH_MODE ?? 'disabled';
  if (mode === 'disabled') {
    if (env.MUSE_AUTH_DATABASE_URL !== undefined || env.MUSE_AUTH_PROVIDER !== undefined) fail();
    return { mode };
  }
  if (mode !== 'local-schema' || (env.MUSE_ENV ?? 'local') !== 'local' ||
    (env.MUSE_AUTH_PROVIDER ?? 'supabase') !== 'supabase') fail();
  const databaseUrl = env.MUSE_AUTH_DATABASE_URL ?? '';
  let url: URL;
  try { url = new URL(databaseUrl); } catch { return fail(); }
  if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    !/^\/muse_[a-z0-9_]+$/.test(url.pathname) || !url.username || url.search || url.hash) fail();
  return { mode: 'local-schema', provider: 'supabase', databaseUrl };
}
