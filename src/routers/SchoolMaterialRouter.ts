import { Router } from "express";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireRoles } from "../app/middlewares/rbacMiddleware";
import { uploadCalendar } from "../app/middlewares/uploadMiddleware";
import { schoolMaterialImportCsvController } from "../app/usecases/schoolMaterial/importCsv/schoolMaterialImportCsvController";
import { schoolMaterialController } from "../app/usecases/schoolMaterial/schoolMaterialController";

const schoolMaterialRouter = Router();
const schoolMaterialMgmtRoles = requireRoles("ADMIN", "COORDENACAO", "SECRETARIA", "TI");

// 📄 Download do Modelo CSV e Importação em Massa
schoolMaterialRouter.get("/template-csv", schoolMaterialImportCsvController.handleDownloadTemplate.bind(schoolMaterialImportCsvController));
schoolMaterialRouter.post(
  "/import-csv",
  authMiddleware as any,
  schoolMaterialMgmtRoles,
  uploadCalendar.single("file"),
  schoolMaterialImportCsvController.handleImport.bind(schoolMaterialImportCsvController)
);

// 🌐 Listagem pública para o site institucional
schoolMaterialRouter.get("/", schoolMaterialController.listPublic.bind(schoolMaterialController));

// 🔒 Rotas administrativas (CMS)
schoolMaterialRouter.get("/admin", authMiddleware as any, schoolMaterialMgmtRoles, schoolMaterialController.listAdmin.bind(schoolMaterialController));
schoolMaterialRouter.post("/", authMiddleware as any, schoolMaterialMgmtRoles, schoolMaterialController.create.bind(schoolMaterialController) as any);
schoolMaterialRouter.delete("/:id", authMiddleware as any, schoolMaterialMgmtRoles, schoolMaterialController.delete.bind(schoolMaterialController) as any);

export { schoolMaterialRouter };
