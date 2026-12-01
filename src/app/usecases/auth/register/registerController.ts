import type { Request, Response } from "express";
import { z } from "zod";
import type RegisterService from "./registerService";
import RegisterServiceImpl from "./registerServiceImpl";
import { validateSchema } from "../../../validators/zodHelper";
import type { IUserCreateData } from "../../../models/iUserCreateData";
import type { IUserProps } from "../../../models/iUserProps";

const registerSchema = z.object({
    firstName: z.string({ message: "Nome, sobrenome, e-mail e senha são obrigatórios." }).trim().min(1, "Nome, sobrenome, e-mail e senha são obrigatórios."),
    lastName: z.string({ message: "Nome, sobrenome, e-mail e senha são obrigatórios." }).trim().min(1, "Nome, sobrenome, e-mail e senha são obrigatórios."),
    email: z.string({ message: "Nome, sobrenome, e-mail e senha são obrigatórios." }).trim().email("E-mail inválido."),
    password: z.string({ message: "A senha deve ter no mínimo 6 caracteres." }).min(6, "A senha deve ter no mínimo 6 caracteres."),
});

export default class RegisterController {
    public constructor(private registerService: RegisterService = new RegisterServiceImpl()) {}

    public async register(req: Request, res: Response) {
        try {
            const parsed = validateSchema(registerSchema, req.body);
            if (!parsed.success) {
                return res.status(400).json({ message: parsed.message });
            }

            const data: IUserCreateData = {
                ...parsed.data,
                role: "PROFESSOR",
                status: "ACTIVE",
                accessSchedule: "FULL",
            };

            const user = await this.registerService.register(data);

            if (user) {
                const { password, ...userWithoutPassword } = user as IUserProps;
                return res.status(201).json(userWithoutPassword);
            }
            return res.status(400).json({ message: "Falha ao registrar usuário." });
        } catch (e: any) {
            return res.status(400).json({ message: e.message || "Erro interno do servidor" });
        }
    }
}
