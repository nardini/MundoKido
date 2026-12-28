"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatBirthDate, isDateInput } from "@/lib/dates";
import { EXPENSE_CATEGORIES, formatMoney, METHOD_LABELS, METHODS } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalText, requiredMoney } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";

function refresh() {
  revalidatePath("/painel/financeiro/despesas");
  revalidatePath("/painel/financeiro/caixa");
  revalidatePath("/painel");
}

/** Mesmo dia em N meses (dia 31 vira o último dia dos meses mais curtos). */
function addMonths(day: string, months: number) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(d, last));
  return date;
}

const schema = z.object({
  description: z.string().trim().min(2, "Descreva a conta."),
  category: z.enum(EXPENSE_CATEGORIES, "Escolha a categoria."),
  supplier: optionalText,
  amount: requiredMoney("o valor"),
  dueDate: z.string().refine(isDateInput, "Escolha o vencimento."),
  repeat: z.coerce.number().int().min(1).max(24),
  notes: optionalText,
});

export async function createExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["description", "category", "supplier", "amount", "dueDate", "repeat", "notes"]);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { repeat, dueDate, ...data } = parsed.data;
  const seriesId = repeat > 1 ? crypto.randomUUID() : null;
  await db.expense.createMany({
    data: Array.from({ length: repeat }, (_, i) => ({
      ...data,
      clinicId: user.clinicId,
      dueDate: addMonths(dueDate, i),
      seriesId,
      installment: seriesId ? i + 1 : null,
      createdById: user.id,
    })),
  });
  await audit(user, {
    action: "CRIAR",
    entity: "conta",
    summary: `Lançou a conta ${data.description} de ${formatMoney(data.amount)}, ${
      repeat > 1 ? `por ${repeat} meses a partir de` : "com vencimento em"
    } ${formatBirthDate(addMonths(dueDate, 0))}`,
  });
  refresh();
  return { success: repeat > 1 ? `Conta lançada para os próximos ${repeat} meses.` : "Conta lançada." };
}

const paySchema = z.object({
  paidAt: z.string().refine(isDateInput, "Escolha a data do pagamento."),
  paidMethod: z.enum(METHODS),
});

export async function payExpense(expenseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["paidAt", "paidMethod"]);
  const parsed = paySchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { count } = await db.expense.updateMany({
    where: { id: expenseId, clinicId: user.clinicId, paidAt: null },
    data: { paidAt: new Date(`${parsed.data.paidAt}T00:00:00Z`), paidMethod: parsed.data.paidMethod, paidById: user.id },
  });
  if (!count) return { error: "Conta não encontrada ou já paga.", fields };
  const expense = await db.expense.findUniqueOrThrow({ where: { id: expenseId } });
  await audit(user, {
    action: "STATUS",
    entity: "conta",
    entityId: expenseId,
    summary: `Pagou a conta ${expense.description} de ${formatMoney(expense.amount)} (${METHOD_LABELS[parsed.data.paidMethod]})`,
    changes: diffChanges(null, { paidAt: expense.paidAt, paidMethod: expense.paidMethod }),
  });
  refresh();
  return { success: "Pagamento registrado." };
}

export async function unpayExpense(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const id = String(formData.get("expenseId") ?? "");
  const expense = await db.expense.findFirst({ where: { id, clinicId: user.clinicId, paidAt: { not: null } } });
  if (!expense) return;
  await db.expense.update({ where: { id: expense.id }, data: { paidAt: null, paidMethod: null, paidById: null } });
  await audit(user, {
    action: "STATUS",
    entity: "conta",
    entityId: expense.id,
    summary: `Desfez o pagamento da conta ${expense.description} de ${formatMoney(expense.amount)}`,
    changes: diffChanges(expense, { paidAt: null, paidMethod: null }),
  });
  refresh();
}

/** Exclui uma conta em aberto; com "proximas", também as seguintes da mesma série que ainda não foram pagas. */
export async function deleteExpense(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const id = String(formData.get("expenseId") ?? "");
  const expense = await db.expense.findFirst({ where: { id, clinicId: user.clinicId, paidAt: null } });
  if (!expense) return;
  let count = 1;
  if (formData.get("proximas") === "1" && expense.seriesId) {
    ({ count } = await db.expense.deleteMany({
      where: { clinicId: user.clinicId, seriesId: expense.seriesId, paidAt: null, dueDate: { gte: expense.dueDate } },
    }));
  } else {
    await db.expense.delete({ where: { id } });
  }
  await audit(user, {
    action: "EXCLUIR",
    entity: "conta",
    entityId: expense.id,
    summary: `Excluiu a conta ${expense.description} de ${formatMoney(expense.amount)} com vencimento em ${formatBirthDate(expense.dueDate)}${
      count > 1 ? ` e as seguintes da série (${count} contas)` : ""
    }`,
  });
  refresh();
}
