import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PawPrint } from "lucide-react";
import { registerReceiptPrint } from "@/app/painel/financeiro/actions";
import { PrintBar } from "@/components/print-bar";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { formatCpf } from "@/lib/documents";
import { METHOD_LABELS, formatMoney, moneyInWords } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";

export const metadata: Metadata = { title: "Recibo" };

export default async function ReceiptPage({ params, searchParams }: PageProps<"/imprimir/recibo/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "RECEPCAO"]);
  const { id } = await params;
  const { imprimir } = await searchParams;
  const payment = await db.payment.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      clinic: { select: { name: true, phone: true, email: true, address: true, fiscal: { select: { legalName: true, cnpj: true } } } },
      receivedBy: { select: { name: true } },
      charge: {
        include: {
          tutor: true,
          pet: { select: { name: true } },
          items: { select: { description: true }, orderBy: { createdAt: "asc" } },
          payments: { where: { reversedAt: null }, select: { id: true, amount: true, paidAt: true } },
        },
      },
    },
  });
  if (!payment) notFound();

  const { clinic, charge } = payment;
  const amount = Number(payment.amount);
  // Saldo logo depois deste recebimento (conta só os recebimentos até ele).
  const paidUntil = charge.payments
    .filter((p) => p.paidAt.getTime() <= payment.paidAt.getTime())
    .reduce((s, p) => s + Number(p.amount), 0);
  const balanceAfter = Math.max(0, Number(charge.total) - paidUntil);
  const what = charge.items.map((i) => i.description).join(", ") || charge.description || "serviços veterinários";
  const contact = [clinic.phone, clinic.email].filter(Boolean).join(" · ");
  const issuer = clinic.fiscal?.legalName ?? clinic.name;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PrintBar
        register={registerReceiptPrint.bind(null, payment.id)}
        autoPrint={imprimir === "1"}
        backHref={`/painel/financeiro/cobrancas/${charge.id}`}
        backLabel="Voltar à cobrança"
      />

      <article className="mx-auto my-8 max-w-[210mm] bg-white p-[16mm] text-[13px] leading-relaxed text-slate-900 shadow-sm ring-1 ring-slate-200 print:my-0 print:p-0 print:shadow-none print:ring-0">
        <header className="flex items-start justify-between gap-6 border-b-2 border-teal-600 pb-4">
          <div>
            <p className="text-xl font-bold">{clinic.name}</p>
            {clinic.fiscal?.cnpj && <p className="text-slate-600">{issuer} · CNPJ {clinic.fiscal.cnpj}</p>}
            {clinic.address && <p className="text-slate-600">{clinic.address}</p>}
            {contact && <p className="text-slate-600">{contact}</p>}
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white print:[print-color-adjust:exact]">
            <PawPrint className="size-6" aria-hidden />
          </span>
        </header>

        <div className="mt-6 flex items-end justify-between">
          <h1 className="text-lg font-bold uppercase tracking-[0.2em]">Recibo</h1>
          <div className="text-right">
            <p className="text-slate-500">Nº {String(payment.receiptNumber).padStart(6, "0")}</p>
            <p className="text-2xl font-bold tabular-nums">{formatMoney(amount)}</p>
          </div>
        </div>
        {payment.reversedAt && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 font-semibold text-red-700">RECEBIMENTO ESTORNADO: este recibo não vale como comprovante.</p>
        )}

        <p className="mt-6 text-[15px] leading-loose">
          Recebemos de <strong>{charge.tutor.name}</strong>
          {charge.tutor.cpf && <>, CPF {formatCpf(charge.tutor.cpf)}</>}, a importância de <strong>{formatMoney(amount)}</strong> (
          {moneyInWords(amount)}), referente a {what}
          {charge.pet && <> do paciente <strong>{charge.pet.name}</strong></>} (cobrança nº {charge.number}).
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-2 rounded-lg bg-slate-50 p-4 print:bg-transparent print:p-0">
          <div><dt className="text-slate-500">Forma de pagamento</dt><dd className="font-medium">{METHOD_LABELS[payment.method]}{payment.cardInstallments ? ` em ${payment.cardInstallments}x` : ""}</dd></div>
          <div><dt className="text-slate-500">Data do pagamento</dt><dd className="font-medium">{formatDateTime(payment.paidAt, user.timezone)}</dd></div>
          <div><dt className="text-slate-500">Total da cobrança</dt><dd className="font-medium">{formatMoney(charge.total)}</dd></div>
          <div><dt className="text-slate-500">Saldo restante</dt><dd className="font-medium">{balanceAfter > 0 ? formatMoney(balanceAfter) : "Quitado"}</dd></div>
          {payment.notes && <div className="col-span-2"><dt className="text-slate-500">Observação</dt><dd>{payment.notes}</dd></div>}
        </dl>

        <footer className="mt-20">
          <div className="mx-auto w-72 border-t border-slate-400 pt-2 text-center">
            <p className="font-semibold">{issuer}</p>
            <p className="text-slate-600">Recebido por {payment.receivedBy.name}</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
