import { Injectable, Logger } from '@nestjs/common';
import { AuditLogEntry, CreateAuditLogDto } from './audit.dto';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  // Strictly append-only memory/database store
  private readonly auditLogs: AuditLogEntry[] = [];

  public async logEvent(dto: CreateAuditLogDto): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      actor: dto.actor,
      action: dto.action,
      details: Object.freeze({ ...dto.details }), // Immutable details
      ipAddress: dto.ipAddress,
    };

    // Append-only
    this.auditLogs.push(Object.freeze(entry));

    this.logger.log(`[AUDIT] [${entry.actor}] ${entry.action}`);
    return entry;
  }

  public getLogs(query?: { actor?: string; action?: string; from?: string; to?: string; page?: number; limit?: number }) {
    let list = [...this.auditLogs];

    if (query?.actor) {
      list = list.filter((l) => l.actor === query.actor);
    }
    if (query?.action) {
      list = list.filter((l) => l.action.toLowerCase().includes(query.action!.toLowerCase()));
    }
    if (query?.from) {
      const fromTime = new Date(query.from).getTime();
      list = list.filter((l) => new Date(l.timestamp).getTime() >= fromTime);
    }
    if (query?.to) {
      const toTime = new Date(query.to).getTime();
      list = list.filter((l) => new Date(l.timestamp).getTime() <= toTime);
    }

    // Deterministic reverse chronological order
    list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const page = Math.max(1, query?.page ? Number(query.page) : 1);
    const limit = Math.min(100, Math.max(1, query?.limit ? Number(query.limit) : 20));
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
}
