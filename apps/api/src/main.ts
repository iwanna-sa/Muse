import 'reflect-metadata';
import {
  BadRequestException,
  Body,
  Param,
  Post,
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
  authActions, health, foundationStatus, readConfig, type AuthAction, type FoundationStatus,
} from '@muse/contracts';
import { parsePort } from './port.js';
import { createAuthFlow, readAuthFlowConfig } from './auth-flow.js';
import { registrationProvisioner } from './auth-storage.js';

const auth = readAuthFlowConfig(process.env);
const flow = createAuthFlow(auth, auth.mode === 'local-email' ? registrationProvisioner(auth.databaseUrl)
  : async () => { throw new Error('Local auth unavailable'); });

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

@Controller('v1/auth')
class LocalAuthController {
  @Post(':action')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async submit(
    @Param('action') action: string,
    @Body() body: unknown,
    @Req() request: IncomingMessage,
    @Res() response: ServerResponse,
  ) {
    function reply(status: number, value: unknown) {
      response.statusCode = status;
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(value));
    }
    if (auth.mode !== 'local-email' || !authActions.includes(action as AuthAction)) {
      return reply(404, { error: 'unavailable' });
    }
    if (request.headers.host !== `127.0.0.1:${port}` ||
        request.headers.origin !== undefined || request.url?.includes('?') ||
        request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return reply(400, { error: 'invalid_input' });
    }
    const { http, body: result } = await flow(action as AuthAction, body);
    return reply(http, result);
  }
}

@Module({ controllers: [HealthController, FoundationController, LocalAuthController] })
class AppModule {}

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  bodyParser: false,
  logger: ['warn', 'error'],
});
app.useBodyParser('json', { limit: '4kb', inflate: false });
app.use((error: { status?: number }, _request: IncomingMessage, response: ServerResponse, _next: unknown) => {
  response.statusCode = error.status === 413 || error.status === 415 ? error.status : 400;
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify({ error: 'invalid_input' }));
});
await app.listen(port, '127.0.0.1');
