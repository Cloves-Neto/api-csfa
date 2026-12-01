import type { Request, Response, NextFunction } from "express";
import type { IncomingHttpHeaders } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import jwt from "jsonwebtoken";
import { auth } from "../../infrastructure/auth/betterAuth";
import { isWithinAccessSchedule } from "../validators/accessScheduleHelper";

export interface JwtUserPayload {
  id: string;
  email: string;
  role: string;
  firstName?: string | undefined;
  lastName?: string | null | undefined;
  status?: string | undefined;
  accessSchedule?: string | undefined;
  imageUrl?: string | null | undefined;
  [key: string]: any;
}

export interface CustomRequest extends Request {
  user?: JwtUserPayload | any;
  session?: Record<string, any> | undefined;
}

const DEFAULT_JWT_SECRET = "csfa_super_secret_jwt_key_dev_2026_x89a0b";

export type SessionResolver = (headers: IncomingHttpHeaders) => Promise<{
  user: Record<string, any>;
  session: Record<string, any>;
} | null>;

const defaultSessionResolver: SessionResolver = async (headers) => {
  return (await auth.api.getSession({ headers: fromNodeHeaders(headers) })) as any;
};

function mapSessionUser(user: Record<string, any>): JwtUserPayload {
  return {
    id: String(user.id),
    email: String(user.email),
    role: String(user.role || "PROFESSOR"),
    firstName: user.firstName || (typeof user.name === "string" ? user.name.split(" ")[0] : undefined),
    lastName: user.lastName ?? null,
    status: user.status ? String(user.status) : "ACTIVE",
    accessSchedule: user.accessSchedule ? String(user.accessSchedule) : "FULL",
    imageUrl: user.imageUrl ?? user.image ?? null,
  };
}

function extractBearerToken(req: Request): string | null {
  let authHeader = req.headers.authorization;

  if (!authHeader && req.query.token) {
    authHeader = `Bearer ${req.query.token}`;
  }

  if (!authHeader) return null;

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
    return null;
  }

  return parts[1];
}

export function createAuthMiddleware(getSession: SessionResolver = defaultSessionResolver) {
  return async (req: CustomRequest, res: Response, next: NextFunction) => {
    try {
      const sessionData = await getSession(req.headers);
      if (sessionData?.user) {
        if (sessionData.user.status === "BLOCKED" || sessionData.user.status === "INACTIVE") {
          return res.status(403).json({
            message: "Sua conta está inativa ou bloqueada.",
            code: "ACCOUNT_INACTIVE",
          });
        }
        const scheduleCheck = isWithinAccessSchedule(sessionData.user.accessSchedule, sessionData.user.role);
        if (!scheduleCheck.allowed) {
          return res.status(403).json({
            message: scheduleCheck.reason || "Acesso bloqueado fora do horário permitido.",
            code: "OUTSIDE_ACCESS_SCHEDULE",
          });
        }
        req.user = mapSessionUser(sessionData.user);
        req.session = sessionData.session;
        return next();
      }
    } catch {
      // Continua para validação Bearer caso ocorra falha ao inspecionar sessão por cookie
    }

    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ message: "Sessão ou token não fornecido." });
    }

    const jwtSecret = String(process.env.JWT_SECRET || DEFAULT_JWT_SECRET);

    try {
      const decoded = jwt.verify(token, jwtSecret);
      req.user = decoded;
      return next();
    } catch {
      return res.status(401).json({ message: "Token inválido ou expirado." });
    }
  };
}

export function createOptionalAuthMiddleware(getSession: SessionResolver = defaultSessionResolver) {
  return async (req: CustomRequest, _res: Response, next: NextFunction) => {
    try {
      const sessionData = await getSession(req.headers);
      if (sessionData?.user && sessionData.user.status !== "BLOCKED" && sessionData.user.status !== "INACTIVE") {
        req.user = mapSessionUser(sessionData.user);
        req.session = sessionData.session;
        return next();
      }
    } catch {
      // Ignora erro de sessão em rota opcional
    }

    const token = extractBearerToken(req);
    if (!token) {
      return next();
    }

    const jwtSecret = String(process.env.JWT_SECRET || DEFAULT_JWT_SECRET);
    try {
      const decoded = jwt.verify(token, jwtSecret);
      req.user = decoded;
    } catch {
      // Ignora token inválido no middleware opcional
    }
    return next();
  };
}

export const authMiddleware = createAuthMiddleware();
export const optionalAuthMiddleware = createOptionalAuthMiddleware();
