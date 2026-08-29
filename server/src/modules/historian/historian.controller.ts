import { Controller, Get, Query } from '@nestjs/common';
import { HistorianService } from './historian.service';
import { TelemetryQueryDto } from './historian.dto';

@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly historianService: HistorianService) {}

  @Get()
  getTelemetry(
    @Query('deviceId') deviceId?: string,
    @Query('panelId') panelId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.historianService.queryTelemetry({ deviceId, panelId, from, to, page, limit });
  }

  @Get('export/ml')
  exportDataForML() {
    return this.historianService.exportDataForML();
  }
}

@Controller('api/historian')
export class HistorianController {
  constructor(private readonly historianService: HistorianService) {}

  @Get()
  getHistorianData(@Query() query: TelemetryQueryDto) {
    return this.historianService.queryTelemetry(query);
  }
}
