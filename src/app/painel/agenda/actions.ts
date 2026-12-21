"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatDateTime, localToUtc, toDateInput } from "@/lib/dates";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalText } from "@/lib/forms";
import { STATUS_LABELS, STATUSES } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";

const schema = z.object({
  petId: z.string().min(1, "Escolha o pet."),
  vetId: z.string().min(1, "Escolha o veterinário."),
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Informe data e horário."),
  durationMin: z.coerce.number().int().min(10, "Duração mínima de 10 minutos.").max(480),
  reason: z.string().trim().min(2, "Informe o motivo da consulta."),
  notes: optionalText,
});

const FIELDS = ["petId", "vetId", "startsAt", "durationMin", "reason", "notes"];
const BLOCKING = ["AGENDADA", "CONFIRMADA", "CONCLUIDA"] as const;

/** Marca (appointmentId null) ou remarca/edita uma consulta. */
export async function saveAppointment(appointmentId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const data = parsed.data;

  const [pet, vet] = await Promise.all([
    db.pet.findFirst({ where: { id: data.petId, clinicId: user.clinicId, active: true }, select: { id: true, name: true } }),
    db.user.findFirst({ where: { id: data.vetId, clinicId: user.clinicId, active: true, role: "VETERINARIO" }, select: { id: true, name: true } }),
  ]);
  if (!pet) return { error: "Pet não encontrado.", fields };
  if (!vet) return { error: "Veterinário não encontrado.", fields };

  const startsAt = localToUtc(data.startsAt, user.timezone);
  const endsAt = new Date(startsAt.getTime() + data.durationMin * 60_000);

  // Conflito: outra consulta do mesmo veterinário que se sobrepõe ao horário.
  const sameDay = await db.appointment.findMany({
    where: {
      clinicId: user.clinicId,
      vetId: vet.id,
      status: { in: [...BLOCKING] },
      id: appointmentId ? { not: appointmentId } : undefined,
      startsAt: { gte: new Date(startsAt.getTime() - 8 * 3_600_000), lt: endsAt },
    },
    select: { startsAt: true, durationMin: true },
  });
  const conflict = sameDay.find((a) => a.startsAt.getTime() + a.durationMin * 60_000 > startsAt.getTime());
  if (conflict) {
    return { error: `${vet.name} já tem uma consulta nesse horário. Escolha outro horário ou outro veterinário.`, fields };
  }

  const values = { petId: pet.id, vetId: vet.id, startsAt, durationMin: data.durationMin, reason: data.reason, notes: data.notes };

  if (appointmentId) {
    const before = await db.appointment.findFirst({ where: { id: appointmentId, clinicId: user.clinicId } });
    if (!before) return { error: "Consulta não encontrada.", fields };
    await db.appointment.update({ where: { id: before.id }, data: values });
    await audit(user, {
      action: "EDITAR",
      entity: "consulta",
      entityId: before.id,
      summary: `Editou a consulta de ${pet.name} (${formatDateTime(startsAt, user.timezone)})`,
      changes: diffChanges(before, values),
    });
    revalidatePath(`/painel/agenda/${appointmentId}`);
    revalidatePath("/painel/agenda");
    return { success: "Consulta atualizada.", fields };
  }

  const created = await db.appointment.create({ data: { ...values, clinicId: user.clinicId, createdById: user.id } });
  await audit(user, {
    action: "CRIAR",
    entity: "consulta",
    entityId: created.id,
    summary: `Marcou consulta de ${pet.name} com ${vet.name} em ${formatDateTime(startsAt, user.timezone)}`,
  });
  revalidatePath("/painel/agenda");
  redirect(`/painel/agenda?visao=dia&data=${toDateInput(startsAt, user.timezone)}&marcada=1`);
}

const statusSchema = z.object({ appointmentId: z.string().min(1), status: z.enum(STATUSES) });

export async function setAppointmentStatus(formData: FormData) {
  const user = await requireClinicUser();
  const { appointmentId, status } = statusSchema.parse(Object.fromEntries(formData));
  const before = await db.appointment.findFirst({
    where: { id: appointmentId, clinicId: user.clinicId },
    select: { id: true, status: true, startsAt: true, pet: { select: { name: true } } },
  });
  if (!before) return;
  await db.appointment.update({ where: { id: before.id }, data: { status } });
  if (before.status !== status) {
    await audit(user, {
      action: "STATUS",
      entity: "consulta",
      entityId: before.id,
      summary: `Mudou a consulta de ${before.pet.name} (${formatDateTime(before.startsAt, user.timezone)}) para ${STATUS_LABELS[status]}`,
      changes: diffChanges(before, { status }),
    });
  }
  revalidatePath("/painel/agenda");
  revalidatePath(`/painel/agenda/${appointmentId}`);
}
