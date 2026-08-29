export class TelemetryQueryDto {
  deviceId?: string;
  panelId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface HistorianTelemetryRecord {
  id: string;
  timestamp: string;
  deviceId: string;
  topology: string;
  totalVoltage: number;
  totalCurrent: number;
  totalPower: number;
  arrayEfficiency: number;
  panels: Array<{
    id: string;
    voltage: number;
    current: number;
    power: number;
    temperature: number;
    irradiance: number;
    healthIndex: number;
    status: 'HEALTHY' | 'SHADED' | 'SENSOR_FAULT' | 'DEGRADED';
    quality: 'GOOD' | 'BAD' | 'STALE' | 'UNCERTAIN';
    source: string;
  }>;
}
