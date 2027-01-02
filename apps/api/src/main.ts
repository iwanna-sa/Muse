import 'reflect-metadata';
import {
  BadRequestException,
  Body,
  Param,
  Post,
  Delete,
  Req,
  Res,
  Controller,
  Get,
  Module,
  Header,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  parseDiscoverSearch, validIdeaInput, authActions, validSessionToken, health, foundationStatus, readConfig, type AuthAction, type FoundationStatus, type SessionResult, type ProfileResult,
} from '@muse/contracts';
import { mediaHandler } from './media-http.js';
import { parsePort } from './port.js';
import { createAuthFlow, providerSessions, readAuthFlowConfig } from './auth-flow.js';
import { localAuthStorage } from './auth-storage.js';
import { createSessionStore } from './auth-session.js';
import { createProfileService } from './profile.js';

const auth = readAuthFlowConfig(process.env);
const storage = auth.mode === 'local-email' ? localAuthStorage(auth.databaseUrl) : undefined;
const provider = auth.mode === 'local-email' ? providerSessions(auth) : undefined;
const sessions = auth.mode === 'local-email' && provider && storage
  ? createSessionStore({
    ...provider,
    ttlSeconds: auth.sessionSeconds,
    check: async (current) => (await provider.check(current)) &&
      storage.active(current.subject, current.accountId),
  })
  : undefined;
const profiles = sessions && storage ? createProfileService({
  authorize: sessions.authorize,
  read: storage.readProfile,
  update: storage.updateProfile,
}) : undefined;
if (sessions) setInterval(sessions.prune, 60000).unref();
const flow = createAuthFlow(auth, storage?.provision ??
  (async () => { throw new Error('Local auth unavailable'); }), fetch, sessions);

const port = parsePort(process.env.PORT);
const origin = `http://127.0.0.1:${port}`;
const config = readConfig({
  ...process.env,
  MUSE_API_ORIGIN: process.env.MUSE_API_ORIGIN ?? origin,
});
if (config.environment !== 'local' || config.origin !== origin)
  throw new RangeError('API listener requires a matching local configuration');

@Controller()
class HealthController {
  @Get('health')
  check() {
    return health();
  }
}
class NoQuery implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<IncomingMessage>();
    if (req.url?.includes('?')) throw new BadRequestException('Unexpected query');
    return true;
  }
}
@Controller('v1')
class FoundationController {
  @Get('status')
  @Header('Cache-Control', 'no-store')
  @UseGuards(NoQuery)
  status(): FoundationStatus {
    return foundationStatus(config.environment);
  }
}

function reply(response: ServerResponse, status: number, value: unknown) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(value));
}
function authRequest(request: IncomingMessage, json: boolean, allowQuery = false) {
  return request.headers.host === `127.0.0.1:${port}` &&
    request.headers.origin === undefined &&
    request.headers.cookie === undefined &&
    request.headers['sec-fetch-site'] === undefined &&
    (allowQuery || !request.url?.includes('?')) &&
    (!json || request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() === 'application/json');
}
function bearer(request: IncomingMessage) {
  const value = request.headers.authorization?.split(' ');
  return value?.length === 2 && value[0] === 'Bearer' && validSessionToken(value[1]) ? value[1] : undefined;
}
function sessionReply(response: ServerResponse, result: SessionResult) {
  return reply(response, 'error' in result ? (result.error === 'session_expired' ? 401 : 503) : 200, result);
}

function profileReply(response: ServerResponse, result: ProfileResult) {
  const status = 'status' in result ? 200 : {
    invalid_input: 400, session_expired: 401, unavailable: 503, conflict: 409, handle_taken: 409,
  }[result.error];
  return reply(response, status, result);
}

@Controller('v1/auth')
class LocalAuthController {
  @Get('profile')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async profile(@Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (!profiles) return reply(response, 404, { error: 'unavailable' });
    if (!authRequest(request, false)) return reply(response, 400, { error: 'invalid_input' });
    return profileReply(response, await profiles.read(bearer(request), request.headers['x-muse-account']));
  }

  @Post('profile')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async updateProfile(@Body() body: unknown, @Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (!profiles) return reply(response, 404, { error: 'unavailable' });
    if (!authRequest(request, true)) return reply(response, 400, { error: 'invalid_input' });
    return profileReply(response, await profiles.update(bearer(request), request.headers['x-muse-account'], body));
  }

  @Get('session')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async read(@Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (!sessions) return reply(response, 404, { error: 'unavailable' });
    if (!authRequest(request, false)) return reply(response, 400, { error: 'invalid_input' });
    const token = bearer(request);
    return sessionReply(response, token ? await sessions.read(token) : { error: 'session_expired' });
  }

  @Delete('session')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async logout(@Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (!sessions) return reply(response, 404, { error: 'unavailable' });
    if (!authRequest(request, false)) return reply(response, 400, { error: 'invalid_input' });
    const token = bearer(request);
    return sessionReply(response, token ? await sessions.logout(token) : { error: 'session_expired' });
  }

  @Post('refresh')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async refresh(@Body() body: unknown, @Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (!sessions) return reply(response, 404, { error: 'unavailable' });
    if (!authRequest(request, true) || !body || typeof body !== 'object' ||
        Array.isArray(body) || Object.keys(body).length) return reply(response, 400, { error: 'invalid_input' });
    const token = bearer(request);
    return sessionReply(response, token ? await sessions.refresh(token) : { error: 'session_expired' });
  }

  @Post(':action')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async submit(
    @Param('action') action: string,
    @Body() body: unknown,
    @Req() request: IncomingMessage,
    @Res() response: ServerResponse,
  ) {
    if (!sessions || !authActions.includes(action as AuthAction))
      return reply(response, 404, { error: 'unavailable' });
    const previous = action === 'login' ? bearer(request) : undefined;
    if (!authRequest(request, true) || (request.headers.authorization !== undefined && !previous))
      return reply(response, 400, { error: 'invalid_input' });
    const { http, body: result } = await flow(action as AuthAction, body);
    if (previous && 'status' in result && result.status === 'signed_in') {
      // Replace the old Muse handle immediately. Provider cleanup has its own scoped outcome.
      void sessions.logout(previous);
    }
    return reply(response, http, result);
  }
}

@Controller('v1/ideas')
class IdeaController {
  @Post(':op')
  @Header('Cache-Control', 'private, no-store')
  async editor(@Param('op') op: string, @Body() data: unknown, @Req() request: IncomingMessage, @Res() response: ServerResponse) {
    if (process.env.MUSE_MEDIA_MODE !== 'local-images' || !storage || !sessions) return reply(response,404,{error:'unavailable'});
    if (!authRequest(request,true) || !validIdeaInput(op,data)) return reply(response,400,{error:'invalid_input'});
    const token = bearer(request);
    if (!token) return reply(response,401,{error:'session_expired'});
    try {
      const identity = await sessions.authorize(token);
      if ('error' in identity) return reply(response,identity.error === 'unavailable' ? 503 : 401,identity);
      if (identity.accountId !== request.headers['x-muse-account']) return reply(response,409,{error:'conflict'});
      const result = await storage.idea(identity,op,data);
      return reply(response,result.error === 'session_expired' ? 401 : result.error ? 409 : 200,result);
    } catch { return reply(response,503,{error:'unavailable'}); }
  }
}

@Controller('v1/discover')
class DiscoverController {
  @Get(':key')
  async read(@Param('key') key: string, @Req() req: IncomingMessage, @Res() res: ServerResponse) {
    res.setHeader('Cache-Control','no-store');
    const thumbnail = key.startsWith('thumb-');
    const id = thumbnail ? key.slice(6) : key;
    if (!storage || process.env.MUSE_MEDIA_MODE !== 'local-images' || !authRequest(req,false,key==='latest') ||
      !((!thumbnail && id === 'latest') || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)))
      return reply(res,404,{error:'not_found'});
    try {
      const query=parseDiscoverSearch(new URL(req.url ?? '/', 'http://localhost').searchParams);
      if (!query) return reply(res,400,{error:'invalid_input'});
      const value = key==='latest' ? await storage.searchPublished(query.q,query.platform) : await storage.published(id);
      if (value && thumbnail) {
        res.setHeader('Content-Type','image/webp');
        return res.end(Buffer.from(value.image,'base64'));
      }
      return reply(res,value ? 200 : 404,value ?? {error:'not_found'});
    } catch { return reply(res,503,{error:'unavailable'}); }
  }
}

@Module({ controllers: [HealthController, FoundationController, LocalAuthController, IdeaController, DiscoverController] })
class AppModule {}

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  bodyParser: false,
  logger: ['warn', 'error'],
});
if (process.env.MUSE_MEDIA_MODE === 'local-images') {
  if (!sessions || !storage) throw new RangeError('Local media requires local email accounts and storage');
  app.use('/v1/media', mediaHandler(port, sessions.authorize, storage.media));
}
app.useBodyParser('json', { limit: '4kb', inflate: false });
app.use((error: { status?: number }, _request: IncomingMessage, response: ServerResponse, _next: unknown) => {
  response.statusCode = error.status === 413 || error.status === 415 ? error.status : 400;
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify({ error: 'invalid_input' }));
});
await app.listen(port, '127.0.0.1');
