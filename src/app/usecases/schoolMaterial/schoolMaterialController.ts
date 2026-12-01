import type { Request, Response } from "express";
import { z } from "zod";
import type { CustomRequest } from "../../middlewares/authMiddleware";
import { validateSchema } from "../../validators/zodHelper";
import { SchoolMaterialUseCaseImpl, type ISchoolMaterialUseCase } from "./schoolMaterialUseCase";

const createMaterialSchema = z.object({
  title: z.string({ message: "Campos obrigatórios ausentes." }).trim().min(1, "Campos obrigatórios ausentes."),
  academicYear: z.coerce.number({ message: "Ano letivo inválido." }).int().min(2000).max(2100),
  segment: z.string({ message: "Campos obrigatórios ausentes." }).trim().min(1, "Campos obrigatórios ausentes."),
  grade: z.string({ message: "Campos obrigatórios ausentes." }).trim().min(1, "Campos obrigatórios ausentes."),
  fileUrl: z.string({ message: "Campos obrigatórios ausentes." }).trim().min(1, "Campos obrigatórios ausentes."),
});

export class SchoolMaterialController {
  constructor(private readonly useCase: ISchoolMaterialUseCase = new SchoolMaterialUseCaseImpl()) {}

  async listPublic(req: Request, res: Response) {
    try {
      const { academicYear, segment } = req.query;
      const materials = await this.useCase.listPublic({
        academicYear: academicYear ? Number(academicYear) : undefined,
        segment: segment ? String(segment) : undefined,
      });

      return res.json(materials);
    } catch {
      return res.status(500).json({ message: "Erro ao buscar listas de materiais." });
    }
  }

  async listAdmin(_req: Request, res: Response) {
    try {
      const materials = await this.useCase.listAdmin();
      return res.json(materials);
    } catch {
      return res.status(500).json({ message: "Erro ao buscar listas de materiais (admin)." });
    }
  }

  async create(req: CustomRequest, res: Response) {
    try {
      const parsed = validateSchema(createMaterialSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const material = await this.useCase.create(
        {
          title: parsed.data.title,
          academicYear: parsed.data.academicYear,
          segment: parsed.data.segment,
          grade: parsed.data.grade,
          fileUrl: parsed.data.fileUrl,
          uploadedById: req.user.id,
        },
        req.ip
      );

      return res.status(201).json(material);
    } catch {
      return res.status(500).json({ message: "Erro ao cadastrar material escolar." });
    }
  }

  async delete(req: CustomRequest, res: Response) {
    try {
      await this.useCase.delete(String(req.params.id), req.user.id, req.ip);
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ message: "Erro ao remover material escolar." });
    }
  }
}

export const schoolMaterialController = new SchoolMaterialController();
