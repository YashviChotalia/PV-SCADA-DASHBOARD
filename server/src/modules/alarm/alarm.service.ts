import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { CreateAlarmDto, StoredAlarm, AlarmStatus, AlarmSeverity } from './alarm.dto';
import { AuditService } from '../audit/audit.service';
import { TelemetryGateway } from '../websocket/telemetry.gateway';

@Injectable()
export class AlarmService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlarmService.name);
  private alarms: Map<string, StoredAlarm> = new Map();
  private lastTelemetryTimestamps: Map<string, number> = new Map();
  private staleCheckInterval: NodeJS.Timeout | null = null;

  // Stale threshold: 30 seconds
  private readonly STALE_THRESHOLD_MS = 30000;

  constructor(
    private readonly auditService: AuditService,
    private readonly wsGateway: TelemetryGateway,
  ) {}

  onModuleInit() {
    // Check for stale telemetry every 5 seconds
    this.staleCheckInterval = setInterval(() => {
      this.checkStaleTelemetry();
    }, 5000);
  }

  onModuleDestroy() {
    if (this.staleCheckInterval) {
      clearInterval(this.staleCheckInterval);
    }
  }

  public recordTelemetryHeartbeat(deviceId: string) {
    this.lastTelemetryTimestamps.set(deviceId, Date.now());

    // If an active stale alarm exists for this device, clear it
    const activeStaleAlarm = Array.from(this.alarms.values()).find(
      (a) => a.asset === deviceId && a.condition === 'COMMUNICATION LOSS (STALE TELEMETRY)' && a.status === 'ACTIVE',
    );

    if (activeStaleAlarm) {
      this.clearAlarm(activeStaleAlarm.id, 'Telemetry resumed nominal streaming');
    }
  }

  public async raiseAlarm(dto: CreateAlarmDto): Promise<StoredAlarm> {
    // Check if an identical active alarm already exists
    const existing = Array.from(this.alarms.values()).find(
      (a) => a.asset === dto.asset && a.condition === dto.condition && a.status === 'ACTIVE',
    );

    if (existing) return existing;

    const id = `ALM-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const alarm: StoredAlarm = {
      id,
      timestamp: new Date().toISOString(),
      asset: dto.asset,
      source: dto.source,
      severity: dto.severity,
      condition: dto.condition,
      description: dto.description,
      evidence: dto.evidence,
      suspectedCause: dto.suspectedCause,
      status: 'ACTIVE',
    };

    this.alarms.set(id, alarm);

    // 1. Audit alarm creation
    await this.auditService.logEvent({
      actor: 'SYSTEM',
      action: 'ALARM_RAISED',
      details: {
        alarmId: id,
        asset: dto.asset,
        severity: dto.severity,
        condition: dto.condition,
      },
    });

    // 2. Broadcast alarm to connected SCADA clients via WebSocket
    this.wsGateway.broadcastAlarm(alarm);

    this.logger.warn(`[${dto.severity}] Alarm raised: ${dto.condition} on ${dto.asset}`);
    return alarm;
  }

  public async acknowledgeAlarm(alarmId: string, operatorId: string, comment?: string): Promise<StoredAlarm | null> {
    const alarm = this.alarms.get(alarmId);
    if (!alarm || alarm.status !== 'ACTIVE') return null;

    alarm.status = 'ACKNOWLEDGED';
    alarm.acknowledgedBy = operatorId;
    alarm.acknowledgedAt = new Date().toISOString();

    // 1. Audit acknowledge
    await this.auditService.logEvent({
      actor: 'OPERATOR',
      action: 'ALARM_ACKNOWLEDGED',
      details: {
        alarmId,
        asset: alarm.asset,
        operator: operatorId,
        comment,
      },
    });

    // 2. Broadcast update
    this.wsGateway.broadcastAlarm(alarm);

    this.logger.log(`Alarm ${alarmId} acknowledged by ${operatorId}`);
    return alarm;
  }

  public async clearAlarm(alarmId: string, reason?: string): Promise<StoredAlarm | null> {
    const alarm = this.alarms.get(alarmId);
    if (!alarm || alarm.status === 'CLEARED') return null;

    alarm.status = 'CLEARED';
    alarm.clearedAt = new Date().toISOString();

    // 1. Audit clearing
    await this.auditService.logEvent({
      actor: 'SYSTEM',
      action: 'ALARM_CLEARED',
      details: {
        alarmId,
        asset: alarm.asset,
        reason,
      },
    });

    // 2. Broadcast update
    this.wsGateway.broadcastAlarm(alarm);

    this.logger.log(`Alarm ${alarmId} cleared: ${reason || 'Condition resolved'}`);
    return alarm;
  }

  public getAlarms(status?: AlarmStatus, severity?: AlarmSeverity): StoredAlarm[] {
    let list = Array.from(this.alarms.values());
    if (status) list = list.filter((a) => a.status === status);
    if (severity) list = list.filter((a) => a.severity === severity);
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  private checkStaleTelemetry() {
    const now = Date.now();
    for (const [deviceId, lastSeen] of this.lastTelemetryTimestamps.entries()) {
      const elapsed = now - lastSeen;
      if (elapsed > this.STALE_THRESHOLD_MS) {
        this.raiseAlarm({
          asset: deviceId,
          source: 'SUPERVISORY_WATCHDOG',
          severity: 'CRITICAL',
          condition: 'COMMUNICATION LOSS (STALE TELEMETRY)',
          description: `No telemetry received from ${deviceId} for ${(elapsed / 1000).toFixed(0)} seconds (Threshold: 30s).`,
          evidence: `Last heartbeat: ${new Date(lastSeen).toISOString()}, elapsed: ${elapsed}ms`,
          suspectedCause: 'Controller Wi-Fi drop, power outage, or MQTT broker disconnect',
        });
      }
    }
  }
}
