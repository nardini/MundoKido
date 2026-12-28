import Link from "next/link";
import { BarList, DailyBars } from "@/components/charts";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { addDays, dayRange, toDateInput } from "@/lib/dates";
import { formatDecimal } from "@/lib/labels";
import { formatMoney } from "@/lib/finance-labels";
import { overdueInstallments } from "@/lib/finance-queries";

/** Indicadores da clínica para o admin: últimos 30 dias. */
export async function AdminPanel({ clinicId, timezone, today }: { clinicId: string; timezone: string; today: string }) {
  const firstDay = addDays(today, -29);
  const { start } = dayRange(firstDay, timezone);
  const { end } = dayRange(today, timezone);

  const [appointments, recordsByVet, applied] = await Promise.all([
    db.appointment.findMany({
      where: { clinicId, startsAt: { gte: start, lt: end } },
      select: { startsAt: true, status: true },
    }),
    db.medicalRecord.groupBy({
      by: ["vetId"],
      where: { clinicId, date: { gte: start, lt: end } },
      _count: { _all: true },
    }),
    db.medicationAdministration.groupBy({
      by: ["medicationId"],
      where: { clinicId, createdAt: { gte: start, lt: end } },
      _sum: { dose: true },
      _count: { _all: true },
      orderBy: { _count: { medicationId: "desc" } },
      take: 6,
    }),
  ]);

  const [received, receivable, overdue, billsLate] = await Promise.all([
    db.payment.aggregate({ where: { clinicId, reversedAt: null, paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    db.charge.aggregate({ where: { clinicId, status: { in: ["ABERTA", "PARCIAL"] } }, _sum: { total: true, paid: true } }),
    overdueInstallments(clinicId, timezone),
    db.expense.aggregate({ where: { clinicId, paidAt: null, dueDate: { lt: new Date(`${today}T00:00:00Z`) } }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  const money = [
    { label: "Recebido em 30 dias", value: formatMoney(received._sum.amount), href: "/painel/financeiro?filtro=pagas", tone: "text-teal-700" },
    { label: "A receber", value: formatMoney(Number(receivable._sum.total ?? 0) - Number(receivable._sum.paid ?? 0)), href: "/painel/financeiro", tone: "text-slate-900" },
    {
      label: "Fiado atrasado",
      value: formatMoney(overdue.reduce((s, c) => s + c.lateAmount, 0)),
      href: "/painel/financeiro?filtro=atrasadas",
      tone: overdue.length ? "text-red-700" : "text-slate-900",
    },
    {
      label: "Contas a pagar vencidas",
      value: formatMoney(billsLate._sum.amount),
      href: "/painel/financeiro/despesas",
      tone: billsLate._count._all ? "text-red-700" : "text-slate-900",
    },
  ];

  const [vets, products] = await Promise.all([
    db.user.findMany({ where: { id: { in: recordsByVet.map((r) => r.vetId) } }, select: { id: true, name: true } }),
    db.medication.findMany({ where: { id: { in: applied.map((a) => a.medicationId) } }, select: { id: true, name: true, unit: true } }),
  ]);

  const perDay = new Map<string, number>();
  for (const a of appointments) {
    if (a.status === "CANCELADA") continue;
    const day = toDateInput(a.startsAt, timezone);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  const daily = Array.from({ length: 30 }, (_, i) => {
    const day = addDays(firstDay, i);
    return { day, label: `${day.slice(8, 10)}/${day.slice(5, 7)}`, value: perDay.get(day) ?? 0 };
  });

  const finished = appointments.filter((a) => a.status !== "AGENDADA" && a.status !== "CONFIRMADA");
  const noShow = finished.filter((a) => a.status === "FALTOU").length;
  const cancelled = finished.filter((a) => a.status === "CANCELADA").length;
  const done = finished.filter((a) => a.status === "CONCLUIDA").length;
  const pct = (n: number) => (finished.length ? `${Math.round((n / finished.length) * 100)}%` : "—");

  const vetName = new Map(vets.map((v) => [v.id, v.name]));
  const product = new Map(products.map((p) => [p.id, p]));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Painel do administrador</h2>
          <p className="text-sm text-slate-500">Últimos 30 dias</p>
        </div>
        <Link href="/painel/relatorios" className="text-sm font-medium text-teal-700 hover:underline">Ver relatórios completos</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {money.map((m) => (
          <Link key={m.label} href={m.href} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-teal-300">
            <p className="text-sm font-medium text-slate-600">{m.label}</p>
            <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${m.tone}`}>{m.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="font-semibold">Consultas por dia</h3>
            <Link href="/painel/agenda" className="text-sm text-teal-700 hover:underline">Agenda</Link>
          </div>
          <DailyBars data={daily} label="Consultas por dia nos últimos 30 dias, sem contar as canceladas" />
        </Card>
        <Card className="space-y-4">
          <h3 className="font-semibold">Comparecimento</h3>
          <dl className="space-y-3 text-sm">
            {[
              ["Concluídas", done, pct(done)],
              ["Faltas", noShow, pct(noShow)],
              ["Canceladas", cancelled, pct(cancelled)],
            ].map(([label, count, share]) => (
              <div key={label} className="flex items-baseline justify-between">
                <dt className="text-slate-600">{label}</dt>
                <dd className="tabular-nums"><span className="font-semibold">{share}</span> <span className="text-slate-400">({count})</span></dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-slate-400">Sobre {finished.length} consultas já encerradas no período.</p>
        </Card>
        <Card>
          <h3 className="mb-4 font-semibold">Atendimentos por veterinário</h3>
          <BarList
            empty="Nenhum atendimento no período."
            items={recordsByVet
              .map((r) => ({ label: vetName.get(r.vetId) ?? "—", value: r._count._all }))
              .sort((a, b) => b.value - a.value)}
          />
        </Card>
        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-semibold">Produtos mais aplicados</h3>
          <BarList
            empty="Nenhum produto aplicado no período."
            items={applied.map((a) => {
              const p = product.get(a.medicationId);
              return {
                label: p?.name ?? "—",
                value: a._count._all,
                display: `${a._count._all}× · ${formatDecimal(a._sum.dose, 3)} ${p?.unit ?? ""}`,
              };
            })}
          />
        </Card>
      </div>
    </section>
  );
}
