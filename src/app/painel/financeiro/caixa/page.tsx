import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, localToUtc, toDateInput, todayIn } from "@/lib/dates";
import { allocateInstallments } from "@/lib/finance";
import { EXPENSE_CATEGORY_LABELS, METHOD_LABELS, formatMoney, formatMonth, monthBounds, shiftMonth } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fluxo de caixa" };

type Movement = { date: string; kind: "in" | "out"; label: string; detail: string; amount: number; href?: string };

/** Entradas (recebimentos) e saídas (contas pagas e folha) de um mês. */
async function monthTotals(clinicId: string, timezone: string, month: string) {
  const from = localToUtc(`${month}-01T00:00`, timezone);
  const to = localToUtc(`${shiftMonth(month, 1)}-01T00:00`, timezone);
  const { start, end } = monthBounds(month);
  const [payments, expenses, payroll] = await Promise.all([
    db.payment.aggregate({ where: { clinicId, reversedAt: null, paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { clinicId, paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    db.payrollEntry.aggregate({ where: { clinicId, paidAt: { gte: start, lt: end } }, _sum: { net: true } }),
  ]);
  const income = Number(payments._sum.amount ?? 0);
  const outflow = Number(expenses._sum.amount ?? 0) + Number(payroll._sum.net ?? 0);
  return { month, income, outflow, balance: income - outflow };
}

export default async function CashFlowPage({ searchParams }: PageProps<"/painel/financeiro/caixa">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { mes } = await searchParams;
  const today = todayIn(user.timezone);
  const current = today.slice(0, 7);
  const month = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : current;
  const from = localToUtc(`${month}-01T00:00`, user.timezone);
  const to = localToUtc(`${shiftMonth(month, 1)}-01T00:00`, user.timezone);
  const { start, end } = monthBounds(month);

  const [payments, paidExpenses, paidPayroll, openExpenses, openPayroll, fiado, history] = await Promise.all([
    db.payment.findMany({
      where: { clinicId: user.clinicId, reversedAt: null, paidAt: { gte: from, lt: to } },
      include: { charge: { select: { id: true, number: true, tutor: { select: { name: true } } } } },
    }),
    db.expense.findMany({ where: { clinicId: user.clinicId, paidAt: { gte: start, lt: end } } }),
    db.payrollEntry.findMany({ where: { clinicId: user.clinicId, paidAt: { gte: start, lt: end } }, include: { user: { select: { name: true } } } }),
    db.expense.aggregate({ where: { clinicId: user.clinicId, paidAt: null, dueDate: { gte: start, lt: end } }, _sum: { amount: true } }),
    db.payrollEntry.aggregate({ where: { clinicId: user.clinicId, month, paidAt: null }, _sum: { net: true } }),
    db.charge.findMany({
      where: { clinicId: user.clinicId, status: { in: ["ABERTA", "PARCIAL"] }, installments: { some: { dueDate: { gte: start, lt: end } } } },
      select: { paid: true, installments: { select: { id: true, number: true, dueDate: true, amount: true } } },
    }),
    Promise.all(Array.from({ length: 6 }, (_, i) => monthTotals(user.clinicId, user.timezone, shiftMonth(month, i - 5)))),
  ]);

  const movements: Movement[] = [
    ...payments.map((p) => ({
      date: toDateInput(p.paidAt, user.timezone),
      kind: "in" as const,
      label: `Recebimento · ${p.charge.tutor.name}`,
      detail: `${METHOD_LABELS[p.method]} · cobrança #${p.charge.number}`,
      amount: Number(p.amount),
      href: `/painel/financeiro/cobrancas/${p.charge.id}`,
    })),
    ...paidExpenses.map((e) => ({
      date: e.paidAt!.toISOString().slice(0, 10),
      kind: "out" as const,
      label: e.description,
      detail: `${EXPENSE_CATEGORY_LABELS[e.category]}${e.supplier ? ` · ${e.supplier}` : ""}`,
      amount: Number(e.amount),
      href: `/painel/financeiro/despesas?mes=${e.dueDate.toISOString().slice(0, 7)}`,
    })),
    ...paidPayroll.map((p) => ({
      date: p.paidAt!.toISOString().slice(0, 10),
      kind: "out" as const,
      label: `Folha · ${p.user.name}`,
      detail: `Competência ${formatMonth(p.month).toLowerCase()}`,
      amount: Number(p.net),
      href: `/painel/financeiro/folha/${p.id}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "in" ? -1 : 1));

  const income = movements.filter((m) => m.kind === "in").reduce((s, m) => s + m.amount, 0);
  const outflow = movements.filter((m) => m.kind === "out").reduce((s, m) => s + m.amount, 0);
  const fiadoDue = fiado
    .flatMap((c) => allocateInstallments(c.installments, Number(c.paid), today))
    .filter((i) => i.dueDate >= start && i.dueDate < end && i.state !== "PAGA")
    .reduce((s, i) => s + i.amount - i.paid, 0);
  const toPay = Number(openExpenses._sum.amount ?? 0) + Number(openPayroll._sum.net ?? 0);

  const rows = movements.reduce<(Movement & { running: number })[]>((acc, m) => {
    const previous = acc.at(-1)?.running ?? 0;
    acc.push({ ...m, running: previous + (m.kind === "in" ? m.amount : -m.amount) });
    return acc;
  }, []);

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Fluxo de caixa"
        description="O que entrou (recebimentos) e o que saiu (contas pagas e folha) em cada mês."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`?mes=${shiftMonth(month, -1)}`} className={buttonClasses("secondary", "sm")} aria-label="Mês anterior">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <p className="min-w-44 text-center text-lg font-semibold">{formatMonth(month)}</p>
        <Link href={`?mes=${shiftMonth(month, 1)}`} className={buttonClasses("secondary", "sm")} aria-label="Próximo mês">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
        {month !== current && <Link href="?" className="text-sm text-teal-700 hover:underline">Mês atual</Link>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm font-medium text-slate-600">Entradas</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">{formatMoney(income)}</p>
          <p className="mt-1 text-xs text-slate-500">Fiado a receber no mês: {formatMoney(fiadoDue)}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm font-medium text-slate-600">Saídas</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-red-700">{formatMoney(outflow)}</p>
          <p className="mt-1 text-xs text-slate-500">Ainda a pagar no mês: {formatMoney(toPay)}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm font-medium text-slate-600">Saldo do mês</p>
          <p className={cn("mt-2 text-2xl font-semibold tabular-nums", income - outflow < 0 ? "text-red-700" : "text-slate-900")}>
            {formatMoney(income - outflow)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Previsto com o que falta: {formatMoney(income + fiadoDue - outflow - toPay)}</p>
        </div>
      </div>

      <Card className="overflow-x-auto p-0">
        <h2 className="border-b border-slate-200 px-6 py-4 font-semibold">Últimos 6 meses</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-2 font-medium">Mês</th>
              <th className="px-6 py-2 text-right font-medium">Entradas</th>
              <th className="px-6 py-2 text-right font-medium">Saídas</th>
              <th className="px-6 py-2 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.map((h) => (
              <tr key={h.month} className={cn(h.month === month && "bg-teal-50/60")}>
                <td className="px-6 py-2">
                  <Link href={`?mes=${h.month}`} className="hover:text-teal-700">{formatMonth(h.month)}</Link>
                </td>
                <td className="px-6 py-2 text-right tabular-nums">{formatMoney(h.income)}</td>
                <td className="px-6 py-2 text-right tabular-nums">{formatMoney(h.outflow)}</td>
                <td className={cn("px-6 py-2 text-right font-medium tabular-nums", h.balance < 0 && "text-red-700")}>{formatMoney(h.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Movimentações de {formatMonth(month).toLowerCase()}</h2>
        {rows.length === 0 ? (
          <EmptyState>Nenhuma entrada ou saída neste mês.</EmptyState>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Data</th>
                  <th className="px-6 py-3 font-medium">Descrição</th>
                  <th className="px-6 py-3 text-right font-medium">Valor</th>
                  <th className="px-6 py-3 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((m, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap px-6 py-3 text-slate-600">{formatBirthDate(new Date(`${m.date}T00:00:00Z`))}</td>
                    <td className="px-6 py-3">
                      <span className="flex items-center gap-2">
                        {m.kind === "in" ? (
                          <ArrowDownLeft className="size-4 shrink-0 text-emerald-600" aria-label="Entrada" />
                        ) : (
                          <ArrowUpRight className="size-4 shrink-0 text-red-600" aria-label="Saída" />
                        )}
                        <span>
                          {m.href ? <Link href={m.href} className="font-medium hover:text-teal-700">{m.label}</Link> : <span className="font-medium">{m.label}</span>}
                          <span className="block text-xs text-slate-500">{m.detail}</span>
                        </span>
                      </span>
                    </td>
                    <td className={cn("whitespace-nowrap px-6 py-3 text-right tabular-nums", m.kind === "in" ? "text-emerald-700" : "text-red-700")}>
                      {m.kind === "in" ? "+" : "−"} {formatMoney(m.amount)}
                    </td>
                    <td className={cn("whitespace-nowrap px-6 py-3 text-right tabular-nums", m.running < 0 && "text-red-700")}>{formatMoney(m.running)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
}
