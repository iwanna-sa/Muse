import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { validSessionToken } from '@muse/contracts';
import { maxUploadBytes, MediaError, prepareImage } from './media-image.ts';
import type { ProfileIdentity } from './profile.ts';

export type MediaSlot = { post: string; version: number; position: number };
type Access = ProfileIdentity | { error: string };
type Images = { preview: Buffer; thumbnail: Buffer };
export type MediaStore = {
  owns: (who: ProfileIdentity, slot: MediaSlot) => Promise<boolean>;
  save: (who: ProfileIdentity, slot: MediaSlot, images: Images) => Promise<boolean>;
  read: (who: ProfileIdentity, slot: MediaSlot, variant: keyof Images) => Promise<Buffer | undefined>;
};
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const route = new RegExp(`^/(${uuid})/([1-9][0-9]{0,9})/([0-7])/(ticket|upload|preview|thumbnail)(?:/([0-9]{13})/([A-Za-z0-9_-]{43}))?$`);
function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
}
async function body(req: IncomingMessage, expected: number) {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > expected) throw new MediaError(413, 'invalid_size');
    chunks.push(chunk);
  }
  if (total !== expected) throw new MediaError(400, 'incomplete_upload');
  return Buffer.concat(chunks, total);
}

export function mediaHandler(port: number, authorize: (token: string) => Promise<Access>,
  store: MediaStore, processImage = prepareImage, now = Date.now) {
  const key = randomBytes(32);
  let activeUploads = 0;
  function sign(account: string, path: string, expiry: number) {
    return createHmac('sha256', key).update(`${account}:${path}:${expiry}`).digest('base64url');
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.headers.host !== `127.0.0.1:${port}` || req.headers.origin !== undefined ||
          req.headers.cookie !== undefined || req.headers['sec-fetch-site'] !== undefined)
        throw new MediaError(403, 'invalid_origin');
      const parts = route.exec(req.url ?? '');
      if (!parts) throw new MediaError(404, 'not_found');
      const [,post,versionText,positionText,action,expiryText,signature] = parts;
      const version = Number(versionText);
      if (!post || version > 2147483647) throw new MediaError(400, 'invalid_slot');
      const slot = { post, version, position: Number(positionText) };
      const prefix = `/${post}/${version}/${positionText}/`;
      const auth = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
      if (!validSessionToken(auth)) throw new MediaError(401, 'session_expired');
      const owner = await authorize(auth);
      if ('error' in owner) throw new MediaError(owner.error === 'unavailable' ? 503 : 401, owner.error);
      if (action === 'ticket' && req.method === 'POST' && !signature) {
        if (!await store.owns(owner, slot)) throw new MediaError(404, 'not_found');
        const expiresAt = now() + 5 * 60000;
        const url = (operation: string) => {
          const path = prefix + operation;
          return `/v1/media${path}/${expiresAt}/${sign(owner.accountId, path, expiresAt)}`;
        };
        return json(res, 200, { expiresAt, upload: url('upload'), preview: url('preview'), thumbnail: url('thumbnail') });
      }
      const expiry = Number(expiryText);
      if (!signature || now() >= expiry ||
          !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(owner.accountId, prefix + action, expiry))))
        throw new MediaError(403, 'invalid_ticket');
      if (action === 'upload' && req.method === 'PUT') {
        const size = Number(req.headers['content-length']);
        if (!Number.isSafeInteger(size) || size < 1 || size > maxUploadBytes) throw new MediaError(413, 'invalid_size');
        const mime = req.headers['content-type'];
        if (req.headers['content-encoding'] || (mime !== 'image/jpeg' && mime !== 'image/png'))
          throw new MediaError(415, 'invalid_type');
        if (activeUploads >= 2) throw new MediaError(429, 'try_later');
        activeUploads++;
        const timeout = setTimeout(() => req.destroy(), 60000);
        try {
          if (!await store.owns(owner, slot)) throw new MediaError(404, 'not_found');
          const images = await processImage(await body(req, size), mime);
          const current = await authorize(auth);
          if ('error' in current || current.accountId !== owner.accountId || current.subject !== owner.subject)
            throw new MediaError('error' in current && current.error === 'unavailable' ? 503 : 401, 'session_unavailable');
          if (now() >= expiry) throw new MediaError(403, 'invalid_ticket');
          if (!await store.save(owner, slot, images)) throw new MediaError(409, 'slot_unavailable');
          return json(res, 201, { status: 'cleared' });
        } finally {
          clearTimeout(timeout);
          activeUploads--;
        }
      }
      if ((action === 'preview' || action === 'thumbnail') && req.method === 'GET') {
        const file = await store.read(owner, slot, action);
        if (!file) throw new MediaError(404, 'not_found');
        res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': file.length }).end(file);
        return;
      }
      throw new MediaError(405, 'invalid_method');
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      if (error instanceof MediaError) return json(res, error.status, { error: error.message });
      json(res, 503, { error: 'unavailable' });
    }
  };
}
