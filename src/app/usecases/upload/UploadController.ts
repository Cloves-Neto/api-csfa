import type { Request, Response } from "express";
import { FileSignatureError, uploadService } from "./UploadService";

export class UploadController {
  private handleError(error: any, fallbackMessage: string, res: Response): Response {
    if (error instanceof FileSignatureError) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }
    return res.status(500).json({
      success: false,
      error: error.message || fallbackMessage,
    });
  }

  async handle(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhum arquivo enviado no campo 'file'.",
        });
      }

      const folder = (req.body.folder as string) || "geral";
      const result = await uploadService.uploadFile({ file: req.file, folder });

      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController:", error);
      return this.handleError(error, "Erro interno ao processar upload.", res);
    }
  }

  async handleBanner(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhum banner enviado no campo 'file'.",
        });
      }

      const result = await uploadService.uploadFile({ file: req.file, folder: "banners" });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (Banner):", error);
      return this.handleError(error, "Erro interno ao processar upload de banner.", res);
    }
  }

  async handlePost(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhuma imagem de postagem enviada no campo 'file'.",
        });
      }

      const result = await uploadService.uploadFile({ file: req.file, folder: "posts" });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (Post):", error);
      return this.handleError(error, "Erro interno ao processar upload de postagem.", res);
    }
  }

  async handleSchoolMaterial(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhum arquivo enviado no campo 'file'.",
        });
      }

      const result = await uploadService.uploadFile({ file: req.file, folder: "school-materials" });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (SchoolMaterial):", error);
      return this.handleError(error, "Erro interno ao processar upload de material escolar.", res);
    }
  }

  async handleCv(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhum currículo enviado no campo 'file'.",
        });
      }

      const result = await uploadService.uploadFile({ file: req.file, folder: "cv" });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (CV):", error);
      return this.handleError(error, "Erro interno ao processar upload de currículo.", res);
    }
  }

  async handleGallery(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhuma imagem enviada no campo 'file'.",
        });
      }

      const collection =
        String(req.params.collection || req.body?.collection || "").trim();
      const folder = collection ? `gallery/${collection}` : "gallery";

      const result = await uploadService.uploadFile({ file: req.file, folder });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (Gallery):", error);
      return this.handleError(error, "Erro interno ao processar upload para a galeria.", res);
    }
  }

  async handleExam(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Nenhuma imagem de questão/prova enviada no campo 'file'.",
        });
      }

      const result = await uploadService.uploadFile({ file: req.file, folder: "exams" });
      return res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      console.error("Erro no UploadController (Exam):", error);
      return this.handleError(error, "Erro interno ao processar upload de prova.", res);
    }
  }
}

export const uploadController = new UploadController();
