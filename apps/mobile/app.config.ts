import type { ConfigContext, ExpoConfig } from 'expo/config';

export default function configure({ config }: ConfigContext): Partial<ExpoConfig> {
  if (
    process.env.MUSE_AUTH_FLOWS !== 'local-email' ||
    (process.env.MUSE_ENV ?? 'local') !== 'local'
  )
    return config;
  const origin = process.env.MUSE_API_ORIGIN ?? 'http://127.0.0.1:3001';
  const port = origin.match(/^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/)?.[1];
  if (!port || Number(port) > 65535)
    throw new RangeError('Native local accounts require a loopback API');
  return { ...config, extra: { ...config.extra, localAccountOrigin: origin, publishedEnabled: process.env.MUSE_MEDIA_MODE === 'local-images' } };
}
