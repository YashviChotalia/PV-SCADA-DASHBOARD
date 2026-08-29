import { Module } from '@nestjs/common';
import { MLService } from './ml.service';
import { MLController } from './ml.controller';
import { HistorianModule } from '../historian/historian.module';
import { WebsocketModule } from '../websocket/websocket.module';

@Module({
  imports: [HistorianModule, WebsocketModule],
  controllers: [MLController],
  providers: [MLService],
  exports: [MLService],
})
export class MLModule {}
