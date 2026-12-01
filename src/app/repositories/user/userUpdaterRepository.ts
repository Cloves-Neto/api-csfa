import PrismaSinglentonConnection from "../../../infrastructure/database/prisma/prismaSinglentonConnecion";
import type { IUserProps, UserStatus, IUserPermission } from "../../models/iUserProps";
import type { IUserCreateData } from "../../models/iUserCreateData";

export class UserUpdaterRepository {
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  public async updateUser(
    id: string,
    data: Partial<IUserCreateData> & { permissions?: IUserPermission[] | undefined }
  ): Promise<IUserProps | null> {
    try {
      const updateData: any = {};
      if (data.firstName !== undefined) updateData.firstName = data.firstName;
      if (data.lastName !== undefined) updateData.lastName = data.lastName;
      if (data.email !== undefined) updateData.email = data.email;
      if (data.role !== undefined) updateData.role = data.role as any;
      if (data.status !== undefined) updateData.status = data.status as any;
      if (data.accessSchedule !== undefined) updateData.accessSchedule = data.accessSchedule as any;
      if (data.imageUrl !== undefined) {
        updateData.imageUrl = data.imageUrl;
        updateData.image = data.imageUrl;
      }
      if (data.coordinatorId !== undefined) updateData.coordinatorId = data.coordinatorId;
      if (data.password !== undefined && data.password.trim().length > 0) {
        updateData.password = data.password;
      }

      if (data.permissions && data.permissions.length > 0) {
        updateData.permissions = {
          create: data.permissions.map((p) => ({
            moduleKey: p.moduleKey,
            level: p.level,
          })),
        };
      }

      const user = await this.prisma.$transaction(async (tx) => {
        if (data.firstName !== undefined || data.lastName !== undefined) {
          const current = await tx.user.findUnique({
            where: { id },
            select: { firstName: true, lastName: true, email: true },
          });
          const nextFirst = data.firstName !== undefined ? data.firstName : current?.firstName || "";
          const nextLast = data.lastName !== undefined ? data.lastName : current?.lastName || "";
          updateData.name = `${nextFirst} ${nextLast}`.trim() || current?.email || "";
        }

        if (data.permissions) {
          await tx.userPermission.deleteMany({ where: { userId: id } });
        }

        const updated = await tx.user.update({
          where: { id },
          data: updateData,
          include: { permissions: true },
        });

        if (updateData.password) {
          await tx.account.upsert({
            where: {
              providerId_accountId: {
                providerId: "credential",
                accountId: id,
              },
            },
            update: { password: updateData.password },
            create: {
              accountId: id,
              providerId: "credential",
              userId: id,
              password: updateData.password,
            },
          });
        }

        return updated;
      });

      const { password: _, ...rest } = user;
      return rest as unknown as IUserProps;
    } catch (e) {
      console.error(`Erro ao atualizar usuário: ${e}`);
      return null;
    }
  }

  public async updateUserStatus(id: string, status: UserStatus): Promise<IUserProps | null> {
    try {
      const user = await this.prisma.user.update({
        where: { id },
        data: { status: status as any },
        include: { permissions: true },
      });
      const { password: _, ...rest } = user;
      return rest as unknown as IUserProps;
    } catch (e) {
      console.error(`Erro ao alterar status do usuário: ${e}`);
      return null;
    }
  }
}
