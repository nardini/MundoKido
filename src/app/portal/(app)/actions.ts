"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { MAX_UPCOMING_ONLINE_PER_PET, ONLINE_SLOT_MIN, getAvailableSlots } from "@/lib/booking";
import { formatDateTime, isDateInput } from "@/lib/dates";
import type { FormState } from "@/lib/form-state";
import { formFields } from "@/lib/forms";
import { PORTAL_CLINIC_COOKIE, portalActor, requirePortalLink, requirePortalUser } from "@/lib/portal";

/** Troca a clínica mostrada no portal (para quem é cliente de mais de uma). */
export async function switchClinic(formData: FormData) {
  const user = await requirePortalUser();
  const clinicId = String(formData.get("clinicId") ?? "");
  if (!user.links.some((l) => l.clinicId === clinicId)) return;
  (await cookies()).set(PORTAL_CLINIC_COOKIE, clinicId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/portal");
}

const bookSchema = z.object({
  petId: z.string().min(1, "Escolha o pet."),
  vetId: z.string().optional().default(""),
  day: z.string().refine(isDateInput, "Escolha o dia."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Escolha um horário."),
  reason: z.string().trim().min(3, "Conte em poucas palavras o motivo da consulta.").max(200, "Motivo muito longo."),
  notes: z.string().trim().max(500, "Observação muito longa.").optional().default(""),
});

/** O tutor marca uma consulta pelo portal, num horário livre. */
export async function bookOnline(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePortalLink();
  const link = user.current;
  const fields = formFields(formData, ["petId", "vetId", "day", "time", "reason", "notes"]);
  if (!link.onlineBooking) return { error: "Esta clínica não está aceitando agendamentos online. Ligue para marcar.", fields };

  const parsed = bookSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const data = parsed.data;

  const pet = await db.pet.findFirst({
    where: { id: data.petId, clinicId: link.clinicId, tutorId: link.tutorId, active: true },
    select: { id: true, name: true },
  });
  if (!pet) return { error: "Pet não encontrado.", fields };

  const upcoming = await db.appointment.count({
    where: { petId: pet.id, source: "PORTAL", status: { in: ["AGENDADA", "CONFIRMADA"] }, startsAt: { gt: new Date() } },
  });
  if (upcoming >= MAX_UPCOMING_ONLINE_PER_PET) {
    return { error: `${pet.name} já tem ${upcoming} consultas marcadas pelo portal. Para marcar mais, fale com a clínica.`, fields };
  }

  const { slots } = await getAvailableSlots({
    clinicId: link.clinicId,
    timezone: link.timezone,
    leadHours: link.bookingLeadHours,
    day: data.day,
    vetId: data.vetId || null,
  });
  const slot = slots.find((s) => s.time === data.time);
  if (!slot) return { error: "Esse horário acabou de ser ocupado. Escolha outro.", fields: { ...fields, time: "" } };

  const startsAt = slot.startsAt;
  const endsAt = new Date(startsAt.getTime() + ONLINE_SLOT_MIN * 60_000);

  // O mesmo pet não pode ter duas consultas no mesmo horário.
  const petBusy = await db.appointment.findFirst({
    where: {
      petId: pet.id,
      status: { in: ["AGENDADA", "CONFIRMADA"] },
      startsAt: { gte: new Date(startsAt.getTime() - 8 * 3_600_000), lt: endsAt },
    },
    select: { startsAt: true, durationMin: true },
  });
  if (petBusy && petBusy.startsAt.getTime() + petBusy.durationMin * 60_000 > startsAt.getTime()) {
    return { error: `${pet.name} já tem uma consulta nesse horário.`, fields };
  }

  // Tenta os veterinários livres em ordem; o lock evita que dois tutores peguem o mesmo horário ao mesmo tempo.
  for (const vetId of slot.vetIds) {
    const created = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${vetId}))`;
      const clash = await tx.appointment.findFirst({
        where: {
          vetId,
          status: { in: ["AGENDADA", "CONFIRMADA", "CONCLUIDA"] },
          startsAt: { gte: new Date(startsAt.getTime() - 8 * 3_600_000), lt: endsAt },
        },
        select: { startsAt: true, durationMin: true },
        orderBy: { startsAt: "desc" },
      });
      if (clash && clash.startsAt.getTime() + clash.durationMin * 60_000 > startsAt.getTime()) return null;
      return tx.appointment.create({
        data: {
          clinicId: link.clinicId,
          petId: pet.id,
          vetId,
          createdById: user.id,
          startsAt,
          durationMin: ONLINE_SLOT_MIN,
          reason: data.reason,
          notes: data.notes || null,
          source: "PORTAL",
        },
        select: { id: true, vet: { select: { name: true } } },
      });
    });
    if (created) {
      await audit(portalActor(user), {
        action: "CRIAR",
        entity: "consulta",
        entityId: created.id,
        summary: `Marcou pelo portal a consulta de ${pet.name} com ${created.vet.name} em ${formatDateTime(startsAt, link.timezone)}`,
      });
      revalidatePath("/portal");
      revalidatePath("/painel/agenda");
      redirect("/portal?marcada=1");
    }
  }
  return { error: "Esse horário acabou de ser ocupado. Escolha outro.", fields: { ...fields, time: "" } };
}

/** O tutor desmarca uma consulta futura, respeitando a antecedência mínima da clínica. */
export async function cancelOnline(formData: FormData) {
  const user = await requirePortalLink();
  const link = user.current;
  const appointmentId = z.string().min(1).parse(formData.get("appointmentId"));
  const appointment = await db.appointment.findFirst({
    where: {
      id: appointmentId,
      clinicId: link.clinicId,
      pet: { tutorId: link.tutorId },
      status: { in: ["AGENDADA", "CONFIRMADA"] },
    },
    select: { id: true, startsAt: true, notes: true, status: true, pet: { select: { name: true } } },
  });
  if (!appointment) redirect("/portal?erro=consulta");
  if (appointment.startsAt.getTime() < Date.now() + link.bookingLeadHours * 3_600_000) redirect("/portal?erro=prazo");

  const note = "Desmarcada pelo tutor no portal.";
  await db.appointment.update({
    where: { id: appointment.id },
    data: { status: "CANCELADA", notes: appointment.notes ? `${appointment.notes}\n${note}` : note },
  });
  await audit(portalActor(user), {
    action: "STATUS",
    entity: "consulta",
    entityId: appointment.id,
    summary: `Desmarcou pelo portal a consulta de ${appointment.pet.name} (${formatDateTime(appointment.startsAt, link.timezone)})`,
    changes: diffChanges(appointment, { status: "CANCELADA" }),
  });
  revalidatePath("/portal");
  revalidatePath("/painel/agenda");
  redirect("/portal?desmarcada=1");
}
