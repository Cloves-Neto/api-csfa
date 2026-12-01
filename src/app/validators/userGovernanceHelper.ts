import type PrismaSinglentonConnection from "../../infrastructure/database/prisma/prismaSinglentonConnecion";

export class GovernanceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "GovernanceError";
  }
}

export function assertCanCreateUser(actorRole: string | undefined, targetRole: string | undefined) {
  const actor = String(actorRole || "").toUpperCase();
  const target = String(targetRole || "PROFESSOR").toUpperCase();

  if (actor !== "ADMIN" && target === "ADMIN") {
    throw new GovernanceError(403, "Apenas um Administrador Geral (ADMIN) pode criar contas com perfil ADMIN.");
  }
}

export function assertCanModifyUser(params: {
  actorId: string;
  actorRole: string;
  targetId: string;
  currentTargetRole: string;
  nextRole?: string | undefined;
  nextStatus?: string | undefined;
  isDelete?: boolean;
}) {
  const actor = String(params.actorRole || "").toUpperCase();
  const currentRole = String(params.currentTargetRole || "PROFESSOR").toUpperCase();
  const nextRole = params.nextRole ? String(params.nextRole).toUpperCase() : undefined;
  const nextStatus = params.nextStatus ? String(params.nextStatus).toUpperCase() : undefined;

  if (params.actorId === params.targetId) {
    if (params.isDelete) {
      throw new GovernanceError(400, "Você não pode excluir sua própria conta.");
    }
    if (nextStatus && nextStatus !== "ACTIVE") {
      throw new GovernanceError(400, "Você não pode bloquear ou inativar sua própria conta.");
    }
    if (nextRole && nextRole !== currentRole) {
      throw new GovernanceError(403, "Você não pode alterar seu próprio perfil de acesso.");
    }
  }

  if (actor !== "ADMIN") {
    if (currentRole === "ADMIN") {
      throw new GovernanceError(403, "Apenas um Administrador Geral (ADMIN) pode alterar contas ADMIN.");
    }
    if (nextRole === "ADMIN") {
      throw new GovernanceError(403, "Apenas um Administrador Geral (ADMIN) pode promover usuários para ADMIN.");
    }
  }
}

export async function assertNotLastActiveAdmin(
  prisma: ReturnType<typeof PrismaSinglentonConnection.getConnection>,
  targetId: string,
  currentTargetRole: string,
  nextRole?: string | undefined,
  nextStatus?: string | undefined,
  isDelete?: boolean
) {
  const isCurrentAdmin = String(currentTargetRole).toUpperCase() === "ADMIN";
  if (!isCurrentAdmin) return;

  const removesAdminPower =
    Boolean(isDelete) ||
    (nextRole !== undefined && String(nextRole).toUpperCase() !== "ADMIN") ||
    (nextStatus !== undefined && String(nextStatus).toUpperCase() !== "ACTIVE");

  if (!removesAdminPower) return;

  const remainingActiveAdmins = await prisma.user.count({
    where: {
      role: "ADMIN",
      status: "ACTIVE",
      id: { not: targetId },
    },
  });

  if (remainingActiveAdmins === 0) {
    throw new GovernanceError(
      400,
      "Não é possível remover ou desativar o último Administrador Geral ativo do sistema."
    );
  }
}
