import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { EMPLOYMENT_LABELS, formatMoney, formatMonth } from "@/lib/finance-labels";
import { ROLE_LABELS } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { openPayrollMonth } from "./actions";

export const metadata: Metadata = { title: "Folha de pagamento" };

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

export default async function PayrollPage({ searchParams }: PageProps<"/painel/financeiro/folha">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { mes } = await searchParams;
  const current = todayIn(user.timezone).slice(0, 7);
  const month = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : current;

  const [entries, staff] = await Promise.all([
    db.payrollEntry.findMany({
      where: { clinicId: user.clinicId, month },
      include: { user: { select: { name: true, role: true, employmentType: true } }, items: { select: { kind: true, amount: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    db.user.findMany({
      where: { clinicId: user.clinicId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, employmentType: true, baseSalary: true, payDay: true },
    }),
  ]);
  const sum = (list: { kind: string; amount: unknown }[], kind: string) =>
    list.filter((i) => i.kind === kind).reduce((s, i) => s + Number(i.amount), 0);
  const totalNet = entries.reduce((s, e) => s + Number(e.net), 0);
  const paidCount = entries.filter((e) => e.paidAt).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Folha de pagamento"
        description="Registre o que cada pessoa recebe no mês. Os impostos (INSS, IRRF) entram como desconto, com os valores calculados pelo contador."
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

      {entries.length === 0 ? (
        <Card className="space-y-3 text-center">
          <p className="text-slate-600">A folha de {formatMonth(month).toLowerCase()} ainda não foi aberta.</p>
          <form action={openPayrollMonth}>
            <input type="hidden" name="month" value={month} />
            <Button type="submit">Abrir folha de {formatMonth(month).toLowerCase()}</Button>
          </form>
          <p className="text-xs text-slate-500">Cria um lançamento para cada pessoa ativa da equipe, com o salário da ficha.</p>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <p className="font-semibold">Total líquido: <span className="tabular-nums">{formatMoney(totalNet)}</span></p>
            <p className="text-sm text-slate-500">{paidCount} de {entries.length} pagos</p>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Pessoa</th>
                <th className="px-6 py-3 text-right font-medium">Base</th>
                <th className="px-6 py-3 text-right font-medium">Proventos</th>
                <th className="px-6 py-3 text-right font-medium">Descontos</th>
                <th className="px-6 py-3 text-right font-medium">Líquido</th>
                <th className="px-6 py-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3">
                    <Link href={`/painel/financeiro/folha/${e.id}`} className="font-medium text-slate-900 hover:text-teal-700">{e.user.name}</Link>
                    <p className="text-xs text-slate-500">
                      {ROLE_LABELS[e.user.role]}{e.user.employmentType ? ` · ${EMPLOYMENT_LABELS[e.user.employmentType]}` : ""}
                    </p>
                  </td>
                  <td className="px-6 py-3 text-right tabular-nums">{formatMoney(e.baseSalary)}</td>
                  <td className="px-6 py-3 text-right tabular-nums text-emerald-700">{formatMoney(sum(e.items, "PROVENTO"))}</td>
                  <td className="px-6 py-3 text-right tabular-nums text-red-700">{formatMoney(sum(e.items, "DESCONTO"))}</td>
                  <td className="px-6 py-3 text-right font-medium tabular-nums">{formatMoney(e.net)}</td>
                  <td className="px-6 py-3">
                    {e.paidAt ? (
                      <span className="text-emerald-700">Pago em {formatBirthDate(e.paidAt)}</span>
                    ) : (
                      <span className="text-amber-700">A pagar</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {staff.some((s) => !entries.some((e) => e.userId === s.id)) && (
            <form action={openPayrollMonth} className="border-t border-slate-200 px-6 py-3">
              <input type="hidden" name="month" value={month} />
              <Button type="submit" variant="ghost" size="sm">Incluir pessoas que entraram depois</Button>
            </form>
          )}
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Dados de pagamento da equipe</h2>
        {staff.length === 0 ? (
          <EmptyState>Nenhuma pessoa ativa na equipe.</EmptyState>
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-slate-100">
              {staff.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p className="text-xs text-slate-500">
                      {s.employmentType ? EMPLOYMENT_LABELS[s.employmentType] : "Vínculo não informado"}
                      {s.baseSalary ? ` · ${formatMoney(s.baseSalary)}` : ""}
                      {s.payDay ? ` · paga dia ${s.payDay}` : ""}
                    </p>
                  </div>
                  <Link href={`/painel/financeiro/folha/pessoa/${s.id}`} className={buttonClasses("ghost", "sm")}>Editar</Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
