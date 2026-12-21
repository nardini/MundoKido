"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalDecimal, optionalText } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";
import { addStockEntry, adjustStock, consumeStock } from "@/lib/stock";

const positive = (label: string) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const number = Number(value.replace(",", "."));
      if (!value || !Number.isFinite(number) || number <= 0 || number > 1_000_000) {
        ctx.addIssue({ code: "custom", message: `Informe ${label} maior que zero.` });
        return z.NEVER;
      }
      return number;
    });

async function findProduct(clinicId: string, medicationId: string) {
  return db.medication.findFirst({ where: { id: medicationId, clinicId }, select: { id: true, name: true, unit: true } });
}

function refresh(medicationId: string) {
  revalidatePath("/painel/estoque");
  revalidatePath(`/painel/estoque/${medicationId}`);
}

const entrySchema = z.object({
  medicationId: z.string().min(1, "Escolha o produto."),
  quantity: positive("a quantidade"),
  lot: optionalText,
  expiresAt: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) {
        ctx.addIssue({ code: "custom", message: "Validade inválida." });
        return z.NEVER;
      }
      return date;
    }),
  notes: optionalText,
});

export async function registerEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, ["medicationId", "quantity", "lot", "expiresAt", "notes"]);
  const parsed = entrySchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const product = await findProduct(user.clinicId, parsed.data.medicationId);
  if (!product) return { error: "Produto não encontrado.", fields };

  await db.$transaction((tx) => addStockEntry(tx, { ...parsed.data, clinicId: user.clinicId, userId: user.id }));
  await audit(user, {
    action: "CRIAR",
    entity: "estoque",
    entityId: product.id,
    summary: `Entrada de ${parsed.data.quantity} ${product.unit} de ${product.name}${parsed.data.lot ? ` (lote ${parsed.data.lot})` : ""}`,
  });
  refresh(product.id);
  return { success: `Entrada de ${parsed.data.quantity} ${product.unit} de ${product.name} registrada.` };
}

const exitSchema = z.object({
  medicationId: z.string().min(1),
  quantity: positive("a quantidade"),
  notes: z.string().trim().min(2, "Informe o motivo da saída (perda, vencido, uso interno...)."),
});

export async function registerExit(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, ["medicationId", "quantity", "notes"]);
  const parsed = exitSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const product = await findProduct(user.clinicId, parsed.data.medicationId);
  if (!product) return { error: "Produto não encontrado.", fields };

  await db.$transaction((tx) =>
    consumeStock(tx, { ...parsed.data, clinicId: user.clinicId, type: "SAIDA", userId: user.id }),
  );
  await audit(user, {
    action: "EDITAR",
    entity: "estoque",
    entityId: product.id,
    summary: `Saída de ${parsed.data.quantity} ${product.unit} de ${product.name}: ${parsed.data.notes}`,
  });
  refresh(product.id);
  return { success: `Saída de ${parsed.data.quantity} ${product.unit} registrada.` };
}

const adjustSchema = z.object({
  medicationId: z.string().min(1),
  counted: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const number = Number(value.replace(",", "."));
      if (value === "" || !Number.isFinite(number) || number < 0) {
        ctx.addIssue({ code: "custom", message: "Informe a quantidade contada (zero ou mais)." });
        return z.NEVER;
      }
      return number;
    }),
  notes: optionalText,
});

/** Ajuste de inventário: só o admin da clínica. */
export async function registerAdjustment(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["medicationId", "counted", "notes"]);
  const parsed = adjustSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const product = await findProduct(user.clinicId, parsed.data.medicationId);
  if (!product) return { error: "Produto não encontrado.", fields };

  const diff = await db.$transaction((tx) => adjustStock(tx, { ...parsed.data, clinicId: user.clinicId, userId: user.id }));
  if (!diff.isZero()) {
    await audit(user, {
      action: "EDITAR",
      entity: "estoque",
      entityId: product.id,
      summary: `Ajustou o saldo de ${product.name} para ${parsed.data.counted} ${product.unit} (diferença de ${diff.toString()})`,
    });
  }
  refresh(product.id);
  if (diff.isZero()) return { success: "O saldo já era esse. Nada mudou." };
  return { success: `Saldo ajustado para ${parsed.data.counted} ${product.unit}.` };
}

const minSchema = z.object({
  medicationId: z.string().min(1),
  minStock: optionalDecimal("Estoque mínimo", 1_000_000).transform((v) => v ?? 0),
});

export async function updateMinStock(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["medicationId", "minStock"]);
  const parsed = minSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const before = await db.medication.findFirst({ where: { id: parsed.data.medicationId, clinicId: user.clinicId } });
  if (!before) return { error: "Produto não encontrado.", fields };
  await db.medication.update({ where: { id: before.id }, data: { minStock: parsed.data.minStock } });
  await audit(user, {
    action: "EDITAR",
    entity: "estoque",
    entityId: before.id,
    summary: `Mudou o estoque mínimo de ${before.name}`,
    changes: diffChanges(before, { minStock: parsed.data.minStock }),
  });
  refresh(parsed.data.medicationId);
  return { success: "Estoque mínimo atualizado.", fields };
}
