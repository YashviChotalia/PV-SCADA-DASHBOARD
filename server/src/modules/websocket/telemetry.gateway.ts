import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/scada',
})
export class TelemetryGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(TelemetryGateway.name);

  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('subscribe_telemetry')
  handleSubscribeTelemetry(client: Socket, payload: { deviceId: string }) {
    client.join(`device_${payload.deviceId}`);
    this.logger.log(`Client ${client.id} joined room device_${payload.deviceId}`);
    return { status: 'SUBSCRIBED', room: `device_${payload.deviceId}` };
  }

  public broadcastTelemetry(telemetry: any) {
    if (this.server) {
      this.server.emit('telemetry_update', telemetry);
      if (telemetry.deviceId) {
        this.server.to(`device_${telemetry.deviceId}`).emit('telemetry_update', telemetry);
      }
    }
  }

  public broadcastAlarm(alarm: any) {
    if (this.server) {
      this.server.emit('alarm_event', alarm);
    }
  }

  public broadcastCommandState(command: any) {
    if (this.server) {
      this.server.emit('command_state_update', command);
    }
  }
}
