import type { Request, Response } from "express";
import type UserUpdaterService from "./userUpdaterService";
import UserUpdaterServiceImpl from "./userUpdaterServiceImpl";
import PrismaSinglentonConnection from "../../../../infrastructure/database/prisma/prismaSinglentonConnecion";
import { AuditLogService } from "../../../services/AuditLogService";
import {
  assertCanModifyUser,
  assertNotLastActiveAdmin,
  GovernanceError,
} from "../../../validators/userGovernanceHelper";

export default class UserUpdaterController {
  private service: UserUpdaterService;
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  public constructor() {
    this.service = new UserUpdaterServiceImpl();
  }

  public async update(req: Request, res: Response) {
    try {
      const id = String(req.params.id || "");
      if (!id) {
        return res.status(400).json({ message: "ID do usuário é obrigatório." });
      }

      const actor = (req as any).user;
      const targetUser = await this.prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true, status: true },
      });
      if (!targetUser) {
        return res.status(404).json({ message: "Usuário não encontrado." });
      }

      const {
        firstName,
        lastName,
        email,
        password,
        role,
        status,
        accessSchedule,
        imageUrl,
        permissions,
        coordinatorId,
      } = req.body;

      assertCanModifyUser({
        actorId: String(actor?.id || ""),
        actorRole: String(actor?.role || ""),
        targetId: id,
        currentTargetRole: String(targetUser.role || "PROFESSOR"),
        nextRole: role,
        nextStatus: status,
      });

      await assertNotLastActiveAdmin(
        this.prisma,
        id,
        String(targetUser.role || "PROFESSOR"),
        role,
        status
      );

      const updatePayload: any = {
        firstName,
        lastName,
        email,
        password,
        role,
        status,
        accessSchedule,
        imageUrl,
        permissions,
      };

      if (coordinatorId !== undefined) {
        updatePayload.coordinatorId = coordinatorId;
      }

      const updatedUser = await this.service.update(id, updatePayload);

      if (actor?.id) {
        await AuditLogService.log({
          userId: actor.id,
          action: "UPDATE_USER",
          module: "USERS",
          details: `Usuário ID ${id} atualizado.`,
          ipAddress: req.ip,
        });
      }

      return res.status(200).json({
        message: "Usuário atualizado com sucesso!",
        data: updatedUser,
      });
    } catch (e: any) {
      if (e instanceof GovernanceError) {
        return res.status(e.statusCode).json({ message: e.message });
      }
      const statusCode = e.message?.includes("não encontrado") ? 404 : 500;
      return res.status(statusCode).json({ message: e.message || "Erro ao atualizar usuário." });
    }
  }

  public async updateStatus(req: Request, res: Response) {
    try {
      const id = String(req.params.id || "");
      const { status } = req.body;

      if (!id || !status) {
        return res.status(400).json({ message: "ID e status são obrigatórios." });
      }

      const actor = (req as any).user;
      const targetUser = await this.prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!targetUser) {
        return res.status(404).json({ message: "Usuário não encontrado." });
      }

      assertCanModifyUser({
        actorId: String(actor?.id || ""),
        actorRole: String(actor?.role || ""),
        targetId: id,
        currentTargetRole: String(targetUser.role || "PROFESSOR"),
        nextStatus: status,
      });

      await assertNotLastActiveAdmin(
        this.prisma,
        id,
        String(targetUser.role || "PROFESSOR"),
        undefined,
        status
      );

      const updatedUser = await this.service.updateStatus(id, status);
      if (!updatedUser) {
        return res.status(404).json({ message: "Usuário não encontrado ou erro ao alterar status." });
      }

      if (actor?.id) {
        await AuditLogService.log({
          userId: actor.id,
          action: "UPDATE_USER_STATUS",
          module: "USERS",
          details: `Status do usuário ID ${id} alterado para ${status}.`,
          ipAddress: req.ip,
        });
      }

      return res.status(200).json({
        message: `Status do usuário atualizado para ${status}.`,
        data: updatedUser,
      });
    } catch (e: any) {
      if (e instanceof GovernanceError) {
        return res.status(e.statusCode).json({ message: e.message });
      }
      return res.status(500).json({ message: e.message || "Erro ao atualizar status." });
    }
  }
}
