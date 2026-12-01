import express from "express";
import UserGetterController from "../app/usecases/user/getter/userGetterController";
import UserCreatorController from "../app/usecases/user/creator/userCreatorController";
import UserUpdaterController from "../app/usecases/user/updater/userUpdaterController";
import UserDeleterController from "../app/usecases/user/deleter/userDeleterController";
import { authMiddleware } from "../app/middlewares/authMiddleware";
import { requireScope } from "../app/middlewares/rbacMiddleware";

const UserRouter = express.Router();

const userGetterController = new UserGetterController();
const userCreatorController = new UserCreatorController();
const userUpdaterController = new UserUpdaterController();
const userDeleterController = new UserDeleterController();

// Todas as rotas de usuários exigem autenticação
UserRouter.use(authMiddleware as any);

const userReadScope = requireScope("users", "view", ["ADMIN", "TI", "COORDENACAO", "SECRETARIA"]) as any[];
const userAdminScope = requireScope("users", "full", ["ADMIN", "TI"]) as any[];

UserRouter.get("/", ...userReadScope, userGetterController.getAll.bind(userGetterController));
UserRouter.get("/:id", ...userReadScope, userGetterController.getById.bind(userGetterController));
UserRouter.post("/", ...userAdminScope, userCreatorController.create.bind(userCreatorController));
UserRouter.put("/:id", ...userAdminScope, userUpdaterController.update.bind(userUpdaterController));
UserRouter.patch("/:id/status", ...userAdminScope, userUpdaterController.updateStatus.bind(userUpdaterController));
UserRouter.delete("/:id", ...userAdminScope, userDeleterController.delete.bind(userDeleterController));

export default UserRouter;
