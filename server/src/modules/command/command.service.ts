import { Injectable, Logger } from '@nestjs/common';
import { RequestTopologyCommandDto, ControllerAckDto, StoredCommand, CommandState } from './command.dto';
import { AuditService } from '../audit/audit.service';
import { TelemetryGateway } from '../websocket/telemetry.gateway';

@Injectable()
export class CommandService {
  private readonly logger = new Logger(CommandService.name);
  private commands: Map<string, StoredCommand> = new Map();
  private timers: Map<string, NodeJS.Timeout> = new Map();

  // 10 second timeout requirement
  private readonly COMMAND_TIMEOUT_MS = 10000;

  constructor(
    private readonly auditService: AuditService,
    private readonly wsGateway: TelemetryGateway,
  ) {}

  public async issueTopologyCommand(dto: RequestTopologyCommandDto): Promise<StoredCommand> {
    const commandId = `CMD-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    const command: StoredCommand = {
      commandId,
      deviceId: dto.deviceId,
      targetTopology: dto.targetTopology,
      reason: dto.reason || 'Operator supervisory command',
      requestedBy: dto.operatorId,
      state: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    this.commands.set(commandId, command);

    // 1. Audit initiation
    await this.auditService.logEvent({
      actor: 'OPERATOR',
      action: 'COMMAND_ISSUED',
      details: {
        commandId,
        deviceId: dto.deviceId,
        targetTopology: dto.targetTopology,
        operator: dto.operatorId,
      },
    });

    // 2. Broadcast PENDING state to UI via WebSocket
    this.wsGateway.broadcastCommandState(command);

    // 3. Set 10-second timeout
    const timeoutTimer = setTimeout(() => {
      this.handleCommandTimeout(commandId);
    }, this.COMMAND_TIMEOUT_MS);

    this.timers.set(commandId, timeoutTimer);

    this.logger.log(`Command ${commandId} issued to ${dto.deviceId} for target ${dto.targetTopology}. Waiting for controller ACK (Timeout: 10s)...`);

    return command;
  }

  public async handleControllerAck(ack: ControllerAckDto): Promise<StoredCommand | null> {
    const command = this.commands.get(ack.commandId);
    if (!command) {
      this.logger.warn(`Received ACK for unknown or expired command: ${ack.commandId}`);
      return null;
    }

    // Clear timeout timer
    const timer = this.timers.get(ack.commandId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(ack.commandId);
    }

    const finalState: CommandState = ack.status === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED';
    command.state = finalState;
    command.acknowledgedAt = ack.timestamp || new Date().toISOString();
    if (ack.message) command.error = ack.message;

    // 1. Audit controller response
    await this.auditService.logEvent({
      actor: 'CONTROLLER',
      action: `COMMAND_${finalState}`,
      details: {
        commandId: ack.commandId,
        deviceId: ack.deviceId,
        status: ack.status,
        activeTopology: ack.activeTopology,
        measuredPowerW: ack.measuredPowerW,
        message: ack.message,
      },
    });

    // 2. Broadcast final state to WebSocket clients
    this.wsGateway.broadcastCommandState(command);

    this.logger.log(`Command ${ack.commandId} resolved with status ${finalState}`);
    return command;
  }

  private async handleCommandTimeout(commandId: string): Promise<void> {
    const command = this.commands.get(commandId);
    if (!command || command.state !== 'PENDING') return;

    this.timers.delete(commandId);
    command.state = 'TIMEOUT';
    command.error = 'Controller failed to acknowledge command within 10.0 seconds.';

    // 1. Audit timeout
    await this.auditService.logEvent({
      actor: 'SYSTEM',
      action: 'COMMAND_TIMEOUT',
      details: {
        commandId,
        deviceId: command.deviceId,
        targetTopology: command.targetTopology,
        timeoutMs: this.COMMAND_TIMEOUT_MS,
      },
    });

    // 2. Broadcast timeout to WebSocket clients
    this.wsGateway.broadcastCommandState(command);

    this.logger.error(`Command ${commandId} timed out after ${this.COMMAND_TIMEOUT_MS}ms without controller acknowledgement.`);
  }

  public getCommand(commandId: string): StoredCommand | undefined {
    return this.commands.get(commandId);
  }

  public listRecentCommands(limit = 20): StoredCommand[] {
    return Array.from(this.commands.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }
}
