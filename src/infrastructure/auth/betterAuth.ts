import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import bcrypt from "bcrypt";
import PrismaSinglentonConnection from "../database/prisma/prismaSinglentonConnecion";
import NodemailerEmailProvider from "../email/NodemailerEmailProvider";
import { isWithinAccessSchedule } from "../../app/validators/accessScheduleHelper";

const DEFAULT_SECRET = "csfa_super_secret_jwt_key_dev_2026_x89a0b";

const DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:4000",
  "https://cms.colsaofrancisco.com.br",
  "https://colsaofrancisco.com.br",
  "https://www.colsaofrancisco.com.br",
];

/**
 * Resolve origens confiáveis para CORS e proteção CSRF/Origin do BetterAuth.
 */
export function resolveTrustedOrigins(): string[] {
  const raw = [
    process.env.TRUSTED_ORIGINS,
    process.env.FRONTEND_URL,
    ...DEFAULT_ORIGINS,
  ]
    .filter(Boolean)
    .join(",");

  return Array.from(
    new Set(
      raw
        .split(",")
        .map((item) => item.trim().replace(/\/+$/, ""))
        .filter(Boolean)
    )
  );
}

const prisma = PrismaSinglentonConnection.getConnection();
const emailProvider = new NodemailerEmailProvider();

const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
}
if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
  };
}

const cookieDomain = process.env.COOKIE_DOMAIN?.trim();

export const auth = betterAuth({
  appName: "CSFA",
  baseURL: process.env.BETTER_AUTH_URL || process.env.API_PUBLIC_URL || "http://localhost:8080",
  basePath: "/api/auth",
  secret: process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET || DEFAULT_SECRET,
  trustedOrigins: resolveTrustedOrigins(),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    password: {
      hash: async (password) => bcrypt.hash(password, 10),
      verify: async ({ hash, password }) => bcrypt.compare(password, hash),
    },
    sendResetPassword: async ({ user, url, token }) => {
      const cmsBase = (process.env.FRONTEND_URL || "http://localhost:3000").split(",")[0]?.trim() || "http://localhost:3000";
      const resetLink = url || `${cmsBase}/reset-password?token=${encodeURIComponent(token)}`;
      await emailProvider.sendMail(
        user.email,
        "Redefinição de Senha - CSFA",
        `<p>Olá ${user.name || user.email},</p><p>Clique no link abaixo para redefinir sua senha:</p><p><a href="${resetLink}">${resetLink}</a></p>`
      );
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await emailProvider.sendMail(
        user.email,
        "Verifique seu e-mail - CSFA",
        `<p>Olá ${user.name || user.email},</p><p>Confirme seu e-mail acessando o link abaixo:</p><p><a href="${url}">${url}</a></p>`
      );
    },
  },
  ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
  user: {
    additionalFields: {
      firstName: { type: "string", required: false },
      lastName: { type: "string", required: false },
      role: { type: "string", required: false, defaultValue: "PROFESSOR", input: false },
      status: { type: "string", required: false, defaultValue: "ACTIVE", input: false },
      accessSchedule: { type: "string", required: false, defaultValue: "FULL", input: false },
      imageUrl: { type: "string", required: false },
      coordinatorId: { type: "string", required: false, input: false },
    },
    validateUserInfo: async ({ user, source }) => {
      if (source.action !== "create-user") return;
      const requireInstitutional = process.env.REQUIRE_INSTITUTIONAL_EMAIL === "true";
      if (!requireInstitutional) return;

      const email = String(user.email || "").toLowerCase();
      const allowed = email.endsWith("@colsaofrancisco.com.br") || email.endsWith("@colsaofranciso.com.br");
      if (!allowed) {
        return {
          error: "INSTITUTIONAL_EMAIL_REQUIRED",
          errorDescription: "Apenas e-mails institucionais @colsaofrancisco.com.br são permitidos.",
        };
      }
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { status: true, accessSchedule: true, role: true },
          });
          if (!user || user.status === "BLOCKED" || user.status === "INACTIVE") {
            return false;
          }
          const scheduleCheck = isWithinAccessSchedule(user.accessSchedule, user.role || undefined);
          if (!scheduleCheck.allowed) {
            return false;
          }
        },
      },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ...(cookieDomain
      ? {
          crossSubDomainCookies: {
            enabled: true,
            domain: cookieDomain,
          },
        }
      : {}),
    database: {
      generateId: "uuid",
    },
  },
});

export type BetterAuthInstance = typeof auth;
