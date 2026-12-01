import type { Request, Response } from "express";
import type UserDeleterService from "./userDeleterService";
import UserDeleterServiceImpl from "./userDeleterServiceImpl";
import PrismaSinglentonConnection from "../../../../infrastructure/database/prisma/prismaSinglentonConnecion";
import { AuditLogService } from "../../../services/AuditLogService";
import {
  assertCanModifyUser,
  assertNotLastActiveAdmin,
  GovernanceError,
} from "../../../validators/userGovernanceHelper";

export default class UserDeleterController {
  private service: UserDeleterService;
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  public constructor() {
    this.service = new UserDeleterServiceImpl();
  }

  public async delete(req: Request, res: Response) {
    try {
      const id = String(req.params.id || "");
      if (!id) {
        return res.status(400).json({ message: "ID do usuário é obrigatório." });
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
        isDelete: true,
      });

      await assertNotLastActiveAdmin(
        this.prisma,
        id,
        String(targetUser.role || "PROFESSOR"),
        undefined,
        undefined,
        true
      );

      const success = await this.service.delete(id);
      if (!success) {
        return res.status(404).json({ message: "Usuário não encontrado ou erro ao excluir." });
      }

      if (actor?.id) {
        await AuditLogService.log({
          userId: actor.id,
          action: "DELETE_USER",
          module: "USERS",
          details: `Usuário ID ${id} excluído.`,
          ipAddress: req.ip,
        });
      }

      return res.status(200).json({ message: "Usuário excluído com sucesso!" });
    } catch (e: any) {
      if (e instanceof GovernanceError) {
        return res.status(e.statusCode).json({ message: e.message });
      }
      return res.status(500).json({ message: e.message || "Erro ao excluir usuário." });
    }
  }
}
