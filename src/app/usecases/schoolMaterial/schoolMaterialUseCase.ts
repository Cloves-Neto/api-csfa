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
import { uploadService } from "../upload/UploadService";

export interface ISchoolMaterialUseCase {
  listPublic(filter: PublicMaterialFilter): Promise<any[]>;
  listAdmin(): Promise<any[]>;
  create(input: CreateSchoolMaterialInput, ipAddress?: string): Promise<any>;
  delete(id: string, actorId: string, ipAddress?: string): Promise<void>;
}

export class SchoolMaterialUseCaseImpl implements ISchoolMaterialUseCase {
  constructor(
    private readonly materialRepo: ISchoolMaterialRepository = new SchoolMaterialRepository(),
    private readonly auditRepo: IAuditLogRepository = new AuditLogRepository(),
    private readonly cleanupStorageFn: (url?: string | null) => Promise<boolean> = uploadService.deleteByUrl.bind(uploadService)
  ) {}

  async listPublic(filter: PublicMaterialFilter): Promise<any[]> {
    return this.materialRepo.listPublic(filter);
  }

  async listAdmin(): Promise<any[]> {
    return this.materialRepo.listAdmin();
  }

  async create(input: CreateSchoolMaterialInput, ipAddress?: string): Promise<any> {
    const previous = await this.materialRepo.listByGrade(
      input.academicYear,
      input.segment,
      input.grade
    );

    let material: any;
    try {
      material = await this.materialRepo.replaceAndCreate(input);
    } catch (error) {
      await this.cleanupStorageFn(input.fileUrl);
      throw error;
    }

    for (const oldItem of previous) {
      if (oldItem?.fileUrl && oldItem.fileUrl !== input.fileUrl) {
        await this.cleanupStorageFn(oldItem.fileUrl);
      }
    }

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
    const existing = await this.materialRepo.findById(id);
    await this.materialRepo.delete(id);

    if (existing?.fileUrl) {
      await this.cleanupStorageFn(existing.fileUrl);
    }

    await this.auditRepo.create({
      userId: actorId,
      action: "DELETE_MATERIAL",
      module: "SYSTEM",
      details: `Lista de materiais removida: ${id}`,
      ipAddress,
    });
  }
}
