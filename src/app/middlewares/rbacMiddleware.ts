import type { Response, NextFunction } from "express";
import type { UserRole } from "@prisma/client";
import type { CustomRequest } from "./authMiddleware";
import PrismaSinglentonConnection from "../../infrastructure/database/prisma/prismaSinglentonConnecion";
import { isWithinAccessSchedule } from "../validators/accessScheduleHelper";

const prisma = PrismaSinglentonConnection.getConnection();

export type PermissionLevel = "none" | "view" | "editor" | "full";
export type ModuleKey =
  | "agenda"
  | "posts"
  | "banners"
  | "tags"
  | "users"
  | "materials"
  | "submissions"
  | "notifications"
  | "logs";

const LEVEL_WEIGHT: Record<PermissionLevel, number> = {
  none: 0,
  view: 1,
  editor: 2,
  full: 3,
};

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Record<ModuleKey, PermissionLevel>> = {
  ADMIN: {
    agenda: "full",
    posts: "full",
    banners: "full",
    tags: "full",
    users: "full",
    materials: "full",
    submissions: "full",
    notifications: "full",
    logs: "view",
  },
  TI: {
    agenda: "full",
    posts: "full",
    banners: "full",
    tags: "full",
    users: "full",
    materials: "full",
    submissions: "full",
    notifications: "full",
    logs: "view",
  },
  COORDENACAO: {
    agenda: "full",
    posts: "full",
    banners: "full",
    tags: "full",
    users: "view",
    materials: "full",
    submissions: "editor",
    notifications: "editor",
    logs: "none",
  },
  SECRETARIA: {
    agenda: "editor",
    posts: "none",
    banners: "none",
    tags: "none",
    users: "view",
    materials: "full",
    submissions: "full",
    notifications: "editor",
    logs: "none",
  },
  PROFESSOR: {
    agenda: "none",
    posts: "editor",
    banners: "none",
    tags: "none",
    users: "none",
    materials: "none",
    submissions: "none",
    notifications: "view",
    logs: "none",
  },
};

function validateAccountAndSchedule(req: CustomRequest, res: Response): UserRole | null {
  if (!req.user) {
    res.status(401).json({ message: "Usuário não autenticado." });
    return null;
  }

  const status = String(req.user.status || "ACTIVE").toUpperCase();
  if (status === "BLOCKED" || status === "INACTIVE") {
    res.status(403).json({
      message: "Sua conta está inativa ou bloqueada.",
      code: "ACCOUNT_INACTIVE",
    });
    return null;
  }

  const userRole = String(req.user.role || "").toUpperCase() as UserRole;
  const scheduleCheck = isWithinAccessSchedule(req.user.accessSchedule, userRole);
  if (!scheduleCheck.allowed) {
    res.status(403).json({
      message: scheduleCheck.reason || "Acesso bloqueado fora do horário permitido.",
      code: "OUTSIDE_ACCESS_SCHEDULE",
    });
    return null;
  }

  return userRole;
}

export function resolveEffectivePermission(
  userRole: UserRole,
  moduleKey: string,
  explicitLevel?: string | null
): PermissionLevel {
  if (explicitLevel && explicitLevel in LEVEL_WEIGHT) {
    return explicitLevel as PermissionLevel;
  }
  const roleDefaults = DEFAULT_ROLE_PERMISSIONS[userRole];
  return roleDefaults?.[moduleKey as ModuleKey] ?? "none";
}

/**
 * Exige que o usuário ativo esteja dentro da lista explícita de roles permitidas
 * (sem bypass cego para ADMIN) e dentro da janela de horário da conta.
 */
export const requireRoles = (...allowedRoles: UserRole[]) => {
  return (req: CustomRequest, res: Response, next: NextFunction) => {
    const userRole = validateAccountAndSchedule(req, res);
    if (!userRole) return;

    if (allowedRoles.includes(userRole)) {
      return next();
    }

    return res.status(403).json({
      message: "Acesso negado: perfil sem permissão para executar esta operação.",
      code: "FORBIDDEN_ROLE",
    });
  };
};

/**
 * Exige nível mínimo de permissão modular (`view` < `editor` < `full`).
 * Respeita revogações/customizações explícitas em `user_permissions` inclusive para ADMIN e TI.
 */
export const requirePermission = (
  moduleKey: string,
  minLevel: Exclude<PermissionLevel, "none"> = "view",
  findPermission?: (userId: string, moduleKey: string) => Promise<{ level: string } | null>
) => {
  const lookupPermission =
    findPermission ??
    ((userId: string, key: string) =>
      prisma.userPermission.findUnique({
        where: {
          userId_moduleKey: {
            userId,
            moduleKey: key,
          },
        },
      }));

  return async (req: CustomRequest, res: Response, next: NextFunction) => {
    const userRole = validateAccountAndSchedule(req, res);
    if (!userRole) return;

    try {
      const record = await lookupPermission(req.user.id, moduleKey);
      const effectiveLevel = resolveEffectivePermission(
        userRole,
        moduleKey,
        record?.level?.toLowerCase()
      );

      if (effectiveLevel === "none") {
        return res.status(403).json({
          message: `Acesso negado: sem permissão para o módulo ${moduleKey}.`,
          code: "FORBIDDEN_MODULE",
        });
      }

      if (LEVEL_WEIGHT[effectiveLevel] < LEVEL_WEIGHT[minLevel]) {
        return res.status(403).json({
          message: `Acesso negado: permissão insuficiente para modificação no módulo ${moduleKey}.`,
          code: "INSUFFICIENT_LEVEL",
        });
      }

      return next();
    } catch {
      return res.status(500).json({ message: "Erro ao validar permissões do usuário." });
    }
  };
};

/**
 * Middleware composto: prioriza concessão/revogação explícita em `user_permissions`
 * e usa `allowedRoles` + defaults do cargo como fallback quando não houver override.
 */
export const requireScope = (
  moduleKey: ModuleKey,
  minLevel: Exclude<PermissionLevel, "none">,
  allowedRoles: UserRole[],
  findPermission?: (userId: string, moduleKey: string) => Promise<{ level: string } | null>
) => {
  const lookupPermission =
    findPermission ??
    ((userId: string, key: string) =>
      prisma.userPermission.findUnique({
        where: {
          userId_moduleKey: {
            userId,
            moduleKey: key,
          },
        },
      }));

  return [
    async (req: CustomRequest, res: Response, next: NextFunction) => {
      const userRole = validateAccountAndSchedule(req, res);
      if (!userRole) return;

      try {
        const record = await lookupPermission(req.user.id, moduleKey);
        const explicit = record?.level?.toLowerCase();

        if (explicit && explicit in LEVEL_WEIGHT) {
          if (explicit === "none") {
            return res.status(403).json({
              message: `Acesso negado: sem permissão para o módulo ${moduleKey}.`,
              code: "FORBIDDEN_MODULE",
            });
          }

          if (LEVEL_WEIGHT[explicit as PermissionLevel] < LEVEL_WEIGHT[minLevel]) {
            return res.status(403).json({
              message: `Acesso negado: permissão insuficiente para modificação no módulo ${moduleKey}.`,
              code: "INSUFFICIENT_LEVEL",
            });
          }

          return next();
        }

        if (!allowedRoles.includes(userRole)) {
          return res.status(403).json({
            message: "Acesso negado: perfil sem permissão para executar esta operação.",
            code: "FORBIDDEN_ROLE",
          });
        }

        const effectiveLevel = resolveEffectivePermission(userRole, moduleKey, undefined);
        if (effectiveLevel === "none") {
          return res.status(403).json({
            message: `Acesso negado: sem permissão para o módulo ${moduleKey}.`,
            code: "FORBIDDEN_MODULE",
          });
        }

        if (LEVEL_WEIGHT[effectiveLevel] < LEVEL_WEIGHT[minLevel]) {
          return res.status(403).json({
            message: `Acesso negado: permissão insuficiente para modificação no módulo ${moduleKey}.`,
            code: "INSUFFICIENT_LEVEL",
          });
        }

        return next();
      } catch {
        return res.status(500).json({ message: "Erro ao validar permissões do usuário." });
      }
    },
  ];
};
