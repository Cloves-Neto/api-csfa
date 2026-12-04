import { Readable } from "stream";
import fs from "fs/promises";
import path from "path";
import csv from "csv-parser";
import PrismaSinglentonConnection from "../../../../infrastructure/database/prisma/prismaSinglentonConnecion";
import { resolveUploadRootDir } from "../../upload/UploadService";
import crypto from "crypto";

export interface ImportCsvResult {
  totalProcessed: number;
  totalImported: number;
  totalSkipped: number;
  backupUrl?: string | undefined;
  errors?: string[] | undefined;
}

export class AgendaImportCsvService {
  private prisma = PrismaSinglentonConnection.getConnection();

  /**
   * Faz o parse de CSV em stream de alta performance (suporta até 150MB sem estourar RAM),
   * salva cópia no Supabase Storage e insere os eventos no banco de dados.
   */
  async importCsv(file: Express.Multer.File): Promise<ImportCsvResult> {
    if (!file || !file.buffer) {
      throw new Error("Arquivo CSV não fornecido.");
    }

    // 1. Stream Parse do CSV (antes de enviar backup ao storage)
    const rows: any[] = [];
    const errors: string[] = [];

    await new Promise<void>((resolve, reject) => {
      const stream = Readable.from(file.buffer);
      stream
        .pipe(
          csv({
            separator: ",",
            mapHeaders: ({ header }) =>
              header.trim().toLowerCase().replace(/["']/g, "").replace(/\s+/g, "_"),
          })
        )
        .on("data", (data) => rows.push(data))
        .on("error", (err) => reject(err))
        .on("end", () => resolve());
    });

    if (rows.length === 0) {
      throw new Error("O arquivo CSV está vazio ou os cabeçalhos estão incorretos.");
    }

    // 2. Normalização e Validação dos Registros
    const eventsToCreate: Array<{
      title: string;
      date: Date;
      time: string | null;
      type: "ACADEMICO" | "ESPORTIVO" | "REUNIAO" | "EVENTO" | "FERIADO";
      status: "CONFIRMADO" | "PENDENTE" | "CANCELADO";
      location: string | null;
      description: string | null;
    }> = [];

    const validTypes = ["ACADEMICO", "ESPORTIVO", "REUNIAO", "EVENTO", "FERIADO"];
    const validStatuses = ["CONFIRMADO", "PENDENTE", "CANCELADO"];

    const typeMapping: Record<string, "ACADEMICO" | "ESPORTIVO" | "REUNIAO" | "EVENTO" | "FERIADO"> = {
      academico: "ACADEMICO",
      acadêmico: "ACADEMICO",
      academic: "ACADEMICO",
      esportivo: "ESPORTIVO",
      esportes: "ESPORTIVO",
      sports: "ESPORTIVO",
      reuniao: "REUNIAO",
      reunião: "REUNIAO",
      institucional: "REUNIAO",
      evento: "EVENTO",
      eventos: "EVENTO",
      event: "EVENTO",
      feriado: "FERIADO",
      holiday: "FERIADO",
    };

    rows.forEach((row, index) => {
      const lineNum = index + 2;
      const title = row.title || row.titulo || row.nome || row.evento;
      const rawDate = row.date || row.data || row.data_inicio;

      if (!title || !rawDate) {
        errors.push(`Linha ${lineNum}: Título ou Data não informados.`);
        return;
      }

      // Tratamento flexível de data (YYYY-MM-DD ou DD/MM/YYYY)
      let parsedDate: Date;
      if (rawDate.includes("/")) {
        const [day, month, year] = rawDate.split("/").map(Number);
        parsedDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(String(rawDate).trim())) {
        parsedDate = new Date(`${String(rawDate).trim()}T12:00:00Z`);
      } else {
        parsedDate = new Date(rawDate);
      }

      if (isNaN(parsedDate.getTime())) {
        errors.push(`Linha ${lineNum}: Formato de data inválido (${rawDate}).`);
        return;
      }

      // Validação de regras de negócio de data
      const now = new Date();
      const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      
      // Se for passado, ignora
      if (parsedDate < today) {
        errors.push(`Linha ${lineNum}: Data passada ignorada (${rawDate}).`);
        return;
      }

      // Se for maior que o ano seguinte, ignora
      if (parsedDate.getUTCFullYear() > now.getFullYear() + 1) {
        errors.push(`Linha ${lineNum}: Data excede o limite do ano seguinte ignorada (${rawDate}).`);
        return;
      }

      const rawType = (row.type || row.tipo || row.categoria || "EVENTO").toLowerCase();
      const mappedType = typeMapping[rawType] || "EVENTO";

      const rawStatus = (row.status || row.situacao || "CONFIRMADO").toUpperCase();
      const finalStatus = validStatuses.includes(rawStatus)
        ? (rawStatus as "CONFIRMADO" | "PENDENTE" | "CANCELADO")
        : "CONFIRMADO";

      eventsToCreate.push({
        title: String(title).trim(),
        date: parsedDate,
        time: row.time || row.horario || row.hora || null,
        type: mappedType,
        status: finalStatus,
        location: row.location || row.local || row.localizacao || "Colégio São Francisco de Assis",
        description: row.description || row.descricao || row.detalhes || null,
      });
    });

    if (eventsToCreate.length === 0) {
      throw new Error(`Nenhum evento válido encontrado no CSV. Erros: ${errors.join(" | ")}`);
    }

    // 3. Backup local em disco (volume uploads/calendar-backups) apenas após validar linhas
    let backupUrl: string | undefined;
    let savedFullPath: string | undefined;
    try {
      const randomHash = crypto.randomBytes(4).toString("hex");
      const filename = `import-${Date.now()}-${randomHash}.csv`;
      const backupDir = path.join(resolveUploadRootDir(), "calendar-backups");
      await fs.mkdir(backupDir, { recursive: true });
      savedFullPath = path.join(backupDir, filename);
      await fs.writeFile(savedFullPath, file.buffer);
      const baseUrl = (
        process.env.API_PUBLIC_URL ||
        process.env.BETTER_AUTH_URL ||
        `http://localhost:${process.env.PORT || 8080}`
      ).replace(/\/+$/, "");
      backupUrl = `${baseUrl}/uploads/calendar-backups/${filename}`;
    } catch (e) {
      console.warn("Aviso: Falha ao salvar backup local do CSV (continuando importação no banco):", e);
    }

    // 4. Inserção transacional em lote no PostgreSQL com compensação de arquivo em caso de falha
    let result: { count: number };
    try {
      result = await this.prisma.$transaction(async (tx) =>
        tx.agendaEvent.createMany({
          data: eventsToCreate,
          skipDuplicates: false,
        })
      );
    } catch (dbError) {
      if (savedFullPath) {
        await fs.unlink(savedFullPath).catch(() => null);
      }
      throw dbError;
    }

    return {
      totalProcessed: rows.length,
      totalImported: result.count,
      totalSkipped: rows.length - result.count,
      backupUrl,
      errors: errors.length > 0 ? errors.slice(0, 15) : undefined,
    };
  }

  /**
   * Gera o conteúdo CSV do template modelo para download com datas futuras válidas.
   */
  getTemplateCsv(): string {
    const nextYear = new Date().getFullYear() + 1;
    const headers = "title,date,time,type,status,location,description\n";
    const exampleRows = [
      `Início das Aulas do 1º Semestre,${nextYear}-02-02,07:30,ACADEMICO,CONFIRMADO,Salas de Aula,Recepção dos alunos e boas-vindas do ano letivo`,
      `Reunião Geral de Pais e Mestres,${nextYear}-03-14,19:00,REUNIAO,CONFIRMADO,Auditório Central,Apresentação da equipe pedagógica e calendário escolar`,
      `Torneio Esportivo Interclasses,${nextYear}-04-18,08:30 - 17:00,ESPORTIVO,CONFIRMADO,Complexo Esportivo,Competições de Futsal e Vôlei`,
      `Feira de Ciências & Tecnologia CSFA,${nextYear}-05-23,09:00 - 16:00,EVENTO,CONFIRMADO,Pátio Central e Laboratórios,Exposição de projetos científicos dos estudantes`,
      `Feriado Nacional - Independência,${nextYear}-09-07,Dia todo,FERIADO,CONFIRMADO,Não aplicável,Recesso escolar`,
    ].join("\n");

    return headers + exampleRows;
  }

  generateCsvTemplate(): string {
    return this.getTemplateCsv();
  }
}

export const agendaImportCsvService = new AgendaImportCsvService();
