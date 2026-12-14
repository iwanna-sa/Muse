import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { health } from '@muse/contracts';
import { parsePort } from './port.js';

@Controller()
class HealthController {
  @Get('health')
  check() {
    return health();
  }
}

@Module({ controllers: [HealthController] })
class AppModule {}

const port = parsePort(process.env.PORT);
const app = await NestFactory.create(AppModule, { logger: ['warn', 'error'] });
await app.listen(port, '127.0.0.1');
