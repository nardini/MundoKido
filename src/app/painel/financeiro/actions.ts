"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDateInput, localToUtc, todayIn } from "@/lib/dates";
import { nextChargeNumber, nextReceiptNumber, recalcCharge, splitAmount } from "@/lib/finance";
import { formatMoney, METHOD_LABELS, METHODS, round2 } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalDecimal, optionalMoney, optionalText, requiredMoney } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";

const FINANCE = ["ADMIN_CLINICA", "RECEPCAO"] as const;

function refresh(chargeId: string, tutorId?: string) {
  revalidatePath("/painel/financeiro");
  revalidatePath(`/painel/financeiro/cobrancas/${chargeId}`);
  if (tutorId) revalidatePath(`/painel/tutores/${tutorId}`);
}

async function findCharge(clinicId: string, chargeId: string) {
  return db.charge.findFirst({
    where: { id: chargeId, clinicId },
    select: { id: true, number: true, status: true, tutorId: true, total: true, paid: true, discount: true, invoiceNumber: true, invoiceDate: true },
  });
}

// ---------------------------------------------------------------------------
// Cobranças
// ---------------------------------------------------------------------------

const newChargeSchema = z.object({
  tutorId: z.string().min(1, "Escolha o tutor."),
  petId: optionalText,
  description: optionalText,
});

/** Cobrança avulsa (venda de produto, serviço sem atendimento). Os itens entram na página da cobrança. */
export async function createCharge(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...FINANCE]);
  const fields = formFields(formData, ["tutorId", "petId", "description"]);
  const parsed = newChargeSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { tutorId, petId, description } = parsed.data;

  const tutor = await db.tutor.findFirst({ where: { id: tutorId, clinicId: user.clinicId }, select: { id: true } });
  if (!tutor) return { error: "Tutor não encontrado.", fields };
  if (petId) {
    const pet = await db.pet.findFirst({ where: { id: petId, tutorId, clinicId: user.clinicId }, select: { id: true } });
    if (!pet) return { error: "Esse pet não é deste tutor.", fields };
  }

  let chargeId = "";
  let chargeNumber = 0;
  for (let attempt = 0; attempt < 3 && !chargeId; attempt++) {
    try {
      const charge = await db.$transaction(async (tx) =>
        tx.charge.create({
          data: {
            clinicId: user.clinicId,
            number: await nextChargeNumber(tx, user.clinicId),
            tutorId,
            petId,
            description,
            createdById: user.id,
          },
        }),
      );
      chargeId = charge.id;
      chargeNumber = charge.number;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  if (!chargeId) return { error: "Não foi possível criar a cobrança. Tente de novo.", fields };
  await audit(user, { action: "CRIAR", entity: "cobranca", entityId: chargeId, summary: `Criou a cobrança nº ${chargeNumber}` });
  revalidatePath("/painel/financeiro");
  redirect(`/painel/financeiro/cobrancas/${chargeId}`);
}

const itemSchema = z.object({
  source: z.string().min(1, "Escolha um serviço, um produto ou Outro."),
  description: optionalText,
  quantity: optionalDecimal("Quantidade", 100_000).transform((v) => v ?? 1),
  unitPrice: optionalMoney("Preço"),
});

/** Adiciona um item (serviço, produto ou outro) a uma cobrança. */
export async function addChargeItem(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...FINANCE]);
  const fields = formFields(formData, ["source", "description", "quantity", "unitPrice"]);
  const parsed = itemSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge) return { error: "Cobrança não encontrada.", fields };
  if (charge.status === "CANCELADA") return { error: "Esta cobrança está cancelada.", fields };

  const { source, quantity } = parsed.data;
  if (quantity <= 0) return { error: "A quantidade precisa ser maior que zero.", fields };
  let item: Omit<Prisma.ChargeItemUncheckedCreateInput, "chargeId" | "total">;
  if (source.startsWith("servico:")) {
    const service = await db.serviceItem.findFirst({ where: { id: source.slice(8), clinicId: user.clinicId } });
    if (!service) return { error: "Serviço não encontrado.", fields };
    item = { kind: "SERVICO", serviceId: service.id, description: parsed.data.description ?? service.name, quantity, unitPrice: parsed.data.unitPrice ?? service.price };
  } else if (source.startsWith("produto:")) {
    const product = await db.medication.findFirst({ where: { id: source.slice(8), clinicId: user.clinicId } });
    if (!product) return { error: "Produto não encontrado.", fields };
    const price = parsed.data.unitPrice ?? (product.salePrice ? Number(product.salePrice) : null);
    if (price === null) return { error: "Este produto não tem preço de venda. Informe o preço.", fields };
    item = { kind: "PRODUTO", medicationId: product.id, description: parsed.data.description ?? `${product.name} (${product.unit})`, quantity, unitPrice: price };
  } else {
    if (!parsed.data.description) return { error: "Descreva o item.", fields };
    if (parsed.data.unitPrice === null) return { error: "Informe o preço do item.", fields };
    item = { kind: "OUTRO", description: parsed.data.description, quantity, unitPrice: parsed.data.unitPrice };
  }

  await db.$transaction(async (tx) => {
    await tx.chargeItem.create({ data: { ...item, chargeId, total: round2(quantity * Number(item.unitPrice)) } });
    await recalcCharge(tx, chargeId);
  });
  await audit(user, {
    action: "EDITAR",
    entity: "cobranca",
    entityId: chargeId,
    summary: `Adicionou à cobrança nº ${charge.number}: ${quantity} × ${item.description} (${formatMoney(Number(item.unitPrice))})`,
  });
  refresh(chargeId, charge.tutorId);
  return { success: "Item adicionado." };
}

export async function removeChargeItem(formData: FormData) {
  const user = await requireClinicUser([...FINANCE]);
  const itemId = String(formData.get("itemId") ?? "");
  const item = await db.chargeItem.findFirst({
    // Depois do primeiro recebimento os itens ficam travados (o admin estorna se precisar corrigir).
    where: { id: itemId, charge: { clinicId: user.clinicId, status: { not: "CANCELADA" }, paid: 0 } },
    select: { chargeId: true, description: true, total: true, charge: { select: { tutorId: true, number: true } } },
  });
  if (!item) return;
  await db.$transaction(async (tx) => {
    await tx.chargeItem.delete({ where: { id: itemId } });
    await recalcCharge(tx, item.chargeId);
  });
  await audit(user, {
    action: "EDITAR",
    entity: "cobranca",
    entityId: item.chargeId,
    summary: `Removeu da cobrança nº ${item.charge.number}: ${item.description} (${formatMoney(item.total)})`,
  });
  refresh(item.chargeId, item.charge.tutorId);
}

export async function setChargeDiscount(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...FINANCE]);
  const fields = formFields(formData, ["discount"]);
  const parsed = optionalMoney("Desconto").safeParse(fields.discount);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge || charge.status === "CANCELADA") return { error: "Cobrança não encontrada.", fields };
  const items = await db.chargeItem.aggregate({ where: { chargeId }, _sum: { total: true } });
  const newTotal = Number(items._sum.total ?? 0) - (parsed.data ?? 0);
  if (newTotal < 0) return { error: "O desconto passa do valor dos itens.", fields };
  if (newTotal < Number(charge.paid)) return { error: "Com esse desconto o total fica menor do que já foi pago.", fields };
  await db.$transaction(async (tx) => {
    await tx.charge.update({ where: { id: chargeId }, data: { discount: parsed.data ?? 0 } });
    await recalcCharge(tx, chargeId);
  });
  await audit(user, {
    action: "EDITAR",
    entity: "cobranca",
    entityId: chargeId,
    summary: `Mudou o desconto da cobrança nº ${charge.number}`,
    changes: diffChanges(charge, { discount: parsed.data ?? 0 }),
  });
  refresh(chargeId, charge.tutorId);
  return { success: "Desconto atualizado." };
}

/** Cancelar é só do admin, com motivo. Recebimentos precisam ser estornados antes. */
export async function cancelCharge(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Informe o motivo do cancelamento." };
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge) return { error: "Cobrança não encontrada." };
  if (Number(charge.paid) > 0) return { error: "Estorne os recebimentos antes de cancelar a cobrança." };
  await db.charge.update({ where: { id: chargeId }, data: { status: "CANCELADA", cancelReason: reason } });
  await audit(user, {
    action: "STATUS",
    entity: "cobranca",
    entityId: chargeId,
    summary: `Cancelou a cobrança nº ${charge.number}: ${reason}`,
    changes: diffChanges(charge, { status: "CANCELADA" }),
  });
  refresh(chargeId, charge.tutorId);
  return { success: "Cobrança cancelada." };
}

const invoiceSchema = z.object({
  invoiceNumber: optionalText,
  invoiceDate: z.string().refine((v) => v === "" || isDateInput(v), "Data da nota inválida."),
});

export async function setInvoice(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["invoiceNumber", "invoiceDate"]);
  const parsed = invoiceSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge) return { error: "Cobrança não encontrada.", fields };
  const invoice = {
    invoiceNumber: parsed.data.invoiceNumber,
    invoiceDate: parsed.data.invoiceDate ? new Date(`${parsed.data.invoiceDate}T00:00:00Z`) : null,
  };
  await db.charge.update({ where: { id: chargeId }, data: invoice });
  await audit(user, {
    action: "EDITAR",
    entity: "cobranca",
    entityId: chargeId,
    summary: `Registrou a nota fiscal da cobrança nº ${charge.number}`,
    changes: diffChanges(charge, invoice),
  });
  refresh(chargeId);
  return { success: "Nota fiscal registrada.", fields };
}

// ---------------------------------------------------------------------------
// Fiado: parcelas combinadas com o tutor
// ---------------------------------------------------------------------------

const planSchema = z.object({
  count: z.coerce.number().int().min(1, "Mínimo de 1 parcela.").max(24, "No máximo 24 parcelas."),
  firstDue: z.string().refine(isDateInput, "Escolha o vencimento da primeira parcela."),
});

export async function setInstallmentPlan(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...FINANCE]);
  const fields = formFields(formData, ["count", "firstDue"]);
  const parsed = planSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge || charge.status === "CANCELADA") return { error: "Cobrança não encontrada.", fields };
  const balance = round2(Number(charge.total) - Number(charge.paid));
  if (balance <= 0) return { error: "Não há saldo em aberto para parcelar.", fields };

  // As parcelas cobrem o saldo de hoje; o que já foi pago entra como "parcela 0" já quitada.
  const paid = Number(charge.paid);
  const parts = splitAmount(balance, parsed.data.count);
  const [y, m, d] = parsed.data.firstDue.split("-").map(Number);
  const dueDates = parts.map((_, i) => {
    const date = new Date(Date.UTC(y, m - 1 + i, 1));
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(d, lastDay));
    return date;
  });

  await db.$transaction(async (tx) => {
    await tx.chargeInstallment.deleteMany({ where: { chargeId } });
    const rows = [
      ...(paid > 0 ? [{ chargeId, number: 0, dueDate: new Date(`${todayIn(user.timezone)}T00:00:00Z`), amount: paid }] : []),
      ...parts.map((amount, i) => ({ chargeId, number: i + 1, dueDate: dueDates[i], amount })),
    ];
    await tx.chargeInstallment.createMany({ data: rows });
  });
  await audit(user, {
    action: "EDITAR",
    entity: "cobranca",
    entityId: chargeId,
    summary: `Combinou fiado da cobrança nº ${charge.number} em ${parsed.data.count}× (saldo de ${formatMoney(balance)})`,
  });
  refresh(chargeId, charge.tutorId);
  return { success: `Fiado combinado em ${parsed.data.count} ${parsed.data.count === 1 ? "parcela" : "parcelas"}.` };
}

export async function clearInstallmentPlan(formData: FormData) {
  const user = await requireClinicUser([...FINANCE]);
  const chargeId = String(formData.get("chargeId") ?? "");
  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge) return;
  const { count } = await db.chargeInstallment.deleteMany({ where: { chargeId } });
  if (count) {
    await audit(user, { action: "EDITAR", entity: "cobranca", entityId: chargeId, summary: `Desfez o fiado da cobrança nº ${charge.number}` });
  }
  refresh(chargeId, charge.tutorId);
}

// ---------------------------------------------------------------------------
// Recebimentos e recibos
// ---------------------------------------------------------------------------

const paymentSchema = z.object({
  amount: requiredMoney("o valor"),
  method: z.enum(METHODS, "Escolha a forma de pagamento."),
  cardInstallments: z.string().optional(),
  paidAt: z.string().optional(),
  notes: optionalText,
});

export async function receivePayment(chargeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser([...FINANCE]);
  const fields = formFields(formData, ["amount", "method", "cardInstallments", "paidAt", "notes"]);
  const parsed = paymentSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { amount, method, notes } = parsed.data;

  const cardInstallments = method === "CARTAO_CREDITO_PARCELADO" ? Number(parsed.data.cardInstallments) : null;
  if (cardInstallments !== null && (!Number.isInteger(cardInstallments) || cardInstallments < 2 || cardInstallments > 24)) {
    return { error: "Informe em quantas vezes foi parcelado no cartão (2 a 24).", fields };
  }
  let paidAt = new Date();
  if (parsed.data.paidAt) {
    const local = parsed.data.paidAt;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return { error: "Data do pagamento inválida.", fields };
    paidAt = localToUtc(local, user.timezone);
    if (paidAt.getTime() > Date.now() + 5 * 60_000) return { error: "A data do pagamento não pode ser no futuro.", fields };
  }

  const charge = await findCharge(user.clinicId, chargeId);
  if (!charge) return { error: "Cobrança não encontrada.", fields };
  if (charge.status === "CANCELADA") return { error: "Esta cobrança está cancelada.", fields };
  const balance = round2(Number(charge.total) - Number(charge.paid));
  if (balance <= 0) return { error: "Esta cobrança já está paga.", fields };
  if (amount > balance) return { error: `O valor passa do saldo em aberto (${balance.toFixed(2).replace(".", ",")}).`, fields };

  let paymentId = "";
  let receiptNumber = 0;
  for (let attempt = 0; attempt < 3 && !paymentId; attempt++) {
    try {
      const payment = await db.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            clinicId: user.clinicId,
            chargeId,
            receiptNumber: await nextReceiptNumber(tx, user.clinicId),
            amount,
            method,
            cardInstallments,
            notes,
            paidAt,
            receivedById: user.id,
          },
        });
        await recalcCharge(tx, chargeId);
        return created;
      });
      paymentId = payment.id;
      receiptNumber = payment.receiptNumber;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  if (!paymentId) return { error: "Não foi possível registrar. Tente de novo.", fields };
  await audit(user, {
    action: "CRIAR",
    entity: "recebimento",
    entityId: chargeId,
    summary: `Recebeu ${formatMoney(amount)} (${METHOD_LABELS[method]}) da cobrança nº ${charge.number}, recibo nº ${receiptNumber}`,
  });
  refresh(chargeId, charge.tutorId);
  redirect(`/painel/financeiro/cobrancas/${chargeId}?recibo=${paymentId}`);
}

/** Estorno (só admin): o recebimento continua no histórico, mas deixa de contar. */
export async function reversePayment(paymentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Informe o motivo do estorno." };
  const payment = await db.payment.findFirst({
    where: { id: paymentId, clinicId: user.clinicId, reversedAt: null },
    select: { chargeId: true, amount: true, receiptNumber: true, charge: { select: { tutorId: true, number: true } } },
  });
  if (!payment) return { error: "Recebimento não encontrado ou já estornado." };
  await db.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: paymentId }, data: { reversedAt: new Date(), reversedById: user.id, reverseReason: reason } });
    await recalcCharge(tx, payment.chargeId);
  });
  await audit(user, {
    action: "STATUS",
    entity: "recebimento",
    entityId: payment.chargeId,
    summary: `Estornou o recibo nº ${payment.receiptNumber} (${formatMoney(payment.amount)}) da cobrança nº ${payment.charge.number}: ${reason}`,
  });
  refresh(payment.chargeId, payment.charge.tutorId);
  return { success: "Recebimento estornado." };
}

export async function registerReceiptPrint(paymentId: string) {
  const user = await requireClinicUser([...FINANCE]);
  const payment = await db.payment.findFirst({
    where: { id: paymentId, clinicId: user.clinicId },
    select: { id: true, chargeId: true, receiptNumber: true },
  });
  if (!payment) return { ok: false as const };
  await db.receiptPrint.create({ data: { paymentId: payment.id, printedById: user.id } });
  await audit(user, { action: "IMPRIMIR", entity: "recebimento", entityId: payment.chargeId, summary: `Imprimiu o recibo nº ${payment.receiptNumber}` });
  revalidatePath(`/painel/financeiro/cobrancas/${payment.chargeId}`);
  return { ok: true as const };
}
