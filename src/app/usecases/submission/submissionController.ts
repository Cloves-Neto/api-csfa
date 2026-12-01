import type { Request, Response } from "express";
import { z } from "zod";
import type { CustomRequest } from "../../middlewares/authMiddleware";
import { validateSchema } from "../../validators/zodHelper";
import { SubmissionUseCaseImpl, type ISubmissionUseCase } from "./submissionUseCase";

const generalContactSchema = z.object({
  name: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().min(1, "Nome, e-mail e telefone são obrigatórios."),
  email: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().email("E-mail inválido."),
  phone: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().min(1, "Nome, e-mail e telefone são obrigatórios."),
  subject: z.string().optional(),
  message: z.string().optional(),
});

const careersSchema = z.object({
  name: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().min(1, "Nome, e-mail e telefone são obrigatórios."),
  email: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().email("E-mail inválido."),
  phone: z.string({ message: "Nome, e-mail e telefone são obrigatórios." }).trim().min(1, "Nome, e-mail e telefone são obrigatórios."),
  interestArea: z.string().optional(),
  linkedinUrl: z.string().optional(),
  presentation: z.string().optional(),
  attachmentUrl: z.string().optional(),
  linkType: z.string().optional(),
  linkUrl: z.string().optional(),
});

const admissionsSchema = z.object({
  parentName: z.string({ message: "Dados do responsável e do aluno são obrigatórios." }).trim().min(1, "Dados do responsável e do aluno são obrigatórios."),
  phone: z.string({ message: "Dados do responsável e do aluno são obrigatórios." }).trim().min(1, "Dados do responsável e do aluno são obrigatórios."),
  email: z.string({ message: "Dados do responsável e do aluno são obrigatórios." }).trim().email("E-mail do responsável inválido."),
  studentName: z.string({ message: "Dados do responsável e do aluno são obrigatórios." }).trim().min(1, "Dados do responsável e do aluno são obrigatórios."),
  birthDate: z.string().optional(),
  grade: z.string().optional(),
  notes: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(["PENDING", "REVIEWED", "CONTACTED", "ARCHIVED"]).optional(),
  notes: z.string().optional(),
});

export class SubmissionController {
  constructor(private readonly useCase: ISubmissionUseCase = new SubmissionUseCaseImpl()) {}

  async handleGeneralContact(req: Request, res: Response) {
    try {
      const parsed = validateSchema(generalContactSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const submission = await this.useCase.createGeneralContact(parsed.data);
      return res.status(201).json({
        success: true,
        message: "Mensagem recebida com sucesso!",
        data: submission,
      });
    } catch (error) {
      console.error("Erro ao processar contato:", error);
      return res.status(500).json({ message: "Erro ao registrar contato." });
    }
  }

  async handleCareers(req: Request, res: Response) {
    try {
      const parsed = validateSchema(careersSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const submission = await this.useCase.createCareers(parsed.data);
      return res.status(201).json({
        success: true,
        message: "Candidatura registrada com sucesso!",
        data: submission,
      });
    } catch (error) {
      console.error("Erro ao processar candidatura:", error);
      return res.status(500).json({ message: "Erro ao registrar candidatura." });
    }
  }

  async handleAdmissions(req: Request, res: Response) {
    try {
      const parsed = validateSchema(admissionsSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const submission = await this.useCase.createAdmissions(parsed.data);
      return res.status(201).json({
        success: true,
        message: "Interesse de matrícula registrado com sucesso!",
        data: submission,
      });
    } catch (error) {
      console.error("Erro ao processar matrícula:", error);
      return res.status(500).json({ message: "Erro ao registrar matrícula." });
    }
  }

  async handleAutoRoute(req: Request, res: Response) {
    const baseUrl = req.baseUrl || "";
    if (baseUrl.includes("careers")) {
      return this.handleCareers(req, res);
    }
    if (baseUrl.includes("admissions")) {
      return this.handleAdmissions(req, res);
    }
    return this.handleGeneralContact(req, res);
  }

  async list(req: CustomRequest, res: Response) {
    try {
      const { type, status, search, page, limit } = req.query;
      const result = await this.useCase.list({
        type: type ? String(type) : undefined,
        status: status ? String(status) : undefined,
        search: search ? String(search) : undefined,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      });

      return res.json({ data: result.items, meta: result.meta });
    } catch (error) {
      console.error("Erro ao buscar submissões:", error);
      return res.status(500).json({ message: "Erro ao buscar mensagens recebidas." });
    }
  }

  async updateStatus(req: CustomRequest, res: Response) {
    try {
      const parsed = validateSchema(updateStatusSchema, req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const updated = await this.useCase.updateStatus({
        id: String(req.params.id),
        status: parsed.data.status,
        notes: parsed.data.notes,
        userId: req.user.id,
        userFirstName: req.user.firstName,
        userLastName: req.user.lastName,
        userEmail: req.user.email,
        userRole: req.user.role,
        ipAddress: req.ip,
      });

      if (!updated) {
        return res.status(404).json({ message: "Submissão não encontrada." });
      }

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("Erro ao atualizar status:", error);
      return res.status(500).json({ message: "Erro ao atualizar status da submissão." });
    }
  }

  async delete(req: CustomRequest, res: Response) {
    try {
      await this.useCase.delete(String(req.params.id), req.user.id, req.ip);
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ message: "Erro ao remover submissão." });
    }
  }
}

export const submissionController = new SubmissionController();
