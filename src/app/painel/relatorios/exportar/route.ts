import { NextResponse, type NextRequest } from "next/server";
import { todayIn } from "@/lib/dates";
import { METHOD_LABELS } from "@/lib/finance-labels";
import { CATEGORY_LABELS } from "@/lib/labels";
import { parsePeriod, parseTab, revenueReport, stockReport, vetReport } from "@/lib/reports";
import { getCurrentUser } from "@/lib/session";

/** Planilha CSV de um relatório (separador ";" e vírgula decimal, como o Excel em português espera). */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Faça login." }, { status: 401 });
  if (user.role !== "ADMIN_CLINICA") return NextResponse.json({ error: "Sem permissão." }, { status: 403 });

  const params = request.nextUrl.searchParams;
  const tab = parseTab(params.get("aba"));
  const period = parsePeriod(params.get("de"), params.get("ate"), todayIn(user.timezone));
  const rows: (string | number | null)[][] = [];

  if (tab === "faturamento") {
    const report = await revenueReport(user.clinicId, period, user.timezone);
    rows.push(["Resumo", "Valor"]);
    rows.push(["Recebido", money(report.current.received)]);
    rows.push(["Faturado", money(report.current.billed)]);
    rows.push(["Cobranças", report.current.charges]);
    rows.push(["Ticket médio", money(report.current.averageTicket)]);
    rows.push(["Descontos", money(report.current.discounts)]);
    rows.push(["Ainda em aberto", money(report.current.stillOpen)]);
    rows.push([]);
    rows.push([report.monthly ? "Mês" : "Dia", "Recebido"]);
    for (const p of report.series) rows.push([report.monthly ? p.day : brDate(p.day), money(p.value)]);
    rows.push([]);
    rows.push(["Forma de pagamento", "Recebimentos", "Valor"]);
    for (const m of report.byMethod) rows.push([METHOD_LABELS[m.method], m.count, money(m.total)]);
    rows.push([]);
    rows.push(["Item", "Tipo", "Quantidade", "Faturado"]);
    for (const i of report.items) rows.push([i.description, KIND[i.kind], num(i.quantity), money(i.total)]);
  } else if (tab === "veterinarios") {
    const { rows: vets, total } = await vetReport(user.clinicId, period, user.timezone);
    rows.push(["Veterinário", "Agendadas", "Concluídas", "Faltas", "Canceladas", "Pendentes", "Comparecimento", "Atendimentos no prontuário", "Faturado", "Ticket médio"]);
    for (const v of vets) {
      rows.push([v.name, v.scheduled, v.done, v.noShow, v.cancelled, v.pending, v.attendance == null ? "" : `${Math.round(v.attendance * 100)}%`, v.records, money(v.billed), money(v.averageTicket)]);
    }
    rows.push(["Total", total.scheduled, total.done, total.noShow, total.cancelled, total.pending, "", total.records, money(total.billed), ""]);
  } else {
    const { low, expiry } = await stockReport(user.clinicId);
    rows.push(["Produto", "Categoria", "Unidade", "Situação", "Disponível", "Mínimo", "Falta para o mínimo", "Consumo em 30 dias", "Dura cerca de (dias)"]);
    for (const i of low) {
      rows.push([i.name, CATEGORY_LABELS[i.category as keyof typeof CATEGORY_LABELS] ?? i.category, i.unit, i.status === "ZERADO" ? "Zerado" : "Baixo", num(i.usable), num(i.minStock), num(i.missing), num(i.consumed), i.coverageDays ?? ""]);
    }
    if (expiry.length) {
      rows.push([]);
      rows.push(["Produto", "Unidade", "Vencido", "Vence em 30 dias", "Próxima validade"]);
      for (const e of expiry) rows.push([e.name, e.unit, num(e.expiredQuantity), num(e.expiringQuantity), e.nextExpiry ? brDate(e.nextExpiry.toISOString().slice(0, 10)) : ""]);
    }
  }

  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
  const name = tab === "estoque" ? `relatorio-estoque-${todayIn(user.timezone)}.csv` : `relatorio-${tab}-${period.from}-a-${period.to}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

const KIND = { SERVICO: "Serviço", PRODUTO: "Produto", OUTRO: "Outro" } as const;

const money = (n: number) => n.toFixed(2).replace(".", ",");
const num = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const brDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

function cell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  // Evita que o Excel interprete o texto como fórmula.
  const safe = /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
