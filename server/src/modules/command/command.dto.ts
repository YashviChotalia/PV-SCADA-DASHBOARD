export type TopologyType = '6P' | '2S3P' | '3S2P' | 'SAFE_OFF';
export type CommandState = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'TIMEOUT';

export class RequestTopologyCommandDto {
  deviceId: string;
  targetTopology: TopologyType;
  reason?: string;
  operatorId: string;
}

export class ControllerAckDto {
  commandId: string;
  deviceId: string;
  status: 'ACCEPTED' | 'REJECTED';
  activeTopology?: TopologyType;
  message?: string;
  measuredPowerW?: number;
  timestamp: string;
}

export interface StoredCommand {
  commandId: string;
  deviceId: string;
  targetTopology: TopologyType;
  reason: string;
  requestedBy: string;
  state: CommandState;
  createdAt: string;
  acknowledgedAt?: string;
  completedAt?: string;
  error?: string;
}
