import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { validateFileSignature } from "../../validators/magicBytesValidator";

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

export function resolveUploadRootDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), "uploads");
}

function resolvePublicBaseUrl(): string {
  const raw =
    process.env.API_PUBLIC_URL ||
    process.env.BETTER_AUTH_URL ||
    `http://localhost:${process.env.PORT || 8080}`;
  return raw.replace(/\/+$/, "");
}

export function sanitizeFolderPath(folder?: string): string {
  if (!folder) return "geral";

  const segments = folder
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) =>
      segment
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
    )
    .filter((segment) => Boolean(segment) && segment !== "." && segment !== "..");

  return segments.length > 0 ? segments.join("/") : "geral";
}

export class UploadService {
  private readonly uploadRootDir: string;

  constructor(uploadRootDir: string = resolveUploadRootDir()) {
    this.uploadRootDir = uploadRootDir;
  }

  /**
   * Valida a assinatura binária (magic bytes) e grava o arquivo no volume local em disco.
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

    const ext = path.extname(file.originalname).toLowerCase();
    const originalBaseName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .slice(0, 40) || "arquivo";

    const randomHash = crypto.randomBytes(6).toString("hex");
    const filename = `${originalBaseName}-${Date.now()}-${randomHash}${ext}`;

    const sanitizedFolder = sanitizeFolderPath(folder);
    const relativePath = `${sanitizedFolder}/${filename}`;
    const targetDir = path.resolve(this.uploadRootDir, sanitizedFolder);
    const fullPath = path.resolve(this.uploadRootDir, relativePath);

    if (!targetDir.startsWith(this.uploadRootDir) || !fullPath.startsWith(this.uploadRootDir)) {
      throw new Error("Caminho de destino inválido.");
    }

    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    const publicUrl = `${resolvePublicBaseUrl()}/uploads/${relativePath}`;

    return {
      url: publicUrl,
      path: relativePath,
      filename,
      mimetype: file.mimetype,
      size: file.size,
    };
  }

  /**
   * Extrai o path relativo dentro da pasta de uploads a partir da URL pública.
   */
  extractStoragePathFromUrl(fileUrl: string | null | undefined): string | null {
    if (!fileUrl) return null;
    const marker = "/uploads/";
    const idx = fileUrl.indexOf(marker);
    if (idx === -1) return null;

    const rawPath = fileUrl.slice(idx + marker.length).split("?")[0];
    return rawPath ? decodeURIComponent(rawPath) : null;
  }

  /**
   * Remove um arquivo do volume local a partir de seu path relativo.
   */
  async deleteFile(filePath: string): Promise<boolean> {
    if (!filePath) return false;

    const normalized = filePath.replace(/^\/+/, "");
    const fullPath = path.resolve(this.uploadRootDir, normalized);
    if (!fullPath.startsWith(this.uploadRootDir)) {
      return false;
    }

    try {
      await fs.unlink(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Remove um arquivo local a partir da URL pública (best-effort para limpeza de órfãos).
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
