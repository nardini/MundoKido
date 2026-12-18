import "server-only";
import { db } from "@/lib/db";

export const WEEKDAY_LABELS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export type WeekHours = { weekday: number; open: boolean; opensAt: string; closesAt: string };
export type DayHours = { open: boolean; opensAt: string | null; closesAt: string | null; note: string | null; special: boolean };

/** Usado enquanto a clínica não configurou o próprio horário. */
export const DEFAULT_HOURS: WeekHours[] = [
  { weekday: 0, open: false, opensAt: "08:00", closesAt: "12:00" },
  ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, open: true, opensAt: "08:00", closesAt: "18:00" })),
  { weekday: 6, open: true, opensAt: "08:00", closesAt: "12:00" },
];

export async function getWeekHours(clinicId: string): Promise<WeekHours[]> {
  const rows = await db.openingHours.findMany({ where: { clinicId } });
  return DEFAULT_HOURS.map((d) => {
    const row = rows.find((r) => r.weekday === d.weekday);
    return row ? { weekday: row.weekday, open: row.open, opensAt: row.opensAt, closesAt: row.closesAt } : d;
  });
}

/** "YYYY-MM-DD" -> Date guardado como data pura (UTC). */
export function dateOnly(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

export function weekdayOf(day: string) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

/** Dias especiais entre duas datas (inclusive), indexados por "YYYY-MM-DD". */
export async function getSpecialDays(clinicId: string, from: string, to: string) {
  const rows = await db.specialDay.findMany({
    where: { clinicId, date: { gte: dateOnly(from), lte: dateOnly(to) } },
    orderBy: { date: "asc" },
  });
  return new Map(rows.map((r) => [r.date.toISOString().slice(0, 10), r]));
}

type Special = Awaited<ReturnType<typeof getSpecialDays>> extends Map<string, infer V> ? V : never;

export function hoursFor(day: string, week: WeekHours[], specials: Map<string, Special>): DayHours {
  const special = specials.get(day);
  if (special) {
    return { open: special.open, opensAt: special.opensAt, closesAt: special.closesAt, note: special.note, special: true };
  }
  const regular = week[weekdayOf(day)];
  return { open: regular.open, opensAt: regular.opensAt, closesAt: regular.closesAt, note: null, special: false };
}

export function describeHours(hours: DayHours) {
  if (!hours.open) return "Fechado";
  return `${hours.opensAt} às ${hours.closesAt}`;
}

/** Horários serializáveis para formulários (semana padrão + dias especiais dos próximos meses). */
export async function getFormHours(clinicId: string, today: string) {
  const until = new Date(`${today}T12:00:00Z`);
  until.setUTCDate(until.getUTCDate() + 365);
  const [week, specials] = await Promise.all([
    getWeekHours(clinicId),
    getSpecialDays(clinicId, today, until.toISOString().slice(0, 10)),
  ]);
  return {
    week: week.map(({ open, opensAt, closesAt }) => ({ open, opensAt, closesAt })),
    specials: Object.fromEntries(
      [...specials].map(([day, s]) => [day, { open: s.open, opensAt: s.opensAt, closesAt: s.closesAt, note: s.note }]),
    ),
  };
}
