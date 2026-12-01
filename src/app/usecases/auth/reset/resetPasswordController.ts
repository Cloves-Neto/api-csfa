import type { Request, Response } from "express";
import { z } from "zod";
import type ResetPasswordService from "./resetPasswordService";
import ResetPasswordServiceImpl from "./resetPasswordServiceImpl";
import type { CustomRequest } from "../../../middlewares/authMiddleware";
import { validateSchema } from "../../../validators/zodHelper";

const requestResetSchema = z.object({
    email: z.string({ message: "O e-mail é obrigatório." }).trim().email("E-mail inválido."),
});

const confirmResetSchema = z.object({
    token: z.string({ message: "Token e nova senha são obrigatórios." }).trim().min(1, "Token e nova senha são obrigatórios."),
    newPassword: z.string({ message: "A nova senha deve ter no mínimo 6 caracteres." }).min(6, "A nova senha deve ter no mínimo 6 caracteres."),
});

const adminResetSchema = z
    .object({
        email: z.string().trim().email("E-mail inválido.").optional(),
        userId: z.string().trim().min(1).optional(),
        newPassword: z.string({ message: "A nova senha deve ter no mínimo 6 caracteres." }).min(6, "A nova senha deve ter no mínimo 6 caracteres."),
    })
    .refine((data) => Boolean(data.email || data.userId), {
        message: "E-mail ou ID do colaborador e nova senha são obrigatórios.",
    });

export default class ResetPasswordController {
    public constructor(
        private resetPasswordService: ResetPasswordService = new ResetPasswordServiceImpl()
    ) {}

    public async requestReset(req: Request, res: Response) {
        const parsed = validateSchema(requestResetSchema, req.body);
        if (!parsed.success) {
            return res.status(400).json({ message: parsed.message });
        }

        await this.resetPasswordService.requestReset(parsed.data.email);
        return res.status(200).json({ message: "Se o e-mail existir, um link de redefinição foi enviado." });
    }

    public async confirmReset(req: Request, res: Response) {
        const parsed = validateSchema(confirmResetSchema, req.body);
        if (!parsed.success) {
            return res.status(400).json({ message: parsed.message });
        }

        const success = await this.resetPasswordService.confirmReset(parsed.data.token, parsed.data.newPassword);

        if (success) {
            return res.status(200).json({ message: "Senha redefinida com sucesso." });
        }
        return res.status(400).json({ message: "Token inválido, expirado ou falha ao redefinir a senha." });
    }

    public async adminReset(req: CustomRequest, res: Response) {
        const user = req.user;

        if (!user || (user.role !== "TI" && user.role !== "ADMIN")) {
            return res.status(403).json({ message: "Acesso negado. Apenas contas de ADMIN ou TI podem redefinir senhas diretamente." });
        }

        const parsed = validateSchema(adminResetSchema, req.body);
        if (!parsed.success) {
            return res.status(400).json({ message: parsed.message });
        }

        const success = await this.resetPasswordService.adminReset(
            user.role,
            parsed.data.email || "",
            parsed.data.newPassword,
            parsed.data.userId
        );

        if (success) {
            return res.status(200).json({ message: "Senha atualizada com sucesso pelo administrador." });
        }
        return res.status(400).json({ message: "Falha ao atualizar a senha. Verifique se o usuário existe ou se possui permissão." });
    }
}
