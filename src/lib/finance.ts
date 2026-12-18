import { Prisma } from "../generated/prisma/client";
import { round2 } from "./finance-labels";

type Tx = Prisma.TransactionClient;

const toNumber = (value: { toString(): string } | number | null | undefined) => (value == null ? 0 : Number(value.toString()));

/** Próximo número sequencial da clínica (cobranças ou recibos). */
export async function nextChargeNumber(tx: Tx, clinicId: string) {
  const last = await tx.charge.aggregate({ where: { clinicId }, _max: { number: true } });
  return (last._max.number ?? 0) + 1;
}

export async function nextReceiptNumber(tx: Tx, clinicId: string) {
  const last = await tx.payment.aggregate({ where: { clinicId }, _max: { receiptNumber: true } });
  return (last._max.receiptNumber ?? 0) + 1;
}

/** Recalcula total, valor pago e situação de uma cobrança a partir dos itens e recebimentos. */
export async function recalcCharge(tx: Tx, chargeId: string) {
  const charge = await tx.charge.findUniqueOrThrow({
    where: { id: chargeId },
    select: { status: true, discount: true, items: { select: { total: true } }, payments: { where: { reversedAt: null }, select: { amount: true } } },
  });
  const itemsTotal = charge.items.reduce((sum, i) => sum + toNumber(i.total), 0);
  const total = Math.max(0, round2(itemsTotal - toNumber(charge.discount)));
  const paid = round2(charge.payments.reduce((sum, p) => sum + toNumber(p.amount), 0));
  const status =
    charge.status === "CANCELADA" ? "CANCELADA" : total > 0 && paid >= total ? "PAGA" : paid > 0 ? "PARCIAL" : "ABERTA";
  return tx.charge.update({ where: { id: chargeId }, data: { total, paid, status } });
}

/**
 * Cria a cobrança de um atendimento: o serviço padrão da clínica (consulta) e os medicamentos aplicados
 * pelo preço de venda. Não cria nada se não houver nenhum valor a cobrar.
 */
export async function createChargeForRecord(
  tx: Tx,
  input: { clinicId: string; recordId: string; userId: string | null },
) {
  const record = await tx.medicalRecord.findUniqueOrThrow({
    where: { id: input.recordId },
    select: {
      id: true,
      petId: true,
      appointmentId: true,
      appointment: { select: { reason: true } },
      pet: { select: { tutorId: true, name: true } },
      administrations: { select: { dose: true, medication: { select: { id: true, name: true, unit: true, salePrice: true } } } },
      charge: { select: { id: true } },
    },
  });
  if (record.charge) return record.charge;

  const service = await tx.serviceItem.findFirst({
    where: { clinicId: input.clinicId, active: true, isDefault: true },
    orderBy: { createdAt: "asc" },
  });

  const items: Prisma.ChargeItemCreateWithoutChargeInput[] = [];
  if (service) {
    items.push({
      kind: "SERVICO",
      service: { connect: { id: service.id } },
      description: service.name,
      quantity: 1,
      unitPrice: service.price,
      total: service.price,
    });
  }
  for (const a of record.administrations) {
    const price = toNumber(a.medication.salePrice);
    if (!price) continue;
    const quantity = toNumber(a.dose);
    items.push({
      kind: "PRODUTO",
      medication: { connect: { id: a.medication.id } },
      description: `${a.medication.name} (${a.medication.unit})`,
      quantity,
      unitPrice: price,
      total: round2(quantity * price),
    });
  }
  if (items.length === 0) return null;

  const charge = await tx.charge.create({
    data: {
      clinicId: input.clinicId,
      number: await nextChargeNumber(tx, input.clinicId),
      tutorId: record.pet.tutorId,
      petId: record.petId,
      appointmentId: record.appointmentId,
      recordId: record.id,
      description: `Atendimento de ${record.pet.name}${record.appointment ? ` · ${record.appointment.reason}` : ""}`,
      createdById: input.userId,
      items: { create: items },
    },
  });
  await recalcCharge(tx, charge.id);
  return charge;
}

export type InstallmentView = {
  id: string;
  number: number;
  dueDate: Date;
  amount: number;
  paid: number;
  state: "PAGA" | "PARCIAL" | "ABERTA";
  overdue: boolean;
};

/** Distribui o valor pago pelas parcelas do fiado, da mais antiga para a mais nova. */
export function allocateInstallments(
  installments: { id: string; number: number; dueDate: Date; amount: { toString(): string } }[],
  paid: number,
  today: string,
): InstallmentView[] {
  let left = paid;
  return [...installments]
    .sort((a, b) => a.number - b.number)
    .map((i) => {
      const amount = toNumber(i.amount);
      const covered = round2(Math.min(amount, Math.max(0, left)));
      left = round2(left - covered);
      const state = covered >= amount ? "PAGA" : covered > 0 ? "PARCIAL" : "ABERTA";
      return {
        id: i.id,
        number: i.number,
        dueDate: i.dueDate,
        amount,
        paid: covered,
        state,
        overdue: state !== "PAGA" && i.dueDate.toISOString().slice(0, 10) < today,
      };
    });
}

/** Divide um valor em N parcelas iguais (a última absorve os centavos). */
export function splitAmount(total: number, count: number) {
  const base = Math.floor((total / count) * 100) / 100;
  const parts = Array.from({ length: count }, () => base);
  parts[count - 1] = round2(total - base * (count - 1));
  return parts;
}
