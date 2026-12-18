import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, formatDateTime } from "@/lib/dates";
import { CATEGORY_LABELS, MOVEMENT_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { EXPIRY_WARNING_DAYS, stockBalance } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { AdjustForm, EntryForm, ExitForm, MinStockForm } from "../forms";
import { StockBadge } from "../stock-badge";

export const metadata: Metadata = { title: "Estoque do produto" };

export default async function StockItemPage({ params }: PageProps<"/painel/estoque/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const product = await db.medication.findFirst({ where: { id, clinicId: user.clinicId } });
  if (!product) notFound();

  const [balanceDecimal, batches, movements, similars] = await Promise.all([
    stockBalance(db, user.clinicId, product.id),
    db.stockBatch.findMany({
      where: { clinicId: user.clinicId, medicationId: product.id, quantity: { gt: 0 } },
      orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    }),
    db.stockMovement.findMany({
      where: { clinicId: user.clinicId, medicationId: product.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        user: { select: { name: true } },
        batch: { select: { lot: true } },
        administration: { select: { recordId: true, record: { select: { pet: { select: { name: true } } } } } },
      },
    }),
    db.medicationSimilar.findMany({
      where: { medicationId: product.id, similar: { active: true } },
      select: { similar: { select: { id: true, name: true, unit: true, presentation: true } } },
    }),
  ]);
  const similarBalances = similars.length
    ? await db.stockMovement.groupBy({
        by: ["medicationId"],
        where: { clinicId: user.clinicId, medicationId: { in: similars.map((s) => s.similar.id) } },
        _sum: { quantity: true },
      })
    : [];

  const balance = Number(balanceDecimal);
  const minStock = Number(product.minStock);
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const expiredQuantity = batches.filter((b) => b.expiresAt && b.expiresAt < today).reduce((sum, b) => sum + Number(b.quantity), 0);
  const usable = balance - expiredQuantity;
  const status = usable <= 0 ? "ZERADO" : usable <= minStock ? "BAIXO" : "OK";
  const warnUntil = new Date(today.getTime() + EXPIRY_WARNING_DAYS * 86_400_000);
  const isAdmin = user.role === "ADMIN_CLINICA";
  const canSeeRecords = isAdmin || user.role === "VETERINARIO";

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title={product.name}
        description={[CATEGORY_LABELS[product.category], product.presentation].filter(Boolean).join(" · ")}
        back={{ href: "/painel/estoque", label: "Estoque" }}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-600">Saldo atual</p>
          <p className={cn("mt-2 text-3xl font-semibold tabular-nums", balance < 0 && "text-red-700")}>
            {formatDecimal(balance, 3)} <span className="text-base font-normal text-slate-500">{product.unit}</span>
          </p>
          <div className="mt-2"><StockBadge status={status} /></div>
          {expiredQuantity > 0 && (
            <p className="mt-2 text-xs text-red-700">
              {formatDecimal(expiredQuantity, 3)} {product.unit} estão vencidos. Registre a saída deles para o saldo ficar certo.
            </p>
          )}
          {balance < 0 && <p className="mt-2 text-xs text-red-700">Foi aplicado mais do que havia em estoque. Registre a entrada que faltou.</p>}
        </Card>
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-600">Estoque mínimo</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">
            {minStock > 0 ? formatDecimal(minStock, 3) : "—"} <span className="text-base font-normal text-slate-500">{minStock > 0 ? product.unit : ""}</span>
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-600">Lotes com saldo</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{batches.length}</p>
        </Card>
      </div>

      {similars.length > 0 && (
        <Card className={cn("p-5", status !== "OK" && "ring-amber-300")}>
          <h2 className="font-semibold">Similares</h2>
          <p className="mb-3 text-sm text-slate-500">
            {status === "OK" ? "Alternativas cadastradas para este medicamento." : "Este produto está acabando. Estas alternativas podem substituí-lo:"}
          </p>
          <ul className="flex flex-wrap gap-2">
            {similars.map(({ similar }) => {
              const qty = Number(similarBalances.find((b) => b.medicationId === similar.id)?._sum.quantity ?? 0);
              return (
                <li key={similar.id}>
                  <Link
                    href={`/painel/estoque/${similar.id}`}
                    className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 hover:bg-teal-50 hover:ring-teal-200"
                  >
                    <span className="font-medium text-slate-900">{similar.name}</span>
                    <span className={cn("tabular-nums", qty > 0 ? "text-teal-700" : "text-red-600")}>
                      {formatDecimal(qty, 3)} {similar.unit}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Registrar entrada</h2>
          <EntryForm products={[{ id: product.id, label: product.name, unit: product.unit }]} medicationId={product.id} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Registrar saída</h2>
          <ExitForm medicationId={product.id} unit={product.unit} />
        </Card>
        {isAdmin && (
          <>
            <Card>
              <h2 className="mb-1 font-semibold">Ajuste de inventário</h2>
              <p className="mb-4 text-sm text-slate-500">Informe quanto foi contado na prateleira. O sistema lança a diferença.</p>
              <AdjustForm medicationId={product.id} unit={product.unit} />
            </Card>
            <Card>
              <h2 className="mb-4 font-semibold">Estoque mínimo</h2>
              <MinStockForm medicationId={product.id} unit={product.unit} current={formatDecimal(minStock, 3) ?? ""} />
            </Card>
          </>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Lotes</h2>
        {batches.length === 0 ? (
          <EmptyState>Nenhum lote com saldo.</EmptyState>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Lote</th>
                  <th className="px-6 py-3 font-medium">Validade</th>
                  <th className="px-6 py-3 text-right font-medium">Restante</th>
                  <th className="px-6 py-3 text-right font-medium">Entrada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((batch) => {
                  const expired = batch.expiresAt && batch.expiresAt < today;
                  const expiring = batch.expiresAt && !expired && batch.expiresAt <= warnUntil;
                  return (
                    <tr key={batch.id}>
                      <td className="px-6 py-3">{batch.lot ?? <span className="text-slate-400">sem número</span>}</td>
                      <td className="px-6 py-3">
                        {batch.expiresAt ? formatBirthDate(batch.expiresAt) : "—"}{" "}
                        {expired && <Badge className="ml-1 bg-red-50 text-red-700 ring-red-200">Vencido</Badge>}
                        {expiring && <Badge className="ml-1 bg-amber-50 text-amber-800 ring-amber-200">Vence em breve</Badge>}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums">{formatDecimal(batch.quantity, 3)} {product.unit}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-slate-500">{formatDecimal(batch.initialQuantity, 3)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Movimentações</h2>
        {movements.length === 0 ? (
          <EmptyState>Nenhuma movimentação ainda.</EmptyState>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Data</th>
                  <th className="px-6 py-3 font-medium">Tipo</th>
                  <th className="px-6 py-3 text-right font-medium">Quantidade</th>
                  <th className="px-6 py-3 font-medium">Detalhe</th>
                  <th className="px-6 py-3 font-medium">Por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => {
                  const qty = Number(m.quantity);
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap px-6 py-3 text-slate-600">{formatDateTime(m.createdAt, user.timezone)}</td>
                      <td className="px-6 py-3">{MOVEMENT_LABELS[m.type]}</td>
                      <td className={cn("px-6 py-3 text-right font-medium tabular-nums", qty >= 0 ? "text-emerald-700" : "text-slate-900")}>
                        {qty > 0 ? "+" : ""}{formatDecimal(qty, 3)} {product.unit}
                      </td>
                      <td className="px-6 py-3 text-slate-600">
                        {m.administration && canSeeRecords ? (
                          <Link href={`/painel/prontuario/${m.administration.recordId}`} className="text-teal-700 hover:underline">
                            Atendimento de {m.administration.record.pet.name}
                          </Link>
                        ) : m.administration ? (
                          `Atendimento de ${m.administration.record.pet.name}`
                        ) : (
                          m.notes
                        )}
                        {m.batch?.lot && <span className="text-xs text-slate-400"> · lote {m.batch.lot}</span>}
                      </td>
                      <td className="px-6 py-3 text-slate-600">{m.user?.name ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
}
