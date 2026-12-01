import PrismaSinglentonConnection from "../../../infrastructure/database/prisma/prismaSinglentonConnecion";

export interface CreateNotificationRecordInput {
  title: string;
  message: string;
  type: string;
  targetUserId: string | null;
  targetRoles: string[];
  isGlobal: boolean;
  senderId: string | null;
  actionUrl: string | null;
  attachmentUrl: string | null;
  attachmentType: string | null;
}

export interface NotificationPaginationParams {
  page?: number | undefined;
  limit?: number | undefined;
}

export interface PaginatedNotificationsResult {
  items: any[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface INotificationRepository {
  getUserRole(userId: string): Promise<string>;
  listForUser(
    userId: string,
    userRole: string,
    pagination?: NotificationPaginationParams
  ): Promise<PaginatedNotificationsResult>;
  upsertRead(notificationId: string, userId: string): Promise<any>;
  listUnreadIds(userId: string, userRole: string): Promise<string[]>;
  createManyReads(notificationIds: string[], userId: string): Promise<void>;
  create(data: CreateNotificationRecordInput): Promise<any>;
  findUserIdsByRoles(roles: string[]): Promise<string[]>;
  listSent(
    senderId: string,
    isAdmin: boolean,
    pagination?: NotificationPaginationParams
  ): Promise<PaginatedNotificationsResult>;
  delete(id: string): Promise<any>;
}

export class NotificationRepository implements INotificationRepository {
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  async getUserRole(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user?.role || "PROFESSOR";
  }

  async listForUser(
    userId: string,
    userRole: string,
    pagination: NotificationPaginationParams = {}
  ): Promise<PaginatedNotificationsResult> {
    const page = pagination.page && pagination.page > 0 ? Math.floor(Number(pagination.page)) : 1;
    const limit = pagination.limit && pagination.limit > 0 ? Math.min(Math.floor(Number(pagination.limit)), 100) : 50;
    const skip = (page - 1) * limit;

    const where = {
      OR: [
        { targetUserId: userId },
        { targetRoles: { has: userRole } },
        { isGlobal: true },
      ],
    };

    const [total, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          sender: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          reads: {
            where: { userId },
            select: { id: true },
          },
        },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async upsertRead(notificationId: string, userId: string): Promise<any> {
    return this.prisma.notificationRead.upsert({
      where: {
        notificationId_userId: { notificationId, userId },
      },
      update: {},
      create: {
        notificationId,
        userId,
      },
    });
  }

  async listUnreadIds(userId: string, userRole: string): Promise<string[]> {
    const unreadNotifs = await this.prisma.notification.findMany({
      where: {
        OR: [
          { targetUserId: userId },
          { targetRoles: { has: userRole } },
          { isGlobal: true },
        ],
        NOT: {
          reads: {
            some: { userId },
          },
        },
      },
      select: { id: true },
    });
    return unreadNotifs.map((n) => n.id);
  }

  async createManyReads(notificationIds: string[], userId: string): Promise<void> {
    if (notificationIds.length === 0) return;
    await this.prisma.notificationRead.createMany({
      data: notificationIds.map((notificationId) => ({
        notificationId,
        userId,
      })),
      skipDuplicates: true,
    });
  }

  async create(data: CreateNotificationRecordInput): Promise<any> {
    return this.prisma.notification.create({
      data,
      include: {
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });
  }

  async findUserIdsByRoles(roles: string[]): Promise<string[]> {
    if (roles.length === 0) return [];
    const users = await this.prisma.user.findMany({
      where: { role: { in: roles as any[] } },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  async listSent(
    senderId: string,
    isAdmin: boolean,
    pagination: NotificationPaginationParams = {}
  ): Promise<PaginatedNotificationsResult> {
    const page = pagination.page && pagination.page > 0 ? Math.floor(Number(pagination.page)) : 1;
    const limit = pagination.limit && pagination.limit > 0 ? Math.min(Math.floor(Number(pagination.limit)), 100) : 50;
    const skip = (page - 1) * limit;
    const where = isAdmin ? {} : { senderId };

    const [total, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          targetUser: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
            },
          },
          sender: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async delete(id: string): Promise<any> {
    return this.prisma.notification.delete({
      where: { id },
    });
  }
}
