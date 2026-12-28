import "server-only";
import { db } from "@/lib/db";
import { addDays, dayRange, localToUtc, todayIn } from "@/lib/dates";
import { getSpecialDays, getWeekHours, hoursFor, type DayHours } from "@/lib/hours";

/** Duração das consultas marcadas pelo portal (minutos). Também é o intervalo entre os horários oferecidos. */
export const ONLINE_SLOT_MIN = 30;
/** Até quantos dias à frente o tutor pode marcar. */
export const BOOKING_WINDOW_DAYS = 30;
/** Quantas consultas futuras marcadas online cada pet pode ter ao mesmo tempo. */
export const MAX_UPCOMING_ONLINE_PER_PET = 2;

const BLOCKING = ["AGENDADA", "CONFIRMADA", "CONCLUIDA"] as const;

export type BookingDay = { day: string; open: boolean; note: string | null };
export type Slot = { time: string; startsAt: Date; vetIds: string[] };

/** Veterinários ativos da clínica, que podem receber consultas. */
export function listBookableVets(clinicId: string) {
  return db.user.findMany({
    where: { clinicId, role: "VETERINARIO", active: true },
    select: { id: true, name: true, specialty: true },
    orderBy: { name: "asc" },
  });
}

/** Dias da janela de agendamento, marcando os que a clínica abre. */
export async function listBookingDays(clinicId: string, timezone: string): Promise<BookingDay[]> {
  const today = todayIn(timezone);
  const last = addDays(today, BOOKING_WINDOW_DAYS);
  const [week, specials] = await Promise.all([getWeekHours(clinicId), getSpecialDays(clinicId, today, last)]);
  const days: BookingDay[] = [];
  for (let offset = 0; offset <= BOOKING_WINDOW_DAYS; offset++) {
    const day = addDays(today, offset);
    const hours = hoursFor(day, week, specials);
    days.push({ day, open: hours.open, note: hours.note });
  }
  return days;
}

function minutesOf(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function timeOf(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Horários livres de um dia: dentro do horário de funcionamento, com a antecedência mínima
 * da clínica e com pelo menos um veterinário (ou o escolhido) sem consulta no horário.
 */
export async function getAvailableSlots(input: {
  clinicId: string;
  timezone: string;
  leadHours: number;
  day: string;
  vetId?: string | null;
}): Promise<{ hours: DayHours; slots: Slot[] }> {
  const { clinicId, timezone, day } = input;
  const today = todayIn(timezone);
  const [week, specials, allVets] = await Promise.all([
    getWeekHours(clinicId),
    getSpecialDays(clinicId, day, day),
    listBookableVets(clinicId),
  ]);
  const hours = hoursFor(day, week, specials);
  const vets = input.vetId ? allVets.filter((v) => v.id === input.vetId) : allVets;
  if (!hours.open || !hours.opensAt || !hours.closesAt || vets.length === 0) return { hours, slots: [] };
  if (day < today || day > addDays(today, BOOKING_WINDOW_DAYS)) return { hours, slots: [] };

  const { start, end } = dayRange(day, timezone);
  const busy = await db.appointment.findMany({
    where: {
      clinicId,
      vetId: { in: vets.map((v) => v.id) },
      status: { in: [...BLOCKING] },
      startsAt: { gte: new Date(start.getTime() - 8 * 3_600_000), lt: end },
    },
    select: { vetId: true, startsAt: true, durationMin: true },
  });

  const earliest = Date.now() + input.leadHours * 3_600_000;
  const slots: Slot[] = [];
  for (let m = minutesOf(hours.opensAt); m + ONLINE_SLOT_MIN <= minutesOf(hours.closesAt); m += ONLINE_SLOT_MIN) {
    const time = timeOf(m);
    const startsAt = localToUtc(`${day}T${time}`, timezone);
    if (startsAt.getTime() < earliest) continue;
    const endsAt = startsAt.getTime() + ONLINE_SLOT_MIN * 60_000;
    const vetIds = vets
      .filter(
        (v) =>
          !busy.some(
            (a) =>
              a.vetId === v.id &&
              a.startsAt.getTime() < endsAt &&
              a.startsAt.getTime() + a.durationMin * 60_000 > startsAt.getTime(),
          ),
      )
      .map((v) => v.id);
    if (vetIds.length) slots.push({ time, startsAt, vetIds });
  }
  return { hours, slots };
}
