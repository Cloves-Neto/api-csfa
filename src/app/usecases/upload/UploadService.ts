import { supabase } from "../../../infrastructure/supabase/supabaseClient";
import { validateFileSignature } from "../../validators/magicBytesValidator";
import path from "path";
import crypto from "crypto";

export interface UploadFileOptions {
  file: Express.Multer.File;
  folder?: string;
}

export interface UploadResult {
  url: string;
  path: string;
  filename: string;
  mimetype: string;
  size: number;
}

export class FileSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileSignatureError";
  }
}

export class UploadService {
  private defaultBucket = process.env.SUPABASE_BUCKET_NAME || "csfa-media";

  /**
   * Valida a assinatura binária (magic bytes) e envia o arquivo para o Supabase Storage.
   */
  async uploadFile(options: UploadFileOptions): Promise<UploadResult> {
    const { file, folder = "geral" } = options;

    if (!file) {
      throw new Error("Nenhum arquivo fornecido para upload.");
    }

    const signatureCheck = validateFileSignature(file.buffer, file.mimetype, file.originalname);
    if (!signatureCheck.valid) {
      throw new FileSignatureError(signatureCheck.reason || "Assinatura binária inválida.");
    }

    // Sanitiza o nome original e gera um hash único para evitar colisão
    const ext = path.extname(file.originalname).toLowerCase();
    const originalBaseName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .slice(0, 40);

    const randomHash = crypto.randomBytes(6).toString("hex");
    const filename = `${originalBaseName}-${Date.now()}-${randomHash}${ext}`;

    // Sanitiza o nome da pasta de destino
    const sanitizedFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase();
    const filePath = `${sanitizedFolder}/${filename}`;

    // Upload do Buffer direto no Supabase Storage
    const { data, error } = await supabase.storage
      .from(this.defaultBucket)
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (error) {
      console.error("Erro no Supabase Storage Upload:", error);
      throw new Error(`Falha ao salvar arquivo no Supabase: ${error.message}`);
    }

    // Recupera a URL pública do arquivo
    const { data: publicData } = supabase.storage
      .from(this.defaultBucket)
      .getPublicUrl(data.path);

    return {
      url: publicData.publicUrl,
      path: data.path,
      filename,
      mimetype: file.mimetype,
      size: file.size,
    };
  }

  /**
   * Extrai o path relativo dentro do bucket a partir de uma URL pública do Supabase Storage.
   */
  extractStoragePathFromUrl(fileUrl: string | null | undefined): string | null {
    if (!fileUrl || !fileUrl.includes("/storage/v1/object/")) return null;
    const marker = `/${this.defaultBucket}/`;
    const idx = fileUrl.indexOf(marker);
    if (idx === -1) return null;

    const rawPath = fileUrl.slice(idx + marker.length).split("?")[0];
    return rawPath ? decodeURIComponent(rawPath) : null;
  }

  /**
   * Remove um arquivo do bucket do Supabase Storage a partir de seu path relativo.
   */
  async deleteFile(filePath: string): Promise<boolean> {
    if (!filePath) return false;

    const { error } = await supabase.storage
      .from(this.defaultBucket)
      .remove([filePath]);

    if (error) {
      console.error("Erro ao deletar arquivo no Supabase Storage:", error);
      return false;
    }

    return true;
  }

  /**
   * Remove um arquivo do Supabase Storage a partir da URL pública (best-effort para limpeza de órfãos).
   */
  async deleteByUrl(fileUrl: string | null | undefined): Promise<boolean> {
    try {
      const storagePath = this.extractStoragePathFromUrl(fileUrl);
      if (!storagePath) return false;
      return await this.deleteFile(storagePath);
    } catch {
      return false;
    }
  }
}

export const uploadService = new UploadService();
