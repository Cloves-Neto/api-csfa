import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";
import { notificationController } from "../app/usecases/notification/notificationController";

const notificationRouter = Router();
const mgmtRoles = ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"] as const;
const notifHistoryScope = requireScope("notifications", "view", [...mgmtRoles]) as any[];
const notifWriteScope = requireScope("notifications", "editor", [...mgmtRoles]) as any[];
const notifFullScope = requireScope("notifications", "full", [...mgmtRoles]) as any[];

notificationRouter.get("/stream", authMiddleware as any, notificationController.stream.bind(notificationController) as any);
notificationRouter.get("/", authMiddleware as any, notificationController.list.bind(notificationController) as any);
notificationRouter.patch("/:id/read", authMiddleware as any, notificationController.markAsRead.bind(notificationController) as any);
notificationRouter.patch("/read-all", authMiddleware as any, notificationController.markAllAsRead.bind(notificationController) as any);
notificationRouter.get("/history", authMiddleware as any, ...notifHistoryScope, notificationController.listHistory.bind(notificationController) as any);
notificationRouter.post("/", authMiddleware as any, ...notifWriteScope, notificationController.create.bind(notificationController) as any);
notificationRouter.delete("/:id", authMiddleware as any, ...notifFullScope, notificationController.delete.bind(notificationController) as any);

export { notificationRouter };
