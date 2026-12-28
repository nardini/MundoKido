import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addDays, todayIn } from "@/lib/dates";

type Tx = Prisma.TransactionClient;

/** Dias de antecedência para avisar que um reforço está chegando. */
export const BOOSTER_WARNING_DAYS = 30;

export type BoosterStatus = "ATRASADO" | "PROXIMO" | "EM_DIA" | "APLICADO" | "SEM_REFORCO";

/** "YYYY-MM-DD" -> Date à meia-noite UTC (como o banco guarda as colunas @db.Date). */
export function dateOnly(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

/** Date de coluna @db.Date -> "YYYY-MM-DD". */
export function dayOf(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Dias inteiros entre hoje e o dia informado (negativo = já passou). */
export function daysUntil(day: Date, today: string) {
  return Math.round((day.getTime() - dateOnly(today).getTime()) / 86_400_000);
}

/** Mesma vacina = mesmo produto do catálogo, ou o mesmo nome quando foi digitada à mão. */
function vaccineKey(v: { medicationId: string | null; name: string }) {
  return v.medicationId ?? `nome:${v.name.trim().toLocaleLowerCase("pt-BR")}`;
}

type Dose = { id: string; petId: string; medicationId: string | null; name: string; appliedAt: Date; createdAt: Date };

/** Ids das doses que já tiveram uma dose mais nova da mesma vacina (o reforço já foi feito). */
function supersededIds(doses: Dose[]) {
  const latest = new Map<string, Dose>();
  for (const dose of doses) {
    const key = `${dose.petId}|${vaccineKey(dose)}`;
    const current = latest.get(key);
    const newer =
      !current ||
      dose.appliedAt > current.appliedAt ||
      (dose.appliedAt.getTime() === current.appliedAt.getTime() && dose.createdAt > current.createdAt);
    if (newer) latest.set(key, dose);
  }
  const keep = new Set([...latest.values()].map((d) => d.id));
  return new Set(doses.filter((d) => !keep.has(d.id)).map((d) => d.id));
}

export function boosterStatus(nextDoseAt: Date | null, superseded: boolean, today: string): BoosterStatus {
  if (superseded) return "APLICADO";
  if (!nextDoseAt) return "SEM_REFORCO";
  const days = daysUntil(nextDoseAt, today);
  if (days < 0) return "ATRASADO";
  if (days <= BOOSTER_WARNING_DAYS) return "PROXIMO";
  return "EM_DIA";
}

/** Carteira completa de um pet, da dose mais nova para a mais antiga, com a situação de cada reforço. */
export async function petVaccinationCard(clinicId: string, petId: string, timezone: string) {
  const today = todayIn(timezone);
  const doses = await db.vaccination.findMany({
    where: { clinicId, petId },
    orderBy: [{ appliedAt: "desc" }, { createdAt: "desc" }],
    include: {
      vet: { select: { name: true, crmv: true, crmvUf: true } },
      administration: { select: { recordId: true } },
    },
  });
  const superseded = supersededIds(doses);
  return doses.map((dose) => ({ ...dose, status: boosterStatus(dose.nextDoseAt, superseded.has(dose.id), today) }));
}

export type VaccinationCardItem = Awaited<ReturnType<typeof petVaccinationCard>>[number];

/**
 * Reforços da clínica que pedem atenção: atrasados e os que vencem nos próximos `withinDays` dias.
 * Ignora pets inativos e doses que já tiveram reforço aplicado.
 */
export async function dueBoosters(clinicId: string, timezone: string, withinDays = BOOSTER_WARNING_DAYS) {
  const today = todayIn(timezone);
  const candidates = await db.vaccination.findMany({
    where: { clinicId, nextDoseAt: { not: null, lte: dateOnly(addDays(today, withinDays)) }, pet: { active: true } },
    orderBy: { nextDoseAt: "asc" },
    include: { pet: { select: { id: true, name: true, species: true, tutor: { select: { id: true, name: true, phone: true } } } } },
  });
  if (candidates.length === 0) return [];

  const doses = await db.vaccination.findMany({
    where: { clinicId, petId: { in: [...new Set(candidates.map((c) => c.petId))] } },
    select: { id: true, petId: true, medicationId: true, name: true, appliedAt: true, createdAt: true },
  });
  const superseded = supersededIds(doses);
  return candidates
    .filter((c) => !superseded.has(c.id))
    .map((c) => ({ ...c, nextDoseAt: c.nextDoseAt!, days: daysUntil(c.nextDoseAt!, today) }));
}

export type DueBooster = Awaited<ReturnType<typeof dueBoosters>>[number];

/**
 * Coloca na carteira uma vacina aplicada em um atendimento (chamado dentro da transação do prontuário,
 * depois da baixa de estoque, para aproveitar o lote usado).
 */
export async function addVaccinationFromAdministration(
  tx: Tx,
  input: {
    clinicId: string;
    petId: string;
    vetId: string;
    administrationId: string;
    medication: { id: string; name: string; boosterDays: number | null };
    appliedOn: string;
  },
) {
  const movement = await tx.stockMovement.findFirst({
    where: { administrationId: input.administrationId, batch: { lot: { not: null } } },
    orderBy: { createdAt: "asc" },
    select: { batch: { select: { lot: true } } },
  });
  return tx.vaccination.create({
    data: {
      clinicId: input.clinicId,
      petId: input.petId,
      medicationId: input.medication.id,
      name: input.medication.name,
      appliedAt: dateOnly(input.appliedOn),
      nextDoseAt: input.medication.boosterDays ? dateOnly(addDays(input.appliedOn, input.medication.boosterDays)) : null,
      lot: movement?.batch?.lot ?? null,
      vetId: input.vetId,
      administrationId: input.administrationId,
      createdById: input.vetId,
    },
  });
}
