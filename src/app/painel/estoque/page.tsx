import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CalendarClock, PackageX } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { formatBirthDate } from "@/lib/dates";
import { CATEGORY_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { EXPIRY_WARNING_DAYS, stockAlerts, stockSummary } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { Reveal } from "../tutores/forms";
import { EntryForm } from "./forms";
import { StockBadge } from "./stock-badge";

export const metadata: Metadata = { title: "Estoque" };

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "baixo", label: "Estoque baixo" },
  { key: "validade", label: "Validade" },
] as const;

export default async function StockPage({ searchParams }: PageProps<"/painel/estoque">) {
  const user = await requireClinicUser();
  const { filtro } = await searchParams;
  const filter = FILTERS.some((f) => f.key === filtro) ? (filtro as (typeof FILTERS)[number]["key"]) : "todos";

  const items = await stockSummary(user.clinicId);
  const alerts = stockAlerts(items);
  const active = items.filter((i) => i.active);
  const shown =
    filter === "baixo" ? alerts.low : filter === "validade" ? [...new Set([...alerts.expired, ...alerts.expiring])] : active;

  const cards = [
    { label: "Estoque baixo ou zerado", value: alerts.low.length, icon: AlertTriangle, href: "?filtro=baixo", tone: "text-amber-600" },
    { label: `Vencendo em ${EXPIRY_WARNING_DAYS} dias`, value: alerts.expiring.length, icon: CalendarClock, href: "?filtro=validade", tone: "text-amber-600" },
    { label: "Com lote vencido", value: alerts.expired.length, icon: PackageX, href: "?filtro=validade", tone: "text-red-600" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estoque"
        description="O saldo baixa sozinho quando um produto é aplicado em um atendimento."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, href, tone }) => (
          <Link key={label} href={href} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-teal-300">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <Icon className={cn("size-5", value ? tone : "text-slate-300")} aria-hidden />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
          </Link>
        ))}
      </div>

      {active.length > 0 && (
        <Card>
          <Reveal label="Registrar entrada de produtos">
            <EntryForm products={active.map((i) => ({ id: i.id, label: `${i.name} (${i.unit})`, unit: i.unit }))} />
          </Reveal>
        </Card>
      )}

      <nav className="flex gap-2" aria-label="Filtro">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`?filtro=${f.key}`}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
              filter === f.key ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <EmptyState>
          Nenhum produto cadastrado. Cadastre medicamentos, vacinas e materiais em <Link href="/painel/medicamentos" className="text-teal-700 underline">Produtos</Link>.
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState>Nenhum produto neste filtro.</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Produto</th>
                <th className="px-6 py-3 font-medium">Categoria</th>
                <th className="px-6 py-3 text-right font-medium">Saldo</th>
                <th className="px-6 py-3 text-right font-medium">Mínimo</th>
                <th className="px-6 py-3 font-medium">Próxima validade</th>
                <th className="px-6 py-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3">
                    <Link href={`/painel/estoque/${item.id}`} className="font-medium text-slate-900 hover:text-teal-700">{item.name}</Link>
                    {item.presentation && <p className="text-xs text-slate-500">{item.presentation}</p>}
                  </td>
                  <td className="px-6 py-3">{CATEGORY_LABELS[item.category as keyof typeof CATEGORY_LABELS]}</td>
                  <td className={cn("px-6 py-3 text-right tabular-nums", item.balance < 0 && "text-red-700")}>
                    {formatDecimal(item.balance, 3)} {item.unit}
                  </td>
                  <td className="px-6 py-3 text-right tabular-nums text-slate-500">
                    {item.minStock > 0 ? `${formatDecimal(item.minStock, 3)} ${item.unit}` : "—"}
                  </td>
                  <td className="px-6 py-3">
                    {item.nextExpiry ? formatBirthDate(item.nextExpiry) : "—"}
                    {item.expiringQuantity > 0 && <p className="text-xs text-amber-700">{formatDecimal(item.expiringQuantity, 3)} {item.unit} vencendo</p>}
                    {item.expiredQuantity > 0 && <p className="text-xs text-red-700">{formatDecimal(item.expiredQuantity, 3)} {item.unit} vencido</p>}
                  </td>
                  <td className="px-6 py-3"><StockBadge status={item.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
