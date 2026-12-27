import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { isLocalAccountMode, readConfig, validSessionToken } from '@muse/contracts';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
const slot = 'media/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/[1-9][0-9]{0,9}/0/';
const ticket = new RegExp(`^${slot}ticket$`);
const upload = new RegExp(`^${slot}upload/[0-9]{13}/[A-Za-z0-9_-]{43}$`);
const thumbnail = new RegExp(`^${slot}thumbnail/[0-9]{13}/[A-Za-z0-9_-]{43}$`);
type Context = { params: Promise<{ segments: string[] }> };
async function dispatch(req: NextRequest, context: Context) {
  const path = (await context.params).segments.join('/');
  const idea = /^ideas\/(read|save|submit|remove-image)$/.test(path);
  const put = req.method === 'PUT' && upload.test(path);
  if (
    !isLocalAccountMode(process.env) ||
    !(
      put ||
      (req.method === 'GET' && thumbnail.test(path)) ||
      (req.method === 'POST' && (idea || ticket.test(path)))
    )
  )
    return fail(404, 'unavailable');
  const origin = req.headers.get('origin');
  const host = req.headers.get('host') ?? '';
  if (
    !/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host) ||
    req.nextUrl.search ||
    req.headers.has('authorization') ||
    ![null, 'same-origin', 'none'].includes(req.headers.get('sec-fetch-site')) ||
    ((req.method !== 'GET' || origin !== null) && origin !== `${req.nextUrl.protocol}//${host}`)
  )
    return fail(403, 'invalid_origin');
  const cookies = req.cookies.getAll('__Host-muse_session');
  const token = cookies[0]?.value;
  if (cookies.length !== 1 || !validSessionToken(token)) return fail(401, 'session_expired');
  if (req.method !== 'GET') {
    const proof = req.headers.get('x-csrf-token');
    const expected = createHmac('sha256', token).update('muse-web-csrf-v1').digest('base64url');
    if (!validSessionToken(proof) || !timingSafeEqual(Buffer.from(proof), Buffer.from(expected)))
      return fail(403, 'invalid_origin');
  }
  const type = req.headers.get('content-type') ?? '';
  if (
    req.headers.has('content-encoding') ||
    (put && !['image/png', 'image/jpeg'].includes(type)) ||
    (idea && type !== 'application/json')
  )
    return fail(415, 'invalid_type');
  try {
    const max = put ? 5 * 1024 * 1024 : idea ? 4096 : 0;
    const length = req.headers.get('content-length');
    if (length !== null && Number(length) > max) return fail(413, 'invalid_size');
    const reader = req.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) {
          await reader.cancel();
          return fail(413, 'invalid_size');
        }
        chunks.push(value);
      }
    }
    const upstream = await fetch(`${readConfig(process.env).origin}/v1/${path}`, {
      method: req.method,
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(type ? { 'Content-Type': type } : {}),
        ...(idea ? { 'X-Muse-Account': req.headers.get('x-muse-account') ?? '' } : {}),
      },
      body: size ? new Uint8Array(Buffer.concat(chunks)) : undefined,
      signal: AbortSignal.timeout(65000),
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...headers,
        'Content-Type':
          upstream.headers.get('content-type') === 'image/webp' ? 'image/webp' : 'application/json',
      },
    });
  } catch {
    return fail(503, 'unavailable');
  }
}
export { dispatch as POST, dispatch as PUT, dispatch as GET };
