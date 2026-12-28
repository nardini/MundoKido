import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Repeat, Trash2 } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { EXPENSE_CATEGORY_LABELS, METHOD_LABELS, formatMoney, formatMonth, monthBounds, shiftMonth } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Reveal } from "../../tutores/forms";
import { deleteExpense, unpayExpense } from "./actions";
import { ExpenseForm, PayExpense } from "./forms";

export const metadata: Metadata = { title: "Contas a pagar" };

type Row = Awaited<ReturnType<typeof load>>[number];

function load(clinicId: string, where: object) {
  return db.expense.findMany({
    where: { clinicId, ...where },
    orderBy: [{ dueDate: "asc" }, { description: "asc" }],
    include: { paidBy: { select: { name: true } } },
  });
}

export default async function ExpensesPage({ searchParams }: PageProps<"/painel/financeiro/despesas">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { mes } = await searchParams;
  const today = todayIn(user.timezone);
  const current = today.slice(0, 7);
  const month = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : current;
  const { start, end } = monthBounds(month);
  const todayDate = new Date(`${today}T00:00:00Z`);

  const [expenses, overdue, seriesCounts] = await Promise.all([
    load(user.clinicId, { dueDate: { gte: start, lt: end } }),
    // Vencidas de meses anteriores continuam aparecendo até serem pagas.
    load(user.clinicId, { paidAt: null, dueDate: { lt: start < todayDate ? start : todayDate } }),
    db.expense.groupBy({ by: ["seriesId"], where: { clinicId: user.clinicId, seriesId: { not: null } }, _count: { _all: true } }),
  ]);
  const seriesSize = new Map(seriesCounts.map((s) => [s.seriesId, s._count._all]));
  const olderOverdue = overdue.filter((e) => e.dueDate < start);

  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const paid = expenses.filter((e) => e.paidAt).reduce((s, e) => s + Number(e.amount), 0);
  const late = [...olderOverdue, ...expenses.filter((e) => !e.paidAt && e.dueDate < todayDate)];
  const cards = [
    { label: `Total de ${formatMonth(month).toLowerCase()}`, value: formatMoney(total), tone: "text-slate-900" },
    { label: "Pago", value: formatMoney(paid), tone: "text-emerald-700" },
    { label: "A pagar", value: formatMoney(total - paid), tone: "text-amber-700" },
    { label: "Vencidas", value: formatMoney(late.reduce((s, e) => s + Number(e.amount), 0)), tone: late.length ? "text-red-700" : "text-slate-900" },
  ];

  const row = (e: Row) => {
    const isLate = !e.paidAt && e.dueDate < todayDate;
    const size = e.seriesId ? seriesSize.get(e.seriesId) : null;
    return (
      <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
        <div className="min-w-0">
          <p className="font-medium">
            {e.description}
            {size && e.installment && (
              <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-slate-500">
                <Repeat className="size-3" aria-hidden /> {e.installment}/{size}
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500">
            {EXPENSE_CATEGORY_LABELS[e.category]}{e.supplier ? ` · ${e.supplier}` : ""}{e.notes ? ` · ${e.notes}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <p className="font-medium tabular-nums">{formatMoney(e.amount)}</p>
            <p className={cn("text-xs", e.paidAt ? "text-emerald-700" : isLate ? "text-red-700" : "text-slate-500")}>
              {e.paidAt
                ? `Paga em ${formatBirthDate(e.paidAt)}${e.paidMethod ? ` · ${METHOD_LABELS[e.paidMethod]}` : ""}`
                : `${isLate ? "Venceu" : "Vence"} em ${formatBirthDate(e.dueDate)}`}
            </p>
          </div>
          {e.paidAt ? (
            <form action={unpayExpense}>
              <input type="hidden" name="expenseId" value={e.id} />
              <Button type="submit" variant="ghost" size="sm">Desfazer</Button>
            </form>
          ) : (
            <>
              <form action={deleteExpense}>
                <input type="hidden" name="expenseId" value={e.id} />
                <Button type="submit" variant="ghost" size="sm" aria-label={`Excluir ${e.description}`} title="Excluir esta conta">
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </form>
              {e.seriesId && (
                <form action={deleteExpense}>
                  <input type="hidden" name="expenseId" value={e.id} />
                  <input type="hidden" name="proximas" value="1" />
                  <Button type="submit" variant="ghost" size="sm">Excluir esta e as próximas</Button>
                </form>
              )}
              <PayExpense expenseId={e.id} today={today} />
            </>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Contas a pagar"
        description="Aluguel, fornecedores, contas de consumo e outras despesas da clínica. A folha de pagamento fica na tela Folha."
      />

      <Card>
        <Reveal label="Lançar conta a pagar">
          <ExpenseForm today={today} />
        </Reveal>
      </Card>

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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <p className="text-sm font-medium text-slate-600">{c.label}</p>
            <p className={cn("mt-2 text-2xl font-semibold tracking-tight tabular-nums", c.tone)}>{c.value}</p>
          </div>
        ))}
      </div>

      {olderOverdue.length > 0 && (
        <Card className="p-0 ring-red-200">
          <h2 className="border-b border-red-100 px-6 py-4 font-semibold text-red-700">Vencidas em meses anteriores</h2>
          <ul className="divide-y divide-slate-100">{olderOverdue.map(row)}</ul>
        </Card>
      )}

      {expenses.length === 0 ? (
        <EmptyState>Nenhuma conta com vencimento em {formatMonth(month).toLowerCase()}.</EmptyState>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-slate-100">{expenses.map(row)}</ul>
        </Card>
      )}
    </div>
  );
}
