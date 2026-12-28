"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields } from "@/lib/forms";
import { dateOnly, WEEKDAY_LABELS } from "@/lib/hours";
import { requireClinicUser } from "@/lib/session";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");

function refresh() {
  revalidatePath("/painel/horarios");
  revalidatePath("/painel/agenda");
  revalidatePath("/clinica/[slug]", "page");
}

export async function saveWeekHours(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const days = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    const open = formData.get(`open-${weekday}`) === "on";
    const opensAt = time.safeParse(formData.get(`opens-${weekday}`));
    const closesAt = time.safeParse(formData.get(`closes-${weekday}`));
    if (!opensAt.success || !closesAt.success) return { error: "Confira os horários informados." };
    if (open && opensAt.data >= closesAt.data) {
      return { error: "O horário de fechamento precisa ser depois do de abertura." };
    }
    days.push({ weekday, open, opensAt: opensAt.data, closesAt: closesAt.data });
  }

  const before = await db.openingHours.findMany({ where: { clinicId: admin.clinicId } });
  const describe = (d: { open: boolean; opensAt: string; closesAt: string }) => (d.open ? `${d.opensAt}–${d.closesAt}` : "fechado");
  const changes = days.flatMap((d) => {
    const old = before.find((b) => b.weekday === d.weekday);
    const from = old ? describe(old) : null;
    const to = describe(d);
    return from === to ? [] : [{ field: `weekday-${d.weekday}`, label: WEEKDAY_LABELS[d.weekday], from, to }];
  });
  await db.$transaction(
    days.map((d) =>
      db.openingHours.upsert({
        where: { clinicId_weekday: { clinicId: admin.clinicId, weekday: d.weekday } },
        create: { clinicId: admin.clinicId, ...d },
        update: d,
      }),
    ),
  );
  await audit(admin, { action: "EDITAR", entity: "horario", summary: "Mudou o horário de funcionamento", changes });
  refresh();
  return { success: "Horário de funcionamento salvo." };
}

const specialSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
    open: z.enum(["sim", "nao"]),
    opensAt: z.string().optional(),
    closesAt: z.string().optional(),
    note: z.string().trim().min(2, "Descreva o motivo (ex.: Feriado de Natal)."),
  })
  .superRefine((value, ctx) => {
    if (value.open === "sim") {
      if (!time.safeParse(value.opensAt).success || !time.safeParse(value.closesAt).success) {
        ctx.addIssue({ code: "custom", message: "Informe o horário de abertura e de fechamento." });
      } else if (value.opensAt! >= value.closesAt!) {
        ctx.addIssue({ code: "custom", message: "O horário de fechamento precisa ser depois do de abertura." });
      }
    }
  });

export async function saveSpecialDay(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["date", "open", "opensAt", "closesAt", "note"]);
  const parsed = specialSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  const { date, open, opensAt, closesAt, note } = parsed.data;
  const data = {
    open: open === "sim",
    opensAt: open === "sim" ? opensAt! : null,
    closesAt: open === "sim" ? closesAt! : null,
    note,
  };
  const existing = await db.specialDay.findUnique({ where: { clinicId_date: { clinicId: admin.clinicId, date: dateOnly(date) } } });
  await db.specialDay.upsert({
    where: { clinicId_date: { clinicId: admin.clinicId, date: dateOnly(date) } },
    create: { clinicId: admin.clinicId, date: dateOnly(date), ...data },
    update: data,
  });
  const [y, m, d] = date.split("-");
  await audit(admin, {
    action: existing ? "EDITAR" : "CRIAR",
    entity: "horario",
    summary: `${existing ? "Editou" : "Cadastrou"} o dia especial ${d}/${m}/${y}: ${note}`,
    changes: existing ? diffChanges(existing, data) : null,
  });
  refresh();
  return { success: "Dia especial salvo." };
}

export async function deleteSpecialDay(formData: FormData) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const id = z.string().min(1).parse(formData.get("id"));
  const day = await db.specialDay.findFirst({ where: { id, clinicId: admin.clinicId } });
  if (!day) return;
  await db.specialDay.delete({ where: { id: day.id } });
  await audit(admin, {
    action: "EXCLUIR",
    entity: "horario",
    summary: `Removeu o dia especial ${day.date.toISOString().slice(0, 10).split("-").reverse().join("/")} (${day.note})`,
  });
  refresh();
}

const contactSchema = z.object({
  phone: z.string().trim().max(40).transform((v) => v || null),
  email: z.union([z.literal(""), z.email("Informe um e-mail válido.")]).transform((v) => v || null),
  address: z.string().trim().max(200).transform((v) => v || null),
});

/** Contato mostrado na página pública da clínica. */
export async function saveClinicContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["phone", "email", "address"]);
  const parsed = contactSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const before = await db.clinic.findUniqueOrThrow({ where: { id: admin.clinicId } });
  const clinic = await db.clinic.update({ where: { id: admin.clinicId }, data: parsed.data, select: { slug: true } });
  await audit(admin, {
    action: "EDITAR",
    entity: "clinica",
    entityId: admin.clinicId,
    summary: "Editou o contato público da clínica",
    changes: diffChanges(before, parsed.data),
  });
  revalidatePath("/painel/horarios");
  revalidatePath(`/clinica/${clinic.slug}`);
  return { success: "Contato salvo.", fields };
}

const bookingSchema = z.object({
  onlineBooking: z.string().optional().transform((v) => v === "on"),
  bookingLeadHours: z.coerce.number().int("Use horas inteiras.").min(0, "Antecedência inválida.").max(168, "Use no máximo 168 horas (7 dias)."),
});

/** Agendamento online pelo portal do tutor: liga/desliga e antecedência mínima. */
export async function saveBookingSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["bookingLeadHours"]);
  const parsed = bookingSchema.safeParse({ ...fields, onlineBooking: formData.get("onlineBooking") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const before = await db.clinic.findUniqueOrThrow({ where: { id: admin.clinicId } });
  await db.clinic.update({ where: { id: admin.clinicId }, data: parsed.data });
  await audit(admin, {
    action: "EDITAR",
    entity: "horario",
    summary: "Mudou o agendamento online",
    changes: diffChanges(before, parsed.data),
  });
  revalidatePath("/painel/horarios");
  revalidatePath("/portal", "layout");
  return { success: "Agendamento online salvo.", fields };
}
