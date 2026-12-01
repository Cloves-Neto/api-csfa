import PrismaSinglentonConnection from "../../../infrastructure/database/prisma/prismaSinglentonConnecion";

export interface LogParams {
  userId?: string | null | undefined;
  action: string;
  module: "AUTH" | "POSTS" | "BANNERS" | "AGENDA" | "USERS" | "NOTIFICATIONS" | "PERMISSIONS" | "SYSTEM";
  details?: string | undefined;
  ipAddress?: string | undefined;
}

export interface AuditLogListParams {
  limit?: number;
  page?: number;
  module?: string;
  action?: string;
}

export interface PaginatedAuditLogs {
  items: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface IAuditLogRepository {
  create(params: LogParams): Promise<any>;
  list(params: AuditLogListParams): Promise<PaginatedAuditLogs>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AuditLogRepository implements IAuditLogRepository {
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  async create(params: LogParams): Promise<any> {
    try {
      const safeUserId = params.userId && UUID_REGEX.test(params.userId) ? params.userId : null;
      return await this.prisma.auditLog.create({
        data: {
          userId: safeUserId,
          action: params.action,
          module: params.module,
          details: params.details ?? null,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch (error) {
      console.error("[AuditLogRepository] Erro ao gravar log de auditoria:", error);
      return null;
    }
  }

  async list(params: AuditLogListParams): Promise<PaginatedAuditLogs> {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.module) where.module = params.module;
    if (params.action) where.action = params.action;

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
