import PrismaSinglentonConnection from "../../../infrastructure/database/prisma/prismaSinglentonConnecion";

export type SubmissionTypeValue = "CONTACT" | "CAREERS" | "ADMISSIONS";
export type SubmissionStatusValue = "PENDING" | "REVIEWED" | "CONTACTED" | "ARCHIVED";

export interface CreateSubmissionInput {
  type: SubmissionTypeValue;
  name: string;
  email: string;
  phone: string;
  subject?: string | null;
  message?: string | null;
  attachmentUrl?: string | null;
  extraData?: any;
  status?: SubmissionStatusValue;
}

export interface SubmissionFilterParams {
  type?: string | undefined;
  status?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface PaginatedSubmissionsResult {
  items: any[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface UpdateSubmissionStatusInput {
  id: string;
  status: SubmissionStatusValue;
  notes?: string | undefined;
  handledById: string;
  handledByName: string;
  handledByRole: string;
}

export interface ISubmissionRepository {
  create(data: CreateSubmissionInput): Promise<any>;
  list(filters: SubmissionFilterParams): Promise<PaginatedSubmissionsResult>;
  findById(id: string): Promise<any | null>;
  updateStatusWithHistory(input: UpdateSubmissionStatusInput): Promise<any>;
  delete(id: string): Promise<void>;
}

export class SubmissionRepository implements ISubmissionRepository {
  private readonly prisma = PrismaSinglentonConnection.getConnection();

  async create(data: CreateSubmissionInput): Promise<any> {
    return this.prisma.contactSubmission.create({
      data: {
        type: data.type,
        name: data.name,
        email: data.email,
        phone: data.phone,
        subject: data.subject ?? null,
        message: data.message ?? "",
        attachmentUrl: data.attachmentUrl ?? null,
        ...(data.extraData !== undefined ? { extraData: data.extraData } : {}),
        status: data.status ?? "PENDING",
      },
    });
  }

  async list(filters: SubmissionFilterParams): Promise<PaginatedSubmissionsResult> {
    const page = filters.page && filters.page > 0 ? Math.floor(Number(filters.page)) : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(Math.floor(Number(filters.limit)), 100) : 50;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters.type && filters.type !== "ALL") {
      where.type = filters.type as any;
    }
    if (filters.status && filters.status !== "ALL") {
      where.status = filters.status as any;
    }
    if (filters.search) {
      where.OR = [
        { name: { contains: String(filters.search), mode: "insensitive" } },
        { email: { contains: String(filters.search), mode: "insensitive" } },
        { phone: { contains: String(filters.search), mode: "insensitive" } },
        { subject: { contains: String(filters.search), mode: "insensitive" } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.contactSubmission.count({ where }),
      this.prisma.contactSubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          history: {
            orderBy: { createdAt: "desc" },
          },
        },
        skip,
        take: limit,
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findById(id: string): Promise<any | null> {
    return this.prisma.contactSubmission.findUnique({ where: { id } });
  }

  async updateStatusWithHistory(input: UpdateSubmissionStatusInput): Promise<any> {
    const dataToUpdate: any = {
      status: input.status,
      lastHandledById: input.handledById,
      lastHandledByName: input.handledByName,
      lastHandledByRole: input.handledByRole,
      lastHandledAt: new Date(),
    };
    if (input.notes !== undefined) {
      dataToUpdate.notes = input.notes;
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.contactSubmission.update({
        where: { id: input.id },
        data: dataToUpdate,
      });

      await tx.contactSubmissionHistory.create({
        data: {
          submissionId: input.id,
          status: input.status,
          note: input.notes || "",
          userId: input.handledById,
          userName: input.handledByName,
          userRole: input.handledByRole,
        },
      });

      return updated;
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.contactSubmission.delete({
      where: { id },
    });
  }
}
