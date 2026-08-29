import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('REVARQ-SCADA-Server');
  const app = await NestFactory.create(AppModule, { cors: true });

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`REVARQ SCADA Backend running on http://localhost:${port}`);
  logger.log(`WebSocket Telemetry Gateway listening on ws://localhost:${port}/scada`);
}

if (process.env.START_SERVER) {
  bootstrap();
}
