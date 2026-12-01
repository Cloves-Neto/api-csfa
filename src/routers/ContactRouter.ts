import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";
import { publicSubmissionRateLimiter } from "../app/middlewares/rateLimitMiddleware";
import { submissionController } from "../app/usecases/submission/submissionController";

const contactRouter = Router();
const allowedRoles = ["ADMIN", "SECRETARIA", "COORDENACAO", "TI"] as const;
const submissionsReadScope = requireScope("submissions", "view", [...allowedRoles]) as any[];
const submissionsWriteScope = requireScope("submissions", "editor", [...allowedRoles]) as any[];
const submissionsFullScope = requireScope("submissions", "full", [...allowedRoles]) as any[];

// 🌐 Rotas Públicas (Portal Institucional)
contactRouter.post("/contact", publicSubmissionRateLimiter, submissionController.handleGeneralContact.bind(submissionController));
contactRouter.post("/careers", publicSubmissionRateLimiter, submissionController.handleCareers.bind(submissionController));
contactRouter.post("/admissions", publicSubmissionRateLimiter, submissionController.handleAdmissions.bind(submissionController));
contactRouter.post("/", publicSubmissionRateLimiter, submissionController.handleAutoRoute.bind(submissionController));

// 🔒 Rotas Protegidas (Painel CMS)
contactRouter.get("/submissions", authMiddleware as any, ...submissionsReadScope, submissionController.list.bind(submissionController) as any);
contactRouter.patch("/submissions/:id/status", authMiddleware as any, ...submissionsWriteScope, submissionController.updateStatus.bind(submissionController) as any);
contactRouter.delete("/submissions/:id", authMiddleware as any, ...submissionsFullScope, submissionController.delete.bind(submissionController) as any);

export { contactRouter };
