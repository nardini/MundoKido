import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PrintPrompt } from "@/components/print-prompt";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, formatDate, formatDateTime, toDateTimeInput, todayIn } from "@/lib/dates";
import { allocateInstallments } from "@/lib/finance";
import { METHOD_LABELS, formatMoney, moneyInput } from "@/lib/finance-labels";
import { formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Reveal } from "../../../tutores/forms";
import { clearInstallmentPlan, removeChargeItem } from "../../actions";
import { ChargeBadge } from "../../charge-badge";
import { AddItemForm, DiscountForm, InstallmentPlanForm, InvoiceForm, PaymentForm, ReasonForm } from "../../forms";

export const metadata: Metadata = { title: "Cobrança" };

const INSTALLMENT_STATE = {
  PAGA: "text-emerald-700",
  PARCIAL: "text-sky-700",
  ABERTA: "text-slate-600",
};

export default async function ChargePage({ params, searchParams }: PageProps<"/painel/financeiro/cobrancas/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "RECEPCAO"]);
  const isAdmin = user.role === "ADMIN_CLINICA";
  const { id } = await params;
  const { recibo } = await searchParams;

  const charge = await db.charge.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      tutor: { select: { id: true, name: true, phone: true } },
      pet: { select: { id: true, name: true } },
      appointment: { select: { id: true, startsAt: true } },
      createdBy: { select: { name: true } },
      items: { orderBy: [{ createdAt: "asc" }, { kind: "asc" }] },
      installments: true,
      payments: {
        orderBy: { paidAt: "asc" },
        include: {
          receivedBy: { select: { name: true } },
          reversedBy: { select: { name: true } },
          prints: { orderBy: { printedAt: "desc" }, include: { printedBy: { select: { name: true } } } },
        },
      },
    },
  });
  if (!charge) notFound();

  const today = todayIn(user.timezone);
  const cancelled = charge.status === "CANCELADA";
  const paid = Number(charge.paid);
  const total = Number(charge.total);
  const balance = cancelled ? 0 : Math.max(0, total - paid);
  const subtotal = charge.items.reduce((s, i) => s + Number(i.total), 0);
  const installments = allocateInstallments(charge.installments, paid, today);
  const locked = paid > 0 || cancelled;
  const justPaid = typeof recibo === "string" ? charge.payments.find((p) => p.id === recibo) : undefined;

  const [services, products] = cancelled
    ? [[], []]
    : await Promise.all([
        db.serviceItem.findMany({ where: { clinicId: user.clinicId, active: true }, orderBy: { name: "asc" } }),
        db.medication.findMany({ where: { clinicId: user.clinicId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, salePrice: true } }),
      ]);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={`Cobrança #${charge.number}`}
        description={
          <>
            <Link href={`/painel/tutores/${charge.tutor.id}`} className="font-medium text-teal-700 hover:underline">{charge.tutor.name}</Link>
            {charge.pet && <> · {charge.pet.name}</>} · {charge.description ?? "Cobrança avulsa"} · criada em {formatDate(charge.createdAt, user.timezone)}
            {charge.createdBy && <> por {charge.createdBy.name}</>}
          </>
        }
        back={{ href: "/painel/financeiro", label: "Cobranças" }}
        actions={<ChargeBadge status={charge.status} late={installments.some((i) => i.overdue)} />}
      />

      {justPaid && (
        <PrintPrompt
          title="Imprimir o recibo?"
          text={`Recebimento de ${formatMoney(justPaid.amount)} registrado (recibo nº ${justPaid.receiptNumber}). ${balance > 0 ? `Ainda faltam ${formatMoney(balance)}.` : "A cobrança está paga."}`}
          printHref={`/imprimir/recibo/${justPaid.id}?imprimir=1`}
          printLabel="Imprimir recibo"
          closeHref={`/painel/financeiro/cobrancas/${charge.id}`}
        />
      )}

      {cancelled && (
        <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">Cobrança cancelada. Motivo: {charge.cancelReason}</p>
      )}

      <Card className="p-0">
        <h2 className="border-b border-slate-200 px-6 py-4 font-semibold">Itens</h2>
        {charge.items.length === 0 ? (
          <p className="px-6 py-4 text-sm text-slate-500">Nenhum item ainda. Adicione serviços ou produtos abaixo.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-2 font-medium">Descrição</th>
                <th className="px-6 py-2 text-right font-medium">Qtd.</th>
                <th className="px-6 py-2 text-right font-medium">Preço unit.</th>
                <th className="px-6 py-2 text-right font-medium">Total</th>
                {!locked && <th className="w-12 px-2 py-2"><span className="sr-only">Remover</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {charge.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-6 py-3">{item.description}</td>
                  <td className="px-6 py-3 text-right tabular-nums">{formatDecimal(item.quantity, 3)}</td>
                  <td className="px-6 py-3 text-right tabular-nums">{formatMoney(item.unitPrice)}</td>
                  <td className="px-6 py-3 text-right tabular-nums">{formatMoney(item.total)}</td>
                  {!locked && (
                    <td className="px-2 py-3">
                      <form action={removeChargeItem}>
                        <input type="hidden" name="itemId" value={item.id} />
                        <Button type="submit" variant="ghost" size="sm" aria-label={`Remover ${item.description}`}>
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <dl className="space-y-1 border-t border-slate-200 px-6 py-4 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular-nums">{formatMoney(subtotal)}</dd></div>
          {Number(charge.discount) > 0 && (
            <div className="flex justify-between"><dt className="text-slate-500">Desconto</dt><dd className="tabular-nums">− {formatMoney(charge.discount)}</dd></div>
          )}
          <div className="flex justify-between font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(total)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Pago</dt><dd className="tabular-nums text-emerald-700">{formatMoney(paid)}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Saldo em aberto</dt><dd className="tabular-nums">{formatMoney(balance)}</dd></div>
        </dl>
        {!cancelled && (
          <div className="space-y-4 border-t border-slate-200 px-6 py-4">
            <AddItemForm
              chargeId={charge.id}
              services={services.map((s) => ({ value: `servico:${s.id}`, label: `${s.name} · ${formatMoney(s.price)}`, price: moneyInput(s.price) }))}
              products={products.map((p) => ({
                value: `produto:${p.id}`,
                label: `${p.name} (${p.unit})${p.salePrice ? ` · ${formatMoney(p.salePrice)}` : ""}`,
                price: moneyInput(p.salePrice),
              }))}
            />
            <DiscountForm chargeId={charge.id} discount={Number(charge.discount) > 0 ? moneyInput(charge.discount) : ""} />
          </div>
        )}
      </Card>

      {balance > 0 && (
        <Card className="space-y-4">
          <h2 className="font-semibold">Registrar recebimento</h2>
          <PaymentForm chargeId={charge.id} balance={balance} nowLocal={toDateTimeInput(new Date(), user.timezone)} />
        </Card>
      )}

      {(installments.length > 0 || balance > 0) && (
        <Card className="space-y-4">
          <div>
            <h2 className="font-semibold">Fiado</h2>
            <p className="text-sm text-slate-500">
              Parcelas mensais combinadas com o tutor. Cada recebimento abate a parcela mais antiga.
            </p>
          </div>
          {installments.length > 0 ? (
            <>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">Parcela</th>
                    <th className="py-2 font-medium">Vencimento</th>
                    <th className="py-2 text-right font-medium">Valor</th>
                    <th className="py-2 text-right font-medium">Pago</th>
                    <th className="py-2 pl-6 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {installments.map((i) => (
                    <tr key={i.id}>
                      <td className="py-2">{i.number === 0 ? "Entrada" : `${i.number}ª`}</td>
                      <td className="py-2">{formatBirthDate(i.dueDate)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(i.amount)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(i.paid)}</td>
                      <td className={cn("py-2 pl-6 font-medium", i.overdue ? "text-red-700" : INSTALLMENT_STATE[i.state])}>
                        {i.overdue ? "Atrasada" : i.state === "PAGA" ? "Paga" : i.state === "PARCIAL" ? "Parcial" : "A vencer"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {balance > 0 && (
                <form action={clearInstallmentPlan}>
                  <input type="hidden" name="chargeId" value={charge.id} />
                  <Button type="submit" variant="ghost" size="sm">Desfazer combinado</Button>
                </form>
              )}
            </>
          ) : (
            <Reveal label="Combinar fiado em parcelas">
              <InstallmentPlanForm chargeId={charge.id} balance={balance} today={today} />
            </Reveal>
          )}
        </Card>
      )}

      <Card className="p-0">
        <h2 className="border-b border-slate-200 px-6 py-4 font-semibold">Recebimentos</h2>
        {charge.payments.length === 0 ? (
          <p className="px-6 py-4 text-sm text-slate-500">Nenhum recebimento ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {charge.payments.map((p) => {
              const reversed = Boolean(p.reversedAt);
              const lastPrint = p.prints[0];
              return (
                <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-6 py-4 text-sm">
                  <div className={cn(reversed && "text-slate-400")}>
                    <p className={cn("font-medium", reversed && "line-through")}>
                      {formatMoney(p.amount)} · {METHOD_LABELS[p.method]}
                      {p.cardInstallments ? ` em ${p.cardInstallments}x` : ""}
                    </p>
                    <p className="text-slate-500">
                      Recibo nº {p.receiptNumber} · {formatDateTime(p.paidAt, user.timezone)} · recebido por {p.receivedBy.name}
                    </p>
                    {p.notes && <p className="text-slate-600">{p.notes}</p>}
                    {reversed && (
                      <p className="text-red-700">
                        Estornado em {formatDateTime(p.reversedAt!, user.timezone)} por {p.reversedBy?.name}: {p.reverseReason}
                      </p>
                    )}
                    {lastPrint && (
                      <p className="text-xs text-slate-500">
                        Recibo impresso {p.prints.length}x, a última em {formatDateTime(lastPrint.printedAt, user.timezone)} por {lastPrint.printedBy.name}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    {!reversed && (
                      <a href={`/imprimir/recibo/${p.id}`} target="_blank" rel="noopener" className={buttonClasses("secondary", "sm")}>
                        <Printer className="size-4" aria-hidden /> Recibo
                      </a>
                    )}
                    {isAdmin && !reversed && <ReasonForm kind="reverse" id={p.id} label="Estornar" confirm="Confirmar estorno" />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {isAdmin && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-semibold">Nota fiscal</h2>
            <p className="text-sm text-slate-500">Se a NFS-e foi emitida no site da prefeitura, registre aqui o número.</p>
            <InvoiceForm
              chargeId={charge.id}
              number={charge.invoiceNumber ?? ""}
              date={charge.invoiceDate ? charge.invoiceDate.toISOString().slice(0, 10) : ""}
            />
          </Card>
          {!cancelled && (
            <Card className="space-y-3">
              <h2 className="font-semibold">Cancelar cobrança</h2>
              <p className="text-sm text-slate-500">
                {paid > 0 ? "Estorne os recebimentos antes de cancelar." : "A cobrança continua no histórico, com o motivo."}
              </p>
              {paid === 0 && <ReasonForm kind="cancel" id={charge.id} label="Cancelar cobrança" confirm="Confirmar cancelamento" />}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
