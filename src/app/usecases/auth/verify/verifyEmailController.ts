import type { Request, Response } from "express";
import { z } from "zod";
import type VerifyEmailService from "./verifyEmailService";
import VerifyEmailServiceImpl from "./verifyEmailServiceImpl";
import { validateSchema } from "../../../validators/zodHelper";

const verifyQuerySchema = z.object({
    token: z.string({ message: "Token ausente." }).trim().min(1, "Token ausente."),
});

export default class VerifyEmailController {
    public constructor(
        private verifyEmailService: VerifyEmailService = new VerifyEmailServiceImpl()
    ) {}

    public async verifyEmail(req: Request, res: Response) {
        try {
            const parsed = validateSchema(verifyQuerySchema, req.query);
            if (!parsed.success) {
                return res.status(400).json({ message: parsed.message });
            }

            const success = await this.verifyEmailService.verifyEmail(parsed.data.token);
            if (success) {
                return res.status(200).json({ message: "E-mail verificado com sucesso!" });
            }

            return res.status(400).json({ message: "Não foi possível verificar o e-mail." });
        } catch (error: any) {
            return res.status(401).json({ message: error.message || "Token inválido." });
        }
    }
}
