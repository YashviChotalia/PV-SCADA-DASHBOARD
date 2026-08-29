import { Module } from '@nestjs/common';
import { HistorianService } from './historian.service';
import { TelemetryController, HistorianController } from './historian.controller';

@Module({
  controllers: [TelemetryController, HistorianController],
  providers: [HistorianService],
  exports: [HistorianService],
})
export class HistorianModule {}
