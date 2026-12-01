export interface FileSignatureValidationResult {
  valid: boolean;
  reason?: string;
}

function startsWithBytes(buffer: Buffer, signature: number[], offset = 0): boolean {
  if (buffer.length < offset + signature.length) return false;
  return signature.every((byte, idx) => buffer[offset + idx] === byte);
}

/**
 * Valida a assinatura binária real (Magic Bytes) do arquivo enviado,
 * bloqueando falsificação de Content-Type/extensão e vetores XSS em SVG.
 */
export function validateFileSignature(
  buffer: Buffer,
  mimetype: string,
  originalname: string
): FileSignatureValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, reason: "Arquivo vazio ou corrompido." };
  }

  const mime = String(mimetype || "").toLowerCase();
  const ext = String(originalname || "").toLowerCase();

  if (mime === "image/jpeg" || mime === "image/jpg" || ext.endsWith(".jpg") || ext.endsWith(".jpeg")) {
    return startsWithBytes(buffer, [0xff, 0xd8, 0xff])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para imagem JPEG." };
  }

  if (mime === "image/png" || ext.endsWith(".png")) {
    return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para imagem PNG." };
  }

  if (mime === "image/gif" || ext.endsWith(".gif")) {
    return startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para imagem GIF." };
  }

  if (mime === "image/webp" || ext.endsWith(".webp")) {
    const isRiff = startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46], 0);
    const isWebp = startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8);
    return isRiff && isWebp
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para imagem WEBP." };
  }

  if (mime === "application/pdf" || ext.endsWith(".pdf")) {
    return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para documento PDF." };
  }

  if (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext.endsWith(".docx")
  ) {
    return startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para documento DOCX." };
  }

  if (mime === "application/msword" || ext.endsWith(".doc")) {
    return startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
      ? { valid: true }
      : { valid: false, reason: "Assinatura binária inválida para documento DOC." };
  }

  if (mime === "image/svg+xml" || ext.endsWith(".svg")) {
    const snippet = buffer.toString("utf8", 0, Math.min(buffer.length, 8192)).trim();
    if (!/<svg[\s>]/i.test(snippet)) {
      return { valid: false, reason: "Conteúdo SVG inválido." };
    }
    const fullText = buffer.toString("utf8");
    if (/<script\b|javascript\s*:|\son\w+\s*=/i.test(fullText)) {
      return { valid: false, reason: "SVG bloqueado por conter conteúdo executável/XSS." };
    }
    return { valid: true };
  }

  return { valid: false, reason: `Formato de arquivo não suportado (${mimetype || ext}).` };
}
