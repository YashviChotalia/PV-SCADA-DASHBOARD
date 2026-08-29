import { Controller, Get, Post, Param, Body, Query } from '@nestjs/common';
import { AlarmService } from './alarm.service';
import { CreateAlarmDto, AcknowledgeAlarmDto, AlarmStatus, AlarmSeverity } from './alarm.dto';

@Controller('api/alarms')
export class AlarmController {
  constructor(private readonly alarmService: AlarmService) {}

  @Get()
  getAlarms(@Query('status') status?: AlarmStatus, @Query('severity') severity?: AlarmSeverity) {
    return this.alarmService.getAlarms(status, severity);
  }

  @Post()
  createAlarm(@Body() dto: CreateAlarmDto) {
    return this.alarmService.raiseAlarm(dto);
  }

  @Post(':id/acknowledge')
  acknowledgeAlarm(@Param('id') id: string, @Body() dto: AcknowledgeAlarmDto) {
    return this.alarmService.acknowledgeAlarm(id, dto.operatorId, dto.comment);
  }

  @Post(':id/clear')
  clearAlarm(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.alarmService.clearAlarm(id, reason);
  }
}
