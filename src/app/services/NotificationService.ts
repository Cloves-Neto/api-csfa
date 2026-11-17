import PrismaSinglentonConnection from "../../infrastructure/database/prisma/prismaSinglentonConnecion";
import { SseManager } from "./SseManager";

export class NotificationService {
    private static readonly prisma = PrismaSinglentonConnection.getConnection();

    static async listForUser(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { role: true },
        });
        const userRole = user?.role || "PROFESSOR";

        const notifications = await this.prisma.notification.findMany({
            where: {
                OR: [
                    { targetUserId: userId },
                    { targetRoles: { has: userRole } },
                    { isGlobal: true },
                ],
            },
            orderBy: { createdAt: "desc" },
            take: 50,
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
                    select: { id: true }
                }
            },
        });

        return notifications.map(notif => {
            const isRead = notif.reads.length > 0;
            const { reads, ...rest } = notif;
            return {
                ...rest,
                isRead
            };
        });
    }

    static async markAsRead(notificationId: string, userId: string) {
        return await this.prisma.notificationRead.upsert({
            where: {
                notificationId_userId: { notificationId, userId }
            },
            update: {},
            create: {
                notificationId,
                userId
            }
        });
    }

    static async markAllAsRead(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { role: true },
        });
        const userRole = user?.role || "PROFESSOR";

        const unreadNotifs = await this.prisma.notification.findMany({
            where: {
                OR: [
                    { targetUserId: userId },
                    { targetRoles: { has: userRole } },
                    { isGlobal: true },
                ],
                NOT: {
                    reads: {
                        some: { userId }
                    }
                }
            },
            select: { id: true }
        });

        if (unreadNotifs.length > 0) {
            await this.prisma.notificationRead.createMany({
                data: unreadNotifs.map(n => ({
                    notificationId: n.id,
                    userId
                })),
                skipDuplicates: true,
            });
        }
        return { success: true };
    }

    static async create(data: {
        title: string;
        message: string;
        type?: "INFO" | "WARNING" | "SUCCESS" | "DANGER";
        targetUserId?: string | null;
        targetRoles?: string[];
        targetRole?: string | null;
        isGlobal?: boolean;
        senderId?: string | null;
        actionUrl?: string;
        attachmentUrl?: string;
        attachmentType?: string;
    }) {
        const normalizedRoles: string[] = Array.isArray(data.targetRoles)
            ? [...data.targetRoles]
            : data.targetRole
            ? [data.targetRole]
            : [];

        const normalizedSenderId = data.senderId && String(data.senderId).trim().length > 0
            ? data.senderId
            : null;

        const notification = await this.prisma.notification.create({
            data: {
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
            },
            include: {
                sender: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                    },
                }
            }
        });

        // Resolve target users for SSE
        let targetUserIds: string[] | undefined;

        if (!notification.isGlobal) {
            targetUserIds = [];
            if (notification.targetUserId) {
                targetUserIds.push(notification.targetUserId);
            }
            if (notification.targetRoles.length > 0) {
                // Find all users with these roles
                const users = await this.prisma.user.findMany({
                    where: { role: { in: notification.targetRoles as any[] } },
                    select: { id: true }
                });
                users.forEach(u => targetUserIds!.push(u.id));
            }
            // deduplicate
            targetUserIds = Array.from(new Set(targetUserIds));
        }

        // Emit SSE event
        SseManager.notifyUsers(notification, targetUserIds);

        return notification;
    }

    static async listSent(senderId: string, isAdmin: boolean) {
        const where = isAdmin ? {} : { senderId };
        return await this.prisma.notification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 100,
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
        });
    }

    static async delete(id: string) {
        return await this.prisma.notification.delete({
            where: { id }
        });
    }
}
