"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalDecimal, optionalText } from "@/lib/forms";
import { ROUTES } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { consumeStock } from "@/lib/stock";
import { createChargeForRecord } from "@/lib/finance";
import { todayIn } from "@/lib/dates";
import { addVaccinationFromAdministration } from "@/lib/vaccines";

const administrationSchema = z.object({
  medicationId: z.string().min(1, "Escolha o medicamento."),
  dose: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const number = Number(value.replace(",", "."));
      if (!value || !Number.isFinite(number) || number <= 0 || number > 1_000_000) {
        ctx.addIssue({ code: "custom", message: "Informe a dose de cada medicamento." });
        return z.NEVER;
      }
      return number;
    }),
  route: z.enum(ROUTES, "Escolha a via de aplicação."),
  notes: optionalText,
});

const schema = z.object({
  complaint: z.string().trim().min(2, "Descreva a queixa / anamnese."),
  exam: optionalText,
  diagnosis: optionalText,
  treatment: optionalText,
  weightKg: optionalDecimal("Peso", 2000),
  temperatureC: optionalDecimal("Temperatura", 50),
  medications: z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value || "[]") as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Lista de medicamentos inválida." });
        return z.NEVER;
      }
    })
    .pipe(z.array(administrationSchema).max(30)),
});

const FIELDS = ["complaint", "exam", "diagnosis", "treatment", "weightKg", "temperatureC", "medications"];

/** Registra um atendimento no prontuário, com os medicamentos aplicados. */
export async function createRecord(
  context: { petId: string; appointmentId: string | null },
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const fields = formFields(formData, FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { medications, ...data } = parsed.data;

  const pet = await db.pet.findFirst({ where: { id: context.petId, clinicId: user.clinicId }, select: { id: true, name: true } });
  if (!pet) return { error: "Pet não encontrado.", fields };

  if (context.appointmentId) {
    const appointment = await db.appointment.findFirst({
      where: { id: context.appointmentId, clinicId: user.clinicId, petId: pet.id },
      select: { id: true, medicalRecord: { select: { id: true } } },
    });
    if (!appointment) return { error: "Consulta não encontrada.", fields };
    if (appointment.medicalRecord) redirect(`/painel/prontuario/${appointment.medicalRecord.id}`);
  }

  const medicationIds = [...new Set(medications.map((m) => m.medicationId))];
  const catalog = await db.medication.findMany({
    where: { id: { in: medicationIds }, clinicId: user.clinicId },
    select: { id: true, name: true, category: true, boosterDays: true },
  });
  const byId = new Map(catalog.map((m) => [m.id, m]));
  if (catalog.length !== medicationIds.length) return { error: "Algum medicamento não foi encontrado no catálogo.", fields };

  const record = await db.$transaction(async (tx) => {
    const created = await tx.medicalRecord.create({
      data: {
        ...data,
        clinicId: user.clinicId,
        petId: pet.id,
        vetId: user.id,
        appointmentId: context.appointmentId,
      },
    });
    // Cada medicamento aplicado entra no prontuário e sai do estoque (baixa automática).
    for (const m of medications) {
      const administration = await tx.medicationAdministration.create({
        data: { ...m, clinicId: user.clinicId, recordId: created.id },
      });
      await consumeStock(tx, {
        clinicId: user.clinicId,
        medicationId: m.medicationId,
        quantity: m.dose,
        type: "APLICACAO",
        userId: user.id,
        administrationId: administration.id,
      });
      // Vacina aplicada também entra na carteira de vacinação do pet, com o reforço sugerido.
      const product = byId.get(m.medicationId)!;
      if (product.category === "VACINA") {
        await addVaccinationFromAdministration(tx, {
          clinicId: user.clinicId,
          petId: pet.id,
          vetId: user.id,
          administrationId: administration.id,
          medication: product,
          appliedOn: todayIn(user.timezone),
        });
      }
    }
    if (context.appointmentId) {
      await tx.appointment.update({ where: { id: context.appointmentId }, data: { status: "CONCLUIDA" } });
    }
    if (data.weightKg !== null) {
      await tx.pet.update({ where: { id: pet.id }, data: { weightKg: data.weightKg } });
    }
    // Cobrança em aberto para a recepção receber (consulta + produtos com preço de venda).
    await createChargeForRecord(tx, { clinicId: user.clinicId, recordId: created.id, userId: user.id });
    return created;
  });

  await audit(user, {
    action: "CRIAR",
    entity: "prontuario",
    entityId: record.id,
    summary:
      `Registrou atendimento de ${pet.name}` +
      (medications.length ? ` com ${medications.length} ${medications.length === 1 ? "medicamento aplicado" : "medicamentos aplicados"}` : ""),
  });
  redirect(`/painel/prontuario/${record.id}?novo=1`);
}

/** Guarda no histórico que o receituário do atendimento foi impresso (quem e quando). */
export async function registerPrescriptionPrint(recordId: string) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const record = await db.medicalRecord.findFirst({
    where: { id: recordId, clinicId: user.clinicId },
    select: { id: true, pet: { select: { name: true } } },
  });
  if (!record) return { ok: false as const };
  const print = await db.prescriptionPrint.create({
    data: { clinicId: user.clinicId, recordId: record.id, printedById: user.id },
    select: { printedAt: true },
  });
  await audit(user, { action: "IMPRIMIR", entity: "prontuario", entityId: record.id, summary: `Imprimiu o receituário de ${record.pet.name}` });
  revalidatePath(`/painel/prontuario/${record.id}`);
  return { ok: true as const, printedAt: print.printedAt.toISOString() };
}
