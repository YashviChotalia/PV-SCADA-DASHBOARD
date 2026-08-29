import { Injectable, Logger } from '@nestjs/common';
import { TelemetryQueryDto, HistorianTelemetryRecord } from './historian.dto';

@Injectable()
export class HistorianService {
  private readonly logger = new Logger(HistorianService.name);
  // Time-series ring buffer / store
  private readonly telemetryStore: HistorianTelemetryRecord[] = [];

  constructor() {
    // Pre-populate with baseline synthetic historian records for historical querying
    this.seedBaselineHistory();
  }

  public recordTelemetry(record: HistorianTelemetryRecord) {
    this.telemetryStore.push(Object.freeze(record));
    if (this.telemetryStore.length > 50000) {
      this.telemetryStore.shift(); // keep recent 50k time points in memory ring buffer
    }
  }

  public queryTelemetry(dto: TelemetryQueryDto) {
    let list = [...this.telemetryStore];

    if (dto.deviceId) {
      list = list.filter((r) => r.deviceId === dto.deviceId);
    }
    if (dto.from) {
      const fromTime = new Date(dto.from).getTime();
      list = list.filter((r) => new Date(r.timestamp).getTime() >= fromTime);
    }
    if (dto.to) {
      const toTime = new Date(dto.to).getTime();
      list = list.filter((r) => new Date(r.timestamp).getTime() <= toTime);
    }

    // Filter panels if panelId requested
    if (dto.panelId) {
      list = list.map((r) => ({
        ...r,
        panels: r.panels.filter((p) => p.id === dto.panelId),
      }));
    }

    // Deterministic reverse chronological ordering
    list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const page = Math.max(1, dto.page ? Number(dto.page) : 1);
    const limit = Math.min(500, Math.max(1, dto.limit ? Number(dto.limit) : 50));
    const total = list.length;
    const items = list.slice((page - 1) * limit, page * limit);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  public exportDataForML(): Array<{
    timestamp: string;
    panelId: string;
    voltage: number;
    current: number;
    power: number;
    temperature: number;
    irradiance: number;
    healthIndex: number;
    status: string;
    quality: string;
  }> {
    const rows: Array<any> = [];
    for (const rec of this.telemetryStore) {
      for (const p of rec.panels) {
        rows.push({
          timestamp: rec.timestamp,
          panelId: p.id,
          voltage: p.voltage,
          current: p.current,
          power: p.power,
          temperature: p.temperature,
          irradiance: p.irradiance,
          healthIndex: p.healthIndex,
          status: p.status,
          quality: p.quality,
        });
      }
    }
    return rows;
  }

  private seedBaselineHistory() {
    const now = Date.now();
    for (let i = 600; i >= 0; i--) {
      const time = new Date(now - i * 5000).toISOString();
      const isShadedPeriod = i >= 100 && i <= 300;
      
      const pv5Power = isShadedPeriod ? 1.28 + (Math.random() * 0.05) : 2.16 + (Math.random() * 0.04);
      const pv5Health = isShadedPeriod ? 0.61 : 1.0;
      const pv5Status = isShadedPeriod ? 'SHADED' : 'HEALTHY';

      this.telemetryStore.push({
        id: `HIST-${i}`,
        timestamp: time,
        deviceId: 'REVARQ-PV-CTRL-01',
        topology: isShadedPeriod && i <= 200 ? '3S2P' : '6P',
        totalVoltage: 9.8,
        totalCurrent: 1.25,
        totalPower: 12.0 + (Math.random() * 0.4),
        arrayEfficiency: isShadedPeriod ? 86.4 : 98.2,
        panels: [
          { id: 'PV1', voltage: 9.8, current: 0.22, power: 2.16, temperature: 28.5, irradiance: 980, healthIndex: 1.0, status: 'HEALTHY', quality: 'GOOD', source: 'INA219-PV1' },
          { id: 'PV2', voltage: 9.75, current: 0.22, power: 2.15, temperature: 28.6, irradiance: 980, healthIndex: 0.99, status: 'HEALTHY', quality: 'GOOD', source: 'INA219-PV2' },
          { id: 'PV3', voltage: 9.82, current: 0.22, power: 2.16, temperature: 28.4, irradiance: 980, healthIndex: 1.0, status: 'HEALTHY', quality: 'GOOD', source: 'INA219-PV3' },
          { id: 'PV4', voltage: 9.8, current: 0.22, power: 2.16, temperature: 28.5, irradiance: 980, healthIndex: 1.0, status: 'HEALTHY', quality: 'GOOD', source: 'INA219-PV4' },
          { id: 'PV5', voltage: isShadedPeriod ? 9.1 : 9.8, current: isShadedPeriod ? 0.14 : 0.22, power: pv5Power, temperature: isShadedPeriod ? 31.4 : 28.5, irradiance: isShadedPeriod ? 580 : 980, healthIndex: pv5Health, status: pv5Status as any, quality: 'GOOD', source: 'INA219-PV5' },
          { id: 'PV6', voltage: 9.78, current: 0.22, power: 2.14, temperature: 28.4, irradiance: 980, healthIndex: 0.99, status: 'HEALTHY', quality: 'GOOD', source: 'INA219-PV6' },
        ],
      });
    }
  }
}
