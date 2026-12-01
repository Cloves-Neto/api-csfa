import PrismaSinglentonConnection from "../../../infrastructure/database/prisma/prismaSinglentonConnecion";

export interface PublicMaterialFilter {
  academicYear?: number | undefined;
  segment?: string | undefined;
}

export interface CreateSchoolMaterialInput {
  title: string;
  academicYear: number;
  segment: string;
  grade: string;
  fileUrl: string;
  uploadedById: string;
}

export interface ISchoolMaterialRepository {
  findById(id: string): Promise<any | null>;
  listByGrade(academicYear: number, segment: string, grade: string): Promise<any[]>;
  listPublic(filter: PublicMaterialFilter): Promise<any[]>;
  listAdmin(): Promise<any[]>;
  replaceAndCreate(data: CreateSchoolMaterialInput): Promise<any>;
  delete(id: string): Promise<void>;
}

export class SchoolMaterialRepository implements ISchoolMaterialRepository {
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  async findById(id: string): Promise<any | null> {
    return this.prisma.schoolMaterial.findUnique({ where: { id } });
  }

  async listByGrade(academicYear: number, segment: string, grade: string): Promise<any[]> {
    return this.prisma.schoolMaterial.findMany({
      where: { academicYear, segment, grade },
      select: { id: true, fileUrl: true },
    });
  }

  async listPublic(filter: PublicMaterialFilter): Promise<any[]> {
    const where: any = { isActive: true };
    if (filter.academicYear) {
      where.academicYear = filter.academicYear;
    }
    if (filter.segment) {
      where.segment = filter.segment;
    }

    return this.prisma.schoolMaterial.findMany({
      where,
      orderBy: [{ academicYear: "desc" }, { segment: "asc" }, { grade: "asc" }],
    });
  }

  async listAdmin(): Promise<any[]> {
    return this.prisma.schoolMaterial.findMany({
      orderBy: [{ academicYear: "desc" }, { segment: "asc" }, { grade: "asc" }],
      include: {
        uploadedBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  }

  async replaceAndCreate(data: CreateSchoolMaterialInput): Promise<any> {
    return this.prisma.$transaction(async (tx) => {
      await tx.schoolMaterial.deleteMany({
        where: {
          academicYear: data.academicYear,
          segment: data.segment,
          grade: data.grade,
        },
      });

      return tx.schoolMaterial.create({
        data: {
          title: data.title,
          academicYear: data.academicYear,
          segment: data.segment,
          grade: data.grade,
          fileUrl: data.fileUrl,
          isActive: true,
          uploadedById: data.uploadedById,
        },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.schoolMaterial.delete({
      where: { id },
    });
  }
}
