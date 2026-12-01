import {
  AuditLogRepository,
  type IAuditLogRepository,
} from "../../repositories/log/auditLogRepository";
import {
  NotificationRepository,
  type INotificationRepository,
  type NotificationPaginationParams,
  type PaginatedNotificationsResult,
} from "../../repositories/notification/notificationRepository";
import { SseManager } from "../../services/SseManager";

export interface SendNotificationDTO {
  title: string;
  message: string;
  type?: "INFO" | "WARNING" | "SUCCESS" | "DANGER" | undefined;
  targetUserId?: string | null | undefined;
  targetRoles?: string[] | undefined;
  isGlobal?: boolean | undefined;
  senderId: string;
  actionUrl?: string | undefined;
  attachmentUrl?: string | undefined;
  attachmentType?: string | undefined;
  ipAddress?: string | undefined;
}

export interface INotificationUseCase {
  listForUser(userId: string, pagination?: NotificationPaginationParams): Promise<PaginatedNotificationsResult>;
  markAsRead(notificationId: string, userId: string): Promise<any>;
  markAllAsRead(userId: string): Promise<{ success: boolean }>;
  listSent(senderId: string, isAdmin: boolean, pagination?: NotificationPaginationParams): Promise<PaginatedNotificationsResult>;
  create(input: SendNotificationDTO): Promise<any>;
  delete(id: string, actorId: string, ipAddress?: string): Promise<{ success: boolean }>;
}

export class NotificationUseCaseImpl implements INotificationUseCase {
  constructor(
    private readonly notificationRepo: INotificationRepository = new NotificationRepository(),
    private readonly auditRepo: IAuditLogRepository = new AuditLogRepository(),
    private readonly sseNotifier: (notification: any, targetUserIds?: string[]) => void = SseManager.notifyUsers.bind(SseManager)
  ) {}

  async listForUser(
    userId: string,
    pagination?: NotificationPaginationParams
  ): Promise<PaginatedNotificationsResult> {
    const userRole = await this.notificationRepo.getUserRole(userId);
    const result = await this.notificationRepo.listForUser(userId, userRole, pagination);

    return {
      items: result.items.map((notif) => {
        const isRead = notif.reads.length > 0;
        const { reads, ...rest } = notif;
        return {
          ...rest,
          isRead,
        };
      }),
      meta: result.meta,
    };
  }

  async markAsRead(notificationId: string, userId: string): Promise<any> {
    return this.notificationRepo.upsertRead(notificationId, userId);
  }

  async markAllAsRead(userId: string): Promise<{ success: boolean }> {
    const userRole = await this.notificationRepo.getUserRole(userId);
    const unreadIds = await this.notificationRepo.listUnreadIds(userId, userRole);
    if (unreadIds.length > 0) {
      await this.notificationRepo.createManyReads(unreadIds, userId);
    }
    return { success: true };
  }

  async listSent(
    senderId: string,
    isAdmin: boolean,
    pagination?: NotificationPaginationParams
  ): Promise<PaginatedNotificationsResult> {
    return this.notificationRepo.listSent(senderId, isAdmin, pagination);
  }

  async create(input: SendNotificationDTO): Promise<any> {
    const normalizedRoles = Array.isArray(input.targetRoles) ? [...input.targetRoles] : [];

    const notification = await this.notificationRepo.create({
      title: input.title,
      message: input.message,
      type: input.type || "INFO",
      targetUserId: input.targetUserId || null,
      targetRoles: normalizedRoles,
      isGlobal: Boolean(input.isGlobal),
      senderId: input.senderId || null,
      actionUrl: input.actionUrl ?? null,
      attachmentUrl: input.attachmentUrl ?? null,
      attachmentType: input.attachmentType ?? null,
    });

    let targetUserIds: string[] | undefined;
    if (!notification.isGlobal) {
      targetUserIds = [];
      if (notification.targetUserId) {
        targetUserIds.push(notification.targetUserId);
      }
      if (notification.targetRoles.length > 0) {
        const roleUserIds = await this.notificationRepo.findUserIdsByRoles(notification.targetRoles);
        roleUserIds.forEach((id) => targetUserIds!.push(id));
      }
      targetUserIds = Array.from(new Set(targetUserIds));
    }

    this.sseNotifier(notification, targetUserIds);

    await this.auditRepo.create({
      userId: input.senderId,
      action: "SEND_NOTIFICATION",
      module: "NOTIFICATIONS",
      details: `Notificação enviada: "${input.title}" para ${
        input.targetUserId
          ? `usuário ${input.targetUserId}`
          : normalizedRoles.length > 0
          ? `perfis ${normalizedRoles.join(", ")}`
          : "todos"
      }`,
      ipAddress: input.ipAddress,
    });

    return notification;
  }

  async delete(id: string, actorId: string, ipAddress?: string): Promise<{ success: boolean }> {
    await this.notificationRepo.delete(id);

    await this.auditRepo.create({
      userId: actorId,
      action: "DELETE_NOTIFICATION",
      module: "NOTIFICATIONS",
      details: `Notificação ID ${id} foi excluída.`,
      ipAddress,
    });

    return { success: true };
  }
}
