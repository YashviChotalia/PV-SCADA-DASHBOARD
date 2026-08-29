import { Module } from '@nestjs/common';
import { CommandModule } from './modules/command/command.module';
import { AlarmModule } from './modules/alarm/alarm.module';
import { AuditModule } from './modules/audit/audit.module';
import { HistorianModule } from './modules/historian/historian.module';
import { MqttModule } from './modules/mqtt/mqtt.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { DeviceModule } from './modules/device/device.module';
import { MLModule } from './modules/ml/ml.module';

@Module({
  imports: [
    CommandModule,
    AlarmModule,
    AuditModule,
    HistorianModule,
    MqttModule,
    WebsocketModule,
    DeviceModule,
    MLModule,
  ],
})
export class AppModule {}
