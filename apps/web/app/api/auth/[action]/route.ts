import { createHmac, timingSafeEqual } from 'node:crypto';
import { authActions, authReturnTo, isLocalAccountMode, readConfig, validSessionToken, parseProfileResult, type AuthAction } from '@muse/contracts';
import type { NextRequest } from 'next/server';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const cookieName = '__Host-muse_session';
const cookie = (token: string, age: number) =>
  `${cookieName}=${token}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
const reject = (status: number, error: 'invalid_input' | 'unavailable') =>
  Response.json({ error }, { status, headers });
const csrfFor = (token: string) => createHmac('sha256', token).update('muse-web-csrf-v1').digest('base64url');
type Context = { params: Promise<{ action: string }> };

async function readBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return reject(400, 'invalid_input');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let body = '';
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
    return body + decoder.decode();
  } catch {
    return reject(400, 'invalid_input');
  }
}

async function dispatch(request: NextRequest, context: Context) {
  const { action } = await context.params;
  const { method } = request;
  if (!isLocalAccountMode(process.env) ||
      !(method === 'POST'
        ? action === 'refresh' || action === 'profile' || authActions.includes(action as AuthAction)
        : action === 'session' || (method === 'GET' && action === 'profile'))) return reject(404, 'unavailable');

  const host = request.headers.get('host') ?? '';
  const origin = request.headers.get('origin');
  const scheme = request.nextUrl.protocol;
  if (
    !/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host) ||
    !['http:', 'https:'].includes(scheme) ||
    ![null, 'same-origin', 'none'].includes(request.headers.get('sec-fetch-site')) ||
    (origin !== null && origin !== `${scheme}//${host}`) ||
    (method !== 'GET' && origin === null) ||
    request.headers.has('authorization') ||
    request.nextUrl.search
  ) return reject(403, 'invalid_input');

  const cookies = request.cookies.getAll(cookieName);
  const token = cookies[0]?.value;
  if (cookies.length > 1 || (token !== undefined && !validSessionToken(token))) return reject(400, 'invalid_input');
  const csrfToken = token && csrfFor(token);
  const claim = request.headers.get('x-csrf-token');
  if (method !== 'GET' && csrfToken &&
      (!validSessionToken(claim) || !timingSafeEqual(Buffer.from(claim), Buffer.from(csrfToken))))
    return reject(403, 'invalid_input');

  if (action === 'session' && !token) {
    return Response.json(method === 'DELETE'
      ? { status: 'signed_out', providerRevoked: false }
      : { status: 'guest' }, { headers });
  }
  if ((action === 'refresh' || action === 'profile') && !token)
    return Response.json({ error: 'session_expired' }, { status: 401, headers });

  let body: string | undefined;
  if (method === 'POST') {
    if (request.headers.get('content-type')?.toLowerCase() !== 'application/json')
      return reject(400, 'invalid_input');
    const read = await readBody(request);
    if (typeof read !== 'string') return read;
    body = read;
  }

  try {
    const { origin: upstreamOrigin } = readConfig(process.env);
    const upstream = await fetch(`${upstreamOrigin}/v1/auth/${action}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(action === 'profile' && request.headers.has('x-muse-account') ? { 'X-Muse-Account': request.headers.get('x-muse-account') as string } : {}),
        ...(token && ['session', 'refresh', 'login', 'profile'].includes(action) ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(19000),
    });
    const result = await upstream.json();
    const responseHeaders = new Headers(headers);
    if (upstream.ok && action === 'login') {
      if (result?.status !== 'signed_in' || !validSessionToken(result.nativeToken) ||
          !Number.isSafeInteger(result.sessionSeconds) || result.sessionSeconds < 1 || result.sessionSeconds > 28800)
        return reject(503, 'unavailable');
      responseHeaders.set('Set-Cookie', cookie(result.nativeToken, result.sessionSeconds));
      return Response.json({ status: 'signed_in', returnTo: authReturnTo(result.returnTo) },
        { headers: responseHeaders });
    }
    if (upstream.ok && method === 'DELETE' && result?.status === 'signed_out') {
      responseHeaders.set('Set-Cookie', cookie('', 0));
      return Response.json({ status: 'signed_out', providerRevoked: result.providerRevoked === true },
        { headers: responseHeaders });
    }
    if (action === 'profile') {
      const profile = parseProfileResult(result);
      if (upstream.ok !== ('status' in profile)) return reject(503, 'unavailable');
      return Response.json(profile, { status: upstream.status, headers });
    }
    if (method === 'GET' || action === 'refresh') {
      const proof = method === 'GET' && csrfToken ? { csrfToken } : {};
      if (upstream.ok && result.status === 'authenticated')
        return Response.json({ status: result.status, accountId: result.accountId, expiresAt: result.expiresAt, ...proof }, { headers });
      if (upstream.ok && result.status === 'refresh_required')
        return Response.json({ status: result.status, ...proof }, { headers });
      if (upstream.status === 401)
        return Response.json({ error: 'session_expired', ...proof }, { status: 401, headers });
      return Response.json({ error: 'unavailable', ...proof }, { status: 503, headers });
    }
    return Response.json(upstream.ok ? { status: result.status } : { error: result.error },
      { status: upstream.status, headers });
  } catch {
    return Response.json({ error: 'unavailable', ...(method === 'GET' && csrfToken ? { csrfToken } : {}) },
      { status: 503, headers });
  }
}

export { dispatch as GET, dispatch as POST, dispatch as DELETE };
