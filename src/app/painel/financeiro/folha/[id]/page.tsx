import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { EMPLOYMENT_LABELS, METHOD_LABELS, formatMoney, formatMonth, moneyInput } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";
import { removePayrollItem, unmarkEntryPaid } from "../actions";
import { EntryBaseForm, MarkPaidForm, PayrollItemForm } from "../forms";

export const metadata: Metadata = { title: "Lançamento da folha" };

export default async function PayrollEntryPage({ params }: PageProps<"/painel/financeiro/folha/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { id } = await params;
  const entry = await db.payrollEntry.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      user: { select: { name: true, employmentType: true, bankName: true, bankAgency: true, bankAccount: true, pixKey: true } },
      items: { orderBy: [{ kind: "desc" }, { description: "asc" }] },
    },
  });
  if (!entry) notFound();
  const paid = Boolean(entry.paidAt);
  const bank = [entry.user.bankName, entry.user.bankAgency && `ag. ${entry.user.bankAgency}`, entry.user.bankAccount && `conta ${entry.user.bankAccount}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={entry.user.name}
        description={<span>{formatMonth(entry.month)}{entry.user.employmentType ? ` · ${EMPLOYMENT_LABELS[entry.user.employmentType]}` : ""}</span>}
        back={{ href: `/painel/financeiro/folha?mes=${entry.month}`, label: "Folha de pagamento" }}
      />

      {!paid && (
        <Card>
          <EntryBaseForm entryId={entry.id} base={moneyInput(entry.baseSalary)} notes={entry.notes ?? ""} />
        </Card>
      )}

      <Card className="p-0">
        <h2 className="border-b border-slate-200 px-6 py-4 font-semibold">Proventos e descontos</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          <li className="flex justify-between px-6 py-3"><span>Salário base</span><span className="tabular-nums">{formatMoney(entry.baseSalary)}</span></li>
          {entry.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-6 py-3">
              <span>{i.description} <span className="text-xs text-slate-500">({i.kind === "PROVENTO" ? "provento" : "desconto"})</span></span>
              <span className="flex items-center gap-2">
                <span className={i.kind === "PROVENTO" ? "tabular-nums text-emerald-700" : "tabular-nums text-red-700"}>
                  {i.kind === "PROVENTO" ? "+" : "−"} {formatMoney(i.amount)}
                </span>
                {!paid && (
                  <form action={removePayrollItem}>
                    <input type="hidden" name="itemId" value={i.id} />
                    <Button type="submit" variant="ghost" size="sm" aria-label={`Remover ${i.description}`}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </form>
                )}
              </span>
            </li>
          ))}
          <li className="flex justify-between px-6 py-3 text-base font-semibold"><span>Líquido a pagar</span><span className="tabular-nums">{formatMoney(entry.net)}</span></li>
        </ul>
        {!paid && (
          <div className="border-t border-slate-200 px-6 py-4">
            <PayrollItemForm entryId={entry.id} />
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Pagamento</h2>
        {(bank || entry.user.pixKey) && (
          <p className="text-sm text-slate-600">
            {bank}{bank && entry.user.pixKey ? " · " : ""}{entry.user.pixKey ? `PIX: ${entry.user.pixKey}` : ""}
          </p>
        )}
        {paid ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-emerald-700">
              Pago em {formatBirthDate(entry.paidAt!)}{entry.paidMethod ? ` por ${METHOD_LABELS[entry.paidMethod]}` : ""}.
            </p>
            <form action={unmarkEntryPaid}>
              <input type="hidden" name="entryId" value={entry.id} />
              <Button type="submit" variant="ghost" size="sm">Desmarcar</Button>
            </form>
          </div>
        ) : (
          <MarkPaidForm entryId={entry.id} today={todayIn(user.timezone)} />
        )}
      </Card>
    </div>
  );
}
