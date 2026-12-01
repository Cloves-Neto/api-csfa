import {
  AuditLogRepository,
  type IAuditLogRepository,
} from "../../repositories/log/auditLogRepository";
import {
  SubmissionRepository,
  type ISubmissionRepository,
  type PaginatedSubmissionsResult,
  type SubmissionFilterParams,
  type SubmissionStatusValue,
} from "../../repositories/submission/submissionRepository";
import {
  NotificationService,
  type CreateNotificationInput,
} from "../../services/NotificationService";

export interface GeneralContactDTO {
  name: string;
  email: string;
  phone: string;
  subject?: string | undefined;
  message?: string | undefined;
}

export interface CareersDTO {
  name: string;
  email: string;
  phone: string;
  interestArea?: string | undefined;
  linkedinUrl?: string | undefined;
  presentation?: string | undefined;
  attachmentUrl?: string | undefined;
  linkType?: string | undefined;
  linkUrl?: string | undefined;
}

export interface AdmissionsDTO {
  parentName: string;
  phone: string;
  email: string;
  studentName: string;
  birthDate?: string | undefined;
  grade?: string | undefined;
  notes?: string | undefined;
}

export interface UpdateSubmissionStatusDTO {
  id: string;
  status?: SubmissionStatusValue | undefined;
  notes?: string | undefined;
  userId: string;
  userFirstName?: string | undefined;
  userLastName?: string | undefined;
  userEmail: string;
  userRole: string;
  ipAddress?: string | undefined;
}

export interface ISubmissionUseCase {
  createGeneralContact(input: GeneralContactDTO): Promise<any>;
  createCareers(input: CareersDTO): Promise<any>;
  createAdmissions(input: AdmissionsDTO): Promise<any>;
  list(filters: SubmissionFilterParams): Promise<PaginatedSubmissionsResult>;
  updateStatus(input: UpdateSubmissionStatusDTO): Promise<any | null>;
  delete(id: string, actorId: string, ipAddress?: string): Promise<void>;
}

export class SubmissionUseCaseImpl implements ISubmissionUseCase {
  constructor(
    private readonly submissionRepo: ISubmissionRepository = new SubmissionRepository(),
    private readonly auditRepo: IAuditLogRepository = new AuditLogRepository(),
    private readonly notifyFn: (data: CreateNotificationInput) => Promise<any> = NotificationService.create.bind(NotificationService)
  ) {}

  async createGeneralContact(input: GeneralContactDTO): Promise<any> {
    const submission = await this.submissionRepo.create({
      type: "CONTACT",
      name: input.name,
      email: input.email,
      phone: input.phone,
      subject: input.subject || "Dúvida Geral",
      message: input.message || "",
      status: "PENDING",
    });

    await this.notifyFn({
      title: `Nova Mensagem de Contato: ${input.name}`,
      message: `Assunto: ${input.subject || "Geral"} | Telefone: ${input.phone} | E-mail: ${input.email}`,
      type: "INFO",
      targetRoles: ["SECRETARIA", "ADMIN"],
      senderId: null,
      actionUrl: "/dashboard/atendimento",
    }).catch(() => null);

    return submission;
  }

  async createCareers(input: CareersDTO): Promise<any> {
    const extraData = {
      linkedinUrl: input.linkedinUrl || null,
      presentation: input.presentation || null,
      linkType: input.linkType || null,
      linkUrl: input.linkUrl || null,
    };

    const submission = await this.submissionRepo.create({
      type: "CAREERS",
      name: input.name,
      email: input.email,
      phone: input.phone,
      subject: input.interestArea || "Área Não Especificada",
      message: input.presentation || "",
      attachmentUrl: input.attachmentUrl || null,
      extraData,
      status: "PENDING",
    });

    await this.notifyFn({
      title: `Novo Currículo Recebido: ${input.name}`,
      message: `Área: ${input.interestArea || "Geral"} | Telefone: ${input.phone} | E-mail: ${input.email}`,
      type: "INFO",
      targetRoles: ["SECRETARIA", "ADMIN"],
      senderId: null,
      actionUrl: "/dashboard/atendimento",
      attachmentUrl: input.attachmentUrl || undefined,
      attachmentType: "PDF",
    }).catch(() => null);

    return submission;
  }

  async createAdmissions(input: AdmissionsDTO): Promise<any> {
    const extraData = {
      studentName: input.studentName,
      birthDate: input.birthDate || null,
      grade: input.grade || null,
    };

    const submission = await this.submissionRepo.create({
      type: "ADMISSIONS",
      name: input.parentName,
      email: input.email,
      phone: input.phone,
      subject: input.grade ? `Interesse: ${input.grade}` : "Reserva de Matrícula",
      message: input.notes || `Aluno: ${input.studentName}`,
      extraData,
      status: "PENDING",
    });

    await this.notifyFn({
      title: `Novo Interesse de Matrícula: ${input.studentName}`,
      message: `Responsável: ${input.parentName} | Turma: ${input.grade || "Não informada"} | Contato: ${input.phone}`,
      type: "SUCCESS",
      targetRoles: ["SECRETARIA", "ADMIN"],
      senderId: null,
      actionUrl: "/dashboard/atendimento",
    }).catch(() => null);

    return submission;
  }

  async list(filters: SubmissionFilterParams): Promise<PaginatedSubmissionsResult> {
    return this.submissionRepo.list(filters);
  }

  async updateStatus(input: UpdateSubmissionStatusDTO): Promise<any | null> {
    const existing = await this.submissionRepo.findById(input.id);
    if (!existing) return null;

    const handledByName = input.userFirstName
      ? `${input.userFirstName} ${input.userLastName || ""}`.trim()
      : input.userEmail;
    const nextStatus = (input.status || existing.status) as SubmissionStatusValue;

    const updated = await this.submissionRepo.updateStatusWithHistory({
      id: input.id,
      status: nextStatus,
      notes: input.notes,
      handledById: input.userId,
      handledByName,
      handledByRole: input.userRole,
    });

    await this.auditRepo.create({
      userId: input.userId,
      action: "UPDATE_CONTACT_SUBMISSION",
      module: "SYSTEM",
      details: `Status da submissão (${updated.name} - ${updated.type}) alterado para ${nextStatus}`,
      ipAddress: input.ipAddress,
    });

    return updated;
  }

  async delete(id: string, actorId: string, ipAddress?: string): Promise<void> {
    await this.submissionRepo.delete(id);

    await this.auditRepo.create({
      userId: actorId,
      action: "DELETE_CONTACT_SUBMISSION",
      module: "SYSTEM",
      details: `Submissão removida: ${id}`,
      ipAddress,
    });
  }
}
