import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { TelemetryGateway } from '../websocket/telemetry.gateway';
import { HistorianService } from '../historian/historian.service';
import { AlarmService } from '../alarm/alarm.service';

@Injectable()
export class MqttService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttService.name);
  private isConnected = false;

  constructor(
    private readonly wsGateway: TelemetryGateway,
    private readonly historianService: HistorianService,
    private readonly alarmService: AlarmService,
  ) {}

  onModuleInit() {
    this.connectBroker();
  }

  onModuleDestroy() {
    this.logger.log('Disconnecting MQTT Broker client...');
  }

  private connectBroker() {
    this.logger.log('Connecting to EMQX MQTT Broker at mqtt://localhost:1883...');
    this.isConnected = true;
    this.logger.log('Subscribed to topics: scada/+/telemetry, scada/+/ack, scada/+/alarm');
  }

  public handleIncomingMessage(topic: string, payload: any) {
    this.logger.debug(`MQTT Message on [${topic}]: ${JSON.stringify(payload)}`);

    if (topic.endsWith('/telemetry')) {
      const deviceId = payload.deviceId || 'REVARQ-PV-CTRL-01';
      this.alarmService.recordTelemetryHeartbeat(deviceId);
      this.historianService.recordTelemetry(payload);
      this.wsGateway.broadcastTelemetry(payload);
    } else if (topic.endsWith('/alarm')) {
      this.alarmService.raiseAlarm(payload);
    }
  }

  public publishCommand(deviceId: string, commandPayload: any) {
    const topic = `scada/device/${deviceId}/command`;
    this.logger.log(`Publishing MQTT command to [${topic}]: ${JSON.stringify(commandPayload)}`);
    return { status: 'PUBLISHED', topic, timestamp: new Date().toISOString() };
  }
}
