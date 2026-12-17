import { authActions, isLocalAccountMode, readConfig, type AuthAction } from '@muse/contracts';
import type { NextRequest } from 'next/server';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reject = (status: number, error: 'invalid_input' | 'unavailable') =>
  Response.json({ error }, { status, headers });

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!isLocalAccountMode(process.env) || !authActions.includes(action as AuthAction))
    return reject(404, 'unavailable');
  const origin = request.headers.get('origin');
  const host = request.headers.get('host') ?? '';
  if (
    !/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host) ||
    (origin !== null && origin !== `http://${host}`) ||
    ![null, 'same-origin', 'none'].includes(request.headers.get('sec-fetch-site')) ||
    request.nextUrl.search ||
    request.headers.get('content-type')?.toLowerCase() !== 'application/json'
  )
    return reject(400, 'invalid_input');

  const reader = request.body?.getReader();
  if (!reader) return reject(400, 'invalid_input');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let body = '';
  let upstream: Response;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return reject(413, 'invalid_input');
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
  } catch {
    return reject(400, 'invalid_input');
  }
  try {
    const { origin } = readConfig(process.env);
    upstream = await fetch(`${origin}/v1/auth/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(19000),
    });
  } catch {
    return reject(503, 'unavailable');
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}
