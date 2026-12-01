import type { Request, Response } from "express";
import { z } from "zod";
import { validateSchema } from "../../../validators/zodHelper";
import type LoginService from "./loginService";
import LoginServiceImpl from "./loginServiceImpl";

const loginSchema = z.object({
    email: z.string({ message: "E-mail e senha são obrigatórios." }).trim().min(1, "E-mail e senha são obrigatórios."),
    password: z.string({ message: "E-mail e senha são obrigatórios." }).min(1, "E-mail e senha são obrigatórios."),
});

export default class LoginController {
    public constructor(private loginService: LoginService = new LoginServiceImpl()) {}

    public async login(req: Request, res: Response) {
        try {
            const parsed = validateSchema(loginSchema, req.body);
            if (!parsed.success) {
                return res.status(400).json({ message: parsed.message });
            }

            const result = await this.loginService.login(parsed.data.email, parsed.data.password);

            if (result) {
                return res.status(200).json(result);
            }
            return res.status(401).json({ message: "Credenciais inválidas." });
        } catch (e: any) {
            return res.status(401).json({ message: e.message || "Credenciais inválidas." });
        }
    }
}
