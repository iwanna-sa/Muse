import 'reflect-metadata';
import {
  BadRequestException,
  Controller,
  Get,
  Module,
  Header,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage } from 'node:http';
import { health, foundationStatus, readConfig, type FoundationStatus } from '@muse/contracts';
import { parsePort } from './port.js';
import { readAuthSchemaConfig } from './auth-config.js';

readAuthSchemaConfig(process.env);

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

@Module({ controllers: [HealthController, FoundationController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: ['warn', 'error'] });
await app.listen(port, '127.0.0.1');
