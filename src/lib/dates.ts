/**
 * Datas e horários no fuso da clínica.
 * O banco guarda tudo em UTC; a tela mostra e recebe no fuso da clínica (padrão: America/Sao_Paulo).
 */

export const DEFAULT_TZ = "America/Sao_Paulo";

/** Diferença (ms) entre o horário local no fuso `tz` e UTC no instante `date`. */
function tzOffsetMs(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - date.getTime();
}

/** Converte "2026-12-17T14:30" (horário local da clínica) para um Date em UTC. */
export function localToUtc(local: string, tz = DEFAULT_TZ): Date {
  const naive = new Date(`${local.length === 10 ? `${local}T00:00` : local}:00Z`);
  if (Number.isNaN(naive.getTime())) throw new Error("Data inválida.");
  const first = naive.getTime() - tzOffsetMs(naive, tz);
  // Segunda passada corrige mudanças de horário de verão.
  return new Date(naive.getTime() - tzOffsetMs(new Date(first), tz));
}

/** Data de hoje (YYYY-MM-DD) no fuso da clínica. */
export function todayIn(tz = DEFAULT_TZ) {
  return toDateInput(new Date(), tz);
}

/** Date -> "YYYY-MM-DD" no fuso da clínica. */
export function toDateInput(date: Date, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Date -> "YYYY-MM-DDTHH:mm" no fuso da clínica (valor de <input type="datetime-local">). */
export function toDateTimeInput(date: Date, tz = DEFAULT_TZ) {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return `${toDateInput(date, tz)}T${time}`;
}

/** Início e fim (UTC) de um dia "YYYY-MM-DD" no fuso da clínica. */
export function dayRange(day: string, tz = DEFAULT_TZ) {
  const start = localToUtc(`${day}T00:00`, tz);
  const next = new Date(`${day}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const end = localToUtc(`${next.toISOString().slice(0, 10)}T00:00`, tz);
  return { start, end };
}

export function addDays(day: string, amount: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function isDateInput(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function formatDate(date: Date, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, dateStyle: "short" }).format(date);
}

export function formatTime(date: Date, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(date);
}

export function formatDateTime(date: Date, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(date);
}

export function formatLongDay(day: string, tz = DEFAULT_TZ) {
  const text = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(
    localToUtc(`${day}T12:00`, tz),
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Data de nascimento (guardada como data pura, em UTC) -> "dd/mm/aaaa". */
export function formatBirthDate(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", dateStyle: "short" }).format(date);
}

/** Idade aproximada a partir da data de nascimento. */
export function formatAge(birthDate: Date, now = new Date()) {
  let months = (now.getUTCFullYear() - birthDate.getUTCFullYear()) * 12 + (now.getUTCMonth() - birthDate.getUTCMonth());
  if (now.getUTCDate() < birthDate.getUTCDate()) months -= 1;
  if (months < 1) return "menos de 1 mês";
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "ano" : "anos"}`;
}
