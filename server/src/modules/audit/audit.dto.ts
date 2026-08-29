export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: 'OPERATOR' | 'CONTROLLER' | 'SYSTEM' | 'OPTIMIZER' | 'ADMIN';
  action: string;
  details: Record<string, any>;
  ipAddress?: string;
}

export class CreateAuditLogDto {
  actor: 'OPERATOR' | 'CONTROLLER' | 'SYSTEM' | 'OPTIMIZER' | 'ADMIN';
  action: string;
  details: Record<string, any>;
  ipAddress?: string;
}
