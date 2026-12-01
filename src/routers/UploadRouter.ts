import express from "express";
import { upload, uploadSchoolMaterial } from "../app/middlewares/uploadMiddleware";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireRoles, requireScope } from "../app/middlewares/rbacMiddleware";
import { uploadController } from "../app/usecases/upload/UploadController";

const UploadRouter = express.Router();

const bannerUploadScope = requireScope("banners", "editor", ["ADMIN", "COORDENACAO", "TI"]) as any[];
const postUploadScope = requireScope("posts", "editor", ["ADMIN", "COORDENACAO", "TI", "PROFESSOR"]) as any[];
const materialUploadScope = requireScope("materials", "editor", ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"]) as any[];
const genericUploadRoles = requireRoles("ADMIN", "COORDENACAO", "SECRETARIA", "TI", "PROFESSOR") as any;

// Rota genérica de upload (com suporte a folder customizado)
UploadRouter.post(
  "/",
  authMiddleware as any,
  genericUploadRoles,
  upload.single("file"),
  uploadController.handle.bind(uploadController)
);

// Rota específica para Banners
UploadRouter.post(
  "/banner",
  authMiddleware as any,
  ...bannerUploadScope,
  upload.single("file"),
  uploadController.handleBanner.bind(uploadController)
);

// Rota específica para Posts
UploadRouter.post(
  "/post",
  authMiddleware as any,
  ...postUploadScope,
  upload.single("file"),
  uploadController.handlePost.bind(uploadController)
);

// Rota específica para Lista de Material Escolar
UploadRouter.post(
  "/school-material",
  authMiddleware as any,
  ...materialUploadScope,
  uploadSchoolMaterial.single("file"),
  uploadController.handleSchoolMaterial.bind(uploadController)
);

export default UploadRouter;
