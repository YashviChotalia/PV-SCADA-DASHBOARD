export type AlarmSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type AlarmStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'CLEARED' | 'ARCHIVED';

export class CreateAlarmDto {
  asset: string;
  source: string;
  severity: AlarmSeverity;
  condition: string;
  description: string;
  evidence: string;
  suspectedCause: string;
}

export class AcknowledgeAlarmDto {
  operatorId: string;
  comment?: string;
}

export interface StoredAlarm {
  id: string;
  timestamp: string;
  asset: string;
  source: string;
  severity: AlarmSeverity;
  condition: string;
  description: string;
  evidence: string;
  suspectedCause: string;
  status: AlarmStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  clearedAt?: string;
}
