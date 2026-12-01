import {
  NotificationRepository,
  type INotificationRepository,
} from "../repositories/notification/notificationRepository";
import { SseManager } from "./SseManager";

export interface CreateNotificationInput {
  title: string;
  message: string;
  type?: "INFO" | "WARNING" | "SUCCESS" | "DANGER" | undefined;
  targetUserId?: string | null | undefined;
  targetRoles?: string[] | undefined;
  targetRole?: string | null | undefined;
  isGlobal?: boolean | undefined;
  senderId?: string | null | undefined;
  actionUrl?: string | undefined;
  attachmentUrl?: string | undefined;
  attachmentType?: string | undefined;
}

export class NotificationService {
  private static readonly repository: INotificationRepository = new NotificationRepository();

  static async listForUser(userId: string) {
    const userRole = await this.repository.getUserRole(userId);
    const result = await this.repository.listForUser(userId, userRole);

    return result.items.map((notif) => {
      const isRead = notif.reads.length > 0;
      const { reads, ...rest } = notif;
      return {
        ...rest,
        isRead,
      };
    });
  }

  static async markAsRead(notificationId: string, userId: string) {
    return this.repository.upsertRead(notificationId, userId);
  }

  static async markAllAsRead(userId: string) {
    const userRole = await this.repository.getUserRole(userId);
    const unreadIds = await this.repository.listUnreadIds(userId, userRole);

    if (unreadIds.length > 0) {
      await this.repository.createManyReads(unreadIds, userId);
    }
    return { success: true };
  }

  static async create(
    data: CreateNotificationInput,
    repo: INotificationRepository = this.repository,
    sseNotifier: (notification: any, targetUserIds?: string[]) => void = SseManager.notifyUsers.bind(SseManager)
  ) {
    const normalizedRoles: string[] = Array.isArray(data.targetRoles)
      ? [...data.targetRoles]
      : data.targetRole
      ? [data.targetRole]
      : [];

    const normalizedSenderId =
      data.senderId && String(data.senderId).trim().length > 0 ? data.senderId : null;

    const notification = await repo.create({
      title: data.title,
      message: data.message,
      type: data.type || "INFO",
      targetUserId: data.targetUserId || null,
      targetRoles: normalizedRoles,
      isGlobal: data.isGlobal || false,
      senderId: normalizedSenderId,
      actionUrl: data.actionUrl ?? null,
      attachmentUrl: data.attachmentUrl ?? null,
      attachmentType: data.attachmentType ?? null,
    });

    let targetUserIds: string[] | undefined;

    if (!notification.isGlobal) {
      targetUserIds = [];
      if (notification.targetUserId) {
        targetUserIds.push(notification.targetUserId);
      }
      if (notification.targetRoles.length > 0) {
        const roleUserIds = await repo.findUserIdsByRoles(notification.targetRoles);
        roleUserIds.forEach((id) => targetUserIds!.push(id));
      }
      targetUserIds = Array.from(new Set(targetUserIds));
    }

    sseNotifier(notification, targetUserIds);
    return notification;
  }

  static async listSent(senderId: string, isAdmin: boolean) {
    const result = await this.repository.listSent(senderId, isAdmin);
    return result.items;
  }

  static async delete(id: string) {
    return this.repository.delete(id);
  }
}
