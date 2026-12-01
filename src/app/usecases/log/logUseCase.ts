import {
  AuditLogRepository,
  type AuditLogListParams,
  type IAuditLogRepository,
  type PaginatedAuditLogs,
} from "../../repositories/log/auditLogRepository";

export interface ILogUseCase {
  list(params: AuditLogListParams): Promise<PaginatedAuditLogs>;
}

export class LogUseCaseImpl implements ILogUseCase {
  constructor(private readonly repository: IAuditLogRepository = new AuditLogRepository()) {}

  async list(params: AuditLogListParams): Promise<PaginatedAuditLogs> {
    return this.repository.list(params);
  }
}
