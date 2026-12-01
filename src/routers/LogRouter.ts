import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";
import { logController } from "../app/usecases/log/logController";

const logRouter = Router();

// Apenas ADMIN e TI com permissão de leitura no módulo logs
logRouter.get("/", authMiddleware as any, ...(requireScope("logs", "view", ["ADMIN", "TI"]) as any[]), logController.list.bind(logController) as any);

export { logRouter };
