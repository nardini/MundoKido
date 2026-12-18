import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, Plus, Search, Wallet, WalletCards } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { dayRange, formatDate, localToUtc, todayIn } from "@/lib/dates";
import { METHOD_LABELS, formatMoney } from "@/lib/finance-labels";
import { overdueInstallments } from "@/lib/finance-queries";
import { requireClinicUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ChargeBadge } from "./charge-badge";

export const metadata: Metadata = { title: "Cobranças" };

const FILTERS = [
  { key: "abertas", label: "Em aberto" },
  { key: "atrasadas", label: "Fiado atrasado" },
  { key: "pagas", label: "Pagas" },
  { key: "canceladas", label: "Canceladas" },
  { key: "todas", label: "Todas" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

export default async function FinancePage({ searchParams }: PageProps<"/painel/financeiro">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "RECEPCAO"]);
  const isAdmin = user.role === "ADMIN_CLINICA";
  const { filtro, q } = await searchParams;
  const filter: Filter = FILTERS.some((f) => f.key === filtro) ? (filtro as Filter) : "abertas";
  const query = typeof q === "string" ? q.trim() : "";

  const today = todayIn(user.timezone);
  const { start: dayStart, end: dayEnd } = dayRange(today, user.timezone);
  const monthStart = localToUtc(`${today.slice(0, 7)}-01T00:00`, user.timezone);
  const overdue = await overdueInstallments(user.clinicId, user.timezone);
  const overdueIds = new Set(overdue.map((c) => c.id));

  const where: Prisma.ChargeWhereInput = {
    clinicId: user.clinicId,
    ...(filter === "abertas" && { status: { in: ["ABERTA", "PARCIAL"] } }),
    ...(filter === "atrasadas" && { id: { in: [...overdueIds] } }),
    ...(filter === "pagas" && { status: "PAGA" }),
    ...(filter === "canceladas" && { status: "CANCELADA" }),
    ...(query && {
      OR: [
        { tutor: { name: { contains: query, mode: "insensitive" } } },
        { pet: { name: { contains: query, mode: "insensitive" } } },
        ...(/^\d+$/.test(query) ? [{ number: Number(query) }] : []),
      ],
    }),
  };

  const [charges, receivable, receivedToday, receivedMonth, byMethod] = await Promise.all([
    db.charge.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { tutor: { select: { id: true, name: true } }, pet: { select: { name: true } } },
    }),
    db.charge.aggregate({ where: { clinicId: user.clinicId, status: { in: ["ABERTA", "PARCIAL"] } }, _sum: { total: true, paid: true } }),
    db.payment.aggregate({ where: { clinicId: user.clinicId, reversedAt: null, paidAt: { gte: dayStart, lt: dayEnd } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { clinicId: user.clinicId, reversedAt: null, paidAt: { gte: monthStart } }, _sum: { amount: true } }),
    isAdmin
      ? db.payment.groupBy({ by: ["method"], where: { clinicId: user.clinicId, reversedAt: null, paidAt: { gte: monthStart } }, _sum: { amount: true } })
      : Promise.resolve([]),
  ]);

  const cards = [
    { label: "A receber", value: formatMoney(Number(receivable._sum.total ?? 0) - Number(receivable._sum.paid ?? 0)), icon: Wallet, href: "?filtro=abertas", tone: "text-amber-600" },
    { label: "Fiado atrasado", value: formatMoney(overdue.reduce((s, c) => s + c.lateAmount, 0)), sub: `${overdue.length} ${overdue.length === 1 ? "cobrança" : "cobranças"}`, icon: AlertTriangle, href: "?filtro=atrasadas", tone: overdue.length ? "text-red-600" : "text-slate-300" },
    { label: "Recebido hoje", value: formatMoney(receivedToday._sum.amount), icon: CalendarCheck, tone: "text-teal-600" },
    { label: "Recebido no mês", value: formatMoney(receivedMonth._sum.amount), icon: WalletCards, tone: "text-teal-600" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cobranças"
        description="Atendimentos concluídos geram cobrança sozinhos. Registre aqui os pagamentos, inclusive parciais e fiado."
        actions={
          <Link href="/painel/financeiro/cobrancas/nova" className={buttonClasses("primary")}>
            <Plus className="size-4" aria-hidden /> Nova cobrança
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, sub, icon: Icon, href, tone }) => {
          const body = (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600">{label}</p>
                <Icon className={cn("size-5", tone)} aria-hidden />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
              {sub && <p className="text-xs text-slate-500">{sub}</p>}
            </>
          );
          return href ? (
            <Link key={label} href={href} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-teal-300">{body}</Link>
          ) : (
            <div key={label} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">{body}</div>
          );
        })}
      </div>

      {isAdmin && byMethod.length > 0 && (
        <Card>
          <h2 className="text-sm font-medium text-slate-600">Recebido no mês por forma de pagamento</h2>
          <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            {byMethod
              .sort((a, b) => Number(b._sum.amount ?? 0) - Number(a._sum.amount ?? 0))
              .map((m) => (
                <li key={m.method}>
                  <span className="text-slate-500">{METHOD_LABELS[m.method]}:</span>{" "}
                  <span className="font-medium tabular-nums">{formatMoney(m._sum.amount)}</span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2" aria-label="Filtro">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`?filtro=${f.key}${query ? `&q=${encodeURIComponent(query)}` : ""}`}
              className={cn(
                "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
                filter === f.key ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <form className="flex w-full max-w-sm gap-2" role="search">
          <input type="hidden" name="filtro" value={filter} />
          <Input name="q" defaultValue={query} placeholder="Tutor, pet ou nº da cobrança" aria-label="Buscar cobrança" />
          <button type="submit" className={buttonClasses("secondary")} aria-label="Buscar">
            <Search className="size-4" aria-hidden />
          </button>
        </form>
      </div>

      {charges.length === 0 ? (
        <EmptyState>Nenhuma cobrança neste filtro.</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Nº</th>
                <th className="px-6 py-3 font-medium">Tutor</th>
                <th className="px-6 py-3 font-medium">Data</th>
                <th className="px-6 py-3 text-right font-medium">Total</th>
                <th className="px-6 py-3 text-right font-medium">Pago</th>
                <th className="px-6 py-3 text-right font-medium">Saldo</th>
                <th className="px-6 py-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {charges.map((c) => {
                const balance = c.status === "CANCELADA" ? 0 : Number(c.total) - Number(c.paid);
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 tabular-nums">
                      <Link href={`/painel/financeiro/cobrancas/${c.id}`} className="font-medium text-teal-700 hover:underline">#{c.number}</Link>
                    </td>
                    <td className="px-6 py-3">
                      <Link href={`/painel/financeiro/cobrancas/${c.id}`} className="font-medium text-slate-900 hover:text-teal-700">{c.tutor.name}</Link>
                      <p className="text-xs text-slate-500">{c.pet ? `${c.pet.name} · ` : ""}{c.description ?? "Cobrança avulsa"}</p>
                    </td>
                    <td className="px-6 py-3 text-slate-600">{formatDate(c.createdAt, user.timezone)}</td>
                    <td className="px-6 py-3 text-right tabular-nums">{formatMoney(c.total)}</td>
                    <td className="px-6 py-3 text-right tabular-nums text-slate-600">{formatMoney(c.paid)}</td>
                    <td className={cn("px-6 py-3 text-right font-medium tabular-nums", balance > 0 ? "text-slate-900" : "text-slate-400")}>{formatMoney(balance)}</td>
                    <td className="px-6 py-3"><ChargeBadge status={c.status} late={overdueIds.has(c.id)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
