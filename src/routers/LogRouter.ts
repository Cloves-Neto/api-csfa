import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireRoles } from "../app/middlewares/rbacMiddleware";
import { logController } from "../app/usecases/log/logController";

const logRouter = Router();

// Apenas ADMIN e TI têm acesso à rota de logs
logRouter.get("/", authMiddleware as any, requireRoles("ADMIN", "TI"), logController.list.bind(logController) as any);

export { logRouter };
