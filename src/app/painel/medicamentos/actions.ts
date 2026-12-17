"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalText } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";

const TREAT = ["ADMIN_CLINICA", "VETERINARIO"] as const;

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome do medicamento."),
  activeIngredient: optionalText,
  presentation: optionalText,
  unit: z.string().trim().min(1, "Informe a unidade da dose (ml, comprimido, mg...)."),
});

const FIELDS = ["name", "activeIngredient", "presentation", "unit"];

export async function createMedication(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...TREAT]);
  const fields = formFields(formData, FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  try {
    await db.medication.create({ data: { ...parsed.data, clinicId: user.clinicId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Já existe um medicamento com esse nome.", fields };
    }
    throw error;
  }
  revalidatePath("/painel/medicamentos");
  return { success: `${parsed.data.name} foi adicionado ao catálogo.` };
}

export async function toggleMedicationActive(formData: FormData) {
  const user = await requireClinicUser([...TREAT]);
  const id = z.string().min(1).parse(formData.get("medicationId"));
  const medication = await db.medication.findFirst({ where: { id, clinicId: user.clinicId } });
  if (!medication) return;
  await db.medication.update({ where: { id }, data: { active: !medication.active } });
  revalidatePath("/painel/medicamentos");
}
