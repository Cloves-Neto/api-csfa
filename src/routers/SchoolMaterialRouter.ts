import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";
import { uploadCalendar } from "../app/middlewares/uploadMiddleware";
import { schoolMaterialImportCsvController } from "../app/usecases/schoolMaterial/importCsv/schoolMaterialImportCsvController";
import { schoolMaterialController } from "../app/usecases/schoolMaterial/schoolMaterialController";

const schoolMaterialRouter = Router();
const materialReadScope = requireScope("materials", "view", ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"]) as any[];
const materialWriteScope = requireScope("materials", "editor", ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"]) as any[];
const materialFullScope = requireScope("materials", "full", ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"]) as any[];

// 📄 Download do Modelo CSV e Importação em Massa
schoolMaterialRouter.get("/template-csv", schoolMaterialImportCsvController.handleDownloadTemplate.bind(schoolMaterialImportCsvController));
schoolMaterialRouter.post(
  "/import-csv",
  authMiddleware as any,
  ...materialFullScope,
  uploadCalendar.single("file"),
  schoolMaterialImportCsvController.handleImport.bind(schoolMaterialImportCsvController)
);

// 🌐 Listagem pública para o site institucional
schoolMaterialRouter.get("/", schoolMaterialController.listPublic.bind(schoolMaterialController));

// 🔒 Rotas administrativas (CMS)
schoolMaterialRouter.get("/admin", authMiddleware as any, ...materialReadScope, schoolMaterialController.listAdmin.bind(schoolMaterialController));
schoolMaterialRouter.post("/", authMiddleware as any, ...materialWriteScope, schoolMaterialController.create.bind(schoolMaterialController) as any);
schoolMaterialRouter.delete("/:id", authMiddleware as any, ...materialFullScope, schoolMaterialController.delete.bind(schoolMaterialController) as any);

export { schoolMaterialRouter };
