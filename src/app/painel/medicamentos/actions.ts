"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalDecimal, optionalMoney, optionalText } from "@/lib/forms";
import { CATEGORIES } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";

const TREAT = ["ADMIN_CLINICA", "VETERINARIO"] as const;

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome do produto."),
  category: z.enum(CATEGORIES),
  minStock: optionalDecimal("Estoque mínimo", 1_000_000).transform((v) => v ?? 0),
  activeIngredient: optionalText,
  presentation: optionalText,
  unit: z.string().trim().min(1, "Informe a unidade da dose (ml, comprimido, mg...)."),
  salePrice: optionalMoney("Preço de venda"),
  boosterDays: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const days = Number(value);
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        ctx.addIssue({ code: "custom", message: "Reforço: informe um número de dias entre 1 e 3650." });
        return z.NEVER;
      }
      return days;
    }),
});

const FIELDS = ["name", "category", "activeIngredient", "presentation", "unit", "minStock", "salePrice", "boosterDays"];

/** Cria (medicationId null) ou atualiza um produto, junto com a lista de similares. */
export async function saveMedication(medicationId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...TREAT]);
  const fields = formFields(formData, FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  // Intervalo de reforço só vale para vacinas.
  const data = { ...parsed.data, boosterDays: parsed.data.category === "VACINA" ? parsed.data.boosterDays : null };

  const sameName = await db.medication.findFirst({
    where: {
      clinicId: user.clinicId,
      name: { equals: data.name, mode: "insensitive" },
      id: medicationId ? { not: medicationId } : undefined,
    },
    select: { name: true, active: true },
  });
  if (sameName) {
    return {
      error: `Já existe um produto chamado ${sameName.name}${sameName.active ? "" : " (desativado; reative-o na lista)"}.`,
      fields,
    };
  }

  // Similares só fazem sentido para medicamentos; precisam ser da mesma clínica.
  const requested = data.category === "MEDICAMENTO" ? [...new Set(formData.getAll("similarIds").map(String))] : [];
  const similars = requested.length
    ? await db.medication.findMany({
        where: { clinicId: user.clinicId, id: { in: requested, not: medicationId ?? undefined }, category: "MEDICAMENTO" },
        select: { id: true },
      })
    : [];

  const before = medicationId ? await db.medication.findFirst({ where: { id: medicationId, clinicId: user.clinicId } }) : null;
  if (medicationId && !before) return { error: "Produto não encontrado.", fields };

  let savedId = "";
  try {
    await db.$transaction(async (tx) => {
      const medication = medicationId
        ? await tx.medication.update({ where: { id: medicationId, clinicId: user.clinicId }, data })
        : await tx.medication.create({ data: { ...data, clinicId: user.clinicId } });
      savedId = medication.id;
      // Guarda nos dois sentidos: se A é similar a B, B também é similar a A.
      await tx.medicationSimilar.deleteMany({ where: { OR: [{ medicationId: medication.id }, { similarId: medication.id }] } });
      if (similars.length) {
        await tx.medicationSimilar.createMany({
          data: similars.flatMap((s) => [
            { medicationId: medication.id, similarId: s.id },
            { medicationId: s.id, similarId: medication.id },
          ]),
          skipDuplicates: true,
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Já existe um produto com esse nome.", fields };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return { error: "Produto não encontrado.", fields };
    }
    throw error;
  }
  await audit(user, {
    action: before ? "EDITAR" : "CRIAR",
    entity: "produto",
    entityId: savedId,
    summary: before ? `Editou o produto ${data.name}` : `Cadastrou o produto ${data.name}`,
    changes: before ? diffChanges(before, data) : null,
  });
  revalidatePath("/painel/medicamentos");
  revalidatePath("/painel/estoque");
  if (medicationId) {
    revalidatePath(`/painel/medicamentos/${medicationId}`);
    return { success: "Produto atualizado.", fields };
  }
  return { success: `${data.name} foi adicionado ao catálogo.` };
}

export async function toggleMedicationActive(formData: FormData) {
  const user = await requireClinicUser([...TREAT]);
  const id = z.string().min(1).parse(formData.get("medicationId"));
  const medication = await db.medication.findFirst({ where: { id, clinicId: user.clinicId } });
  if (!medication) return;
  await db.medication.update({ where: { id }, data: { active: !medication.active } });
  await audit(user, {
    action: "STATUS",
    entity: "produto",
    entityId: id,
    summary: medication.active ? `Desativou o produto ${medication.name}` : `Reativou o produto ${medication.name}`,
    changes: diffChanges(medication, { active: !medication.active }),
  });
  revalidatePath("/painel/medicamentos");
}
