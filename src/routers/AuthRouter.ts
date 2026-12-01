import express from "express";
import PrismaSinglentonConnection from "../infrastructure/database/prisma/prismaSinglentonConnecion";

import RegisterController from "../app/usecases/auth/register/registerController";
import LoginController from "../app/usecases/auth/login/loginController";
import VerifyEmailController from "../app/usecases/auth/verify/verifyEmailController";
import ResetPasswordController from "../app/usecases/auth/reset/resetPasswordController";
import { verifyInstitutionalEmail } from "../app/middlewares/verifyInstitutionalEmail";
import { authMiddleware, type CustomRequest } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";

const prisma = PrismaSinglentonConnection.getConnection();
const AuthRouter = express.Router();

// Instanciando Controllers
const registerController = new RegisterController();
const loginController = new LoginController();
const verifyEmailController = new VerifyEmailController();
const resetPasswordController = new ResetPasswordController();

// Retorna perfil atualizado, accessSchedule e permissões granulares do usuário autenticado
AuthRouter.get("/me", authMiddleware as any, async (req: CustomRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        status: true,
        accessSchedule: true,
        imageUrl: true,
        image: true,
        coordinatorId: true,
        permissions: {
          select: {
            moduleKey: true,
            level: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    return res.json({ data: user });
  } catch {
    return res.status(500).json({ message: "Erro ao carregar perfil da sessão." });
  }
});

// Definindo rotas de Autenticação
AuthRouter.post("/register", verifyInstitutionalEmail, registerController.register.bind(registerController));
AuthRouter.post("/login", loginController.login.bind(loginController));
AuthRouter.get("/verify-email", verifyEmailController.verifyEmail.bind(verifyEmailController));

// Definindo rotas de Redefinição de Senha
AuthRouter.post("/password-reset/request", resetPasswordController.requestReset.bind(resetPasswordController));
AuthRouter.post("/password-reset/confirm", resetPasswordController.confirmReset.bind(resetPasswordController));

// Rota protegida para TI/ADMIN redefinir senhas diretamente (com proteção de escopo users:full)
AuthRouter.post(
  "/password-reset/admin",
  authMiddleware as any,
  ...(requireScope("users", "full", ["ADMIN", "TI"]) as any[]),
  resetPasswordController.adminReset.bind(resetPasswordController)
);

export default AuthRouter;
