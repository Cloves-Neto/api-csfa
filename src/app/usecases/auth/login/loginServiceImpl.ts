import { AuthRepository } from "../../../repositories/auth/authRepository";
import { isWithinAccessSchedule } from "../../../validators/accessScheduleHelper";
import type LoginService from "./loginService";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

export default class LoginServiceImpl implements LoginService {
    private readonly jwtSecret = process.env.JWT_SECRET || "csfa_super_secret_jwt_key_dev_2026_x89a0b";

    public constructor(
        private authRepository: Pick<AuthRepository, "getUserByEmail"> = new AuthRepository()
    ) {}

    public async login(email: string, password: string): Promise<{ token: string; user: any } | null> {
        // Busca o usuário
        const user = await this.authRepository.getUserByEmail(email);
        if (!user) {
            throw new Error("Credenciais inválidas.");
        }

        // Verifica se o usuário está bloqueado ou inativo
        if ((user as any).status === "BLOCKED" || (user as any).status === "INACTIVE") {
            throw new Error("Sua conta está inativa ou bloqueada. Entre em contato com a administração.");
        }

        // Verifica regra de horário de acesso
        const scheduleCheck = isWithinAccessSchedule((user as any).accessSchedule, user.role);
        if (!scheduleCheck.allowed) {
            throw new Error(scheduleCheck.reason || "Acesso bloqueado fora do horário permitido.");
        }

        // Verifica se o email foi confirmado
        if (!user.emailVerifiedAt) {
            throw new Error("Por favor, verifique seu e-mail antes de fazer login.");
        }

        // Verifica a senha
        const isPasswordValid = await bcrypt.compare(password, user.password!);
        if (!isPasswordValid) {
            throw new Error("Credenciais inválidas.");
        }

        // Remove a senha do objeto do usuário
        const { password: _, ...userWithoutPassword } = user as any;

        // Gera o token JWT
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
                firstName: user.firstName,
                lastName: user.lastName,
            },
            this.jwtSecret,
            { expiresIn: "5d" }
        );

        return {
            token,
            user: userWithoutPassword,
        };
    }
}
