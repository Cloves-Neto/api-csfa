import type { Response } from "express";
import { z } from "zod";
import type { CustomRequest } from "../../middlewares/authMiddleware";
import { SseManager } from "../../services/SseManager";
import { validateSchema } from "../../validators/zodHelper";
import { NotificationUseCaseImpl, type INotificationUseCase } from "./notificationUseCase";

const createNotificationSchema = z.object({
  title: z.string({ message: "Título e mensagem são obrigatórios." }).trim().min(1, "Título e mensagem são obrigatórios."),
  message: z.string({ message: "Título e mensagem são obrigatórios." }).trim().min(1, "Título e mensagem são obrigatórios."),
  type: z.enum(["INFO", "WARNING", "SUCCESS", "DANGER"]).optional(),
  targetUserId: z.string().nullable().optional(),
  targetRoles: z.union([z.array(z.string()), z.string()]).optional(),
  isGlobal: z.boolean().optional(),
  actionUrl: z.string().optional(),
  attachmentUrl: z.string().optional(),
  attachmentType: z.string().optional(),
});

export class NotificationController {
  constructor(private readonly useCase: INotificationUseCase = new NotificationUseCaseImpl()) {}

  stream(req: CustomRequest, res: Response) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    SseManager.addClient(req.user.id, res);
  }

  async list(req: CustomRequest, res: Response) {
    try {
      const { page, limit } = req.query;
      const result = await this.useCase.listForUser(req.user.id, {
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      });
      return res.json({ data: result.items, meta: result.meta });
    } catch {
      return res.status(500).json({ message: "Erro ao buscar notificações." });
    }
  }

  async markAsRead(req: CustomRequest, res: Response) {
    try {
      const id = String(req.params.id);
      await this.useCase.markAsRead(id, req.user.id);
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ message: "Erro ao atualizar notificação." });
    }
  }

  async markAllAsRead(req: CustomRequest, res: Response) {
    try {
      const result = await this.useCase.markAllAsRead(req.user.id);
      return res.json(result);
    } catch {
      return res.status(500).json({ message: "Erro ao atualizar notificações." });
    }
  }

  async listHistory(req: CustomRequest, res: Response) {
    try {
      const { page, limit } = req.query;
      const isAdmin = req.user.role === "ADMIN" || req.user.role === "TI";
      const result = await this.useCase.listSent(req.user.id, isAdmin, {
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      });
      return res.json({ data: result.items, meta: result.meta });
    } catch {
      return res.status(500).json({ message: "Erro ao buscar histórico de notificações." });
    }
  }

  async create(req: CustomRequest, res: Response) {
    try {
      const parsed = validateSchema(createNotificationSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const rawTargetRoles = parsed.data.targetRoles;
      const targetRoles = Array.isArray(rawTargetRoles)
        ? rawTargetRoles
        : rawTargetRoles
        ? [rawTargetRoles]
        : [];

      const notification = await this.useCase.create({
        title: parsed.data.title,
        message: parsed.data.message,
        type: parsed.data.type,
        targetUserId: parsed.data.targetUserId ?? null,
        targetRoles,
        isGlobal: parsed.data.isGlobal ?? false,
        senderId: req.user.id,
        actionUrl: parsed.data.actionUrl,
        attachmentUrl: parsed.data.attachmentUrl,
        attachmentType: parsed.data.attachmentType,
        ipAddress: req.ip,
      });

      return res.status(201).json(notification);
    } catch {
      return res.status(500).json({ message: "Erro ao criar notificação." });
    }
  }

  async delete(req: CustomRequest, res: Response) {
    try {
      const id = String(req.params.id);
      const result = await this.useCase.delete(id, req.user.id, req.ip);
      return res.json(result);
    } catch {
      return res.status(500).json({ message: "Erro ao excluir notificação." });
    }
  }
}

export const notificationController = new NotificationController();
