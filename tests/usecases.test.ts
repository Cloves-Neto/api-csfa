import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import LoginServiceImpl from "../src/app/usecases/auth/login/loginServiceImpl";
import LoginController from "../src/app/usecases/auth/login/loginController";
import { requireRoles, requirePermission, requireScope } from "../src/app/middlewares/rbacMiddleware";
import { createAuthMiddleware } from "../src/app/middlewares/authMiddleware";
import { auth, resolveTrustedOrigins } from "../src/infrastructure/auth/betterAuth";
import { isWithinAccessSchedule } from "../src/app/validators/accessScheduleHelper";
import { assertCanCreateUser, assertCanModifyUser, GovernanceError } from "../src/app/validators/userGovernanceHelper";
import { sanitizeRichHtml } from "../src/app/validators/htmlSanitizer";
import { validateFileSignature } from "../src/app/validators/magicBytesValidator";
import PostCreatorServiceImpl from "../src/app/usecases/post/creator/postCreatorServiceImpl";
import PostUpdaterController from "../src/app/usecases/post/updater/postUpdaterController";
import PostGetterController from "../src/app/usecases/post/getter/postGetterController";
import BannerCreatorServiceImpl from "../src/app/usecases/banner/creator/bannerCreatorServiceImpl";
import DashboardGetterServiceImpl from "../src/app/usecases/dashboard/getter/dashboardGetterServiceImpl";
import RegisterController from "../src/app/usecases/auth/register/registerController";
import ResetPasswordController from "../src/app/usecases/auth/reset/resetPasswordController";
import { SubmissionUseCaseImpl } from "../src/app/usecases/submission/submissionUseCase";
import { SubmissionController } from "../src/app/usecases/submission/submissionController";
import { SseManager } from "../src/app/services/SseManager";
import type { IAuditLogRepository } from "../src/app/repositories/log/auditLogRepository";
import type { ISubmissionRepository } from "../src/app/repositories/submission/submissionRepository";

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("Auth UseCase & Controller (DI + Zod)", () => {
  it("deve autenticar usuário ativo e omitir senha da resposta", async () => {
    const passwordHash = await bcrypt.hash("csfa@123", 4);
    const service = new LoginServiceImpl({
      getUserByEmail: async () =>
        ({
          id: "u1",
          email: "admin@colsaofrancisco.com.br",
          password: passwordHash,
          firstName: "Admin",
          lastName: "CSFA",
          role: "ADMIN",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        }) as any,
    });

    const result = await service.login("admin@colsaofrancisco.com.br", "csfa@123");
    assert.ok(result);
    assert.ok(result.token.length > 10);
    assert.equal(result.user.email, "admin@colsaofrancisco.com.br");
    assert.equal("password" in result.user, false);
  });

  it("deve bloquear usuário com status BLOCKED", async () => {
    const passwordHash = await bcrypt.hash("csfa@123", 4);
    const service = new LoginServiceImpl({
      getUserByEmail: async () =>
        ({
          id: "u2",
          email: "prof@colsaofrancisco.com.br",
          password: passwordHash,
          role: "PROFESSOR",
          status: "BLOCKED",
          emailVerifiedAt: new Date(),
        }) as any,
    });

    await assert.rejects(() => service.login("prof@colsaofrancisco.com.br", "csfa@123"), /inativa ou bloqueada/);
  });

  it("deve retornar HTTP 400 via Zod quando email ou senha estiverem ausentes", async () => {
    const controller = new LoginController({ login: async () => null });
    const req: any = { body: { email: "", password: "" } };
    const res = createMockRes();

    await controller.login(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /obrigatórios/);
  });
});

describe("RBAC Middlewares, Escopos, Horário e Governança", () => {
  it("ADMIN NÃO deve ter bypass cego em requireRoles quando ADMIN não estiver listado", () => {
    const mw = requireRoles("TI");
    const req: any = { user: { id: "u1", role: "ADMIN", status: "ACTIVE", accessSchedule: "FULL" } };
    const res = createMockRes();
    let called = false;

    mw(req, res, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "FORBIDDEN_ROLE");
  });

  it("ADMIN deve ser bloqueado por requirePermission se tiver revogação explícita (level: 'none')", async () => {
    const mw = requirePermission("posts", "view", async () => ({ level: "none" }));
    const req: any = { user: { id: "u1", role: "ADMIN", status: "ACTIVE", accessSchedule: "FULL" } };
    const res = createMockRes();
    let called = false;

    await mw(req, res, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "FORBIDDEN_MODULE");
  });

  it("PROFESSOR deve receber 403 FORBIDDEN_ROLE em rota restrita", () => {
    const mw = requireRoles("ADMIN", "TI");
    const req: any = { user: { id: "u2", role: "PROFESSOR", status: "ACTIVE", accessSchedule: "FULL" } };
    const res = createMockRes();
    let called = false;

    mw(req, res, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "FORBIDDEN_ROLE");
  });

  it("requirePermission deve respeitar hierarquia none < view < editor < full", async () => {
    const editorOnly = requirePermission("posts", "full", async () => ({ level: "editor" }));
    const res1 = createMockRes();
    let next1 = false;
    await editorOnly({ user: { id: "u3", role: "COORDENACAO", status: "ACTIVE" } } as any, res1, () => {
      next1 = true;
    });
    assert.equal(next1, false);
    assert.equal(res1.statusCode, 403);
    assert.equal(res1.body.code, "INSUFFICIENT_LEVEL");

    const editorPass = requirePermission("posts", "editor", async () => ({ level: "editor" }));
    const res2 = createMockRes();
    let next2 = false;
    await editorPass({ user: { id: "u3", role: "PROFESSOR", status: "ACTIVE" } } as any, res2, () => {
      next2 = true;
    });
    assert.equal(next2, true);
  });

  it("requireScope deve permitir PROFESSOR em módulo extra quando houver concessão explícita em user_permissions", async () => {
    const [mw] = requireScope("submissions", "full", ["ADMIN", "SECRETARIA"], async () => ({ level: "full" }));
    const req: any = { user: { id: "u-prof-extra", role: "PROFESSOR", status: "ACTIVE", accessSchedule: "FULL" } };
    const res = createMockRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
  });

  it("requireScope deve bloquear PROFESSOR com 403 FORBIDDEN_ROLE sem concessão explícita", async () => {
    const [mw] = requireScope("submissions", "view", ["ADMIN", "SECRETARIA"], async () => null);
    const req: any = { user: { id: "u-prof", role: "PROFESSOR", status: "ACTIVE", accessSchedule: "FULL" } };
    const res = createMockRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "FORBIDDEN_ROLE");
  });

  it("isWithinAccessSchedule deve validar horário comercial (BRT) e dias úteis", () => {
    // Terça-feira 10:00 BRT = 13:00 UTC (2026-12-01)
    const tuesdayMorning = new Date("2026-12-01T13:00:00Z");
    // Terça-feira 22:00 BRT = 2026-12-02T01:00:00Z
    const tuesdayNight = new Date("2026-12-02T01:00:00Z");
    // Domingo 10:00 BRT = 2026-12-06T13:00:00Z
    const sundayMorning = new Date("2026-12-06T13:00:00Z");

    assert.equal(isWithinAccessSchedule("FULL", "ADMIN", sundayMorning).allowed, true);
    assert.equal(isWithinAccessSchedule("BUSINESS_HOURS", "SECRETARIA", tuesdayMorning).allowed, true);
    assert.equal(isWithinAccessSchedule("BUSINESS_HOURS", "ADMIN", tuesdayNight).allowed, false);
    assert.equal(isWithinAccessSchedule("WEEKDAYS", "PROFESSOR", sundayMorning).allowed, false);
  });

  it("Governança de usuários deve impedir escalada para ADMIN por TI e auto-exclusão", () => {
    assert.throws(
      () => assertCanCreateUser("TI", "ADMIN"),
      (err: unknown) => err instanceof GovernanceError && err.statusCode === 403
    );

    assert.throws(
      () =>
        assertCanModifyUser({
          actorId: "u-admin",
          actorRole: "ADMIN",
          targetId: "u-admin",
          currentTargetRole: "ADMIN",
          isDelete: true,
        }),
      (err: unknown) => err instanceof GovernanceError && err.statusCode === 400
    );

    assert.throws(
      () =>
        assertCanModifyUser({
          actorId: "u-ti",
          actorRole: "TI",
          targetId: "u-admin",
          currentTargetRole: "ADMIN",
          nextStatus: "BLOCKED",
        }),
      (err: unknown) => err instanceof GovernanceError && err.statusCode === 403
    );
  });
});

describe("Posts UseCase (DI)", () => {
  it("deve normalizar slug e adicionar sufixo quando houver colisão", async () => {
    let createdPayload: any = null;
    const service = new PostCreatorServiceImpl(
      {
        postsGetBySlug: async (slug: string) => ({ id: "p0", slug } as any),
      },
      {
        createPost: async (data) => {
          createdPayload = data;
          return { id: "p1", ...data } as any;
        },
      }
    );

    const created = await service.create({
      title: "Feira de Ciências & Inovação",
      content: "<p>Conteúdo</p>",
      authorId: "u1",
      published: true,
    });

    assert.ok(created);
    assert.match(createdPayload.slug, /^feira-de-ciencias-inovacao-\d{4}$/);
  });

  it("PostGetterController deve forçar status published para visitantes anônimos e repassar tag/search/page/limit", async () => {
    let capturedFilters: any = null;
    const controller = new PostGetterController({
      getAll: async (filters) => {
        capturedFilters = filters;
        return { posts: [], meta: { page: 2, limit: 7, total: 14, totalPages: 2 } };
      },
      getById: async () => null,
    });

    const req: any = {
      query: { search: "robótica", tag: "Tecnologia", status: "draft", page: "2", limit: "7" },
    };
    const res = createMockRes();

    await controller.getAll(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(capturedFilters.status, "published");
    assert.equal(capturedFilters.tag, "Tecnologia");
    assert.equal(capturedFilters.search, "robótica");
    assert.equal(capturedFilters.page, 2);
    assert.equal(capturedFilters.limit, 7);
    assert.equal(res.body.meta.totalPages, 2);
  });

  it("PostUpdaterController deve bloquear PROFESSOR ao tentar editar post de outro autor (HTTP 403)", async () => {
    const controller = new PostUpdaterController(
      { update: async () => null, togglePublish: async () => null },
      { postsGetById: async () => ({ id: "p99", authorId: "outro-prof" } as any) }
    );

    const req: any = {
      params: { id: "p99" },
      body: { title: "Tentativa indevida" },
      user: { id: "prof-1", role: "PROFESSOR" },
    };
    const res = createMockRes();

    await controller.update(req, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "FORBIDDEN_OWNERSHIP");
  });
});

describe("Submissions UseCase & Controller (DIP + Zod)", () => {
  it("deve rejeitar submissão com e-mail inválido no controller via Zod (HTTP 400)", async () => {
    const controller = new SubmissionController({
      createGeneralContact: async () => ({}),
      createCareers: async () => ({}),
      createAdmissions: async () => ({}),
      list: async () => ({ items: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } }),
      updateStatus: async () => null,
      delete: async () => {},
    });

    const req: any = {
      body: { name: "Maria", email: "invalido", phone: "11999999999" },
    };
    const res = createMockRes();

    await controller.handleGeneralContact(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /inválido/i);
  });

  it("deve criar matrícula com extraData JSON e registrar auditoria ao atualizar status", async () => {
    let savedCreate: any = null;
    let savedStatusInput: any = null;
    let savedAudit: any = null;

    const repo: ISubmissionRepository = {
      create: async (data) => {
        savedCreate = data;
        return { id: "sub-1", ...data };
      },
      list: async () => ({ items: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } }),
      findById: async (id) => (id === "sub-1" ? { id: "sub-1", status: "PENDING" } : null),
      updateStatusWithHistory: async (input) => {
        savedStatusInput = input;
        return { id: input.id, name: "João", type: "ADMISSIONS", status: input.status };
      },
      delete: async () => {},
    };

    const auditRepo: IAuditLogRepository = {
      create: async (params) => {
        savedAudit = params;
        return params;
      },
      list: async () => ({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }),
    };

    const useCase = new SubmissionUseCaseImpl(repo, auditRepo, async () => null);

    await useCase.createAdmissions({
      parentName: "Ana Paula",
      phone: "11988887777",
      email: "ana@exemplo.com",
      studentName: "Pedro",
      grade: "1º Ano",
    });

    assert.equal(savedCreate.type, "ADMISSIONS");
    assert.deepEqual(savedCreate.extraData, {
      studentName: "Pedro",
      birthDate: null,
      grade: "1º Ano",
    });

    const updated = await useCase.updateStatus({
      id: "sub-1",
      status: "CONTACTED",
      notes: "Ligação realizada",
      userId: "u-sec",
      userFirstName: "Secretaria",
      userEmail: "sec@colsaofrancisco.com.br",
      userRole: "SECRETARIA",
      ipAddress: "127.0.0.1",
    });

    assert.equal(updated.status, "CONTACTED");
    assert.equal(savedStatusInput.handledByName, "Secretaria");
    assert.equal(savedAudit.action, "UPDATE_CONTACT_SUBMISSION");
  });
});

describe("SseManager Heartbeat & Resiliência", () => {
  it("deve enviar comentário inicial, heartbeat ': ping\\n\\n', notificação e limpar socket fechado/com erro", () => {
    const chunks: string[] = [];
    let closeHandler: (() => void) | undefined;

    const healthyRes: any = {
      writableEnded: false,
      destroyed: false,
      on(event: string, cb: () => void) {
        if (event === "close") closeHandler = cb;
      },
      write(chunk: string) {
        chunks.push(chunk);
        return true;
      },
    };

    const brokenRes: any = {
      writableEnded: false,
      destroyed: false,
      on() {},
      write(chunk: string) {
        if (chunk.includes("data:")) {
          throw new Error("socket closed");
        }
        return true;
      },
    };

    SseManager.addClient("u-sse-1", healthyRes);
    SseManager.addClient("u-sse-2", brokenRes);
    assert.equal(SseManager.getActiveConnectionsCount(), 2);

    SseManager.sendHeartbeat();
    SseManager.notifyUsers({ id: "n1", title: "Aviso" });

    assert.equal(chunks[0], ": connected\n\n");
    assert.equal(chunks[1], ": ping\n\n");
    assert.match(chunks[2], /^data: \{"id":"n1","title":"Aviso"\}\n\n$/);

    // brokenRes lançou erro em notifyUsers e deve ter sido removido automaticamente
    assert.equal(SseManager.getActiveConnectionsCount(), 1);

    closeHandler?.();
    assert.equal(SseManager.getActiveConnectionsCount(), 0);
  });
});

describe("BetterAuth Config, Trusted Origins & AuthMiddleware Híbrido", () => {
  it("deve incluir origens locais e de produção em resolveTrustedOrigins e expor handler BetterAuth", () => {
    const origins = resolveTrustedOrigins();
    assert.ok(origins.includes("http://localhost:3000"));
    assert.ok(origins.includes("https://cms.colsaofrancisco.com.br"));
    assert.equal(typeof auth.handler, "function");
    assert.equal(typeof auth.api.getSession, "function");
  });

  it("authMiddleware deve autenticar via sessão BetterAuth (cookie HttpOnly) sem header Bearer", async () => {
    const mw = createAuthMiddleware(async () => ({
      user: {
        id: "u-ba-1",
        email: "coord@colsaofrancisco.com.br",
        role: "COORDENACAO",
        status: "ACTIVE",
        name: "Coordenação CSFA",
      },
      session: { id: "sess-1" },
    }));

    const req: any = { headers: { cookie: "better-auth.session_token=abc" }, query: {} };
    const res = createMockRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, "u-ba-1");
    assert.equal(req.user.role, "COORDENACAO");
    assert.equal(req.session.id, "sess-1");
  });

  it("authMiddleware deve retornar HTTP 403 quando usuário em sessão estiver BLOCKED", async () => {
    const mw = createAuthMiddleware(async () => ({
      user: { id: "u-ba-2", email: "b@colsaofrancisco.com.br", role: "PROFESSOR", status: "BLOCKED" },
      session: { id: "sess-2" },
    }));

    const req: any = { headers: {}, query: {} };
    const res = createMockRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  });

  it("authMiddleware deve manter fallback Bearer JWT para tokens emitidos pelo fluxo legado", async () => {
    const jwt = await import("jsonwebtoken");
    const secret = process.env.JWT_SECRET || "csfa_super_secret_jwt_key_dev_2026_x89a0b";
    const token = jwt.default.sign({ id: "u-jwt-1", email: "ti@colsaofrancisco.com.br", role: "TI" }, secret);

    const mw = createAuthMiddleware(async () => null);
    const req: any = { headers: { authorization: `Bearer ${token}` }, query: {} };
    const res = createMockRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, "u-jwt-1");
    assert.equal(req.user.role, "TI");
  });
});

describe("Sanitização XSS, Magic Bytes, Limpeza de Storage, Cache Dashboard & Auth Zod", () => {
  it("sanitizeRichHtml deve remover scripts, iframes, eventos inline e javascript: preservando HTML seguro", () => {
    const dirty =
      '<p>Bem-vindo <strong>CSFA</strong></p><script>alert(1)</script><iframe src="https://evil.com"></iframe><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">Link</a>';
    const clean = sanitizeRichHtml(dirty);

    assert.equal(clean.includes("<script"), false);
    assert.equal(clean.includes("<iframe"), false);
    assert.equal(clean.includes("onerror"), false);
    assert.equal(clean.includes("javascript:"), false);
    assert.match(clean, /<p>Bem-vindo <strong>CSFA<\/strong><\/p>/);
  });

  it("validateFileSignature deve validar PNG/PDF por magic bytes e bloquear spoofing / SVG com XSS", () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const validPdf = Buffer.from("%PDF-1.7\n...", "utf8");
    const fakePng = Buffer.from("MZ-this-is-not-a-png", "utf8");
    const maliciousSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "utf8");

    assert.equal(validateFileSignature(validPng, "image/png", "foto.png").valid, true);
    assert.equal(validateFileSignature(validPdf, "application/pdf", "lista.pdf").valid, true);
    assert.equal(validateFileSignature(fakePng, "image/png", "foto.png").valid, false);
    assert.equal(validateFileSignature(maliciousSvg, "image/svg+xml", "icone.svg").valid, false);
  });

  it("BannerCreatorServiceImpl deve limpar imagem órfã no storage se criação no banco retornar null", async () => {
    let deletedUrl: string | null | undefined = null;
    const service = new BannerCreatorServiceImpl(
      { createBanner: async () => null },
      async (url) => {
        deletedUrl = url;
        return true;
      }
    );

    const created = await service.create({
      title: "Banner Teste",
      imageUrl: "https://proj.supabase.co/storage/v1/object/public/csfa-media/banners/teste.png",
    });

    assert.equal(created, null);
    assert.equal(
      deletedUrl,
      "https://proj.supabase.co/storage/v1/object/public/csfa-media/banners/teste.png"
    );
  });

  it("DashboardGetterServiceImpl deve cachear métricas por 30s e recarregar após invalidateCache()", async () => {
    DashboardGetterServiceImpl.invalidateCache();
    let repoCalls = 0;

    const service = new DashboardGetterServiceImpl({
      getMetrics: async () => {
        repoCalls += 1;
        return {
          posts: { total: repoCalls, published: 1, drafts: 0 },
          events: { total: 2, confirmed: 2, upcoming: 1 },
          banners: { total: 1, active: 1, inactive: 0 },
          users: { total: 5, active: 5, blocked: 0 },
          submissions: { total: 3, pending: 1 },
        };
      },
    });

    const first = await service.getMetrics();
    const second = await service.getMetrics();
    assert.equal(repoCalls, 1);
    assert.equal(first.posts.total, 1);
    assert.equal(second.posts.total, 1);

    DashboardGetterServiceImpl.invalidateCache();
    const third = await service.getMetrics();
    assert.equal(repoCalls, 2);
    assert.equal(third.posts.total, 2);
  });

  it("RegisterController e ResetPasswordController devem rejeitar payloads inválidos com HTTP 400 via Zod", async () => {
    const registerCtrl = new RegisterController({ register: async () => null });
    const resReg = createMockRes();
    await registerCtrl.register({ body: { firstName: "Ana", email: "invalido", password: "123" } } as any, resReg);
    assert.equal(resReg.statusCode, 400);

    const resetCtrl = new ResetPasswordController({
      requestReset: async () => true,
      confirmReset: async () => true,
      adminReset: async () => true,
    });
    const resReset = createMockRes();
    await resetCtrl.confirmReset({ body: { token: "abc", newPassword: "123" } } as any, resReset);
    assert.equal(resReset.statusCode, 400);
    assert.match(resReset.body.message, /6 caracteres/);
  });
});
