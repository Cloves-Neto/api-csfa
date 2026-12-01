import express from "express";
import BannerGetterController from "../app/usecases/banner/getter/bannerGetterController";
import BannerCreatorController from "../app/usecases/banner/creator/bannerCreatorController";
import BannerUpdaterController from "../app/usecases/banner/updater/bannerUpdaterController";
import BannerDeleterController from "../app/usecases/banner/deleter/bannerDeleterController";
import BannerTemplateController from "../app/usecases/banner/template/BannerTemplateController";
import { authMiddleware, optionalAuthMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";

const BannerRouter = express.Router();

const bannerGetterController = new BannerGetterController();
const bannerCreatorController = new BannerCreatorController();
const bannerUpdaterController = new BannerUpdaterController();
const bannerDeleterController = new BannerDeleterController();
const bannerTemplateController = new BannerTemplateController();

// Rotas Protegidas (CMS) - Role + Escopo granular de Banners
const bannerReadScope = requireScope("banners", "view", ["ADMIN", "COORDENACAO", "TI"]) as any[];
const bannerWriteScope = requireScope("banners", "editor", ["ADMIN", "COORDENACAO", "TI"]) as any[];
const bannerFullScope = requireScope("banners", "full", ["ADMIN", "COORDENACAO", "TI"]) as any[];

// Templates de Banner (ANTES de /:id para evitar colisão de rota)
BannerRouter.post("/templates", authMiddleware as any, ...bannerWriteScope, bannerTemplateController.create.bind(bannerTemplateController));
BannerRouter.get("/templates", authMiddleware as any, ...bannerReadScope, bannerTemplateController.getAll.bind(bannerTemplateController));
BannerRouter.delete("/templates/:id", authMiddleware as any, ...bannerFullScope, bannerTemplateController.delete.bind(bannerTemplateController));

// Rotas Públicas (Leitura na Home)
BannerRouter.get("/", optionalAuthMiddleware as any, bannerGetterController.getAll.bind(bannerGetterController));
BannerRouter.get("/:id", optionalAuthMiddleware as any, bannerGetterController.getById.bind(bannerGetterController));

BannerRouter.post("/", authMiddleware as any, ...bannerWriteScope, bannerCreatorController.create.bind(bannerCreatorController));
BannerRouter.put("/:id", authMiddleware as any, ...bannerWriteScope, bannerUpdaterController.update.bind(bannerUpdaterController));
BannerRouter.patch("/:id/status", authMiddleware as any, ...bannerWriteScope, bannerUpdaterController.toggleStatus.bind(bannerUpdaterController));
BannerRouter.delete("/:id", authMiddleware as any, ...bannerFullScope, bannerDeleterController.delete.bind(bannerDeleterController));

export default BannerRouter;
