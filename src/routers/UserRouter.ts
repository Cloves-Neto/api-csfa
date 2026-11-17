import express from "express";
import UserGetterController from "../app/usecases/user/getter/userGetterController";
import UserCreatorController from "../app/usecases/user/creator/userCreatorController";
import UserUpdaterController from "../app/usecases/user/updater/userUpdaterController";
import UserDeleterController from "../app/usecases/user/deleter/userDeleterController";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireRoles } from "../app/middlewares/rbacMiddleware";

const UserRouter = express.Router();

const userGetterController = new UserGetterController();
const userCreatorController = new UserCreatorController();
const userUpdaterController = new UserUpdaterController();
const userDeleterController = new UserDeleterController();

// Todas as rotas de usuários exigem autenticação
UserRouter.use(authMiddleware as any);

const userReadRoles = requireRoles("ADMIN", "TI", "COORDENACAO", "SECRETARIA");
const userAdminRoles = requireRoles("ADMIN", "TI");

UserRouter.get("/", userReadRoles as any, userGetterController.getAll.bind(userGetterController));
UserRouter.get("/:id", userReadRoles as any, userGetterController.getById.bind(userGetterController));
UserRouter.post("/", userAdminRoles as any, userCreatorController.create.bind(userCreatorController));
UserRouter.put("/:id", userAdminRoles as any, userUpdaterController.update.bind(userUpdaterController));
UserRouter.patch("/:id/status", userAdminRoles as any, userUpdaterController.updateStatus.bind(userUpdaterController));
UserRouter.delete("/:id", userAdminRoles as any, userDeleterController.delete.bind(userDeleterController));

export default UserRouter;
