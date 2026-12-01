import type { Response } from "express";
import { z } from "zod";
import type { CustomRequest } from "../../middlewares/authMiddleware";
import { validateSchema } from "../../validators/zodHelper";
import { LogUseCaseImpl, type ILogUseCase } from "./logUseCase";

const listLogsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  module: z.string().trim().optional(),
  action: z.string().trim().optional(),
});

export class LogController {
  constructor(private readonly useCase: ILogUseCase = new LogUseCaseImpl()) {}

  async list(req: CustomRequest, res: Response) {
    try {
      const parsed = validateSchema(listLogsQuerySchema, req.query);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.message });
      }

      const params: {
        limit?: number;
        page?: number;
        module?: string;
        action?: string;
      } = {
        limit: parsed.data.limit ?? 20,
        page: parsed.data.page ?? 1,
      };
      if (parsed.data.module) params.module = parsed.data.module;
      if (parsed.data.action) params.action = parsed.data.action;

      const logs = await this.useCase.list(params);
      return res.json(logs);
    } catch {
      return res.status(500).json({ message: "Erro ao buscar logs de auditoria." });
    }
  }
}

export const logController = new LogController();
