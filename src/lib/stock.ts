import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { StockMovementType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

type Tx = Prisma.TransactionClient;
const Decimal = Prisma.Decimal;
type Num = Prisma.Decimal | number;

/** Dias de antecedência para avisar que um lote vai vencer. */
export const EXPIRY_WARNING_DAYS = 30;

/** Registra a entrada de um lote no estoque. */
export async function addStockEntry(
  tx: Tx,
  input: { clinicId: string; medicationId: string; quantity: number; lot?: string | null; expiresAt?: Date | null; userId?: string | null; notes?: string | null },
) {
  const batch = await tx.stockBatch.create({
    data: {
      clinicId: input.clinicId,
      medicationId: input.medicationId,
      lot: input.lot ?? null,
      expiresAt: input.expiresAt ?? null,
      initialQuantity: input.quantity,
      quantity: input.quantity,
    },
  });
  await tx.stockMovement.create({
    data: {
      clinicId: input.clinicId,
      medicationId: input.medicationId,
      batchId: batch.id,
      userId: input.userId ?? null,
      type: "ENTRADA",
      quantity: input.quantity,
      notes: input.notes ?? null,
    },
  });
  return batch;
}

/**
 * Tira uma quantidade do estoque, primeiro dos lotes que vencem antes (FEFO).
 * Se faltar estoque, a diferença é registrada mesmo assim e o saldo fica negativo,
 * para a clínica ver que precisa lançar a entrada que faltou.
 */
export async function consumeStock(
  tx: Tx,
  input: {
    clinicId: string;
    medicationId: string;
    quantity: Num;
    type: Exclude<StockMovementType, "ENTRADA">;
    userId?: string | null;
    administrationId?: string | null;
    notes?: string | null;
  },
) {
  let remaining = new Decimal(input.quantity);
  const batches = await tx.stockBatch.findMany({
    where: { clinicId: input.clinicId, medicationId: input.medicationId, quantity: { gt: 0 } },
    orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });

  const base = {
    clinicId: input.clinicId,
    medicationId: input.medicationId,
    userId: input.userId ?? null,
    administrationId: input.administrationId ?? null,
    type: input.type,
    notes: input.notes ?? null,
  };

  for (const batch of batches) {
    if (remaining.lte(0)) break;
    const take = Decimal.min(batch.quantity, remaining);
    await tx.stockBatch.update({ where: { id: batch.id }, data: { quantity: { decrement: take } } });
    await tx.stockMovement.create({ data: { ...base, batchId: batch.id, quantity: take.neg() } });
    remaining = remaining.minus(take);
  }

  if (remaining.gt(0)) {
    await tx.stockMovement.create({ data: { ...base, batchId: null, quantity: remaining.neg() } });
  }
}

/** Saldo atual de um produto (soma de todas as movimentações). */
export async function stockBalance(tx: Tx | typeof db, clinicId: string, medicationId: string) {
  const { _sum } = await tx.stockMovement.aggregate({ where: { clinicId, medicationId }, _sum: { quantity: true } });
  return _sum.quantity ?? new Decimal(0);
}

/** Ajuste de inventário: deixa o saldo igual ao que foi contado. */
export async function adjustStock(
  tx: Tx,
  input: { clinicId: string; medicationId: string; counted: number; userId: string; notes?: string | null },
) {
  const balance = await stockBalance(tx, input.clinicId, input.medicationId);
  const diff = new Decimal(input.counted).minus(balance);
  if (diff.isZero()) return diff;
  const notes = input.notes ?? `Contagem de inventário: ${input.counted}`;

  if (diff.gt(0)) {
    // Sobrou: entra como um lote sem número nem validade.
    const batch = await tx.stockBatch.create({
      data: { clinicId: input.clinicId, medicationId: input.medicationId, initialQuantity: diff, quantity: diff },
    });
    await tx.stockMovement.create({
      data: { clinicId: input.clinicId, medicationId: input.medicationId, batchId: batch.id, userId: input.userId, type: "AJUSTE", quantity: diff, notes },
    });
  } else {
    await consumeStock(tx, { clinicId: input.clinicId, medicationId: input.medicationId, quantity: diff.neg(), type: "AJUSTE", userId: input.userId, notes });
  }
  return diff;
}

export type StockStatus = "OK" | "BAIXO" | "ZERADO";

export type StockSummaryItem = {
  id: string;
  name: string;
  category: string;
  presentation: string | null;
  unit: string;
  active: boolean;
  minStock: number;
  balance: number;
  status: StockStatus;
  nextExpiry: Date | null;
  expiredQuantity: number;
  expiringQuantity: number;
};

/** Situação do estoque de todos os produtos da clínica. */
export async function stockSummary(clinicId: string, now = new Date()): Promise<StockSummaryItem[]> {
  const warnUntil = new Date(now.getTime() + EXPIRY_WARNING_DAYS * 86_400_000);
  const [items, balances, batches] = await Promise.all([
    db.medication.findMany({ where: { clinicId }, orderBy: { name: "asc" } }),
    db.stockMovement.groupBy({ by: ["medicationId"], where: { clinicId }, _sum: { quantity: true } }),
    db.stockBatch.findMany({
      where: { clinicId, quantity: { gt: 0 }, expiresAt: { not: null } },
      select: { medicationId: true, expiresAt: true, quantity: true },
      orderBy: { expiresAt: "asc" },
    }),
  ]);

  const balanceById = new Map(balances.map((b) => [b.medicationId, Number(b._sum.quantity ?? 0)]));

  return items.map((item) => {
    const balance = balanceById.get(item.id) ?? 0;
    const minStock = Number(item.minStock);
    const own = batches.filter((b) => b.medicationId === item.id);
    const valid = own.filter((b) => b.expiresAt! >= startOfDay(now));
    const expired = own.filter((b) => b.expiresAt! < startOfDay(now));
    const expiring = valid.filter((b) => b.expiresAt! <= warnUntil);
    const expiredQuantity = expired.reduce((sum, b) => sum + Number(b.quantity), 0);
    // Lote vencido não conta como estoque disponível.
    const usable = balance - expiredQuantity;
    const status: StockStatus = usable <= 0 ? "ZERADO" : usable <= minStock ? "BAIXO" : "OK";
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      presentation: item.presentation,
      unit: item.unit,
      active: item.active,
      minStock,
      balance,
      status,
      nextExpiry: valid[0]?.expiresAt ?? null,
      expiredQuantity,
      expiringQuantity: expiring.reduce((sum, b) => sum + Number(b.quantity), 0),
    };
  });
}

/** Itens que pedem atenção: estoque baixo/zerado (só os que têm mínimo ou já tiveram estoque), vencidos ou vencendo. */
export function stockAlerts(items: StockSummaryItem[]) {
  const tracked = items.filter((i) => i.active);
  return {
    low: tracked.filter((i) => i.status !== "OK" && (i.minStock > 0 || i.balance < 0)),
    expired: tracked.filter((i) => i.expiredQuantity > 0),
    expiring: tracked.filter((i) => i.expiringQuantity > 0),
  };
}

function startOfDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
