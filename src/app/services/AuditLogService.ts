import {
  AuditLogRepository,
  type AuditLogListParams,
  type LogParams,
  type PaginatedAuditLogs,
} from "../repositories/log/auditLogRepository";

export type { LogParams, AuditLogListParams, PaginatedAuditLogs };

export class AuditLogService {
  private static readonly repository = new AuditLogRepository();

  static async log(params: LogParams) {
    return this.repository.create(params);
  }

  static async list(params: AuditLogListParams) {
    return this.repository.list(params);
  }
}
