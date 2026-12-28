"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDateInput } from "@/lib/dates";
import { EMPLOYMENT_TYPES, formatMoney, formatMonth, METHODS, round2 } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalMoney, optionalText, requiredMoney } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function recalcEntry(entryId: string) {
  const entry = await db.payrollEntry.findUniqueOrThrow({ where: { id: entryId }, include: { items: true } });
  const net = entry.items.reduce((s, i) => s + (i.kind === "PROVENTO" ? 1 : -1) * Number(i.amount), Number(entry.baseSalary));
  await db.payrollEntry.update({ where: { id: entryId }, data: { net: round2(net) } });
}

/** Abre a competência: um lançamento para cada pessoa ativa da equipe, com o salário base da ficha. */
export async function openPayrollMonth(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const month = String(formData.get("month") ?? "");
  if (!MONTH.test(month)) return;
  const staff = await db.user.findMany({
    where: { clinicId: user.clinicId, active: true },
    select: { id: true, baseSalary: true },
  });
  const { count } = await db.payrollEntry.createMany({
    data: staff.map((s) => ({
      clinicId: user.clinicId,
      userId: s.id,
      month,
      baseSalary: s.baseSalary ?? 0,
      net: s.baseSalary ?? 0,
    })),
    skipDuplicates: true,
  });
  if (count) {
    await audit(user, { action: "CRIAR", entity: "folha", summary: `Abriu a folha de ${formatMonth(month)} (${count} ${count === 1 ? "pessoa" : "pessoas"})` });
  }
  revalidatePath("/painel/financeiro/folha");
  redirect(`/painel/financeiro/folha?mes=${month}`);
}

async function findEntry(clinicId: string, entryId: string) {
  return db.payrollEntry.findFirst({
    where: { id: entryId, clinicId },
    select: { id: true, month: true, paidAt: true, paidMethod: true, baseSalary: true, notes: true, user: { select: { name: true } } },
  });
}

const itemSchema = z.object({
  kind: z.enum(["PROVENTO", "DESCONTO"]),
  description: z.string().trim().min(2, "Descreva o lançamento."),
  amount: requiredMoney("o valor"),
});

export async function addPayrollItem(entryId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["kind", "description", "amount"]);
  const parsed = itemSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const entry = await findEntry(user.clinicId, entryId);
  if (!entry) return { error: "Lançamento não encontrado.", fields };
  if (entry.paidAt) return { error: "Este pagamento já foi feito. Desmarque como pago para alterar.", fields };
  await db.payrollItem.create({ data: { ...parsed.data, entryId } });
  await recalcEntry(entryId);
  await audit(user, {
    action: "EDITAR",
    entity: "folha",
    entityId: entryId,
    summary: `Lançou ${parsed.data.kind === "PROVENTO" ? "provento" : "desconto"} na folha de ${entry.user.name} (${formatMonth(entry.month)}): ${parsed.data.description}, ${formatMoney(parsed.data.amount)}`,
  });
  revalidatePath(`/painel/financeiro/folha/${entryId}`);
  return { success: "Lançamento adicionado." };
}

export async function removePayrollItem(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const itemId = String(formData.get("itemId") ?? "");
  const item = await db.payrollItem.findFirst({
    where: { id: itemId, entry: { clinicId: user.clinicId, paidAt: null } },
    select: { entryId: true, description: true, amount: true, entry: { select: { month: true, user: { select: { name: true } } } } },
  });
  if (!item) return;
  await db.payrollItem.delete({ where: { id: itemId } });
  await recalcEntry(item.entryId);
  await audit(user, {
    action: "EDITAR",
    entity: "folha",
    entityId: item.entryId,
    summary: `Removeu da folha de ${item.entry.user.name} (${formatMonth(item.entry.month)}): ${item.description}, ${formatMoney(item.amount)}`,
  });
  revalidatePath(`/painel/financeiro/folha/${item.entryId}`);
}

export async function setEntryBase(entryId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["baseSalary", "notes"]);
  const base = optionalMoney("Salário base").safeParse(fields.baseSalary);
  if (!base.success) return { error: base.error.issues[0].message, fields };
  const entry = await findEntry(user.clinicId, entryId);
  if (!entry) return { error: "Lançamento não encontrado.", fields };
  if (entry.paidAt) return { error: "Este pagamento já foi feito. Desmarque como pago para alterar.", fields };
  const values = { baseSalary: base.data ?? 0, notes: fields.notes.trim() || null };
  await db.payrollEntry.update({ where: { id: entryId }, data: values });
  await recalcEntry(entryId);
  await audit(user, {
    action: "EDITAR",
    entity: "folha",
    entityId: entryId,
    summary: `Editou a folha de ${entry.user.name} (${formatMonth(entry.month)})`,
    changes: diffChanges(entry, values),
  });
  revalidatePath(`/painel/financeiro/folha/${entryId}`);
  return { success: "Salvo.", fields };
}

const paySchema = z.object({
  paidAt: z.string().refine(isDateInput, "Escolha a data do pagamento."),
  paidMethod: z.enum(METHODS),
});

export async function markEntryPaid(entryId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["paidAt", "paidMethod"]);
  const parsed = paySchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const entry = await findEntry(user.clinicId, entryId);
  if (!entry) return { error: "Lançamento não encontrado.", fields };
  await db.payrollEntry.update({
    where: { id: entryId },
    data: { paidAt: new Date(`${parsed.data.paidAt}T00:00:00Z`), paidMethod: parsed.data.paidMethod },
  });
  await audit(user, {
    action: "STATUS",
    entity: "folha",
    entityId: entryId,
    summary: `Marcou como paga a folha de ${entry.user.name} (${formatMonth(entry.month)})`,
  });
  revalidatePath(`/painel/financeiro/folha/${entryId}`);
  revalidatePath("/painel/financeiro/folha");
  return { success: "Pagamento registrado." };
}

export async function unmarkEntryPaid(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const entryId = String(formData.get("entryId") ?? "");
  const entry = await findEntry(user.clinicId, entryId);
  if (!entry) return;
  await db.payrollEntry.update({ where: { id: entry.id }, data: { paidAt: null, paidMethod: null } });
  if (entry.paidAt) {
    await audit(user, {
      action: "STATUS",
      entity: "folha",
      entityId: entry.id,
      summary: `Desmarcou o pagamento da folha de ${entry.user.name} (${formatMonth(entry.month)})`,
    });
  }
  revalidatePath(`/painel/financeiro/folha/${entryId}`);
  revalidatePath("/painel/financeiro/folha");
}

const personSchema = z.object({
  employmentType: z.union([z.literal(""), z.enum(EMPLOYMENT_TYPES)]).transform((v) => (v === "" ? null : v)),
  baseSalary: optionalMoney("Salário"),
  payDay: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 31) {
        ctx.addIssue({ code: "custom", message: "Dia de pagamento entre 1 e 31." });
        return z.NEVER;
      }
      return n;
    }),
  bankName: optionalText,
  bankAgency: optionalText,
  bankAccount: optionalText,
  pixKey: optionalText,
});

export async function savePersonPayroll(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["employmentType", "baseSalary", "payDay", "bankName", "bankAgency", "bankAccount", "pixKey"]);
  const parsed = personSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const person = await db.user.findFirst({ where: { id: userId, clinicId: user.clinicId } });
  if (!person) return { error: "Pessoa não encontrada.", fields };
  await db.user.update({ where: { id: person.id }, data: parsed.data });
  await audit(user, {
    action: "EDITAR",
    entity: "usuario",
    entityId: person.id,
    summary: `Editou os dados de pagamento de ${person.name}`,
    changes: diffChanges(person, parsed.data),
  });
  revalidatePath("/painel/financeiro/folha");
  return { success: "Dados de pagamento salvos.", fields };
}
