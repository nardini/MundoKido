"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDateInput, todayIn } from "@/lib/dates";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalText } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";
import { dateOnly } from "@/lib/vaccines";

const optionalDay = z
  .string()
  .trim()
  .optional()
  .refine((value) => !value || isDateInput(value), "Data inválida.")
  .transform((value) => (value ? value : null));

const schema = z.object({
  medicationId: optionalText,
  name: optionalText,
  appliedAt: z.string().trim().refine(isDateInput, "Informe a data da aplicação."),
  nextDoseAt: optionalDay,
  lot: optionalText,
  manufacturer: optionalText,
  vetId: optionalText,
  externalPlace: optionalText,
  notes: optionalText,
});

const FIELDS = ["medicationId", "name", "appliedAt", "nextDoseAt", "lot", "manufacturer", "vetId", "externalPlace", "notes", "external"];

function revalidate(petId: string) {
  revalidatePath(`/painel/pets/${petId}`);
  revalidatePath("/painel/vacinas");
  revalidatePath("/painel");
}

/**
 * Registra à mão (vaccinationId null) ou edita uma dose da carteira.
 * A recepção só registra doses aplicadas em outra clínica (transcrição da carteira antiga);
 * doses aplicadas aqui são do veterinário ou do admin.
 * Doses que vieram de um atendimento só mudam reforço, lote, fabricante e observações.
 */
export async function saveVaccination(
  context: { petId: string; vaccinationId: string | null },
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const data = parsed.data;
  const external = formData.get("external") === "on";
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";

  const pet = await db.pet.findFirst({ where: { id: context.petId, clinicId: user.clinicId }, select: { id: true, name: true } });
  if (!pet) return { error: "Pet não encontrado.", fields };

  const existing = context.vaccinationId
    ? await db.vaccination.findFirst({ where: { id: context.vaccinationId, clinicId: user.clinicId, petId: pet.id } })
    : null;
  if (context.vaccinationId && !existing) return { error: "Registro de vacina não encontrado.", fields };

  if (data.nextDoseAt && data.nextDoseAt <= (existing?.administrationId ? existing.appliedAt.toISOString().slice(0, 10) : data.appliedAt)) {
    return { error: "O reforço precisa ser depois da data da aplicação.", fields };
  }

  // Dose vinda de um atendimento: produto, data e veterinário ficam como no prontuário.
  if (existing?.administrationId) {
    if (!canTreat) return { error: "Só o veterinário ou o admin alteram doses aplicadas em atendimento.", fields };
    const editable = {
      nextDoseAt: data.nextDoseAt ? dateOnly(data.nextDoseAt) : null,
      lot: data.lot,
      manufacturer: data.manufacturer,
      notes: data.notes,
    };
    await db.vaccination.update({ where: { id: existing.id }, data: editable });
    await audit(user, {
      action: "EDITAR",
      entity: "vacina",
      entityId: existing.id,
      summary: `Editou a vacina ${existing.name} de ${pet.name}`,
      changes: diffChanges(existing, editable),
    });
    revalidate(pet.id);
    return { success: "Registro atualizado.", fields };
  }

  if (!external && !canTreat) {
    return { error: "A recepção registra só doses aplicadas em outra clínica. Marque essa opção.", fields };
  }
  if (data.appliedAt > todayIn(user.timezone)) return { error: "A data da aplicação não pode ser no futuro.", fields };

  let name = data.name;
  if (data.medicationId) {
    const product = await db.medication.findFirst({
      where: { id: data.medicationId, clinicId: user.clinicId, category: "VACINA" },
      select: { name: true },
    });
    if (!product) return { error: "Vacina não encontrada no catálogo.", fields };
    name = product.name;
  }
  if (!name || name.length < 2) return { error: "Escolha a vacina do catálogo ou digite o nome dela.", fields };

  let vetId: string | null = null;
  if (!external && data.vetId) {
    const vet = await db.user.findFirst({
      where: { id: data.vetId, clinicId: user.clinicId, role: { in: ["VETERINARIO", "ADMIN_CLINICA"] } },
      select: { id: true },
    });
    if (!vet) return { error: "Veterinário não encontrado.", fields };
    vetId = vet.id;
  }

  const values = {
    medicationId: data.medicationId,
    name,
    appliedAt: dateOnly(data.appliedAt),
    nextDoseAt: data.nextDoseAt ? dateOnly(data.nextDoseAt) : null,
    lot: data.lot,
    manufacturer: data.manufacturer,
    external,
    externalPlace: external ? data.externalPlace : null,
    vetId,
    notes: data.notes,
  };

  if (existing) {
    await db.vaccination.update({ where: { id: existing.id }, data: values });
    // O produto do catálogo é um id: a troca já aparece no nome da vacina.
    const visible = Object.keys(values).filter((field) => field !== "medicationId");
    await audit(user, {
      action: "EDITAR",
      entity: "vacina",
      entityId: existing.id,
      summary: `Editou a vacina ${name} de ${pet.name}`,
      changes: diffChanges(existing, values, visible),
    });
    revalidate(pet.id);
    return { success: "Registro atualizado.", fields };
  }
  const dose = await db.vaccination.create({ data: { ...values, clinicId: user.clinicId, petId: pet.id, createdById: user.id } });
  await audit(user, {
    action: "CRIAR",
    entity: "vacina",
    entityId: dose.id,
    summary: `Registrou a vacina ${name} na carteira de ${pet.name}${external ? " (outra clínica)" : ""}`,
  });
  revalidate(pet.id);
  return { success: `${name} foi adicionada à carteira.` };
}

/** Apaga uma dose registrada à mão (as que vieram de atendimento ficam, porque fazem parte do prontuário). */
export async function deleteVaccination(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const id = z.string().min(1).parse(formData.get("vaccinationId"));
  const dose = await db.vaccination.findFirst({ where: { id, clinicId: user.clinicId }, select: { id: true, name: true, petId: true, administrationId: true, pet: { select: { name: true } } } });
  if (!dose || dose.administrationId) return;
  await db.vaccination.delete({ where: { id: dose.id } });
  // Sem entityId: a página da dose não existe mais.
  await audit(user, { action: "EXCLUIR", entity: "vacina", summary: `Apagou a vacina ${dose.name} da carteira de ${dose.pet.name}` });
  revalidate(dose.petId);
  redirect(`/painel/pets/${dose.petId}#vacinas`);
}

/** Usado pela barra de impressão da carteira: só confere o acesso (a carteira não tem histórico de impressões). */
export async function checkVaccinationCardAccess(petId: string) {
  const user = await requireClinicUser();
  const pet = await db.pet.findFirst({ where: { id: petId, clinicId: user.clinicId }, select: { id: true } });
  return { ok: Boolean(pet) };
}
