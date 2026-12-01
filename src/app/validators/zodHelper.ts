import { z } from "zod";

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; message: string };

/**
 * Valida payloads HTTP usando Zod e retorna a primeira mensagem de erro amigável.
 */
export function validateSchema<T>(schema: z.ZodType<T>, data: unknown): ValidationResult<T> {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }

  const message = result.error.issues[0]?.message || "Dados inválidos.";
  return { success: false, message };
}
