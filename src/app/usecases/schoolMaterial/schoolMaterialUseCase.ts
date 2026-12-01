import {
  AuditLogRepository,
  type IAuditLogRepository,
} from "../../repositories/log/auditLogRepository";
import {
  SchoolMaterialRepository,
  type CreateSchoolMaterialInput,
  type ISchoolMaterialRepository,
  type PublicMaterialFilter,
} from "../../repositories/schoolMaterial/schoolMaterialRepository";

export interface ISchoolMaterialUseCase {
  listPublic(filter: PublicMaterialFilter): Promise<any[]>;
  listAdmin(): Promise<any[]>;
  create(input: CreateSchoolMaterialInput, ipAddress?: string): Promise<any>;
  delete(id: string, actorId: string, ipAddress?: string): Promise<void>;
}

export class SchoolMaterialUseCaseImpl implements ISchoolMaterialUseCase {
  constructor(
    private readonly materialRepo: ISchoolMaterialRepository = new SchoolMaterialRepository(),
    private readonly auditRepo: IAuditLogRepository = new AuditLogRepository()
  ) {}

  async listPublic(filter: PublicMaterialFilter): Promise<any[]> {
    return this.materialRepo.listPublic(filter);
  }

  async listAdmin(): Promise<any[]> {
    return this.materialRepo.listAdmin();
  }

  async create(input: CreateSchoolMaterialInput, ipAddress?: string): Promise<any> {
    const material = await this.materialRepo.replaceAndCreate(input);

    await this.auditRepo.create({
      userId: input.uploadedById,
      action: "CREATE_MATERIAL",
      module: "SYSTEM",
      details: `Lista de materiais cadastrada: ${input.title} (${input.grade} - ${input.academicYear})`,
      ipAddress,
    });

    return material;
  }

  async delete(id: string, actorId: string, ipAddress?: string): Promise<void> {
    await this.materialRepo.delete(id);

    await this.auditRepo.create({
      userId: actorId,
      action: "DELETE_MATERIAL",
      module: "SYSTEM",
      details: `Lista de materiais removida: ${id}`,
      ipAddress,
    });
  }
}
