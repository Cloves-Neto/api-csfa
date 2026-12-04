import express from "express";
import { upload, uploadCv, uploadGallery, uploadSchoolMaterial } from "../app/middlewares/uploadMiddleware";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireRoles, requireScope } from "../app/middlewares/rbacMiddleware";
import { publicSubmissionRateLimiter } from "../app/middlewares/rateLimitMiddleware";
import { uploadController } from "../app/usecases/upload/UploadController";

const UploadRouter = express.Router();

const bannerUploadScope = requireScope("banners", "editor", ["ADMIN", "COORDENACAO", "TI"]) as any[];
const postUploadScope = requireScope("posts", "editor", ["ADMIN", "COORDENACAO", "TI", "PROFESSOR"]) as any[];
const materialUploadScope = requireScope("materials", "editor", ["ADMIN", "COORDENACAO", "SECRETARIA", "TI"]) as any[];
const galleryUploadScope = requireScope("posts", "editor", ["ADMIN", "COORDENACAO", "TI", "PROFESSOR"]) as any[];
const genericUploadRoles = requireRoles("ADMIN", "COORDENACAO", "SECRETARIA", "TI", "PROFESSOR") as any;

// Rota pública para envio de Currículos (.pdf / .docx) -> ./uploads/cv
UploadRouter.post(
  "/cv",
  publicSubmissionRateLimiter,
  uploadCv.single("file"),
  uploadController.handleCv.bind(uploadController)
);

// Rota genérica de upload (com suporte a folder / subpastas sanitizadas)
UploadRouter.post(
  "/",
  authMiddleware as any,
  genericUploadRoles,
  upload.single("file"),
  uploadController.handle.bind(uploadController)
);

// Rota específica para Banners -> ./uploads/banners
UploadRouter.post(
  "/banner",
  authMiddleware as any,
  ...bannerUploadScope,
  upload.single("file"),
  uploadController.handleBanner.bind(uploadController)
);

// Rota específica para Posts -> ./uploads/posts
UploadRouter.post(
  "/post",
  authMiddleware as any,
  ...postUploadScope,
  upload.single("file"),
  uploadController.handlePost.bind(uploadController)
);

// Rotas específicas para Galeria -> ./uploads/gallery e ./uploads/gallery/{colecao}
UploadRouter.post(
  "/gallery",
  authMiddleware as any,
  ...galleryUploadScope,
  uploadGallery.single("file"),
  uploadController.handleGallery.bind(uploadController)
);
UploadRouter.post(
  "/gallery/:collection",
  authMiddleware as any,
  ...galleryUploadScope,
  uploadGallery.single("file"),
  uploadController.handleGallery.bind(uploadController)
);

// Rota específica para Lista de Material Escolar -> ./uploads/school-materials
UploadRouter.post(
  "/school-material",
  authMiddleware as any,
  ...materialUploadScope,
  uploadSchoolMaterial.single("file"),
  uploadController.handleSchoolMaterial.bind(uploadController)
);

// Rota específica para imagens de Provas/Questões -> ./uploads/exams
UploadRouter.post(
  "/exam",
  authMiddleware as any,
  ...postUploadScope,
  uploadGallery.single("file"),
  uploadController.handleExam.bind(uploadController)
);

export default UploadRouter;
