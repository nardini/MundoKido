import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Download, Minus } from "lucide-react";
import { BarList, DailyBars } from "@/components/charts";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { DatePicker, Label } from "@/components/ui/form";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { METHOD_LABELS, formatMoney } from "@/lib/finance-labels";
import { CATEGORY_LABELS, formatDecimal } from "@/lib/labels";
import {
  CONSUMPTION_DAYS,
  REPORT_TABS,
  parsePeriod,
  parseTab,
  periodPresets,
  previousPeriod,
  revenueReport,
  stockReport,
  vetReport,
  type Period,
  type ReportTab,
} from "@/lib/reports";
import { requireClinicUser } from "@/lib/session";
import { EXPIRY_WARNING_DAYS } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Relatórios" };

const br = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const compactNumber = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
/** Valor curto para o eixo do gráfico: "R$ 340", "R$ 1,2 mil". */
const axisMoney = (n: number) => `R$ ${compactNumber.format(Math.round(n))}`;

function query(tab: ReportTab, period: { from: string; to: string }) {
  return `?aba=${tab}&de=${period.from}&ate=${period.to}`;
}

export default async function ReportsPage({ searchParams }: PageProps<"/painel/relatorios">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { aba, de, ate } = await searchParams;
  const today = todayIn(user.timezone);
  const tab = parseTab(aba);
  const period = parsePeriod(de, ate, today);
  const usesPeriod = tab !== "estoque";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description={`${user.clinicName} · ${usesPeriod ? `${br(period.from)} a ${br(period.to)}` : `situação em ${br(today)}`}`}
        actions={
          <div className="flex gap-2 print:hidden">
            <a href={`/painel/relatorios/exportar${query(tab, period)}`} className={buttonClasses("secondary")}>
              <Download className="size-4" aria-hidden /> Baixar planilha
            </a>
            <PrintButton />
          </div>
        }
      />

      <nav className="flex flex-wrap gap-2 border-b border-slate-200 print:hidden" aria-label="Relatório">
        {REPORT_TABS.map((t) => (
          <Link
            key={t.key}
            href={query(t.key, period)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              tab === t.key ? "border-teal-600 text-teal-800" : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {usesPeriod && <PeriodFilter tab={tab} period={period} today={today} />}

      {tab === "faturamento" && <Revenue clinicId={user.clinicId} period={period} tz={user.timezone} />}
      {tab === "veterinarios" && <Vets clinicId={user.clinicId} period={period} tz={user.timezone} />}
      {tab === "estoque" && <Stock clinicId={user.clinicId} />}
    </div>
  );
}

function PeriodFilter({ tab, period, today }: { tab: ReportTab; period: Period; today: string }) {
  const presets = periodPresets(today);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {presets.map((p) => {
          const active = p.from === period.from && p.to === period.to;
          return (
            <Link
              key={p.label}
              href={query(tab, p)}
              className={cn(
                "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
                active ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50",
              )}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>
      <form className="flex flex-wrap items-end gap-2" key={`${period.from}-${period.to}`}>
        <input type="hidden" name="aba" value={tab} />
        <div className="w-40">
          <Label htmlFor="de">De</Label>
          <DatePicker id="de" name="de" defaultValue={period.from} max={today} required />
        </div>
        <div className="w-40">
          <Label htmlFor="ate">Até</Label>
          <DatePicker id="ate" name="ate" defaultValue={period.to} max={today} required />
        </div>
        <Button type="submit" variant="secondary">Aplicar</Button>
      </form>
    </div>
  );
}

function Change({ now, before }: { now: number; before: number }) {
  if (before === 0 && now === 0) return <span className="text-slate-400">sem movimento nos dois períodos</span>;
  if (before === 0) return <span className="text-slate-500">sem base de comparação</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn("inline-flex items-center gap-0.5", pct > 0 ? "text-emerald-700" : pct < 0 ? "text-red-700" : "text-slate-500")}>
      <Icon className="size-3.5" aria-hidden />
      {pct > 0 ? "+" : ""}
      {pct}% <span className="text-slate-500">vs. período anterior</span>
    </span>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {children && <p className="mt-1 text-xs">{children}</p>}
    </Card>
  );
}

async function Revenue({ clinicId, period, tz }: { clinicId: string; period: Period; tz: string }) {
  const r = await revenueReport(clinicId, period, tz);
  const prev = previousPeriod(period);
  const { current: c, previous: p } = r;
  const services = r.items.filter((i) => i.kind !== "PRODUTO").slice(0, 10);
  const products = r.items.filter((i) => i.kind === "PRODUTO").slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Recebido" value={formatMoney(c.received)}>
          <Change now={c.received} before={p.received} />
        </Stat>
        <Stat label="Faturado" value={formatMoney(c.billed)}>
          <Change now={c.billed} before={p.billed} />
        </Stat>
        <Stat label="Ticket médio" value={formatMoney(c.averageTicket)}>
          <span className="text-slate-500">{c.charges} {c.charges === 1 ? "cobrança" : "cobranças"} no período</span>
        </Stat>
        <Stat label="Ainda em aberto" value={formatMoney(c.stillOpen)}>
          <span className="text-slate-500">Das cobranças do período · descontos {formatMoney(c.discounts)}</span>
        </Stat>
      </div>
      <p className="text-xs text-slate-500">
        Recebido conta os pagamentos feitos no período (sem os estornados). Faturado soma as cobranças criadas no período, sem as canceladas.
        Comparação com {br(prev.from)} a {br(prev.to)}.
      </p>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 font-semibold">Recebido por {r.monthly ? "mês" : "dia"}</h2>
          <DailyBars
            data={r.series}
            label={`Valor recebido por ${r.monthly ? "mês" : "dia"} no período`}
            formatValue={(n) => formatMoney(n)}
            formatTick={axisMoney}
          />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Por forma de pagamento</h2>
          <BarList
            empty="Nenhum recebimento no período."
            items={r.byMethod.map((m) => ({ label: METHOD_LABELS[m.method], value: m.total, display: formatMoney(m.total) }))}
          />
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-4 font-semibold">Serviços que mais faturaram</h2>
          <BarList
            empty="Nenhum serviço cobrado no período."
            items={services.map((i) => ({ label: i.description, value: i.total, display: `${formatDecimal(i.quantity, 0)}× · ${formatMoney(i.total)}` }))}
          />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Produtos vendidos</h2>
          <BarList
            empty="Nenhum produto cobrado no período."
            items={products.map((i) => ({ label: i.description, value: i.total, display: formatMoney(i.total) }))}
          />
        </Card>
      </div>
    </div>
  );
}

async function Vets({ clinicId, period, tz }: { clinicId: string; period: Period; tz: string }) {
  const { rows, total } = await vetReport(clinicId, period, tz);
  if (rows.length === 0) return <EmptyState>Nenhum veterinário cadastrado nem consulta no período.</EmptyState>;
  const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const totalFinished = total.done + total.noShow;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Consultas agendadas" value={String(total.scheduled)}>
          <span className="text-slate-500">{total.pending} ainda por acontecer</span>
        </Stat>
        <Stat label="Concluídas" value={String(total.done)} />
        <Stat label="Comparecimento" value={pct(totalFinished ? total.done / totalFinished : null)}>
          <span className="text-slate-500">{total.noShow} {total.noShow === 1 ? "falta" : "faltas"} · {total.cancelled} canceladas</span>
        </Stat>
        <Stat label="Faturado pelos atendimentos" value={formatMoney(total.billed)} />
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">Veterinário</th>
              <th className="px-3 py-3 text-right font-medium">Agendadas</th>
              <th className="px-3 py-3 text-right font-medium">Concluídas</th>
              <th className="px-3 py-3 text-right font-medium">Faltas</th>
              <th className="px-3 py-3 text-right font-medium">Canceladas</th>
              <th className="px-3 py-3 text-right font-medium" title="Concluídas sobre concluídas + faltas">Comparec.</th>
              <th className="px-3 py-3 text-right font-medium" title="Atendimentos registrados no prontuário">Prontuários</th>
              <th className="px-3 py-3 text-right font-medium">Faturado</th>
              <th className="px-5 py-3 text-right font-medium">Ticket médio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {rows.map((v) => (
              <tr key={v.id}>
                <td className="px-5 py-3 font-medium text-slate-900">
                  {v.name}
                  {!v.active && <span className="ml-2 text-xs font-normal text-slate-400">(inativo)</span>}
                </td>
                <td className="px-3 py-3 text-right">{v.scheduled}</td>
                <td className="px-3 py-3 text-right">{v.done}</td>
                <td className={cn("px-3 py-3 text-right", v.noShow ? "text-rose-700" : "text-slate-400")}>{v.noShow}</td>
                <td className="px-3 py-3 text-right text-slate-500">{v.cancelled}</td>
                <td className="px-3 py-3 text-right">{pct(v.attendance)}</td>
                <td className="px-3 py-3 text-right">{v.records}</td>
                <td className="px-3 py-3 text-right">{formatMoney(v.billed)}</td>
                <td className="px-5 py-3 text-right text-slate-600">{v.averageTicket ? formatMoney(v.averageTicket) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 font-semibold tabular-nums">
            <tr>
              <td className="px-5 py-3">Total</td>
              <td className="px-3 py-3 text-right">{total.scheduled}</td>
              <td className="px-3 py-3 text-right">{total.done}</td>
              <td className="px-3 py-3 text-right">{total.noShow}</td>
              <td className="px-3 py-3 text-right">{total.cancelled}</td>
              <td className="px-3 py-3 text-right">{pct(totalFinished ? total.done / totalFinished : null)}</td>
              <td className="px-3 py-3 text-right">{total.records}</td>
              <td className="px-3 py-3 text-right">{formatMoney(total.billed)}</td>
              <td className="px-5 py-3" />
            </tr>
          </tfoot>
        </table>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Consultas concluídas por veterinário</h2>
        <BarList empty="Nenhuma consulta concluída no período." items={rows.filter((v) => v.done > 0).map((v) => ({ label: v.name, value: v.done }))} />
      </Card>
      <p className="text-xs text-slate-500">
        Consultas contadas pela data marcada na agenda. Faturado soma as cobranças ligadas a consultas ou atendimentos de cada veterinário, sem as canceladas.
      </p>
    </div>
  );
}

async function Stock({ clinicId }: { clinicId: string }) {
  const { low, expiry, tracked } = await stockReport(clinicId);
  const qty = (n: number, unit: string) => `${formatDecimal(n, 3)} ${unit}`;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Abaixo do mínimo" value={String(low.filter((i) => i.status === "BAIXO").length)}>
          <span className="text-slate-500">de {tracked} produtos ativos</span>
        </Stat>
        <Stat label="Zerados" value={String(low.filter((i) => i.status === "ZERADO").length)} />
        <Stat label="Vencidos ou vencendo" value={String(expiry.length)}>
          <span className="text-slate-500">Vencendo nos próximos {EXPIRY_WARNING_DAYS} dias</span>
        </Stat>
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="flex items-baseline justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold">Produtos para repor</h2>
          <Link href="/painel/estoque" className="text-sm text-teal-700 hover:underline print:hidden">Abrir estoque</Link>
        </div>
        {low.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Nenhum produto abaixo do mínimo. Produtos sem estoque mínimo definido não entram aqui.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Produto</th>
                <th className="px-3 py-3 font-medium">Situação</th>
                <th className="px-3 py-3 text-right font-medium">Disponível</th>
                <th className="px-3 py-3 text-right font-medium">Mínimo</th>
                <th className="px-3 py-3 text-right font-medium">Falta</th>
                <th className="px-3 py-3 text-right font-medium">Consumo {CONSUMPTION_DAYS}d</th>
                <th className="px-5 py-3 text-right font-medium">Dura cerca de</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {low.map((i) => (
                <tr key={i.id}>
                  <td className="px-5 py-3">
                    <Link href={`/painel/estoque/${i.id}`} className="font-medium text-slate-900 hover:text-teal-700">{i.name}</Link>
                    <p className="text-xs text-slate-500">{CATEGORY_LABELS[i.category as keyof typeof CATEGORY_LABELS] ?? i.category}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge className={i.status === "ZERADO" ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200"}>
                      {i.status === "ZERADO" ? "Zerado" : "Baixo"}
                    </Badge>
                  </td>
                  <td className={cn("px-3 py-3 text-right", i.usable < 0 && "text-red-700")}>{qty(i.usable, i.unit)}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{qty(i.minStock, i.unit)}</td>
                  <td className="px-3 py-3 text-right font-medium">{qty(i.missing, i.unit)}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{i.consumed ? qty(i.consumed, i.unit) : "—"}</td>
                  <td className="px-5 py-3 text-right">
                    {i.coverageDays == null ? <span className="text-slate-400">sem consumo</span> : i.coverageDays === 0 ? <span className="font-medium text-red-700">acabou</span> : `${i.coverageDays} ${i.coverageDays === 1 ? "dia" : "dias"}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {expiry.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <h2 className="border-b border-slate-200 px-5 py-4 font-semibold">Validade</h2>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Produto</th>
                <th className="px-3 py-3 text-right font-medium">Vencido</th>
                <th className="px-3 py-3 text-right font-medium">Vence em {EXPIRY_WARNING_DAYS} dias</th>
                <th className="px-5 py-3 text-right font-medium">Próxima validade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {expiry.map((e) => (
                <tr key={e.id}>
                  <td className="px-5 py-3">
                    <Link href={`/painel/estoque/${e.id}`} className="font-medium text-slate-900 hover:text-teal-700">{e.name}</Link>
                  </td>
                  <td className={cn("px-3 py-3 text-right", e.expiredQuantity ? "text-red-700" : "text-slate-400")}>{qty(e.expiredQuantity, e.unit)}</td>
                  <td className={cn("px-3 py-3 text-right", e.expiringQuantity ? "text-amber-700" : "text-slate-400")}>{qty(e.expiringQuantity, e.unit)}</td>
                  <td className="px-5 py-3 text-right">{e.nextExpiry ? formatBirthDate(e.nextExpiry) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-slate-500">
        Disponível não conta lotes vencidos. A duração estimada usa o consumo (aplicações e saídas) dos últimos {CONSUMPTION_DAYS} dias.
      </p>
    </div>
  );
}
