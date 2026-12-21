import "server-only";
import { db } from "@/lib/db";
import { addDays, dayRange, isDateInput, toDateInput } from "@/lib/dates";
import { round2 } from "@/lib/finance-labels";
import { stockAlerts, stockSummary } from "@/lib/stock";
import type { PaymentMethod } from "@/generated/prisma/enums";

/** Período de um relatório, em dias "AAAA-MM-DD" no fuso da clínica (os dois inclusos). */
export type Period = { from: string; to: string; days: number };

/** Maior período aceito, para não pesar no banco. */
export const MAX_PERIOD_DAYS = 731;

export const REPORT_TABS = [
  { key: "faturamento", label: "Faturamento" },
  { key: "veterinarios", label: "Consultas por veterinário" },
  { key: "estoque", label: "Estoque baixo" },
] as const;
export type ReportTab = (typeof REPORT_TABS)[number]["key"];

export function parseTab(value: unknown): ReportTab {
  return REPORT_TABS.some((t) => t.key === value) ? (value as ReportTab) : "faturamento";
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
}

/** Lê ?de=&ate= da URL. Sem datas válidas, usa o mês atual até hoje. */
export function parsePeriod(de: unknown, ate: unknown, today: string): Period {
  let from = isDateInput(de) ? de : `${today.slice(0, 7)}-01`;
  let to = isDateInput(ate) ? ate : today;
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  if (from > to) from = to;
  if (daysBetween(from, to) > MAX_PERIOD_DAYS) from = addDays(to, -(MAX_PERIOD_DAYS - 1));
  return { from, to, days: daysBetween(from, to) };
}

/** O período de mesmo tamanho logo antes deste, para comparar. */
export function previousPeriod(period: Period): Period {
  const to = addDays(period.from, -1);
  return { from: addDays(to, -(period.days - 1)), to, days: period.days };
}

/** Atalhos de período mostrados na tela. */
export function periodPresets(today: string) {
  const month = today.slice(0, 7);
  const lastMonthEnd = addDays(`${month}-01`, -1);
  return [
    { label: "Este mês", from: `${month}-01`, to: today },
    { label: "Mês passado", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { label: "Últimos 30 dias", from: addDays(today, -29), to: today },
    { label: "Últimos 90 dias", from: addDays(today, -89), to: today },
    { label: "Este ano", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}

function utcRange(period: Period, tz: string) {
  return { gte: dayRange(period.from, tz).start, lt: dayRange(period.to, tz).end };
}

/** Agrupa por dia em períodos curtos e por mês nos longos. */
function buckets(period: Period) {
  const monthly = period.days > 62;
  const keys: string[] = [];
  if (monthly) {
    let month = period.from.slice(0, 7);
    while (month <= period.to.slice(0, 7)) {
      keys.push(month);
      const [y, m] = month.split("-").map(Number);
      month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    }
  } else {
    for (let i = 0; i < period.days; i++) keys.push(addDays(period.from, i));
  }
  const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const label = (key: string) =>
    monthly ? `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}` : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
  return { monthly, keys, label, keyOf: (day: string) => (monthly ? day.slice(0, 7) : day) };
}

// ---------------------------------------------------------------------------
// Faturamento
// ---------------------------------------------------------------------------

async function revenueTotals(clinicId: string, period: Period, tz: string) {
  const range = utcRange(period, tz);
  const [received, billed] = await Promise.all([
    db.payment.aggregate({ where: { clinicId, reversedAt: null, paidAt: range }, _sum: { amount: true }, _count: { _all: true } }),
    db.charge.aggregate({
      where: { clinicId, status: { not: "CANCELADA" }, createdAt: range },
      _sum: { total: true, paid: true, discount: true },
      _count: { _all: true },
    }),
  ]);
  const billedTotal = Number(billed._sum.total ?? 0);
  return {
    received: Number(received._sum.amount ?? 0),
    payments: received._count._all,
    billed: billedTotal,
    charges: billed._count._all,
    discounts: Number(billed._sum.discount ?? 0),
    stillOpen: round2(billedTotal - Number(billed._sum.paid ?? 0)),
    averageTicket: billed._count._all ? round2(billedTotal / billed._count._all) : 0,
  };
}

export type RevenueItemRow = { kind: "SERVICO" | "PRODUTO" | "OUTRO"; description: string; quantity: number; total: number };

export async function revenueReport(clinicId: string, period: Period, tz: string) {
  const range = utcRange(period, tz);
  const [current, previous, payments, byMethod, items] = await Promise.all([
    revenueTotals(clinicId, period, tz),
    revenueTotals(clinicId, previousPeriod(period), tz),
    db.payment.findMany({ where: { clinicId, reversedAt: null, paidAt: range }, select: { paidAt: true, amount: true } }),
    db.payment.groupBy({ by: ["method"], where: { clinicId, reversedAt: null, paidAt: range }, _sum: { amount: true }, _count: { _all: true } }),
    db.chargeItem.findMany({
      where: { charge: { clinicId, status: { not: "CANCELADA" }, createdAt: range } },
      select: {
        kind: true,
        description: true,
        quantity: true,
        total: true,
        service: { select: { name: true } },
        medication: { select: { name: true } },
      },
    }),
  ]);

  const b = buckets(period);
  const perBucket = new Map<string, number>();
  for (const p of payments) {
    const key = b.keyOf(toDateInput(p.paidAt, tz));
    perBucket.set(key, (perBucket.get(key) ?? 0) + Number(p.amount));
  }
  const series = b.keys.map((key) => ({ day: key, label: b.label(key), value: round2(perBucket.get(key) ?? 0) }));

  // Itens iguais somados: serviço e produto pelo nome do cadastro, o resto pela descrição.
  const grouped = new Map<string, RevenueItemRow>();
  for (const item of items) {
    const description = item.service?.name ?? item.medication?.name ?? item.description;
    const key = `${item.kind}:${description.toLocaleLowerCase("pt-BR")}`;
    const row = grouped.get(key) ?? { kind: item.kind, description, quantity: 0, total: 0 };
    row.quantity += Number(item.quantity);
    row.total = round2(row.total + Number(item.total));
    grouped.set(key, row);
  }

  return {
    current,
    previous,
    monthly: b.monthly,
    series,
    byMethod: byMethod
      .map((m) => ({ method: m.method as PaymentMethod, total: Number(m._sum.amount ?? 0), count: m._count._all }))
      .sort((a, b) => b.total - a.total),
    items: [...grouped.values()].sort((a, b) => b.total - a.total),
  };
}

// ---------------------------------------------------------------------------
// Consultas por veterinário
// ---------------------------------------------------------------------------

export type VetRow = {
  id: string;
  name: string;
  active: boolean;
  scheduled: number;
  done: number;
  noShow: number;
  cancelled: number;
  pending: number;
  /** Concluídas sobre as que já passaram (concluídas + faltas); null se não houver nenhuma. */
  attendance: number | null;
  records: number;
  billed: number;
  averageTicket: number;
};

export async function vetReport(clinicId: string, period: Period, tz: string) {
  const range = utcRange(period, tz);
  const [byStatus, records, charges, vets] = await Promise.all([
    db.appointment.groupBy({ by: ["vetId", "status"], where: { clinicId, startsAt: range }, _count: { _all: true } }),
    db.medicalRecord.groupBy({ by: ["vetId"], where: { clinicId, date: range }, _count: { _all: true } }),
    db.charge.findMany({
      where: { clinicId, status: { not: "CANCELADA" }, createdAt: range, OR: [{ recordId: { not: null } }, { appointmentId: { not: null } }] },
      select: { total: true, record: { select: { vetId: true } }, appointment: { select: { vetId: true } } },
    }),
    db.user.findMany({ where: { clinicId, role: "VETERINARIO" }, select: { id: true, name: true, active: true } }),
  ]);

  const rows = new Map<string, VetRow>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { id, name: "—", active: true, scheduled: 0, done: 0, noShow: 0, cancelled: 0, pending: 0, attendance: null, records: 0, billed: 0, averageTicket: 0 };
      rows.set(id, r);
    }
    return r;
  };

  for (const v of vets) if (v.active) row(v.id);
  for (const g of byStatus) {
    const r = row(g.vetId);
    const n = g._count._all;
    r.scheduled += n;
    if (g.status === "CONCLUIDA") r.done += n;
    else if (g.status === "FALTOU") r.noShow += n;
    else if (g.status === "CANCELADA") r.cancelled += n;
    else r.pending += n;
  }
  for (const g of records) row(g.vetId).records = g._count._all;
  const billedCount = new Map<string, number>();
  for (const c of charges) {
    const vetId = c.record?.vetId ?? c.appointment?.vetId;
    if (!vetId) continue;
    const r = row(vetId);
    r.billed = round2(r.billed + Number(c.total));
    billedCount.set(vetId, (billedCount.get(vetId) ?? 0) + 1);
  }

  // Nome de quem não é mais veterinário (ou foi admin atendendo) mas aparece no período.
  const missing = [...rows.keys()].filter((id) => !vets.some((v) => v.id === id));
  const others = missing.length ? await db.user.findMany({ where: { id: { in: missing } }, select: { id: true, name: true, active: true } }) : [];
  for (const u of [...vets, ...others]) {
    const r = rows.get(u.id);
    if (r) Object.assign(r, { name: u.name, active: u.active });
  }

  const list = [...rows.values()].map((r) => {
    const finished = r.done + r.noShow;
    const count = billedCount.get(r.id) ?? 0;
    return { ...r, attendance: finished ? r.done / finished : null, averageTicket: count ? round2(r.billed / count) : 0 };
  });
  list.sort((a, b) => b.done - a.done || b.scheduled - a.scheduled || a.name.localeCompare(b.name, "pt-BR"));

  const total = list.reduce(
    (t, r) => ({
      scheduled: t.scheduled + r.scheduled,
      done: t.done + r.done,
      noShow: t.noShow + r.noShow,
      cancelled: t.cancelled + r.cancelled,
      pending: t.pending + r.pending,
      records: t.records + r.records,
      billed: round2(t.billed + r.billed),
    }),
    { scheduled: 0, done: 0, noShow: 0, cancelled: 0, pending: 0, records: 0, billed: 0 },
  );
  return { rows: list, total };
}

// ---------------------------------------------------------------------------
// Estoque baixo
// ---------------------------------------------------------------------------

/** Janela usada para estimar o consumo diário e a cobertura do estoque. */
export const CONSUMPTION_DAYS = 30;

export type LowStockRow = {
  id: string;
  name: string;
  category: string;
  unit: string;
  status: "BAIXO" | "ZERADO" | "OK";
  usable: number;
  minStock: number;
  /** Quanto falta para voltar ao mínimo. */
  missing: number;
  consumed: number;
  /** Dias até acabar no ritmo dos últimos 30 dias; null se não houve consumo. */
  coverageDays: number | null;
};

export type ExpiryRow = { id: string; name: string; unit: string; expiredQuantity: number; expiringQuantity: number; nextExpiry: Date | null };

export async function stockReport(clinicId: string) {
  const since = new Date(Date.now() - CONSUMPTION_DAYS * 86_400_000);
  const [summary, consumption] = await Promise.all([
    stockSummary(clinicId),
    db.stockMovement.groupBy({
      by: ["medicationId"],
      where: { clinicId, type: { in: ["APLICACAO", "SAIDA"] }, createdAt: { gte: since } },
      _sum: { quantity: true },
    }),
  ]);
  const consumedById = new Map(consumption.map((c) => [c.medicationId, -Number(c._sum.quantity ?? 0)]));
  const alerts = stockAlerts(summary);

  const low: LowStockRow[] = alerts.low.map((item) => {
    const usable = round3(item.balance - item.expiredQuantity);
    const consumed = round3(consumedById.get(item.id) ?? 0);
    const perDay = consumed / CONSUMPTION_DAYS;
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      status: item.status,
      usable,
      minStock: item.minStock,
      missing: round3(Math.max(0, item.minStock - usable)),
      consumed,
      coverageDays: perDay > 0 ? Math.max(0, Math.floor(usable / perDay)) : null,
    };
  });
  low.sort((a, b) => (a.coverageDays ?? Infinity) - (b.coverageDays ?? Infinity) || a.usable - a.minStock - (b.usable - b.minStock));

  const ids = new Set([...alerts.expired, ...alerts.expiring].map((i) => i.id));
  const expiry: ExpiryRow[] = summary
    .filter((i) => ids.has(i.id))
    .map((i) => ({ id: i.id, name: i.name, unit: i.unit, expiredQuantity: i.expiredQuantity, expiringQuantity: i.expiringQuantity, nextExpiry: i.nextExpiry }));

  return { low, expiry, tracked: summary.filter((i) => i.active).length };
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}
