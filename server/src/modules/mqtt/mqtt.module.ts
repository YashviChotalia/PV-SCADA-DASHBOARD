import { Module } from '@nestjs/common';
import { MqttService } from './mqtt.service';
import { WebsocketModule } from '../websocket/websocket.module';
import { HistorianModule } from '../historian/historian.module';
import { AlarmModule } from '../alarm/alarm.module';

@Module({
  imports: [WebsocketModule, HistorianModule, AlarmModule],
  providers: [MqttService],
  exports: [MqttService],
})
export class MqttModule {}
