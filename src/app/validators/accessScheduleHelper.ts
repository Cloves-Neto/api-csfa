export interface AccessScheduleResult {
  allowed: boolean;
  reason?: string;
}

const WEEKEND_DAYS = new Set(["Sat", "Sun"]);

/**
 * Avalia se o instante atual (fuso America/Sao_Paulo) está dentro da política
 * de horário configurada para a conta (`FULL`, `WEEKDAYS`, `BUSINESS_HOURS`).
 */
export function isWithinAccessSchedule(
  schedule: string | undefined | null,
  _role?: string,
  now: Date = new Date()
): AccessScheduleResult {
  const normalized = String(schedule || "FULL").trim().toUpperCase();
  if (!normalized || normalized === "FULL") {
    return { allowed: true };
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "numeric",
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === "weekday")?.value || "";
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;

  if (normalized === "WEEKDAYS") {
    if (WEEKEND_DAYS.has(weekday)) {
      return {
        allowed: false,
        reason: "Acesso permitido apenas em dias úteis (Segunda a Sexta).",
      };
    }
    return { allowed: true };
  }

  if (normalized === "BUSINESS_HOURS") {
    if (WEEKEND_DAYS.has(weekday) || hour < 7 || hour >= 19) {
      return {
        allowed: false,
        reason: "Acesso permitido apenas em horário comercial (Seg-Sex, 07h às 19h).",
      };
    }
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: "Regra de horário de acesso restrita para esta conta.",
  };
}
